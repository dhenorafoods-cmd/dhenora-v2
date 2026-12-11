// Nightly Supabase backup (02:00 IST). Writes one private JSON file per day to the dhenora-exports bucket
// (nightly/YYYY-MM-DD.json) and deletes files older than 30 days. Run migration 017 first (it is also at the end
// of SUPABASE-COMPLETE.sql). File name is kept for compatibility; the npm script is `npm run nightly-backup`.
require('dotenv').config();
const { createClient } = require('@supabase/supabase-js');
const { expiredBackups } = require('../src/utils/backup-retention');

const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
const BUCKET = 'dhenora-exports';
const FOLDER = 'nightly';
const KEEP_DAYS = 30;
const PAGE = 1000; // Supabase returns at most 1000 rows per request, so read page by page or the backup is silently cut off
const TABLES = [
  'orders', 'customers', 'store_state', 'payment_sessions', 'wallet_transactions',
  'withdrawal_requests', 'wallet_credit_lots', 'support_tickets', 'support_messages',
  'refunds', 'invoices', 'product_batches', 'inventory_movements', 'shadowfax_webhook_events',
  'user_sessions', 'audit_logs', 'notification_events'
];

async function readAll(supabase, table) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase.from(table).select('*').range(from, from + PAGE - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data || []));
    if (!data || data.length < PAGE) break;
  }
  return rows;
}

async function main() {
  if (!url || !key) { console.error('Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY'); process.exit(1); }
  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const dump = { exportedAt: new Date().toISOString(), tables: {} };
  let failedTables = 0;
  for (const table of TABLES) {
    try {
      dump.tables[table] = await readAll(supabase, table);
      console.log(table, dump.tables[table].length);
    } catch (e) {
      failedTables++;
      console.error(table + ':', e.message);
      dump.tables[table] = { error: e.message };
    }
  }
  const body = JSON.stringify(dump);
  const path = `${FOLDER}/${dump.exportedAt.slice(0, 10)}.json`;
  const res = await fetch(`${url.replace(/\/$/, '')}/storage/v1/object/${BUCKET}/${path}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, apikey: key, 'Content-Type': 'application/json', 'x-upsert': 'true' },
    body
  });
  if (!res.ok) { console.error('Storage upload failed', res.status, await res.text()); process.exit(1); }
  console.log('Uploaded private backup', path, body.length, 'bytes');

  try {
    const { data: files, error } = await supabase.storage.from(BUCKET).list(FOLDER, { limit: 1000 });
    if (error) throw error;
    const old = expiredBackups((files || []).map((f) => f.name), new Date(), KEEP_DAYS).map((n) => `${FOLDER}/${n}`);
    if (old.length) { const r = await supabase.storage.from(BUCKET).remove(old); if (r.error) throw r.error; console.log('Deleted old backups:', old.length); }
  } catch (e) { console.error('Old-backup cleanup skipped:', e.message); }

  // A backup that is missing a table is not a good backup: make the cron run show as FAILED so Render alerts you.
  if (failedTables) { console.error(failedTables + ' table(s) could not be read'); process.exit(1); }
}

main().catch((error) => { console.error(error); process.exit(1); });
