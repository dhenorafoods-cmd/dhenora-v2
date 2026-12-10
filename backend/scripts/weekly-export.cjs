// Weekly Supabase export. Uploads one private JSON file to the dhenora-exports bucket.
// Run after backend/database/migrations/017_export_bucket.sql (also at the end of ALL-IN-ONE.sql).
require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const TABLES = [
  'orders', 'customers', 'store_state', 'payment_sessions', 'wallet_transactions',
  'withdrawal_requests', 'wallet_credit_lots', 'support_tickets', 'support_messages',
  'refunds', 'invoices', 'product_batches', 'inventory_movements', 'shadowfax_webhook_events',
  'user_sessions', 'audit_logs', 'notification_events'
];

async function main() {
  if (!url || !key) {
    console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
    process.exit(1);
  }
  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const dump = { exportedAt: new Date().toISOString(), tables: {} };
  for (const table of TABLES) {
    const { data, error } = await supabase.from(table).select('*');
    if (error) {
      console.error(table + ':', error.message);
      dump.tables[table] = { error: error.message };
      continue;
    }
    dump.tables[table] = data || [];
    console.log(table, dump.tables[table].length);
  }
  const body = JSON.stringify(dump);
  const path = `weekly/${dump.exportedAt.slice(0, 10)}.json`;
  const res = await fetch(`${url.replace(/\/$/, '')}/storage/v1/object/dhenora-exports/${path}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      apikey: key,
      'Content-Type': 'application/json',
      'x-upsert': 'true'
    },
    body
  });
  if (!res.ok) {
    console.error('Storage upload failed', res.status, await res.text());
    process.exit(1);
  }
  console.log('Uploaded private export', path, body.length, 'bytes');
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
