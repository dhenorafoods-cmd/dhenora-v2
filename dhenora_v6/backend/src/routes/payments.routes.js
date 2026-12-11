const express = require('express');
const crypto = require('node:crypto');
const { supabase, env } = require('../config/supabase');
const { asyncRoute, httpError } = require('../utils/http');
const { optionalAuth } = require('../middleware/auth');
const { getStateValue } = require('../services/state.service');
const { calculateCheckout } = require('../utils/checkout');
const { createCashfreeOrder, getCashfreeOrder } = require('../services/cashfree.service');
const { placeOrder, cleanText, cleanEmail, cleanDeliveryAddress } = require('../services/order.service');
const { deliveryZone } = require('../utils/geo');

const router = express.Router();

function safeSignatureEqual(expected, actual) {
  if (!expected || !actual) return false;
  const a = Buffer.from(String(expected));
  const b = Buffer.from(String(actual));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function persistVerifiedCashfreePayment(orderId, payment, provider) {
  const providerAmount = Number(provider.order_amount);
  if (!Number.isFinite(providerAmount) || Math.abs(providerAmount - Number(payment.amount)) > 0.01) {
    throw httpError(409, 'Cashfree amount does not match the saved checkout amount');
  }
  if (String(provider.order_currency || 'INR').toUpperCase() !== 'INR') {
    throw httpError(409, 'Cashfree returned an unexpected currency');
  }
  const paid = String(provider.order_status || '').toUpperCase() === 'PAID';
  const status = paid ? 'PAID' : String(provider.order_status || 'PENDING').toUpperCase();
  const { error: sessionError } = await supabase.from('payment_sessions')
    .update({ status, provider_data: provider, updated_at: new Date().toISOString() })
    .eq('order_id', orderId);
  if (sessionError) throw httpError(500, 'Could not save Cashfree payment status');

  // A webhook may arrive after order creation (or before it). Update an existing order,
  // while preserving the payment_sessions row for the order-create flow if the order
  // has not yet been submitted by the customer browser.
  if (paid) {
    const { data: order, error: orderError } = await supabase.from('orders')
      .select('order_id,order_data').eq('order_id', orderId).maybeSingle();
    if (orderError) throw httpError(500, 'Could not load order after payment verification');
    if (order) {
      const orderData = { ...(order.order_data || {}), paid: true, paymentStatus: 'PAID', paymentProvider: 'Cashfree' };
      const { error: paidError } = await supabase.from('orders').update({
        paid: true, order_data: orderData, updated_at: new Date().toISOString()
      }).eq('order_id', orderId);
      if (paidError) throw httpError(500, 'Payment verified, but DHENORA could not update the order');
    }
  }
  return { paid, status };
}


/**
 * Guarantees that a PAID payment session has a matching order. The order is built
 * from the checkout saved when the payment session was created, so it does not
 * depend on the shopper's browser coming back after paying.
 */
async function ensureOrderForPaidSession(orderId) {
  const lookup = async () => {
    const { data, error } = await supabase.from('orders').select('order_data').eq('order_id', orderId).maybeSingle();
    if (error) throw httpError(500, 'Could not load order after payment');
    return data ? data.order_data : null;
  };
  const existing = await lookup();
  if (existing) return existing;
  const { data: session, error } = await supabase.from('payment_sessions').select('*').eq('order_id', orderId).maybeSingle();
  if (error || !session) throw httpError(404, 'Payment session not found');
  if (session.status !== 'PAID') throw httpError(402, 'Payment is not confirmed yet');
  const payload = session.checkout_payload;
  if (!payload || typeof payload !== 'object') {
    console.error('PAID payment without saved checkout payload:', orderId);
    throw httpError(500, 'Payment received, but the saved checkout could not be found. Contact DHENORA support with order ' + orderId);
  }
  try {
    const auth = session.customer_id ? { role: 'customer', sub: session.customer_id } : null;
    return await placeOrder({ body: { ...payload, id: orderId, payment: payload.payment || 'PREPAID' }, auth });
  } catch (err) {
    if (err.status === 409 && /already been submitted/.test(err.message || '')) {
      const again = await lookup();
      if (again) return again;
    }
    console.error('Could not create order for paid session', orderId, err.message);
    throw err.status ? err : httpError(500, 'Payment received, but the order could not be created. Contact DHENORA support with order ' + orderId);
  }
}

// Cashfree sends this server-to-server event even if the shopper closes the browser.
// Verify the signature over the exact raw request bytes before trusting the payload.
router.post('/webhook', asyncRoute(async (req, res) => {
  const secret = env.cashfreeWebhookSecret;
  if (!secret) throw httpError(503, 'Cashfree webhook signing secret is not configured on the backend');
  const signature = req.get('x-webhook-signature') || '';
  const timestamp = req.get('x-webhook-timestamp') || '';
  if (!timestamp || !signature || !Buffer.isBuffer(req.rawBody)) {
    throw httpError(400, 'Missing Cashfree webhook signature headers or raw request body');
  }
  const expected = crypto.createHmac('sha256', secret).update(timestamp).update(req.rawBody).digest('base64');
  if (!safeSignatureEqual(expected, signature)) throw httpError(401, 'Invalid Cashfree webhook signature');

  const body = req.body || {};
  const data = body.data || {};
  const orderId = String(data.order?.order_id || data.order_id || body.order_id || '').trim();
  if (!/^[A-Za-z0-9_-]{5,50}$/.test(orderId)) throw httpError(400, 'Cashfree webhook order ID is invalid');
  const { data: payment, error } = await supabase.from('payment_sessions')
    .select('order_id,amount,status').eq('order_id', orderId).maybeSingle();
  if (error) throw httpError(500, 'Could not locate the Cashfree payment session');
  if (!payment) return res.status(200).json({ ok: true, ignored: true });

  // Ask Cashfree for the authoritative order state; do not mark an order paid only
  // because a browser or an untrusted webhook field says payment succeeded.
  const provider = await getCashfreeOrder(orderId);
  const result = await persistVerifiedCashfreePayment(orderId, payment, provider);
  if (result.paid) await ensureOrderForPaidSession(orderId);
  res.status(200).json({ ok: true, orderId, status: result.status });
}));


router.post('/create-order', optionalAuth, asyncRoute(async (req, res) => {
  {
    const rawAddress = req.body?.address || {};
    const zone = deliveryZone(cleanDeliveryAddress(rawAddress, String(rawAddress.phone || '').replace(/\D/g, '').slice(-10)));
    if (zone.far) throw httpError(409, `Delivery beyond ${zone.radiusKm} km of Mangaluru is cash on delivery only and is confirmed by phone before dispatch.`);
  }
  const orderId = String(req.body?.orderId || '').trim();
  if (!/^[A-Za-z0-9_-]{5,50}$/.test(orderId)) throw httpError(400, 'Invalid payment order ID');
  const checkout = await calculateCheckout({ supabase, getStateValue, req, body: req.body || {} });
  const amountSent = Number(req.body?.amount);
  if (!Number.isFinite(amountSent) || amountSent <= 0) throw httpError(400, 'Invalid payment amount');
  if (Math.abs(amountSent - checkout.total) > 1) {
    throw httpError(409, 'Your cart total changed. Refresh the checkout before paying.', { expectedTotal: checkout.total });
  }
  if (checkout.total <= 0) throw httpError(400, 'No online payment is due. Select wallet/COD or contact support.');
  const customer = req.body || {};
  const provider = await createCashfreeOrder({
    orderId,
    amount: checkout.total,
    customer: {
      name: customer.customerName || req.body?.address?.name || 'Dhenora Customer',
      phone: checkout.phone,
      email: customer.customerEmail || ''
    }
  });
  if (!provider.payment_session_id) throw httpError(502, 'Cashfree did not return a payment session');
  const { error } = await supabase.from('payment_sessions').insert({
    order_id: orderId,
    provider: 'cashfree',
    payment_session_id: provider.payment_session_id,
    status: 'PENDING',
    amount: checkout.total,
    currency: 'INR',
    customer_phone: checkout.phone,
    checkout_fingerprint: checkout.fingerprint,
    customer_id: req.auth?.role === 'customer' ? req.auth.sub : null,
    checkout_payload: {
      items: (Array.isArray(req.body.items) ? req.body.items : []).map(i => ({ id: String(i.id), qty: Number(i.qty) })),
      address: req.body.address || {},
      couponCode: String(req.body.couponCode || '').trim().toUpperCase(),
      walletUsed: Number(req.body.walletUsed || 0),
      total: checkout.total,
      payment: 'PREPAID',
      customerName: cleanText(req.body.customerName || req.body.address?.name, 100),
      customerEmail: cleanEmail(req.body.customerEmail),
      shippingMode: req.body.shippingMode || '',
      distanceKm: req.body.distanceKm ?? null
    },
    provider_data: provider,
    updated_at: new Date().toISOString()
  });
  if (error) {
    if (error.code === '23505') throw httpError(409, 'This checkout payment has already been created. Start checkout again.');
    throw httpError(500, 'Could not save payment session');
  }
  res.set('Cache-Control', 'no-store');
  res.json({ paymentSessionId: provider.payment_session_id, orderId, amount: checkout.total, mode: env.cashfreeEnv === 'production' ? 'production' : 'sandbox' });
}));

router.post('/verify', optionalAuth, asyncRoute(async (req, res) => {
  const orderId = String(req.body?.orderId || '').trim();
  if (!/^[A-Za-z0-9_-]{5,50}$/.test(orderId)) throw httpError(400, 'Valid order ID is required');
  const { data: payment, error } = await supabase.from('payment_sessions').select('*').eq('order_id', orderId).maybeSingle();
  if (error || !payment) throw httpError(404, 'Payment session not found');
  res.set('Cache-Control', 'no-store');
  if (payment.status !== 'PAID') {
    const provider = await getCashfreeOrder(orderId);
    const result = await persistVerifiedCashfreePayment(orderId, payment, provider);
    if (!result.paid) throw httpError(402, `Payment status is ${result.status}. Order has not been marked paid.`);
  }
  const order = await ensureOrderForPaidSession(orderId);
  // Members' orders are only returned to the signed-in owner; the order ID is also unguessable.
  if (payment.customer_id && req.auth?.sub !== payment.customer_id) {
    return res.json({ verified: true, status: 'PAID', orderId, amount: Number(payment.amount) });
  }
  res.json({ verified: true, status: 'PAID', orderId, amount: Number(payment.amount), order });
}));

module.exports = router;
module.exports.ensureOrderForPaidSession = ensureOrderForPaidSession;
