import test from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../src/index.js';

const env = { ORIGIN_API_URL: 'https://origin.test', EDGE_SHARED_SECRET: 's3cret', ALLOWED_ORIGINS: 'https://dhenora.in,https://www.dhenora.in' };
const memoryCache = () => { const m = new Map(); return { async match(r) { const v = m.get(r.url); return v ? v.clone() : undefined; }, async put(r, v) { m.set(r.url, v); } }; };
const okOrigin = (seen) => async (req) => { seen.push(req); return new Response(JSON.stringify({ ok: true }), { status: 200, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, s-maxage=60' } }); };

test('edge health answers without touching the origin', async () => {
  const res = await handle(new Request('https://api.dhenora.in/api/edge-health'), env, null, { fetch: () => { throw new Error('no origin call'); }, cache: memoryCache() });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).secretConfigured, true);
});

test('non-api paths are 404', async () => {
  const res = await handle(new Request('https://api.dhenora.in/'), env, null, { fetch: okOrigin([]), cache: memoryCache() });
  assert.equal(res.status, 404);
});

test('missing secret returns a clear 500', async () => {
  const res = await handle(new Request('https://api.dhenora.in/api/ping'), { ORIGIN_API_URL: 'https://origin.test' }, null, { fetch: okOrigin([]), cache: memoryCache() });
  assert.equal(res.status, 500);
});

test('adds shared secret + real client ip, and strips spoofed x-dhenora headers', async () => {
  const seen = [];
  await handle(new Request('https://api.dhenora.in/api/admin/login', { method: 'POST', body: '{}', headers: { 'CF-Connecting-IP': '1.2.3.4', 'x-dhenora-client-ip': '6.6.6.6', 'x-dhenora-edge-secret': 'guess' } }), env, null, { fetch: okOrigin(seen), cache: memoryCache() });
  assert.equal(seen[0].headers.get('x-dhenora-edge-secret'), 's3cret');
  assert.equal(seen[0].headers.get('x-dhenora-client-ip'), '1.2.3.4');
});

test('preflight from an allowed origin is answered at the edge', async () => {
  const res = await handle(new Request('https://api.dhenora.in/api/admin/login', { method: 'OPTIONS', headers: { Origin: 'https://dhenora.in', 'Access-Control-Request-Headers': 'content-type,authorization' } }), env, null, { fetch: () => { throw new Error('no origin call'); }, cache: memoryCache() });
  assert.equal(res.status, 204);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'https://dhenora.in');
  assert.match(res.headers.get('Access-Control-Allow-Headers'), /authorization/);
});

test('preflight from an unknown origin is refused', async () => {
  const res = await handle(new Request('https://api.dhenora.in/api/admin/login', { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } }), env, null, { fetch: okOrigin([]), cache: memoryCache() });
  assert.equal(res.status, 403);
});

test('storefront is cached at the edge: second call is a HIT and skips the origin', async () => {
  const seen = []; const cache = memoryCache();
  const first = await handle(new Request('https://api.dhenora.in/api/public/storefront'), env, null, { fetch: okOrigin(seen), cache });
  assert.equal(first.headers.get('X-Dhenora-Edge'), 'MISS');
  const second = await handle(new Request('https://api.dhenora.in/api/public/storefront'), env, null, { fetch: okOrigin(seen), cache });
  assert.equal(second.headers.get('X-Dhenora-Edge'), 'HIT');
  assert.equal(seen.length, 1);
});

test('admin, auth and requests with a token are never cached', async () => {
  const seen = []; const cache = memoryCache();
  const a = await handle(new Request('https://api.dhenora.in/api/admin/state', { headers: { Authorization: 'Bearer x' } }), env, null, { fetch: okOrigin(seen), cache });
  assert.equal(a.headers.get('X-Dhenora-Edge'), 'BYPASS');
  assert.equal(a.headers.get('Cache-Control'), 'no-store');
  await handle(new Request('https://api.dhenora.in/api/admin/state', { headers: { Authorization: 'Bearer x' } }), env, null, { fetch: okOrigin(seen), cache });
  assert.equal(seen.length, 2);
  const s = await handle(new Request('https://api.dhenora.in/api/public/storefront', { headers: { Authorization: 'Bearer x' } }), env, null, { fetch: okOrigin(seen), cache });
  assert.equal(s.headers.get('X-Dhenora-Edge'), 'BYPASS');
});

test('origin down gives a friendly 502 with CORS so the browser can show it', async () => {
  const res = await handle(new Request('https://api.dhenora.in/api/ping', { headers: { Origin: 'https://dhenora.in' } }), env, null, { fetch: async () => { throw new Error('down'); }, cache: memoryCache() });
  assert.equal(res.status, 502);
  assert.equal(res.headers.get('Access-Control-Allow-Origin'), 'https://dhenora.in');
});
