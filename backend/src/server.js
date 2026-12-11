require('dotenv').config();
// Error alerts: only active when SENTRY_DSN is set on Render. Must start before the app loads.
if (process.env.SENTRY_DSN) {
  require('@sentry/node').init({ dsn: process.env.SENTRY_DSN, environment: process.env.NODE_ENV || 'production', tracesSampleRate: 0, sendDefaultPii: false });
}
const app = require('./app');
const { env } = require('./config/supabase');
const server = app.listen(env.port, '0.0.0.0', () => {
  console.log(`Dhenora API listening on port ${env.port}`);
});
// Browser push delivery loop (no-op unless VAPID keys are set) and graceful shutdown for clean deploys.
require('./services/notification.service').startDispatcher();
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => server.close(() => process.exit(0)));
