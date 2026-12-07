const { createClient } = require('@supabase/supabase-js');
const url = process.env.SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required.');
  process.exit(1);
}
const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
(async () => {
  const { data, error } = await supabase.rpc('expire_dhenora_wallet_credits');
  if (error) throw error;
  console.log(JSON.stringify({ ok: true, expiredLots: Number(data || 0), ranAt: new Date().toISOString() }));
})().catch(error => { console.error('Wallet expiry job failed:', error.message); process.exit(1); });
