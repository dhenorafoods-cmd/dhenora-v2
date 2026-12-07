const crypto = require('crypto');
const { httpError } = require('./http');

function normalizePhone(value) {
  return String(value || '').replace(/\D/g, '').slice(-10);
}

function checkoutFingerprint({ phone, items, couponCode, walletUsed, total }) {
  const canonical = {
    phone: normalizePhone(phone),
    items: (items || []).map(item => ({ id: String(item.id), qty: Number(item.qty), price: Number(item.price) })).sort((a, b) => a.id.localeCompare(b.id)),
    couponCode: String(couponCode || '').trim().toUpperCase(),
    walletUsed: Number(Number(walletUsed || 0).toFixed(2)),
    total: Number(Number(total || 0).toFixed(2))
  };
  return crypto.createHash('sha256').update(JSON.stringify(canonical)).digest('hex');
}

async function calculateCheckout({ supabase, getStateValue, req, body }) {
  const phone = normalizePhone(body.address?.phone || body.customerPhone);
  if (!/^[6-9]\d{9}$/.test(phone)) throw httpError(400, 'Enter a valid 10-digit delivery mobile number');
  const incoming = Array.isArray(body.items) ? body.items : [];
  if (!incoming.length || incoming.length > 30) throw httpError(400, 'Cart must contain at least one item');
  const products = await getStateValue('products');
  if (!Array.isArray(products) || !products.length) throw httpError(503, 'Product catalogue has not been configured in the database');
  const byId = new Map(products.map(product => [String(product.id), product]));
  let subtotal = 0;
  const items = [];
  for (const line of incoming) {
    const product = byId.get(String(line.id));
    const qty = Number(line.qty);
    if (!product || !Number.isInteger(qty) || qty < 1 || qty > 50) throw httpError(400, 'Invalid product or quantity in cart');
    const price = Number(product.price);
    if (!Number.isFinite(price) || price <= 0 || Number(product.stock ?? 0) < qty) throw httpError(409, 'A product is out of stock or has an invalid price');
    subtotal += price * qty;
    items.push({ id: String(product.id), price, qty });
  }
  const coupons = await getStateValue('coupons') || {};
  const couponCode = String(body.couponCode || '').trim().toUpperCase();
  let discount = 0;
  if (couponCode) {
    const coupon = coupons[couponCode];
    if (!coupon || subtotal < Number(coupon.min || 0)) throw httpError(400, 'Coupon is invalid or minimum order value is not met');
    discount = coupon.type === 'pct' ? Math.round(subtotal * Number(coupon.value || 0) / 100) : Number(coupon.value || 0);
    discount = Math.min(subtotal, Math.max(0, discount));
  }
  let customer = null;
  if (req.auth?.role === 'customer') {
    const { data, error } = await supabase.from('customers').select('id,wallet_balance,is_plus').eq('id', req.auth.sub).maybeSingle();
    if (error || !data) throw httpError(401, 'Customer session is no longer valid');
    const { data: pendingRows, error: pendingError } = await supabase.from('withdrawal_requests').select('amount').eq('customer_id', req.auth.sub).eq('status', 'Pending');
    if (pendingError) throw httpError(500, 'Could not verify available wallet balance');
    data.pendingWithdrawals = (pendingRows || []).reduce((sum, row) => sum + Number(row.amount || 0), 0);
    customer = data;
  }
  const shipping = subtotal - discount >= 999 || Boolean(customer?.is_plus) ? 0 : 49;
  const requestedWallet = Number(body.walletUsed || 0);
  if (!Number.isFinite(requestedWallet) || requestedWallet < 0) throw httpError(400, 'Invalid wallet amount');
  if (requestedWallet > 0 && !customer) throw httpError(401, 'Sign in to use wallet balance');
  const availableWallet = Math.max(0, Number(customer?.wallet_balance || 0) - Number(customer?.pendingWithdrawals || 0));
  const walletUsed = Math.min(requestedWallet, availableWallet, Math.max(0, subtotal - discount));
  if (requestedWallet - walletUsed > 0.5) throw httpError(409, 'Wallet balance changed. Refresh your account and try again.');
  const total = Math.max(0, subtotal - discount - walletUsed + shipping);
  return { phone, items, subtotal, discount, shipping, walletUsed, total, couponCode, customerId: customer?.id || null, fingerprint: checkoutFingerprint({ phone, items, couponCode, walletUsed, total }) };
}

module.exports = { checkoutFingerprint, calculateCheckout, normalizePhone };
