const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { ipKeyGenerator } = require('express-rate-limit');
const { env, supabase } = require('./config/supabase');
const authRoutes = require('./routes/auth.routes');
const publicRoutes = require('./routes/public.routes');
const adminRoutes = require('./routes/admin.routes');
const ordersRoutes = require('./routes/orders.routes');
const paymentsRoutes = require('./routes/payments.routes');
const walletRoutes = require('./routes/wallet.routes');
const notificationRoutes = require('./routes/notifications.routes');
const shippingRoutes = require('./routes/shipping.routes');
const operationsRoutes = require('./routes/operations.routes');
const { httpError } = require('./utils/http');
const { resolveClientIp } = require('./utils/client-ip');
const { redactPath } = require('./utils/log-path');

let compression = null;
try { compression = require('compression'); } catch { /* optional: runs fine without it */ }

const app = express();
app.set('trust proxy', 1);
// dhenora-request-log: method, path (no query string), status, duration. No bodies/headers logged.
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    if (req.path === '/api/health' || req.path === '/api/ready' || req.path === '/api/ping') return;
    console.log(`${req.method} ${redactPath(req.path)} ${res.statusCode} ${Date.now() - start}ms`);
  });
  next();
});
if (compression) app.use(compression());
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({
  origin(origin, callback) {
    // No Origin header (server-to-server, curl, same-origin proxy) is allowed.
    if (!origin) return callback(null, true);
    // Explicit allow-list from FRONTEND_ORIGINS (comma-separated exact origins).
    if (env.frontendOrigins.includes(origin)) return callback(null, true);
    // Local development convenience when FRONTEND_ORIGINS is empty.
    if (env.nodeEnv !== 'production' && env.frontendOrigins.length === 0) {
      return callback(null, true);
    }
    return callback(Object.assign(new Error('Origin is not allowed by CORS. Add this origin to FRONTEND_ORIGINS on the API.'), { status: 403 }));
  },
  credentials: false
}));
const keepRawBody = (req, _res, buffer) => { req.rawBody = Buffer.from(buffer); };
// The admin panel saves product images (data URLs) inside catalogue JSON, so it needs a larger body limit.
app.use('/api/admin', express.json({ limit: '15mb', verify: keepRawBody }));
app.use(express.json({ limit: '1mb', verify: keepRawBody }));
// Rate limits key on the real client address. Forwarding headers are attacker-controlled, so they are
// trusted only with the Worker's shared secret (or the legacy TRUST_VERCEL_CLIENT_IP opt-in); see utils/client-ip.js.
if (env.nodeEnv === 'production' && !env.edgeSharedSecret && !env.trustVercelClientIp) {
  console.warn('Rate limits use the proxy-reported address. If shoppers reach this API through Vercel or Cloudflare, set EDGE_SHARED_SECRET (Worker) or TRUST_VERCEL_CLIENT_IP=true (legacy) so they are not counted as one visitor.');
}
function clientIp(req) {
  return ipKeyGenerator(resolveClientIp(req, { edgeSecret: env.edgeSharedSecret, trustVercelHeader: env.trustVercelClientIp }));
}
const limiter = (windowMs, limit, extra = {}) => rateLimit({ windowMs, limit, standardHeaders: 'draft-8', legacyHeaders: false, keyGenerator: clientIp, message: { error: 'Too many attempts. Please wait a few minutes and try again.', rateLimited: true }, ...extra });
app.use('/api', limiter(60_000, 180));
app.use('/api/auth/register', limiter(15 * 60_000, 8));
app.use('/api/auth/login', limiter(15 * 60_000, 15));
// per-account limit so rotating IP addresses cannot be used to guess one customer's password
app.use('/api/auth/login', limiter(15 * 60_000, 10, { keyGenerator: (req) => 'acct:' + String(req.body?.identifier || '').trim().toLowerCase().slice(0, 120) }));
app.use('/api/auth/google', limiter(15 * 60_000, 30));
app.use('/api/auth/password', limiter(15 * 60_000, 6));
// Only FAILED admin sign-ins count (a correct password never locks the owner out); 10 wrong tries per 15 min per visitor.
app.use('/api/admin/login', limiter(15 * 60_000, 10, { skipSuccessfulRequests: true }));
app.use('/api/admin/mfa', limiter(15 * 60_000, 12));
app.use('/api/orders/track', limiter(15 * 60_000, 25));
app.use('/api/payments/create-order', limiter(10 * 60_000, 20));
app.use('/api/payments/verify', limiter(10 * 60_000, 60));
app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'dhenora-api', timestamp: new Date().toISOString() }));
// Cheap wake-up for UptimeRobot (every 5 minutes). Does not touch Supabase.
app.get('/api/ping', (_req, res) => res.json({ ok: true, service: 'dhenora-api', role: 'uptime' }));
app.get('/api/ready', async (_req, res) => {
  const { error } = await supabase.from('store_state').select('key').limit(1);
  if (error) return res.status(503).json({ ok: false, service: 'dhenora-api', dependency: 'supabase', error: 'Database connection is unavailable' });
  return res.json({ ok: true, service: 'dhenora-api', dependency: 'supabase', timestamp: new Date().toISOString() });
});
app.use('/api/auth', authRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/admin/notifications', notificationRoutes.admin);
app.use('/api/admin', adminRoutes);
app.use('/api/notifications', notificationRoutes.customer);
app.use('/api/orders', ordersRoutes);
app.use('/api/payments', paymentsRoutes);
app.use('/api/wallet', walletRoutes);
app.use('/api/shipping', shippingRoutes);
app.use('/api', operationsRoutes);
if (process.env.SENTRY_DSN) require('@sentry/node').setupExpressErrorHandler(app); // reports 5xx errors only
app.use((req, _res, next) => next(httpError(404, `Route not found: ${req.method} ${req.path}`)));
app.use((err, _req, res, _next) => {
  const status = Number(err.status) || 500;
  if (status >= 500) console.error(err.message, err.cause || err.provider || '');
  res.status(status).json({ error: status >= 500 && env.nodeEnv === 'production' ? 'Server error. Please try again.' : err.message, details: status < 500 ? err.details : undefined });
});

module.exports = app;
