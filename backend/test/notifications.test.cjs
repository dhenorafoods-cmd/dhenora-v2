const test = require('node:test');
const assert = require('node:assert/strict');
Object.assign(process.env, { SUPABASE_URL: 'https://x.supabase.co', SUPABASE_SERVICE_ROLE_KEY: 'k', JWT_SECRET: 's'.repeat(32), ADMIN_EMAIL: 'a@b.c', ADMIN_PASSWORD_HASH: 'h' });
const svc = require('../src/services/notification.service');

test('payout details are masked in withdrawal history', () => {
  const upi = svc.mapWithdrawal({ id: '1', amount: '500', method: 'UPI', status: 'Transferred', utr: 'UTR123', payout_details: { upiId: 'ramesh@okaxis' }, created_at: 'a', updated_at: 'b' });
  assert.equal(upi.to, 'ra***@okaxis');
  assert.equal(upi.amount, 500);
  assert.equal(upi.utr, 'UTR123');
  const bank = svc.mapWithdrawal({ id: '2', amount: 300, method: 'BANK', status: 'Pending', payout_details: { accountHolder: 'A B', accountNumber: '123456789012', ifsc: 'HDFC0001234' }, created_at: 'a', updated_at: 'b' });
  assert.match(bank.to, /\*\*\*\*9012/);
  assert.doesNotMatch(bank.to, /123456789012/);
});
test('shape marks admin and broadcast rows correctly', () => {
  assert.equal(svc.shape({ id: 'x', audience: 'admin', customer_id: null, type: 't', title: 'T', created_at: 'd' }).personal, true);
  assert.equal(svc.shape({ id: 'x', audience: 'customer', customer_id: null, type: 'offer', title: 'T', created_at: 'd' }).personal, false);
});
test('push stays off without VAPID keys', async () => {
  assert.equal(svc.pushReady(), false);
  assert.deepEqual(await svc.dispatchPending(), { skipped: true });
});

test('auth middleware accepts the X-Session-Token fallback header (not stripped by the edge worker)', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '../src/middleware/auth.js'), 'utf8');
  assert.match(src, /x-session-token/);
  assert.doesNotMatch(src, /x-dhenora-token/);
});
test('migration 018 defines every table and trigger the API relies on', () => {
  const sql = require('node:fs').readFileSync(require('node:path').join(__dirname, '../database/migrations/018_notifications.sql'), 'utf8');
  for (const name of ['campaigns', 'notifications', 'push_subscriptions']) assert.match(sql, new RegExp('create table if not exists public\\.' + name));
  for (const trg of ['dh_orders_notify', 'dh_withdrawals_notify', 'dh_tickets_notify', 'dh_ticket_messages_notify', 'dh_wallet_notify', 'dh_customers_notify', 'dh_refunds_notify']) assert.match(sql, new RegExp(trg));
});
