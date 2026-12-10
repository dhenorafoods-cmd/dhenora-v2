const { supabase } = require('../config/supabase');
const { httpError } = require('../utils/http');
const storefrontCache = require('../utils/storefront-cache');
const { mergeProductsKeepStock } = require('../utils/products-merge');

const STATE_KEYS = ['store', 'products', 'admin', 'content', 'coupons', 'collections', 'giftcards', 'preferences'];

async function getStateValue(key) {
  const { data, error } = await supabase.from('store_state').select('value').eq('key', key).maybeSingle();
  if (error) throw httpError(500, `Could not load ${key}`);
  return data ? data.value : null;
}

async function putStateValue(key, value) {
  if (!STATE_KEYS.includes(key)) throw httpError(400, 'Unsupported state key');
  const { error } = await supabase.from('store_state').upsert({ key, value, updated_at: new Date().toISOString() }, { onConflict: 'key' });
  if (error) throw httpError(500, `Could not save ${key}`);
  storefrontCache.invalidate();
}

async function getOrdersForAdmin() {
  const { data, error } = await supabase.from('orders').select('order_data').order('created_at', { ascending: false }).limit(2000);
  if (error) throw httpError(500, 'Could not load orders');
  return (data || []).map(row => row.order_data).filter(Boolean);
}

async function saveOrdersFromAdmin(orders) {
  if (!Array.isArray(orders)) throw httpError(400, 'orders must be an array');
  const valid = orders.filter(o => o && o.id);
  if (!valid.length) return;

  // Preserve the customer foreign key created by the checkout transaction.
  const ids = valid.map(o => String(o.id));
  const existing = await supabase.from('orders').select('order_id,customer_id,shipping_provider,shipping_awb,shipping_status,shipping_data,order_data,paid,total,payment_method,referred_by,referral_reward_amount').in('order_id', ids);
  if (existing.error) throw httpError(500, 'Could not load existing order ownership');
  const existingByOrder = new Map((existing.data || []).map(row => [row.order_id, row]));

  // Fields owned by the server (checkout, payment, wallet and referral flows). A stale admin
  // tab must never overwrite them: the admin panel saves whole orders, so merge instead.
  const SERVER_OWNED = ['id', 'items', 'subtotal', 'discount', 'walletUsed', 'shipping', 'total', 'payment', 'paymentRef',
    'paymentStatus', 'paymentProvider', 'referredBy', 'referrerRewardPct', 'referrerRewardAmount', 'referralCredited',
    'referrerRewardCreditedAmount', 'referralMonthlyCapReached', 'customerId', 'date', 'refunds', 'refundedAmount', 'refundStatus',
    'requiresCallConfirmation', 'callConfirmation', 'distanceKm'];
  const rows = valid.map(input => {
    const prior = existingByOrder.get(String(input.id));
    let o = input;
    if (prior && prior.order_data) {
      o = { ...input };
      for (const key of SERVER_OWNED) {
        if (prior.order_data[key] !== undefined) o[key] = prior.order_data[key];
      }
      o.paid = Boolean(prior.order_data.paid || prior.paid || input.paid);   // payment can never be reverted to unpaid here
      // an order waiting for the confirmation call cannot be moved on from the generic save; use the confirm/reject action
      if (prior.order_data.callConfirmation?.status === 'PENDING') o.status = prior.order_data.status || 'Awaiting Confirmation';
    }
    const row = {
      order_id: String(o.id),
      customer_phone: String(o.address?.phone || '').replace(/\D/g, '').slice(-10),
      status: String(o.status || 'Confirmed'),
      payment_method: prior ? prior.payment_method : String(o.payment || 'COD'),
      paid: Boolean(o.paid),
      total: prior ? Number(prior.total) : Number(o.total || 0),
      referred_by: prior ? prior.referred_by : (o.referredBy || null),
      referral_reward_amount: prior ? Number(prior.referral_reward_amount || 0) : Number(o.referrerRewardAmount || 0),
      order_data: o,
      shipping_provider: o.shippingProvider || o.tracking?.courier || prior?.shipping_provider || null,
      shipping_awb: o.tracking?.awbNumber || o.tracking?.trackingId || prior?.shipping_awb || null,
      shipping_status: o.shippingStatus || o.tracking?.status || prior?.shipping_status || null,
      shipping_data: prior?.shipping_data || {},
      updated_at: new Date().toISOString()
    };
    const customerId = prior?.customer_id || o.customerId;
    if (customerId) row.customer_id = customerId;
    return row;
  });
  const { error } = await supabase.from('orders').upsert(rows, { onConflict: 'order_id' });
  if (error) throw httpError(500, 'Could not save order updates');
}

async function getAdminState() {
  const pairs = await Promise.all(STATE_KEYS.map(async key => [key, await getStateValue(key)]));
  const state = Object.fromEntries(pairs);
  state._configuredKeys = pairs.filter(([, value]) => value !== null).map(([key]) => key);
  state.store = state.store || {};
  state.store.orders = await getOrdersForAdmin();
  const { data: withdrawalRows, error: withdrawalError } = await supabase
    .from('withdrawal_requests')
    .select('id,customer_id,amount,method,payout_details,status,utr,created_at,customers(name,phone)')
    .order('created_at', { ascending: false }).limit(1000);
  if (withdrawalError) throw httpError(500, 'Could not load wallet withdrawal requests');
  state.store.withdrawRequests = (withdrawalRows || []).map(row => ({
    id: row.id,
    date: row.created_at,
    customerName: row.customers?.name || 'Customer',
    phone: row.customers?.phone || '',
    amount: Number(row.amount || 0),
    method: row.method,
    status: row.status,
    utr: row.utr || '',
    ...(row.method === 'UPI' ? { upiId: row.payout_details?.upiId || '' } : {
      accountHolder: row.payout_details?.accountHolder || '',
      accountNumber: row.payout_details?.accountNumber || '',
      ifsc: row.payout_details?.ifsc || ''
    })
  }));
  return state;
}

async function saveAdminState(key, value) {
  if (key === 'integrations') throw httpError(400, 'Payment and shipping secrets must be set in Render environment variables');
  if (!STATE_KEYS.includes(key)) throw httpError(400, 'Unsupported state key');
  // A missing or wrongly-shaped `value` must never overwrite live data (an absent products value used to save an empty catalogue).
  const isPlainObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  if (key === 'products' ? !Array.isArray(value) : !isPlainObject(value) && !Array.isArray(value)) {
    throw httpError(400, key === 'products' ? 'products must be an array' : `${key} must be an object or array`);
  }
  if (key === 'coupons' && !isPlainObject(value)) throw httpError(400, 'coupons must be an object keyed by code');
  if (key === 'store') {
    const clean = { ...(value || {}) };
    const orders = Array.isArray(clean.orders) ? clean.orders : [];
    delete clean.orders;
    delete clean.withdrawRequests; // Derived from the protected withdrawal_requests table.
    await putStateValue('store', clean);
    await saveOrdersFromAdmin(orders);
    return;
  }
  if (key === 'products') {
    // Never let a stale admin tab overwrite stock that orders have decremented since it loaded.
    await putStateValue('products', mergeProductsKeepStock(value, await getStateValue('products')));
    return;
  }
  if (key === 'admin') {
    const clean = { ...(value || {}) };
    delete clean.pin;
    delete clean.password;
    await putStateValue('admin', clean);
    return;
  }
  await putStateValue(key, value);
}

module.exports = { STATE_KEYS, getStateValue, putStateValue, getOrdersForAdmin, saveOrdersFromAdmin, getAdminState, saveAdminState };
