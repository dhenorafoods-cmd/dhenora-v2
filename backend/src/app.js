const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const { env, supabase } = require('./config/supabase');
const authRoutes = require('./routes/auth.routes');
const publicRoutes = require('./routes/public.routes');
const adminRoutes = require('./routes/admin.routes');
const ordersRoutes = require('./routes/orders.routes');
const paymentsRoutes = require('./routes/payments.routes');
const walletRoutes = require('./routes/wallet.routes');
const shippingRoutes = require('./routes/shipping.routes');
const operationsRoutes = require('./routes/operations.routes');
const { httpError } = require('./utils/http');

let compression = null;
try { compression = require('compression'); } catch { /* optional: runs fine without it */ }

const app = express();
app.set('trust proxy', 1);
// dhenora-request-log: method, path (no query string), status, duration. No bodies/headers logged.
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    if (req.path === '/api/health' || req.path === '/api/ready') return;
    console.log(`${req.method} ${req.path} ${res.statusCode} ${Date.now() - start}ms`);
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
    return callback(new Error('Origin is not allowed by CORS. Add this origin to FRONTEND_ORIGINS on the API.'));
  },
  credentials: false
}));
app.use(express.json({ limit: '2mb', verify(req, _res, buffer) { req.rawBody = Buffer.from(buffer); } }));
app.use('/api', rateLimit({ windowMs: 60_000, limit: 180, standardHeaders: 'draft-8', legacyHeaders: false }));
app.use('/api/auth/register', rateLimit({ windowMs: 15 * 60_000, limit: 5, standardHeaders: 'draft-8', legacyHeaders: false }));
app.use('/api/auth/login', rateLimit({ windowMs: 15 * 60_000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false }));
app.use('/api/auth/password', rateLimit({ windowMs: 15 * 60_000, limit: 5, standardHeaders: 'draft-8', legacyHeaders: false }));
app.use('/api/admin/login', rateLimit({ windowMs: 15 * 60_000, limit: 5, standardHeaders: 'draft-8', legacyHeaders: false }));
app.get('/api/health', (_req, res) => res.json({ ok: true, service: 'dhenora-api', timestamp: new Date().toISOString() }));
app.get('/api/ready', async (_req, res) => {
  const { error } = await supabase.from('store_state').select('key').limit(1);
  if (error) return res.status(503).json({ ok: false, service: 'dhenora-api', dependency: 'supabase', error: 'Database connection is unavailable' });
  return res.json({ ok: true, service: 'dhenora-api', dependency: 'supabase', timestamp: new Date().toISOString() });
});
app.use('/api/auth', authRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/orders', ordersRoutes);
app.use('/api/payments', paymentsRoutes);
app.use('/api/wallet', walletRoutes);
app.use('/api/shipping', shippingRoutes);
app.use('/api', operationsRoutes);
app.use((req, _res, next) => next(httpError(404, `Route not found: ${req.method} ${req.path}`)));
app.use((err, _req, res, _next) => {
  const status = Number(err.status) || 500;
  if (status >= 500) console.error(err.message, err.cause || err.provider || '');
  res.status(status).json({ error: status >= 500 && env.nodeEnv === 'production' ? 'Server error. Please try again.' : err.message, details: status < 500 ? err.details : undefined });
});

module.exports = app;
