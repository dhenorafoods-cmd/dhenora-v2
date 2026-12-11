const crypto = require('node:crypto');

function safeEqual(a, b) {
  const x = Buffer.from(String(a || ''));
  const y = Buffer.from(String(b || ''));
  return x.length > 0 && x.length === y.length && crypto.timingSafeEqual(x, y);
}
const first = (value) => String(value || '').split(',')[0].trim();

/**
 * Real client address used as the rate-limit key.
 *
 * Forwarding headers are written by whoever sends the request, so they are trusted ONLY when
 * the request proves it came through our Cloudflare Worker (shared secret header). Everything
 * else uses req.ip, which Express derives from the trusted proxy hop (`trust proxy`).
 * `trustVercelHeader` is a legacy opt-in for the old Vercel-rewrite-straight-to-Render setup;
 * it is spoofable by anyone who calls the Render URL directly, so leave it off once the API is
 * served through the Worker.
 */
function resolveClientIp(req, { edgeSecret = '', trustVercelHeader = false } = {}) {
  const h = req.headers || {};
  if (edgeSecret && safeEqual(h['x-dhenora-edge-secret'], edgeSecret)) {
    const ip = first(h['x-dhenora-client-ip']);
    if (ip) return ip;
  }
  if (trustVercelHeader) {
    const ip = first(h['x-vercel-forwarded-for']);
    if (ip) return ip;
  }
  return req.ip || (req.socket && req.socket.remoteAddress) || '0.0.0.0';
}

module.exports = { resolveClientIp, safeEqual };
