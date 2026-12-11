// Order e-mail alerts via Resend: a confirmation to the customer and a "new order" alert to the owner.
// Best effort: it never throws and never delays checkout. Does nothing unless RESEND_API_KEY is set.
// Every attempt is written to public.notification_events (sent / failed).
const esc = (v) => String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const inr = (n) => 'Rs ' + Number(n || 0).toLocaleString('en-IN');

function buildEmails(order, env) {
  const rows = (order.items || []).map((i) => `<tr><td>${esc(i.name || i.id)}${i.size ? ' (' + esc(i.size) + ')' : ''}</td><td align="right">x ${esc(i.qty || 1)}</td></tr>`).join('');
  const table = `<table cellpadding="6" style="border-collapse:collapse">${rows}</table>`;
  const status = esc(order.status || 'Confirmed');
  const customer = {
    subject: `Dhenora order ${order.id} received`,
    html: `<p>Hi ${esc(order.customerName || 'there')}, thank you for your order.</p><p><b>Order ${esc(order.id)}</b> - status: ${status}</p>${table}<p><b>Total: ${inr(order.total)}</b> (${esc(order.payment)}${order.paid ? ', paid' : ''})</p><p>Track it any time: <a href="${esc(env.frontendBaseUrl)}/track.html">${esc(env.frontendBaseUrl)}/track.html</a></p><p>Dhenora</p>`
  };
  const owner = {
    subject: `New order ${order.id} - ${inr(order.total)} (${order.payment}${order.paid ? ', paid' : ''})`,
    html: `<p><b>New order ${esc(order.id)}</b> - ${status}</p>${table}<p>Total ${inr(order.total)} - ${esc(order.payment)}${order.paid ? ' (paid)' : ''}</p><p>${esc(order.customerName)} - ${esc(order.address && (order.address.phone || ''))}</p><p><a href="${esc(env.frontendBaseUrl)}/admin">Open admin</a></p>`
  };
  return { customer, owner };
}

async function notifyOrderPlaced(order, deps = {}) {
  try {
    const env = deps.env || require('../config/supabase').env;
    if (!env.resendApiKey || !order) return { skipped: true };
    const doFetch = deps.fetch || fetch;
    const record = deps.record || (async (row) => { const { supabase } = require('../config/supabase'); await supabase.from('notification_events').insert(row); });
    const { customer, owner } = buildEmails(order, env);
    const targets = [];
    if (order.customerEmail) targets.push({ to: order.customerEmail, type: 'order_confirmation', ...customer });
    if (env.adminEmail) targets.push({ to: env.adminEmail, type: 'owner_new_order', ...owner });
    const results = [];
    for (const t of targets) {
      let status = 'sent', error = null, messageId = null;
      try {
        const res = await doFetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { Authorization: 'Bearer ' + env.resendApiKey, 'Content-Type': 'application/json' },
          body: JSON.stringify({ from: env.resendFromEmail, to: [t.to], subject: t.subject, html: t.html })
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) { status = 'failed'; error = String(body.message || body.error || res.status).slice(0, 300); } else messageId = body.id || null;
      } catch (e) { status = 'failed'; error = String(e.message || e).slice(0, 300); }
      results.push({ to: t.to, type: t.type, status });
      try {
        await record({ order_id: order.id, customer_id: order.customerId || null, channel: 'email', event_type: t.type, destination: t.to, status, provider_message_id: messageId, error_message: error, payload: { subject: t.subject }, sent_at: status === 'sent' ? new Date().toISOString() : null });
      } catch { /* logging must never break anything */ }
    }
    return { results };
  } catch (e) {
    console.error('Order e-mail alert failed:', e.message);
    return { error: true };
  }
}

module.exports = { notifyOrderPlaced, buildEmails };
