const { supabase } = require('../config/supabase');
const { httpError } = require('../utils/http');
const { getStateValue } = require('./state.service');
const { checkoutFingerprint } = require('../utils/checkout');
const { calculateReferralReward } = require('../utils/referral');
const { deliveryZone } = require('../utils/geo');
const { normalizeCouponMap, computeDiscount } = require('../utils/coupons');

function cleanText(value, max) {
  return String(value == null ? '' : value).replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}
function cleanEmail(value) {
  const v = cleanText(value, 200).toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) ? v : '';
}
function cleanDeliveryAddress(address, phone) {
  const out = {
    name: cleanText(address.name, 100),
    phone,
    address: cleanText(address.address, 300),
    city: cleanText(address.city, 80),
    pincode: String(address.pincode || '').replace(/\D/g, '').slice(0, 6)
  };
  const lat = Number(address.lat), lng = Number(address.lng);
  if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && address.lat !== null && address.lat !== '') {
    out.lat = lat; out.lng = lng;
  }
  return out;
}

/**
 * Validates a checkout against the live catalogue/wallet/payment records and
 * creates the order atomically. Used by POST /orders/create and, for online
 * payments, by the payment verification/webhook path so a paid checkout can
 * never be left without an order.
 * Returns the stored order object.
 */
async function placeOrder({ body, auth }) {
  body = body || {};
  const orderId = String(body.id || '').trim();
  const address = body.address || {};
  const phone = String(address.phone || '').replace(/\D/g, '').slice(-10);
  const itemsIn = Array.isArray(body.items) ? body.items : [];
  if (!/^[A-Za-z0-9_-]{5,50}$/.test(orderId)) throw httpError(400, 'Invalid order ID');
  if (String(address.name || '').trim().length < 2 || !/^[6-9]\d{9}$/.test(phone)) throw httpError(400, 'Invalid delivery name or mobile number');
  if (String(address.address || '').trim().length < 5 || String(address.city || '').trim().length < 2) throw httpError(400, 'Complete delivery address is required');
  if (!itemsIn.length || itemsIn.length > 30) throw httpError(400, 'Order must contain at least one item');
  const cleanAddress = cleanDeliveryAddress(address, phone);
  const zone = deliveryZone(cleanAddress);

  const products = await getStateValue('products');
  if (!Array.isArray(products) || products.length === 0) throw httpError(503, 'Product catalogue has not been configured in the database');
  const productsById = new Map(products.map(p => [String(p.id), p]));
  let subtotal = 0;
  const cleanItems = [];
  for (const item of itemsIn) {
    const product = productsById.get(String(item.id));
    const qty = Number(item.qty);
    if (!product || !Number.isInteger(qty) || qty < 1 || qty > 50) throw httpError(400, 'Invalid product or quantity in cart');
    if (Number(product.stock ?? 0) < qty) throw httpError(409, `${product.name} is out of stock or has insufficient stock`);
    const price = Number(product.price);
    if (!Number.isFinite(price) || price <= 0) throw httpError(400, 'Product price is invalid');
    subtotal += price * qty;
    const packedWeightKg = Number(product.packedWeightKg ?? product.weightKg ?? 0);
    cleanItems.push({ id: String(product.id), name: product.name, size: product.size, price, qty, ...(Number.isFinite(packedWeightKg) && packedWeightKg > 0 && packedWeightKg <= 100 ? { packedWeightKg } : {}) });
  }
  const coupons = normalizeCouponMap(await getStateValue('coupons'));
  const couponCode = String(body.couponCode || '').trim().toUpperCase();
  let discount = 0;
  if (couponCode) {
    const coupon = coupons[couponCode];
    if (!coupon || subtotal < Number(coupon.min || 0)) throw httpError(400, 'Coupon is invalid or minimum order value is not met');
    discount = computeDiscount(subtotal, coupon);
  }
  let customer = null;
  if (auth?.role === 'customer') {
    const lookup = await supabase.from('customers').select('*').eq('id', auth.sub).maybeSingle();
    if (lookup.error || !lookup.data) throw httpError(401, 'Customer session is no longer valid');
    const pendingLookup = await supabase.from('withdrawal_requests').select('amount').eq('customer_id', auth.sub).eq('status', 'Pending');
    if (pendingLookup.error) throw httpError(500, 'Could not verify available wallet balance');
    lookup.data.pending_withdrawals = (pendingLookup.data || []).reduce((sum, row) => sum + Number(row.amount || 0), 0);
    customer = lookup.data;
  }
  const shipping = subtotal - discount >= 999 || Boolean(customer?.is_plus) ? 0 : 49;
  const requestedWallet = Number(body.walletUsed || 0);
  if (!Number.isFinite(requestedWallet) || requestedWallet < 0) throw httpError(400, 'Invalid wallet amount');
  if (requestedWallet > 0 && !customer) throw httpError(401, 'Sign in to use wallet balance');
  const availableWallet = Math.max(0, Number(customer?.wallet_balance || 0) - Number(customer?.pending_withdrawals || 0));
  const walletUsed = Math.min(requestedWallet, availableWallet, Math.max(0, subtotal - discount));
  if (requestedWallet - walletUsed > 0.5) throw httpError(409, 'Wallet balance changed. Refresh your account and try again.');
  const total = Math.max(0, subtotal - discount - walletUsed + shipping);
  if (Math.abs(total - Number(body.total || 0)) > 1) throw httpError(409, 'Order total changed. Refresh the cart and try again.', { expectedTotal: total });

  const paymentMethod = String(body.payment || 'COD').toUpperCase();
  let paid = false;
  let paymentRef = null;
  if (zone.far && (paymentMethod !== 'COD' || walletUsed > 0)) {
    throw httpError(409, `Delivery beyond ${zone.radiusKm} km of Mangaluru is cash on delivery only and is confirmed by phone before dispatch.`);
  }
  if (paymentMethod === 'WALLET') {
    if (!customer || total !== 0 || walletUsed <= 0 || Math.abs(requestedWallet - walletUsed) > 0.5) {
      throw httpError(400, 'Wallet-only checkout must be fully covered by an available signed-in wallet balance');
    }
    paid = true;
  } else if (paymentMethod === 'FREE') {
    if (total !== 0 || walletUsed > 0) throw httpError(400, 'Free checkout is not valid for this order total');
    paid = true;
  } else if (paymentMethod !== 'COD') {
    const paymentLookup = await supabase.from('payment_sessions').select('*').eq('order_id', orderId).maybeSingle();
    if (paymentLookup.error || !paymentLookup.data || paymentLookup.data.status !== 'PAID') {
      throw httpError(402, 'Payment has not been verified. Do not mark this order as paid.');
    }
    if (Math.abs(Number(paymentLookup.data.amount) - total) > 1) throw httpError(409, 'Verified payment amount does not match this order');
    if (paymentLookup.data.customer_phone && paymentLookup.data.customer_phone !== phone) throw httpError(409, 'Payment phone number does not match the delivery phone');
    const fingerprint = checkoutFingerprint({ phone, items: cleanItems, couponCode, walletUsed, total });
    if (!paymentLookup.data.checkout_fingerprint || paymentLookup.data.checkout_fingerprint !== fingerprint) {
      throw httpError(409, 'Cart, coupon, wallet or delivery details changed after payment. Contact support before retrying.');
    }
    paid = true;
    paymentRef = paymentLookup.data.payment_session_id || null;
  }

  const referredBy = customer?.referred_by || null;
  const initialStatus = zone.far ? 'Awaiting Confirmation' : 'Confirmed';
  const order = {
    id: orderId,
    items: cleanItems,
    address: cleanAddress,
    customerId: customer?.id || null,
    customerName: cleanText(body.customerName || address.name, 100),
    customerEmail: cleanEmail(body.customerEmail || customer?.email),
    couponCode,
    subtotal,
    discount,
    walletUsed,
    shipping,
    total,
    payment: paymentMethod,
    paid,
    paymentRef,
    // decided by the server from the address, never from the browser
    shippingMode: zone.local ? 'SELF_DELIVERY' : 'SHADOWFAX',
    distanceKm: zone.distanceKm,
    requiresCallConfirmation: zone.far,
    callConfirmation: zone.far ? { status: 'PENDING' } : null,
    referredBy,
    referrerRewardPct: referredBy ? 5 : 0,
    referrerRewardAmount: calculateReferralReward(total, referredBy),
    status: initialStatus,
    date: new Date().toISOString(),
    statusHistory: [{ status: initialStatus, date: new Date().toISOString() }]
  };

  const transaction = await supabase.rpc('create_dhenora_order', {
    p_order_id: orderId,
    p_customer_id: customer?.id || null,
    p_customer_phone: phone,
    p_payment_method: paymentMethod,
    p_paid: paid,
    p_total: total,
    p_referred_by: referredBy,
    p_referral_reward_amount: order.referrerRewardAmount,
    p_order_data: order,
    p_wallet_used: walletUsed
  });
  if (transaction.error) {
    if (transaction.error.code === '23505') throw httpError(409, 'This order has already been submitted');
    if ((transaction.error.message || '').includes('insufficient stock')) throw httpError(409, 'One or more products are no longer available in the requested quantity');
    if ((transaction.error.message || '').includes('wallet')) throw httpError(409, 'Wallet balance changed. Refresh your account and try again.');
    throw httpError(500, 'Could not save your order. Please contact support before retrying.');
  }

  if (zone.far) {
    // the order row is created as 'Confirmed' by the database function; hold it for the confirmation call
    const hold = await supabase.from('orders').update({ status: 'Awaiting Confirmation' }).eq('order_id', orderId);
    if (hold.error) console.error('Could not mark order as awaiting confirmation:', orderId, hold.error.message);
  }
  // Fire-and-forget e-mail alerts (customer + owner). Never blocks or fails the order.
  require('./notify.service').notifyOrderPlaced(order).catch(() => {});
  return order;
}

module.exports = { placeOrder, cleanText, cleanEmail, cleanDeliveryAddress };
