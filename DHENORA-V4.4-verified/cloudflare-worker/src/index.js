const HOP_BY_HOP_HEADERS = [
  "connection", "keep-alive", "proxy-authenticate", "proxy-authorization",
  "te", "trailer", "transfer-encoding", "upgrade", "host"
];

// Public, identical-for-everyone GET endpoints that may be answered from Cloudflare's edge cache.
// The query string is ignored for the cache key so `?x=random` cannot be used to bypass the cache.
const EDGE_CACHEABLE_PATHS = new Set(["/api/public/storefront"]);
const EDGE_CACHE_TTL_SECONDS = 60;
const ORIGIN_TIMEOUT_MS = 25000;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
}

function removeHopByHopHeaders(headers) {
  const output = new Headers(headers);
  for (const name of HOP_BY_HOP_HEADERS) output.delete(name);
  return output;
}

// Headers sent to the origin. Anything the browser supplied under x-dhenora-* is discarded so a
// caller can never impersonate the Worker; the Worker then sets its own trusted values.
function buildOriginHeaders(request, env) {
  const headers = removeHopByHopHeaders(request.headers);
  for (const name of [...headers.keys()]) {
    if (name.startsWith("x-dhenora-")) headers.delete(name);
  }
  headers.set("x-dhenora-edge", "cloudflare");
  const clientIp = request.headers.get("cf-connecting-ip");
  if (clientIp) headers.set("x-dhenora-client-ip", clientIp);
  if (env.EDGE_SHARED_SECRET) headers.set("x-dhenora-edge-secret", env.EDGE_SHARED_SECRET);
  return headers;
}

function resolveOrigin(env, incoming) {
  const origin = new URL(env.ORIGIN_API_URL);
  if (origin.protocol !== "https:" && origin.hostname !== "localhost" && origin.hostname !== "127.0.0.1") {
    throw new Error("ORIGIN_API_URL must use HTTPS");
  }
  // Keep the API path and query string exactly as received. Request bodies are streamed through
  // untouched: Cashfree webhook signature checks depend on the original raw bytes.
  origin.pathname = `${origin.pathname.replace(/\/$/, "")}${incoming.pathname}`;
  origin.search = incoming.search;
  return origin;
}

async function forwardToOrigin(request, env, incoming) {
  const upstreamRequest = new Request(resolveOrigin(env, incoming).toString(), {
    method: request.method,
    headers: buildOriginHeaders(request, env),
    body: ["GET", "HEAD"].includes(request.method) ? null : request.body,
    duplex: "half",
    redirect: "manual",
    signal: AbortSignal.timeout(ORIGIN_TIMEOUT_MS)
  });
  const upstream = await fetch(upstreamRequest);
  const responseHeaders = removeHopByHopHeaders(upstream.headers);
  responseHeaders.set("x-dhenora-edge", "cloudflare");
  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: responseHeaders
  });
}

async function cachedStorefront(request, env, ctx, incoming) {
  const cache = typeof caches !== "undefined" ? caches.default : null;
  if (!cache) return forwardToOrigin(request, env, incoming);

  const key = new Request(`${incoming.origin}${incoming.pathname}`, { method: "GET" });
  const hit = await cache.match(key);
  if (hit) {
    const response = new Response(hit.body, hit);
    response.headers.set("x-dhenora-cache", "HIT");
    return response;
  }

  const response = await forwardToOrigin(request, env, incoming);
  response.headers.set("x-dhenora-cache", "MISS");
  if (response.status === 200 && !response.headers.has("set-cookie")) {
    const stored = new Response(response.clone().body, response);
    stored.headers.set("cache-control", `public, max-age=${EDGE_CACHE_TTL_SECONDS}`);
    const write = cache.put(key, stored);
    if (ctx && typeof ctx.waitUntil === "function") ctx.waitUntil(write); else await write;
  }
  return response;
}

export default {
  async fetch(request, env, ctx) {
    const incoming = new URL(request.url);

    // Edge liveness only. /api/ready is deliberately sent to the origin so
    // that it continues to check the real Supabase dependency.
    if (request.method === "GET" && incoming.pathname === "/api/health") {
      return json({
        ok: true,
        service: "dhenora-cloudflare-edge",
        timestamp: new Date().toISOString()
      });
    }

    if (!env.ORIGIN_API_URL) {
      return json({ error: "Cloudflare origin is not configured" }, 503);
    }
    try {
      resolveOrigin(env, incoming);
    } catch (error) {
      return json({ error: error.message === "ORIGIN_API_URL must use HTTPS" ? error.message : "ORIGIN_API_URL is invalid" }, 500);
    }

    try {
      if (request.method === "GET" && EDGE_CACHEABLE_PATHS.has(incoming.pathname)) {
        return await cachedStorefront(request, env, ctx, incoming);
      }
      return await forwardToOrigin(request, env, incoming);
    } catch {
      return json({ error: "API origin is temporarily unavailable" }, 502);
    }
  }
};
