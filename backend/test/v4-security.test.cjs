// Tests for the V4 security/checkout changes. The database and web framework are replaced by small
// in-memory stand-ins so the tests run without network access or installed server packages.
const test = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');
const path = require('node:path');

const db = { tables: {}, rpc: [], upserts: [] };
function reset(tables) { db.tables = tables; db.rpc = []; db.upserts = []; }
function builder(table) {
  const q = { _f: [], _op: 'select' };
  const rows = () => (db.tables[table] || []).filter(r => q._f.every(([k, v]) => r[k] === v));
  const result = () => ({ data: q._op === 'select' ? rows() : null, error: null });
  Object.assign(q, {
    select() { return q; }, eq(k, v) { q._f.push([k, v]); return q; }, is() { return q; }, in(k, vals) { q._in = [k, vals]; return q; },
    order() { return q; }, limit() { return q; },
    maybeSingle() { return Promise.resolve({ data: rows()[0] || null, error: null }); },
    single() { return Promise.resolve({ data: rows()[0] || null, error: null }); },
    update(v) { q._op = 'update'; q._upd = v; return q; },
    upsert(r) { db.upserts.push({ table, rows: r }); return Promise.resolve({ error: null }); },
    then(res, rej) {
      if (q._op === 'update') { rows().forEach(r => Object.assign(r, q._upd)); return Promise.resolve({ data: null, error: null }).then(res, rej); }
      let data = rows();
      if (q._in) data = (db.tables[table] || []).filter(r => q._in[1].includes(r[q._in[0]]));
      return Promise.resolve({ data, error: null }).then(res, rej);
    }
  });
  return q;
}
const fakeSupabase = { from: builder, rpc(name, args) { db.rpc.push({ name, args }); return Promise.resolve({ error: null }); } };
const fakeEnv = { googleClientId: 'client-123.apps.googleusercontent.com', jwtSecret: 's', jwtExpiresIn: '7d', storeLocationLatitude: 12.9141, storeLocationLongitude: 74.8560, localDeliveryRadiusKm: 15, localPincodes: '575001-575030' };

const realLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (/config[\\/]supabase$/.test(request)) return { supabase: fakeSupabase, env: fakeEnv };
  if (request === 'express') return { Router: () => ({ post() {}, get() {}, use() {}, put() {}, delete() {} }) };
  if (request === 'bcryptjs' || request === 'jsonwebtoken') return {};
  if (request === 'zod') { const chain = new Proxy(function () {}, { get: () => chain, apply: () => chain }); return { z: chain }; }
  if (/services[\\/]cashfree\.service$/.test(request)) return { createCashfreeOrder() {}, getCashfreeOrder() {} };
  if (/middleware[\\/]auth$/.test(request)) return { requireAuth() {}, optionalAuth() {} };
  return realLoad.apply(this, arguments);
};
const { placeOrder } = require('../src/services/order.service');
const { saveOrdersFromAdmin } = require('../src/services/state.service');
const authRoutes = require('../src/routes/auth.routes');
const paymentRoutes = require('../src/routes/payments.routes');
const { checkoutFingerprint } = require('../src/utils/checkout');

const PRODUCTS = [{ id: 'p1', name: 'A2 Ghee', size: '500 ml', price: 749, stock: 5 }, { id: 'p2', name: 'A2 Ghee', size: '1 L', price: 1399, stock: 1 }];
const baseState = () => ({
  store_state: [{ key: 'products', value: PRODUCTS }, { key: 'coupons', value: { WELCOME50: { type: 'flat', value: 50, min: 0 } } }],
  customers: [{ id: 'c1', wallet_balance: 300, is_plus: false, email: 'a@example.com', referred_by: null }],
  withdrawal_requests: [], payment_sessions: [], orders: []
});
const address = { name: 'Asha Rao', phone: '9876543210', address: '12 MG Road', city: 'Mangaluru', pincode: '575001', lat: 12.9200, lng: 74.8600 };   // ~1 km from the store
const farAddress = { name: 'Ravi', phone: '9876543211', address: '5 MG Road', city: 'Bengaluru', pincode: '560001', lat: 12.9716, lng: 77.5946 };

test('placeOrder only keeps whitelisted fields and ignores client status/paid/tracking', async () => {
  reset(baseState());
  const order = await placeOrder({ body: { id: 'DHN1234567890', items: [{ id: 'p1', qty: 1 }], address, total: 798, payment: 'COD',
    status: 'Delivered', paid: true, tracking: { awbNumber: 'X' }, customerId: 'victim', shippingStatus: 'Delivered', evil: 1, price: 1 }, auth: null });
  assert.equal(order.status, 'Confirmed');
  assert.equal(order.paid, false);
  assert.equal(order.customerId, null);
  for (const k of ['tracking', 'shippingStatus', 'evil', 'price']) assert.equal(k in order, false, k);
  assert.equal(order.total, 798);            // 749 + 49 shipping
  assert.equal(db.rpc[0].name, 'create_dhenora_order');
});

test('placeOrder rejects a tampered total, out-of-stock quantities and bad address', async () => {
  reset(baseState());
  await assert.rejects(placeOrder({ body: { id: 'DHN1234567891', items: [{ id: 'p1', qty: 1 }], address, total: 1, payment: 'COD' }, auth: null }), e => e.status === 409);
  await assert.rejects(placeOrder({ body: { id: 'DHN1234567892', items: [{ id: 'p2', qty: 3 }], address, total: 4246, payment: 'COD' }, auth: null }), e => e.status === 409);
  await assert.rejects(placeOrder({ body: { id: 'DHN1234567893', items: [{ id: 'p1', qty: 1 }], address: { ...address, phone: '5123456789' }, total: 798, payment: 'COD' }, auth: null }), e => e.status === 400);
});

test('prepaid orders need a PAID payment session', async () => {
  reset(baseState());
  await assert.rejects(placeOrder({ body: { id: 'DHN1234567894', items: [{ id: 'p1', qty: 1 }], address, total: 798, payment: 'UPI' }, auth: null }), e => e.status === 402);
});

test('wallet cannot be used without signing in', async () => {
  reset(baseState());
  await assert.rejects(placeOrder({ body: { id: 'DHN1234567895', items: [{ id: 'p1', qty: 1 }], address, total: 500, payment: 'COD', walletUsed: 298 }, auth: null }), e => e.status === 401);
});

test('admin order save cannot revert payment or overwrite server-owned fields', async () => {
  reset({ orders: [{ order_id: 'DHN1', customer_id: 'c1', paid: true, total: 798, payment_method: 'UPI', referred_by: null, referral_reward_amount: 0,
    shipping_data: {}, order_data: { id: 'DHN1', paid: true, paymentStatus: 'PAID', total: 798, items: [{ id: 'p1', qty: 1 }], payment: 'UPI', customerId: 'c1', status: 'Confirmed' } }] });
  await saveOrdersFromAdmin([{ id: 'DHN1', paid: false, paymentStatus: 'PENDING', total: 1, items: [], payment: 'COD', customerId: 'someone-else', status: 'Shipped', address }]);
  const row = db.upserts[0].rows[0];
  assert.equal(row.paid, true);
  assert.equal(row.total, 798);
  assert.equal(row.payment_method, 'UPI');
  assert.equal(row.customer_id, 'c1');
  assert.equal(row.status, 'Shipped');                       // admin-owned change is kept
  assert.equal(row.order_data.paymentStatus, 'PAID');
  assert.deepEqual(row.order_data.items, [{ id: 'p1', qty: 1 }]);
});

function mockGoogle(payload, ok = true) {
  global.fetch = async () => ({ ok, json: async () => payload });
}
const goodToken = 'x'.repeat(40);
const goodPayload = () => ({ iss: 'https://accounts.google.com', aud: fakeEnv.googleClientId, email: 'Victim@Example.com', email_verified: 'true', name: 'Vic', exp: String(Math.floor(Date.now() / 1000) + 600) });

test('Google sign-in: accepts only a valid token and reads email from the token', async () => {
  reset({ store_state: [] });
  mockGoogle(goodPayload());
  assert.deepEqual(await authRoutes.verifyGoogleIdToken(goodToken), { email: 'victim@example.com', name: 'Vic' });
});
test('Google sign-in: rejects wrong audience, unverified email, expired token, bad issuer and Google errors', async () => {
  reset({ store_state: [] });
  for (const mut of [{ aud: 'other-app' }, { email_verified: 'false' }, { exp: '1' }, { iss: 'https://evil.example' }]) {
    mockGoogle({ ...goodPayload(), ...mut });
    await assert.rejects(authRoutes.verifyGoogleIdToken(goodToken), e => e.status === 401, JSON.stringify(mut));
  }
  mockGoogle({}, false);
  await assert.rejects(authRoutes.verifyGoogleIdToken(goodToken), e => e.status === 401);
  await assert.rejects(authRoutes.verifyGoogleIdToken(undefined), e => e.status === 400);
});
test('Google sign-in is refused when no client id is configured', async () => {
  reset({ store_state: [] });
  const saved = fakeEnv.googleClientId; fakeEnv.googleClientId = '';
  mockGoogle(goodPayload());
  await assert.rejects(authRoutes.verifyGoogleIdToken(goodToken), e => e.status === 503);
  fakeEnv.googleClientId = saved;
});

test('a PAID payment session creates its order on the server (browser never returns)', async () => {
  const st = baseState();
  const fp = checkoutFingerprint({ phone: '9876543210', items: [{ id: 'p1', qty: 1, price: 749 }], couponCode: '', walletUsed: 0, total: 798 });
  st.payment_sessions = [{ order_id: 'DHN1234567896', status: 'PAID', amount: 798, customer_phone: '9876543210', customer_id: 'c1',
    checkout_fingerprint: fp, payment_session_id: 'sess_1',
    checkout_payload: { items: [{ id: 'p1', qty: 1 }], address, couponCode: '', walletUsed: 0, total: 798, payment: 'PREPAID', status: 'Delivered', paid: false } }];
  reset(st);
  const order = await paymentRoutes.ensureOrderForPaidSession('DHN1234567896');
  assert.equal(order.id, 'DHN1234567896');
  assert.equal(order.paid, true);
  assert.equal(order.status, 'Confirmed');
  assert.equal(order.customerId, 'c1');
  assert.equal(db.rpc.length, 1);
});

test('ensureOrderForPaidSession is idempotent and refuses unpaid sessions', async () => {
  const st = baseState();
  st.orders = [{ order_id: 'DHN1234567897', order_data: { id: 'DHN1234567897', total: 1 } }];
  st.payment_sessions = [{ order_id: 'DHN1234567898', status: 'PENDING', amount: 798 }];
  reset(st);
  assert.equal((await paymentRoutes.ensureOrderForPaidSession('DHN1234567897')).total, 1);
  assert.equal(db.rpc.length, 0);
  await assert.rejects(paymentRoutes.ensureOrderForPaidSession('DHN1234567898'), e => e.status === 402);
});

test('local order (within 15 km) is confirmed immediately and uses self delivery; server decides the mode', async () => {
  reset(baseState());
  const order = await placeOrder({ body: { id: 'DHN1234567801', items: [{ id: 'p1', qty: 1 }], address, total: 798, payment: 'COD', shippingMode: 'SHADOWFAX', distanceKm: 999 }, auth: null });
  assert.equal(order.status, 'Confirmed');
  assert.equal(order.shippingMode, 'SELF_DELIVERY');
  assert.equal(order.requiresCallConfirmation, false);
  assert.ok(order.distanceKm < 15);
});

test('order beyond 15 km is held for a confirmation call and is not sent to the courier', async () => {
  reset(baseState());
  const order = await placeOrder({ body: { id: 'DHN1234567802', items: [{ id: 'p1', qty: 1 }], address: farAddress, total: 798, payment: 'COD', shippingMode: 'SELF_DELIVERY', distanceKm: 1 }, auth: null });
  assert.equal(order.status, 'Awaiting Confirmation');
  assert.equal(order.shippingMode, 'SHADOWFAX');
  assert.equal(order.requiresCallConfirmation, true);
  assert.deepEqual(order.callConfirmation, { status: 'PENDING' });
  assert.ok(order.distanceKm > 100);
  assert.equal(db.tables.orders.length, 0);   // fake RPC does not insert; the hold is applied with an update
});

test('without coordinates: a Mangaluru pincode is local, any other pincode needs the confirmation call', async () => {
  reset(baseState());
  const { lat, lng, ...noCoords } = address;
  const local = await placeOrder({ body: { id: 'DHN1234567803', items: [{ id: 'p1', qty: 1 }], address: noCoords, total: 798, payment: 'COD' }, auth: null });
  assert.equal(local.status, 'Confirmed');
  const far = await placeOrder({ body: { id: 'DHN1234567806', items: [{ id: 'p1', qty: 1 }], address: { ...noCoords, pincode: '560001' }, total: 798, payment: 'COD' }, auth: null });
  assert.equal(far.status, 'Awaiting Confirmation');
  assert.equal(far.distanceKm, null);
});

test('far orders cannot be paid online or with wallet', async () => {
  reset(baseState());
  await assert.rejects(placeOrder({ body: { id: 'DHN1234567804', items: [{ id: 'p1', qty: 1 }], address: farAddress, total: 798, payment: 'UPI' }, auth: null }), e => e.status === 409);
  await assert.rejects(placeOrder({ body: { id: 'DHN1234567805', items: [{ id: 'p1', qty: 1 }], address: farAddress, total: 500, payment: 'COD', walletUsed: 298 }, auth: { role: 'customer', sub: 'c1' } }), e => e.status === 409);
});

test('admin generic save cannot move an order that is waiting for the confirmation call', async () => {
  reset({ orders: [{ order_id: 'DHN9', customer_id: null, paid: false, total: 798, payment_method: 'COD', referred_by: null, referral_reward_amount: 0, shipping_data: {},
    order_data: { id: 'DHN9', status: 'Awaiting Confirmation', requiresCallConfirmation: true, callConfirmation: { status: 'PENDING' }, total: 798, items: [], payment: 'COD' } }] });
  await saveOrdersFromAdmin([{ id: 'DHN9', status: 'Packed', callConfirmation: { status: 'CONFIRMED' }, requiresCallConfirmation: false, address }]);
  const row = db.upserts[0].rows[0];
  assert.equal(row.status, 'Awaiting Confirmation');
  assert.equal(row.order_data.callConfirmation.status, 'PENDING');
  assert.equal(row.order_data.requiresCallConfirmation, true);
});
