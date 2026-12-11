// Dhenora edge: Cloudflare Worker in front of the Render API.
//  * forwards /api/* to Render and proves itself with a shared secret, so the API can trust the visitor IP
//  * strips any x-dhenora-* header a visitor tries to send (spoof protection)
//  * answers CORS preflight at the edge (one less trip to Render)
//  * caches ONLY the public storefront catalogue for a short time; never admin, auth, wallet or payments
const CACHEABLE = new Set(['/api/public/storefront']);
const EDGE_TTL_SECONDS = 60;

function allowedOrigins(env) {
  return String(env.ALLOWED_ORIGINS || '').split(',').map((x) => x.trim()).filter(Boolean);
}

function corsHeaders(origin, requestedHeaders) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    'Access-Control-Allow-Headers': requestedHeaders || 'Content-Type, Authorization',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin'
  };
}

function json(status, body, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...extra }
  });
}

export async function handle(request, env, ctx, deps = {}) {
  const doFetch = deps.fetch || fetch;
  const cache = deps.cache || (typeof caches !== 'undefined' ? caches.default : null);
  const url = new URL(request.url);
  const origin = request.headers.get('Origin') || '';
  const allowed = allowedOrigins(env);
  const originOk = origin && allowed.includes(origin);

  if (url.pathname === '/api/edge-health') {
    return json(200, { ok: true, service: 'dhenora-edge', secretConfigured: Boolean(env.EDGE_SHARED_SECRET), origin: Boolean(env.ORIGIN_API_URL) });
  }
  if (!url.pathname.startsWith('/api/')) {
    return json(404, { error: 'Not found' });
  }
  if (!env.ORIGIN_API_URL || !env.EDGE_SHARED_SECRET) {
    return json(500, { error: 'Edge is not configured. Set ORIGIN_API_URL and the EDGE_SHARED_SECRET secret.' });
  }

  if (request.method === 'OPTIONS') {
    if (!originOk) return json(403, { error: 'Origin is not allowed' });
    return new Response(null, { status: 204, headers: corsHeaders(origin, request.headers.get('Access-Control-Request-Headers')) });
  }

  const cacheable = request.method === 'GET' && CACHEABLE.has(url.pathname) && !request.headers.get('Authorization');
  const cacheKey = new Request(url.origin + url.pathname, { method: 'GET' });
  if (cacheable && cache) {
    const hit = await cache.match(cacheKey);
    if (hit) {
      const res = new Response(hit.body, hit);
      res.headers.set('X-Dhenora-Edge', 'HIT');
      if (originOk) for (const [k, v] of Object.entries(corsHeaders(origin))) res.headers.set(k, v);
      return res;
    }
  }

  const headers = new Headers(request.headers);
  for (const name of [...headers.keys()]) if (name.toLowerCase().startsWith('x-dhenora-')) headers.delete(name);
  headers.set('x-dhenora-edge-secret', env.EDGE_SHARED_SECRET);
  headers.set('x-dhenora-client-ip', request.headers.get('CF-Connecting-IP') || '');
  headers.delete('Host');

  const target = env.ORIGIN_API_URL.replace(/\/$/, '') + url.pathname + url.search;
  let originRes;
  try {
    originRes = await doFetch(new Request(target, {
      method: request.method,
      headers,
      body: ['GET', 'HEAD'].includes(request.method) ? undefined : request.body,
      redirect: 'manual',
      duplex: 'half' // required by Node/undici for streamed bodies; ignored by Cloudflare Workers
    }));
  } catch {
    return json(502, { error: 'The Dhenora server is not reachable right now. Please try again in a minute.' }, originOk ? corsHeaders(origin) : {});
  }

  const res = new Response(originRes.body, originRes);
  res.headers.set('X-Dhenora-Edge', cacheable ? 'MISS' : 'BYPASS');
  if (!cacheable || originRes.status !== 200) {
    // Sensitive or non-catalogue responses must never be stored by Cloudflare or a shared cache.
    if (!CACHEABLE.has(url.pathname)) res.headers.set('Cache-Control', 'no-store');
  }
  if (originOk) for (const [k, v] of Object.entries(corsHeaders(origin))) res.headers.set(k, v);

  if (cacheable && cache && originRes.status === 200) {
    const toStore = res.clone();
    toStore.headers.set('Cache-Control', `public, max-age=${EDGE_TTL_SECONDS}`);
    const put = cache.put(cacheKey, toStore);
    if (ctx && typeof ctx.waitUntil === 'function') ctx.waitUntil(put); else await put;
  }
  return res;
}

export default {
  fetch(request, env, ctx) {
    return handle(request, env, ctx);
  }
};
