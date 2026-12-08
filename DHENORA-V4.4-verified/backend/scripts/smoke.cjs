// Post-deploy smoke test:  API_URL=https://YOUR-VERCEL-SITE node scripts/smoke.cjs
// (use your Vercel URL to also test the /api proxy, or the Render URL to test the API directly)
const base = (process.env.API_URL || process.argv[2] || '').replace(/\/$/, '');
if (!base) { console.error('Usage: API_URL=https://site node scripts/smoke.cjs'); process.exit(2); }
let failed = 0;
async function check(name, fn) {
  try { await fn(); console.log('PASS', name); } catch (e) { failed++; console.log('FAIL', name, '-', e.message); }
}
const j = async (path, opts) => { const r = await fetch(base + path, opts); let b = null; try { b = await r.json(); } catch {} return { r, b }; };
(async () => {
  await check('GET /api/health is ok', async () => { const { r, b } = await j('/api/health'); if (r.status !== 200 || !b.ok) throw new Error('status ' + r.status); });
  await check('GET /api/ready (Supabase connected)', async () => { const { r, b } = await j('/api/ready'); if (r.status !== 200 || !b.ok) throw new Error('status ' + r.status + ' ' + JSON.stringify(b)); });
  await check('unknown route returns 404 JSON', async () => { const { r } = await j('/api/nope-' + Date.now()); if (r.status !== 404) throw new Error('status ' + r.status); });
  await check('admin route rejects anonymous', async () => { const { r } = await j('/api/admin/orders'); if (![401, 403].includes(r.status)) throw new Error('status ' + r.status); });
  await check('login rejects bad credentials', async () => { const { r } = await j('/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ phone: '9000000000', password: 'wrong-password' }) }); if (![400, 401, 404].includes(r.status)) throw new Error('status ' + r.status); });
  await check('order create rejects invalid payload', async () => { const { r } = await j('/api/orders/create', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }); if (r.status !== 400) throw new Error('status ' + r.status); });
  console.log(failed ? `\n${failed} check(s) failed` : '\nAll smoke checks passed');
  process.exit(failed ? 1 : 0);
})();
