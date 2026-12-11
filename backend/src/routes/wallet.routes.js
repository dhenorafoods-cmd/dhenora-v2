const express = require('express');
const crypto = require('node:crypto');
const { z } = require('zod');
const { supabase } = require('../config/supabase');
const { asyncRoute, httpError } = require('../utils/http');
const { requireAuth } = require('../middleware/auth');
const { mapWithdrawal } = require('../services/notification.service');

const router = express.Router();
router.use(requireAuth);

function categorizeReason(type, reason, orderId) {
  const r = String(reason || '').toLowerCase();
  if (orderId && (r.includes('order') || r.includes('checkout') || r.includes('purchase') || r.includes('used on'))) {
    return type === 'debit' ? 'order_redemption' : 'order_related';
  }
  if (r.includes('referral')) return 'referral_reward';
  if (r.includes('refund')) return 'refund';
  if (r.includes('expir')) return 'expiry';
  if (r.includes('withdraw') || r.includes('payout') || r.includes('transfer')) return 'withdrawal';
  if (r.includes('admin') || r.includes('manual') || r.includes('adjust') || r.includes('bonus')) return 'adjustment';
  return type === 'credit' ? 'credit' : 'debit';
}

function mapTransaction(row) {
  const type = row.type === 'credit' ? 'credit' : 'debit';
  const amount = Number(row.amount || 0);
  return {
    id: row.id,
    type,
    amount,
    signedAmount: type === 'credit' ? amount : -amount,
    reason: row.reason || '',
    orderId: row.order_id || null,
    category: categorizeReason(type, row.reason, row.order_id),
    createdAt: row.created_at,
    date: row.created_at
  };
}

async function loadCustomerTransactions(customerId, { limit = 50, type = null } = {}) {
  let query = supabase
    .from('wallet_transactions')
    .select('id,type,amount,reason,order_id,created_at')
    .eq('customer_id', customerId)
    .order('created_at', { ascending: false })
    .limit(Math.min(200, Math.max(1, Number(limit) || 50)));
  if (type === 'credit' || type === 'debit') query = query.eq('type', type);
  const { data, error } = await query;
  if (error) throw httpError(500, 'Could not load wallet transactions');
  return (data || []).map(mapTransaction);
}

function summarizeTransactions(transactions) {
  let earned = 0;
  let used = 0;
  for (const tx of transactions) {
    if (tx.type === 'credit') earned += tx.amount;
    else used += tx.amount;
  }
  return {
    earned: Number(earned.toFixed(2)),
    used: Number(used.toFixed(2))
  };
}

router.get('/me', asyncRoute(async (req, res) => {
  const { data, error } = await supabase
    .from('customers')
    .select('wallet_balance,referral_code,is_plus')
    .eq('id', req.auth.sub)
    .single();
  if (error || !data) throw httpError(404, 'Wallet not found');

  const { data: pendingRows, error: pendingError } = await supabase
    .from('withdrawal_requests')
    .select('amount,status,created_at,method')
    .eq('customer_id', req.auth.sub)
    .eq('status', 'Pending');
  if (pendingError) throw httpError(500, 'Could not load pending wallet withdrawals');

  const pendingWithdrawals = (pendingRows || []).reduce((sum, row) => sum + Number(row.amount || 0), 0);
  const walletBalance = Number(data.wallet_balance || 0);

  const transactions = await loadCustomerTransactions(req.auth.sub, { limit: 100 });
  const summary = summarizeTransactions(transactions);

  // Lifetime withdrawn (completed transfers)
  const { data: transferredRows } = await supabase
    .from('withdrawal_requests')
    .select('amount')
    .eq('customer_id', req.auth.sub)
    .eq('status', 'Transferred');
  const withdrawn = (transferredRows || []).reduce((sum, row) => sum + Number(row.amount || 0), 0);

  const { data: lots, error: lotsError } = await supabase
    .from('wallet_credit_lots')
    .select('id,original_amount,remaining_amount,credited_at,expires_at,status')
    .eq('customer_id', req.auth.sub)
    .gt('remaining_amount', 0)
    .order('expires_at', { ascending: true })
    .limit(100);
  if (lotsError && lotsError.code !== '42P01') {
    throw httpError(500, 'Could not load wallet credit expiry dates. Apply migration 013.');
  }

  res.set('Cache-Control', 'no-store');
  res.json({
    balance: Math.max(0, walletBalance - pendingWithdrawals),
    walletBalance,
    pendingWithdrawals,
    earned: summary.earned,
    used: summary.used,
    withdrawn: Number(withdrawn.toFixed(2)),
    referralCode: data.referral_code,
    isPlus: Boolean(data.is_plus),
    transactions,
    pendingWithdrawalRequests: pendingRows || [],
    creditLots: lots || []
  });
}));

/** Dedicated transaction log with optional type filter. */
router.get('/transactions', asyncRoute(async (req, res) => {
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
  const type = String(req.query.type || '').toLowerCase();
  const transactions = await loadCustomerTransactions(req.auth.sub, {
    limit,
    type: type === 'credit' || type === 'debit' ? type : null
  });
  const summary = summarizeTransactions(transactions);
  res.set('Cache-Control', 'no-store');
  res.json({
    transactions,
    summary,
    count: transactions.length
  });
}));

router.get('/referrals', asyncRoute(async (req, res) => {
  const { data: customer, error: customerError } = await supabase
    .from('customers')
    .select('referral_code')
    .eq('id', req.auth.sub)
    .maybeSingle();
  if (customerError || !customer) throw httpError(404, 'Customer referral account not found');

  const { data: rows, error: ordersError } = await supabase
    .from('orders')
    .select('order_id,status,total,referral_reward_amount,referral_credited,referral_reward_credited_amount,order_data,created_at,customer_phone')
    .eq('referred_by', customer.referral_code)
    .order('created_at', { ascending: false })
    .limit(200);
  if (ordersError) throw httpError(500, 'Could not load referral orders');

  const now = new Date();
  const monthParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit'
  }).formatToParts(now);
  const year = Number(monthParts.find((x) => x.type === 'year').value);
  const month = Number(monthParts.find((x) => x.type === 'month').value);
  const monthStart = new Date(Date.UTC(year, month - 1, 1) - 330 * 60 * 1000).toISOString();
  const nextMonthStart = new Date(Date.UTC(year, month, 1) - 330 * 60 * 1000).toISOString();

  const [monthlyResult, lifetimeResult] = await Promise.all([
    supabase.from('wallet_transactions').select('amount')
      .eq('customer_id', req.auth.sub).eq('type', 'credit')
      .like('reason', 'Referral reward for delivered order %')
      .gte('created_at', monthStart).lt('created_at', nextMonthStart),
    supabase.from('wallet_transactions').select('amount')
      .eq('customer_id', req.auth.sub).eq('type', 'credit')
      .like('reason', 'Referral reward for delivered order %').limit(10000)
  ]);
  if (monthlyResult.error || lifetimeResult.error) throw httpError(500, 'Could not load referral reward totals');

  const monthlyEarned = (monthlyResult.data || []).reduce((sum, row) => sum + Number(row.amount || 0), 0);
  const lifetimeEarned = (lifetimeResult.data || []).reduce((sum, row) => sum + Number(row.amount || 0), 0);
  const monthlyLimit = 20000;
  const referralOrders = (rows || []).map((row) => {
    const data = row.order_data || {};
    return {
      id: row.order_id,
      date: data.date || row.created_at,
      status: data.status || row.status,
      total: Number(row.total || 0),
      referrerRewardAmount: Number(row.referral_reward_amount || data.referrerRewardAmount || 0),
      referralCredited: Boolean(row.referral_credited),
      referrerRewardCreditedAmount: Number(row.referral_reward_credited_amount || data.referrerRewardCreditedAmount || 0),
      referralMonthlyCapReached: Boolean(data.referralMonthlyCapReached),
      // privacy: only a first name and a hashed id are shown to the referrer
      friendName: String((data.address && data.address.name) || 'Friend').split(' ')[0].slice(0, 20),
      friendId: crypto.createHash('sha256').update(String(row.customer_phone || row.order_id)).digest('hex').slice(0, 10)
    };
  });
  res.set('Cache-Control', 'no-store');
  res.json({
    referralCode: customer.referral_code,
    orders: referralOrders,
    monthly: {
      earned: Number(monthlyEarned.toFixed(2)),
      lifetimeEarned: Number(lifetimeEarned.toFixed(2)),
      limit: monthlyLimit,
      remaining: Math.max(0, Number((monthlyLimit - monthlyEarned).toFixed(2)))
    }
  });
}));

const withdrawSchema = z.object({
  amount: z.number().min(200).max(100000),
  method: z.enum(['UPI', 'BANK']),
  upiId: z.string().trim().min(3).max(80).optional(),
  accountHolder: z.string().trim().min(2).max(100).optional(),
  accountNumber: z.string().trim().min(6).max(30).optional(),
  ifsc: z.string().trim().min(11).max(11).optional()
});

// Full withdrawal history for the signed-in customer (newest first), payout details masked.
router.get('/withdrawals', asyncRoute(async (req, res) => {
  const { data, error } = await supabase.from('withdrawal_requests')
    .select('id,amount,method,status,utr,payout_details,created_at,updated_at')
    .eq('customer_id', req.auth.sub).order('created_at', { ascending: false }).limit(100);
  if (error) throw httpError(500, 'Could not load withdrawal history');
  const items = (data || []).map(mapWithdrawal);
  const sum = (st) => items.filter((w) => w.status === st).reduce((t, w) => t + w.amount, 0);
  res.set('Cache-Control', 'no-store');
  res.json({ items, totals: { pending: sum('Pending') + sum('Approved'), transferred: sum('Transferred'), rejected: sum('Rejected') } });
}));

router.post('/withdraw', asyncRoute(async (req, res) => {
  const parsedWithdrawal = withdrawSchema.safeParse(req.body || {});
  if (!parsedWithdrawal.success) throw httpError(400, 'Enter a valid amount (minimum ₹200) and valid payout details');
  const data = parsedWithdrawal.data;
  if (data.method === 'UPI' && !data.upiId) throw httpError(400, 'Enter a valid UPI ID');
  if (data.method === 'BANK' && (
    !data.accountHolder ||
    !data.accountNumber ||
    String(data.ifsc || '').length < 6 ||
    !/^[A-Z]{4}0[A-Z0-9]{6}$/.test(String(data.ifsc || '').toUpperCase())
  )) throw httpError(400, 'Enter valid bank account details');

  const payoutDetails = data.method === 'UPI'
    ? { upiId: data.upiId }
    : {
        accountHolder: data.accountHolder,
        accountNumber: data.accountNumber,
        ifsc: String(data.ifsc).toUpperCase()
      };

  const { data: withdrawal, error: insertError } = await supabase.rpc('create_dhenora_withdrawal', {
    p_customer_id: req.auth.sub,
    p_amount: data.amount,
    p_method: data.method,
    p_payout_details: payoutDetails
  });
  if (insertError) {
    if ((insertError.message || '').includes('insufficient wallet')) {
      throw httpError(409, 'Insufficient available wallet balance');
    }
    throw httpError(500, 'Could not submit withdrawal request');
  }
  const created = Array.isArray(withdrawal) ? withdrawal[0] : withdrawal;
  res.status(201).json({ ok: true, withdrawal: created });
}));

module.exports = router;
