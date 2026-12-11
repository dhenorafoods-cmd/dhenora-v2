// Tests for the review fixes: spoof-proof client IP, webhook-secret log redaction, storefront cache.
const test = require('node:test');
const assert = require('node:assert/strict');
const { resolveClientIp } = require('../src/utils/client-ip');
const { redactPath } = require('../src/utils/log-path');
const cache = require('../src/utils/storefront-cache');

const req = (headers, ip = '10.0.0.9') => ({ headers, ip });

test('client IP: spoofed X-Forwarded-For / X-Vercel-Forwarded-For are ignored by default', () => {
  const r = req({ 'x-forwarded-for': '1.1.1.1', 'x-vercel-forwarded-for': '2.2.2.2' });
  assert.equal(resolveClientIp(r, {}), '10.0.0.9');
  // attacker rotating the header gets the same bucket every time
  const r2 = req({ 'x-forwarded-for': '9.9.9.9' });
  assert.equal(resolveClientIp(r2, {}), resolveClientIp(r, {}));
});

test('client IP: Worker-forwarded address is trusted only with the correct shared secret', () => {
  const opts = { edgeSecret: 'edge-secret-value' };
  assert.equal(resolveClientIp(req({ 'x-dhenora-client-ip': '198.51.100.7', 'x-dhenora-edge-secret': 'edge-secret-value' }), opts), '198.51.100.7');
  assert.equal(resolveClientIp(req({ 'x-dhenora-client-ip': '198.51.100.7', 'x-dhenora-edge-secret': 'wrong-secret-val' }), opts), '10.0.0.9');
  assert.equal(resolveClientIp(req({ 'x-dhenora-client-ip': '198.51.100.7' }), opts), '10.0.0.9');
  // with no secret configured, the header is never trusted
  assert.equal(resolveClientIp(req({ 'x-dhenora-client-ip': '198.51.100.7', 'x-dhenora-edge-secret': '' }), {}), '10.0.0.9');
});

test('client IP: legacy Vercel header works only when explicitly enabled', () => {
  const r = req({ 'x-vercel-forwarded-for': '203.0.113.5, 76.76.21.21' });
  assert.equal(resolveClientIp(r, { trustVercelHeader: true }), '203.0.113.5');
  assert.equal(resolveClientIp(r, { trustVercelHeader: false }), '10.0.0.9');
});

test('log redaction hides the Shadowfax webhook secret but keeps other paths', () => {
  assert.equal(redactPath('/api/shipping/webhook/abcDEF123secret'), '/api/shipping/webhook/[redacted]');
  assert.equal(redactPath('/api/payments/webhook'), '/api/payments/webhook');
  assert.equal(redactPath('/api/orders/create'), '/api/orders/create');
});

test('storefront cache: one build serves many requests, concurrent misses share a build', async () => {
  cache.invalidate();
  process.env.STOREFRONT_CACHE_TTL_MS = '30000';
  let builds = 0;
  const build = async () => { builds++; await new Promise(r => setTimeout(r, 5)); return { n: builds }; };
  const [a, b, c] = await Promise.all([cache.getOrBuild(build), cache.getOrBuild(build), cache.getOrBuild(build)]);
  assert.equal(builds, 1);
  assert.deepEqual([a.n, b.n, c.n], [1, 1, 1]);
  assert.equal((await cache.getOrBuild(build)).n, 1);
  cache.invalidate();
  assert.equal((await cache.getOrBuild(build)).n, 2, 'invalidate (admin save) forces a fresh read');
});

test('storefront cache: failures are not cached and TTL=0 disables caching', async () => {
  cache.invalidate();
  process.env.STOREFRONT_CACHE_TTL_MS = '30000';
  let calls = 0;
  await assert.rejects(cache.getOrBuild(async () => { calls++; throw new Error('db down'); }));
  assert.deepEqual(await cache.getOrBuild(async () => { calls++; return { ok: true }; }), { ok: true });
  assert.equal(calls, 2);
  process.env.STOREFRONT_CACHE_TTL_MS = '0';
  let n = 0;
  await cache.getOrBuild(async () => ++n); await cache.getOrBuild(async () => ++n);
  assert.equal(n, 2);
  delete process.env.STOREFRONT_CACHE_TTL_MS;
  cache.invalidate();
});

const { mergeProductsKeepStock } = require('../src/utils/products-merge');
test('admin save keeps live stock for untouched products, applies edited stock, defaults new products to 0', () => {
  const live = [{ id: 'a', price: 500, stock: 7 }, { id: 'b', price: 900, stock: 3 }];
  const fromAdmin = [
    { id: 'a', price: 550 },                          // price edit only; stock omitted -> keep 7 (not the stale 10)
    { id: 'b', price: 900, stock: 25, _stockEdited: true }, // deliberate restock
    { id: 'c', price: 100 }                           // brand-new product, no stock sent
  ];
  const out = mergeProductsKeepStock(fromAdmin, live);
  assert.deepEqual(out.map((p) => [p.id, p.price, p.stock]), [['a', 550, 7], ['b', 900, 25], ['c', 100, 0]]);
  assert.ok(out.every((p) => !('_stockEdited' in p)));
  assert.deepEqual(mergeProductsKeepStock(undefined, live), []);
});
