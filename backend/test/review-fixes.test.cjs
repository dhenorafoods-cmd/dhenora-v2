const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { normalizeCouponMap, computeDiscount } = require('../src/utils/coupons');

test('coupon codes and types are normalised the same way checkout prices them', () => {
  const map = normalizeCouponMap({ ' welcome10 ': { type: 'PCT', value: 10, min: 500 }, bad: { type: 'flat', value: 0 } });
  assert.deepEqual(Object.keys(map), ['WELCOME10']);
  assert.equal(map.WELCOME10.type, 'pct');
  // 10% of 1000 must be 100, not a flat 10 (the old checkout read type 'PCT' as flat)
  assert.equal(computeDiscount(1000, map.WELCOME10), 100);
});

test('discount never exceeds the subtotal or goes negative', () => {
  assert.equal(computeDiscount(100, { type: 'flat', value: 500 }), 100);
  assert.equal(computeDiscount(100, { type: 'flat', value: -5 }), 0);
  assert.equal(computeDiscount(100, null), 0);
});

test('checkout and order placement no longer read raw coupon records', () => {
  for (const file of ['src/utils/checkout.js', 'src/services/order.service.js']) {
    const source = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
    assert.match(source, /normalizeCouponMap\(await getStateValue\('coupons'\)\)/, file);
    assert.doesNotMatch(source, /coupon\.type === 'pct'/, file);
  }
});

test('admin state saves reject a missing or wrongly shaped value', async () => {
  process.env.SUPABASE_URL = 'http://localhost'; process.env.SUPABASE_SERVICE_ROLE_KEY = 'x';
  process.env.JWT_SECRET = 'x'; process.env.ADMIN_EMAIL = 'a@b.co'; process.env.ADMIN_PASSWORD_HASH = 'x';
  const { saveAdminState } = require('../src/services/state.service');
  await assert.rejects(() => saveAdminState('products', undefined), /products must be an array/);
  await assert.rejects(() => saveAdminState('products', { a: 1 }), /products must be an array/);
  await assert.rejects(() => saveAdminState('coupons', []), /coupons must be an object/);
  await assert.rejects(() => saveAdminState('content', null), /must be an object or array/);
});

test('admin support list does not put customer text inside an inline JS string', () => {
  const source = fs.readFileSync(path.join(__dirname, '../../frontend/js/admin/support.js'), 'utf8');
  assert.doesNotMatch(source, /openSupportTicket\('\$\{esc\(/);
  assert.match(source, /data-subject=/);
});
