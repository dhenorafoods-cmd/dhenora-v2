const test = require('node:test');
const assert = require('node:assert/strict');
const { calculateCheckout } = require('../src/utils/checkout');

function queryResult(result) {
  const q = {
    select() { return q; },
    eq() { return q; },
    maybeSingle() { return Promise.resolve(result); },
    then(resolve, reject) { return Promise.resolve(result).then(resolve, reject); }
  };
  return q;
}

function makeSupabase({ walletBalance = 500, pending = 0, isPlus = false } = {}) {
  return {
    from(table) {
      if (table === 'customers') return queryResult({ data: { id: 'customer-1', wallet_balance: walletBalance, is_plus: isPlus }, error: null });
      if (table === 'withdrawal_requests') return queryResult({ data: pending ? [{ amount: pending }] : [], error: null });
      throw new Error(`Unexpected table ${table}`);
    }
  };
}

const products = [
  { id: 'ghee-500', name: 'Desi Cow Ghee', size: '500 ml', price: 899, stock: 10 },
  { id: 'ghee-200', name: 'Desi Cow Ghee', size: '200 ml', price: 399, stock: 10 }
];
const getStateValue = async key => key === 'products' ? products : {};

function req(walletUsed, items = [{ id: 'ghee-500', qty: 1 }]) {
  return { auth: { role: 'customer', sub: 'customer-1' }, body: { items, walletUsed, address: { phone: '9876543210' } } };
}

test('wallet redemption is capped by balance after pending withdrawal reservations', async () => {
  const body = req(350).body;
  const result = await calculateCheckout({ supabase: makeSupabase({ walletBalance: 500, pending: 150 }), getStateValue, req: req(350), body });
  assert.equal(result.walletUsed, 350);
  assert.equal(result.total, 598); // 899 - 350 + 49 shipping
  await assert.rejects(() => calculateCheckout({ supabase: makeSupabase({ walletBalance: 500, pending: 150 }), getStateValue, req: req(400), body: req(400).body }), /Wallet balance changed/);
});

test('wallet redemption cannot exceed eligible discounted merchandise amount', async () => {
  const body = { items: [{ id: 'ghee-200', qty: 1 }], walletUsed: 399, address: { phone: '9876543210' } };
  const result = await calculateCheckout({ supabase: makeSupabase({ walletBalance: 500 }), getStateValue, req: { auth: { role: 'customer', sub: 'customer-1' } }, body });
  assert.equal(result.walletUsed, 399);
  assert.equal(result.total, 49); // shipping remains payable below free-shipping threshold
});

test('full wallet redemption produces zero due when shipping is free', async () => {
  const body = { items: [{ id: 'ghee-500', qty: 2 }], walletUsed: 1798, address: { phone: '9876543210' } };
  const result = await calculateCheckout({ supabase: makeSupabase({ walletBalance: 1798 }), getStateValue, req: { auth: { role: 'customer', sub: 'customer-1' } }, body });
  assert.equal(result.walletUsed, 1798);
  assert.equal(result.shipping, 0);
  assert.equal(result.total, 0);
});
