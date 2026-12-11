require('dotenv').config();
// Error alerts: only active when SENTRY_DSN is set on Render. Must start before the app loads.
if (process.env.SENTRY_DSN) {
  require('@sentry/node').init({ dsn: process.env.SENTRY_DSN, environment: process.env.NODE_ENV || 'production', tracesSampleRate: 0, sendDefaultPii: false });
}
const app = require('./app');
const { env } = require('./config/supabase');
app.listen(env.port, '0.0.0.0', () => {
  console.log(`Dhenora API listening on port ${env.port}`);
});
