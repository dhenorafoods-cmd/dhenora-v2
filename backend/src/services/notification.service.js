// In-app + browser-push notifications. Rows are created by database triggers (orders, withdrawals,
// tickets, wallet, refunds, new customers) or by campaigns; this service lists/marks them and a small
// dispatcher delivers pending rows as Web Push. Push is optional: without VAPID keys everything still
// works in-app and nothing breaks.
const { supabase, env } = require('../config/supabase');
const { httpError } = require('../utils/http');

const LOOKBACK_DAYS = 45;
const dayAgo = (d) => new Date(Date.now() - d * 86_400_000).toISOString();

function shape(row, personalOnly = false) {
  const personal = row.audience === 'admin' || row.customer_id != null;
  return {
    id: row.id, type: row.type, title: row.title, body: row.body || '', link: row.link || '',
    createdAt: row.created_at, readAt: row.read_at || null, personal, campaignId: row.campaign_id || null,
    data: row.data || {}
  };
}

async function listAdmin({ limit = 50 } = {}) {
  const { data, error } = await supabase.from('notifications').select('*').eq('audience', 'admin')
    .order('created_at', { ascending: false }).limit(Math.min(200, Math.max(1, limit)));
  if (error) throw httpError(500, 'Could not load notifications. Apply migration 018_notifications.sql.');
  const { count } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('audience', 'admin').is('read_at', null);
  return { items: (data || []).map(shape), unread: count || 0 };
}

async function listForCustomer(customerId, { limit = 40 } = {}) {
  const since = dayAgo(LOOKBACK_DAYS);
  const lim = Math.min(100, Math.max(1, limit));
  const broadcasts = await supabase.from('notifications').select('*').eq('audience', 'customer').is('customer_id', null)
    .gte('created_at', since).order('created_at', { ascending: false }).limit(lim);
  if (broadcasts.error) throw httpError(500, 'Could not load notifications. Apply migration 018_notifications.sql.');
  let personal = [];
  let unread = 0;
  if (customerId) {
    const mine = await supabase.from('notifications').select('*').eq('audience', 'customer').eq('customer_id', customerId)
      .gte('created_at', since).order('created_at', { ascending: false }).limit(lim);
    if (mine.error) throw httpError(500, 'Could not load notifications');
    personal = mine.data || [];
    unread = personal.filter((r) => !r.read_at).length;
  }
  const items = [...personal, ...(broadcasts.data || [])]
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, lim).map(shape);
  return { items, unread };
}

async function markRead({ audience, customerId, ids, all }) {
  let q = supabase.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null);
  q = audience === 'admin' ? q.eq('audience', 'admin') : q.eq('audience', 'customer').eq('customer_id', customerId);
  if (!all) {
    const clean = (Array.isArray(ids) ? ids : []).filter((x) => /^[0-9a-f-]{36}$/i.test(String(x))).slice(0, 200);
    if (!clean.length) return { ok: true };
    q = q.in('id', clean);
  }
  const { error } = await q;
  if (error) throw httpError(500, 'Could not update notifications');
  return { ok: true };
}

async function saveSubscription({ audience, customerId, subscription, userAgent }) {
  const endpoint = String(subscription?.endpoint || '');
  const p256dh = String(subscription?.keys?.p256dh || '');
  const auth = String(subscription?.keys?.auth || '');
  if (!/^https:\/\//.test(endpoint) || endpoint.length > 1000 || !p256dh || !auth) throw httpError(400, 'Invalid push subscription');
  const { error } = await supabase.from('push_subscriptions').upsert({
    endpoint, p256dh, auth, audience, customer_id: audience === 'customer' ? (customerId || null) : null,
    user_agent: String(userAgent || '').slice(0, 250), last_seen_at: new Date().toISOString()
  }, { onConflict: 'endpoint' });
  if (error) throw httpError(500, 'Could not save push subscription');
  return { ok: true };
}
async function removeSubscription(endpoint) {
  await supabase.from('push_subscriptions').delete().eq('endpoint', String(endpoint || ''));
  return { ok: true };
}

// ---- Campaigns / offers ----------------------------------------------------
async function segmentCustomerIds(audience) {
  if (audience === 'members') {
    const { data } = await supabase.from('customers').select('id').eq('is_plus', true).limit(20000);
    return (data || []).map((r) => r.id);
  }
  if (audience === 'new') {
    const { data } = await supabase.from('customers').select('id').gte('created_at', dayAgo(30)).limit(20000);
    return (data || []).map((r) => r.id);
  }
  if (audience === 'buyers') {
    const { data } = await supabase.from('orders').select('customer_id').not('customer_id', 'is', null).limit(20000);
    return [...new Set((data || []).map((r) => r.customer_id))];
  }
  return [];
}

async function sendCampaign({ kind, title, body, link, audience }) {
  const cleanLink = String(link || '').trim();
  if (cleanLink && !/^(\/|https:\/\/)/.test(cleanLink)) throw httpError(400, 'Link must start with / or https://');
  const { data: campaign, error } = await supabase.from('campaigns').insert({ kind, title, body, link: cleanLink || null, audience }).select('*').single();
  if (error) throw httpError(500, 'Could not create campaign. Apply migration 018_notifications.sql.');
  const base = { audience: 'customer', campaign_id: campaign.id, type: kind, title, body, link: cleanLink || null, data: { campaignId: campaign.id } };
  let recipients = 0;
  if (audience === 'all') {
    const { error: e } = await supabase.from('notifications').insert({ ...base, customer_id: null });
    if (e) throw httpError(500, 'Could not publish the campaign');
    const { count } = await supabase.from('customers').select('id', { count: 'exact', head: true });
    recipients = count || 0;
  } else {
    const ids = await segmentCustomerIds(audience);
    for (let i = 0; i < ids.length; i += 500) {
      const rows = ids.slice(i, i + 500).map((id) => ({ ...base, customer_id: id }));
      const { error: e } = await supabase.from('notifications').insert(rows);
      if (e) throw httpError(500, 'Could not publish the campaign to everyone');
    }
    recipients = ids.length;
  }
  await supabase.from('campaigns').update({ recipients }).eq('id', campaign.id);
  dispatchPending().catch(() => {});
  return { ...campaign, recipients };
}

async function listCampaigns() {
  const { data, error } = await supabase.from('campaigns').select('*').order('created_at', { ascending: false }).limit(50);
  if (error) throw httpError(500, 'Could not load campaigns. Apply migration 018_notifications.sql.');
  return data || [];
}
async function deleteCampaign(id) {
  await supabase.from('notifications').delete().eq('campaign_id', id);
  await supabase.from('campaigns').delete().eq('id', id);
  return { ok: true };
}

// ---- Web Push dispatcher ---------------------------------------------------
let webpush = null;
let running = false;
function pushReady() {
  if (!env.vapidPublicKey || !env.vapidPrivateKey) return false;
  if (!webpush) {
    webpush = require('web-push');
    webpush.setVapidDetails(env.vapidSubject, env.vapidPublicKey, env.vapidPrivateKey);
  }
  return true;
}

async function subscriptionsFor(row) {
  let q = supabase.from('push_subscriptions').select('endpoint,p256dh,auth,customer_id');
  if (row.audience === 'admin') q = q.eq('audience', 'admin');
  else if (row.customer_id) q = q.eq('audience', 'customer').eq('customer_id', row.customer_id);
  else q = q.eq('audience', 'customer');
  const { data } = await q.limit(5000);
  return data || [];
}

async function dispatchPending(deps = {}) {
  if (running || !pushReady()) return { skipped: true };
  running = true;
  try {
    const { data: pending } = await supabase.from('notifications').select('id').is('pushed_at', null)
      .gte('created_at', new Date(Date.now() - 3_600_000).toISOString()).order('created_at').limit(100);
    if (!pending?.length) return { sent: 0 };
    // claim first so two instances never send the same notification twice
    const { data: rows } = await supabase.from('notifications').update({ pushed_at: new Date().toISOString() })
      .in('id', pending.map((r) => r.id)).is('pushed_at', null).select('*');
    let sent = 0;
    const dead = [];
    for (const row of rows || []) {
      const subs = await subscriptionsFor(row);
      const payload = JSON.stringify({ id: row.id, title: row.title, body: row.body, url: row.link || '/', type: row.type, audience: row.audience });
      for (let i = 0; i < subs.length; i += 50) {
        await Promise.allSettled(subs.slice(i, i + 50).map(async (s) => {
          try {
            await (deps.send || webpush.sendNotification.bind(webpush))({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86_400 });
            sent++;
          } catch (e) { if (e.statusCode === 404 || e.statusCode === 410) dead.push(s.endpoint); }
        }));
      }
    }
    if (dead.length) await supabase.from('push_subscriptions').delete().in('endpoint', dead);
    return { sent, removed: dead.length };
  } catch (e) {
    console.error('Push dispatch failed:', e.message);
    return { error: true };
  } finally { running = false; }
}

function startDispatcher() {
  if (!pushReady()) { console.log('[push] VAPID keys not set: browser push is off (in-app notifications still work)'); return null; }
  const t = setInterval(() => dispatchPending().catch(() => {}), 15_000);
  t.unref?.();
  return t;
}

// ---- Wallet withdrawal history --------------------------------------------
function maskValue(key, value) {
  const v = String(value ?? '');
  if (!v) return '';
  if (/upi/i.test(key)) { const [u, h] = v.split('@'); return (u || '').slice(0, 2) + '***' + (h ? '@' + h : ''); }
  if (/account|acc/i.test(key)) return '****' + v.slice(-4);
  return v;
}
function mapWithdrawal(row) {
  const details = row.payout_details || {};
  const to = row.method === 'UPI' ? maskValue('upi', details.upiId || details.upi) : [details.accountHolder, maskValue('account', details.accountNumber), details.ifsc].filter(Boolean).join(' · ');
  return { id: row.id, amount: Number(row.amount || 0), method: row.method, status: row.status, utr: row.utr || '', to, requestedAt: row.created_at, updatedAt: row.updated_at };
}

module.exports = {
  listAdmin, listForCustomer, markRead, saveSubscription, removeSubscription,
  sendCampaign, listCampaigns, deleteCampaign, dispatchPending, startDispatcher, pushReady,
  maskValue, mapWithdrawal, shape
};
