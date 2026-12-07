require('dotenv').config();
const app = require('./app');
const { env } = require('./config/supabase');
app.listen(env.port, '0.0.0.0', () => {
  console.log(`Dhenora API listening on port ${env.port}`);
});
