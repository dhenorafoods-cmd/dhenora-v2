// Tiny in-process cache for the public storefront payload (catalogue, coupons, content).
// The payload is identical for every visitor, so one database read can serve many page views.
// Concurrent misses share one in-flight build. Failed builds are never cached.
const ttlMs = () => {
  const raw = process.env.STOREFRONT_CACHE_TTL_MS;
  const n = raw === undefined || raw === '' ? 30_000 : Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : 30_000;
};
let entry = null; // { expires:number, promise:Promise }

async function getOrBuild(build, now = Date.now()) {
  const ttl = ttlMs();
  if (ttl === 0) return build();
  if (entry && entry.expires > now) return entry.promise;
  const promise = Promise.resolve().then(build);
  entry = { expires: now + ttl, promise };
  try { return await promise; }
  catch (error) { if (entry && entry.promise === promise) entry = null; throw error; }
}
function invalidate() { entry = null; }

module.exports = { getOrBuild, invalidate };
