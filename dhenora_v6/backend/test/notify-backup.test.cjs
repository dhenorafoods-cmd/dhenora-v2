const test = require('node:test');
const assert = require('node:assert/strict');
const { notifyOrderPlaced } = require('../src/services/notify.service');
const { expiredBackups } = require('../src/utils/backup-retention');

const order = { id: 'DHN-1001', customerName: 'Asha <b>', customerEmail: 'asha@example.com', items: [{ name: 'Desi Cow Ghee', size: '500 ml', qty: 2 }], total: 1798, payment: 'COD', paid: false, status: 'Confirmed', address: { phone: '9876543210' } };
const env = { resendApiKey: 're_test', resendFromEmail: 'DHENORA <support@dhenora.in>', adminEmail: 'owner@example.com', frontendBaseUrl: 'https://dhenora.in' };

test('no Resend key -> does nothing', async () => {
  const r = await notifyOrderPlaced(order, { env: { ...env, resendApiKey: '' }, fetch: () => { throw new Error('should not call'); } });
  assert.equal(r.skipped, true);
});

test('sends customer + owner e-mail, escapes HTML, logs both', async () => {
  const sent = [], logged = [];
  const r = await notifyOrderPlaced(order, { env, fetch: async (_u, o) => { sent.push(JSON.parse(o.body)); return { ok: true, json: async () => ({ id: 'm1' }) }; }, record: async (row) => logged.push(row) });
  assert.equal(sent.length, 2);
  assert.deepEqual(sent.map((s) => s.to[0]), ['asha@example.com', 'owner@example.com']);
  assert.ok(sent[0].html.includes('Asha &lt;b&gt;'));
  assert.equal(logged.length, 2);
  assert.ok(logged.every((l) => l.status === 'sent' && l.channel === 'email'));
  assert.equal(r.results.length, 2);
});

test('provider failure is logged as failed and never throws', async () => {
  const logged = [];
  const r = await notifyOrderPlaced(order, { env, fetch: async () => ({ ok: false, status: 422, json: async () => ({ message: 'bad from' }) }), record: async (row) => logged.push(row) });
  assert.ok(logged.every((l) => l.status === 'failed' && /bad from/.test(l.error_message)));
  assert.ok(Array.isArray(r.results));
});

test('network error and logging error never throw', async () => {
  const r = await notifyOrderPlaced(order, { env, fetch: async () => { throw new Error('offline'); }, record: async () => { throw new Error('db down'); } });
  assert.ok(Array.isArray(r.results));
});

test('customer without e-mail still alerts the owner', async () => {
  const sent = [];
  await notifyOrderPlaced({ ...order, customerEmail: '' }, { env, fetch: async (_u, o) => { sent.push(JSON.parse(o.body)); return { ok: true, json: async () => ({}) }; }, record: async () => {} });
  assert.deepEqual(sent.map((s) => s.to[0]), ['owner@example.com']);
});

test('backup retention keeps 30 days and ignores other files', () => {
  const now = new Date('2026-12-11T00:00:00Z');
  const old = expiredBackups(['2026-12-10.json', '2026-11-11.json', '2026-11-10.json', '2026-01-01.json', 'notes.txt', '.emptyFolderPlaceholder'], now, 30);
  assert.deepEqual(old, ['2026-11-10.json', '2026-01-01.json']);
});
