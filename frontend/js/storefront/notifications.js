/* DHENORA customer notifications: bell + panel, browser push opt-in, withdrawal history.
   Loaded after app.js and reuses its globals (api, state, showToast, showPage, fmtINR, esc). */
(function () {
  const SEEN_KEY = 'dhenora_notif_seen';
  const LINKED_KEY = 'dhenora_push_linked';
  let items = [];
  let open = false;
  let known = new Set();
  let first = true;
  let timer = null;

  const lsGet = (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };
  const safeEsc = (v) => (typeof esc === 'function' ? esc(v) : String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  if (!lsGet(SEEN_KEY)) lsSet(SEEN_KEY, new Date().toISOString());

  function isUnread(n) { return n.personal ? !n.readAt : n.createdAt > lsGet(SEEN_KEY); }
  function unreadCount() { return items.filter(isUnread).length; }
  function ago(iso) {
    const s = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
    if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago';
    if (s < 86400) return Math.floor(s / 3600) + ' h ago'; return Math.floor(s / 86400) + ' d ago';
  }
  const ICONS = { order_status: 'fa-box', order_placed: 'fa-bag-shopping', payment_received: 'fa-circle-check', withdrawal_requested: 'fa-money-bill-transfer',
    withdrawal_transferred: 'fa-money-bill-transfer', withdrawal_rejected: 'fa-circle-xmark', wallet_credit: 'fa-wallet', wallet_expiry: 'fa-hourglass-end',
    ticket_reply: 'fa-headset', ticket_status: 'fa-headset', refund_status: 'fa-rotate-left', offer: 'fa-tags', campaign: 'fa-bullhorn', announcement: 'fa-bullhorn' };

  function injectBell() {
    if (document.getElementById('notif-bell')) return;
    const account = document.querySelector('.icon-btn[aria-label="Account"]');
    if (!account) return;
    const btn = document.createElement('button');
    btn.className = 'icon-btn notif-bell'; btn.id = 'notif-bell'; btn.setAttribute('aria-label', 'Notifications');
    btn.innerHTML = '<i class="far fa-bell"></i><span class="notif-badge" id="notif-badge" hidden>0</span>';
    btn.onclick = (e) => { e.stopPropagation(); togglePanel(); };
    account.parentNode.insertBefore(btn, account);
    const panel = document.createElement('div');
    panel.id = 'notif-panel'; panel.className = 'notif-panel'; panel.hidden = true;
    panel.addEventListener('click', (e) => e.stopPropagation());
    document.body.appendChild(panel);
    document.addEventListener('click', () => { if (open) togglePanel(false); });
  }

  function pushState() {
    if (!('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) return 'unsupported';
    return Notification.permission; // default | granted | denied
  }
  function renderBanner() {
    const p = pushState();
    if (p === 'granted') return '<div class="notif-banner ok"><i class="fas fa-circle-check"></i> Notifications are on for this device <button onclick="DhenoraNotif.disablePush()">Turn off</button></div>';
    if (p === 'denied') return '<div class="notif-banner"><i class="fas fa-bell-slash"></i> Notifications are blocked. Allow them in your browser or app settings.</div>';
    if (p === 'unsupported') return '<div class="notif-banner"><i class="fas fa-circle-info"></i> To get alerts on iPhone, add Dhenora to your Home Screen first.</div>';
    return '<div class="notif-banner"><i class="fas fa-bell"></i> Get order, wallet and offer updates instantly <button class="primary" onclick="DhenoraNotif.enablePush()">Turn on</button></div>';
  }
  function render() {
    const n = unreadCount();
    const badge = document.getElementById('notif-badge');
    if (badge) { badge.textContent = n > 9 ? '9+' : String(n); badge.hidden = n === 0; }
    const panel = document.getElementById('notif-panel');
    if (!panel) return;
    const list = items.length ? items.map((it) => `<button class="notif-item ${isUnread(it) ? 'unread' : ''}" onclick="DhenoraNotif.openItem('${safeEsc(it.id)}')">
        <span class="ni-icon"><i class="fas ${ICONS[it.type] || 'fa-bell'}"></i></span>
        <span class="ni-body"><b>${safeEsc(it.title)}</b><span>${safeEsc(it.body)}</span><em>${ago(it.createdAt)}</em></span></button>`).join('')
      : '<div class="notif-empty"><i class="far fa-bell"></i><p>No notifications yet</p></div>';
    panel.innerHTML = `<div class="notif-head"><b>Notifications</b>${n ? '<button onclick="DhenoraNotif.markAll()">Mark all read</button>' : ''}</div>${renderBanner()}<div class="notif-list">${list}</div>`;
  }
  function togglePanel(force) {
    open = typeof force === 'boolean' ? force : !open;
    const panel = document.getElementById('notif-panel');
    if (panel) panel.hidden = !open;
    if (open) { render(); }
  }

  async function refresh() {
    if (document.hidden) return;
    try {
      const data = await api('/notifications');
      const fresh = data.items || [];
      if (!first) {
        for (const it of fresh) {
          if (!known.has(it.id) && isUnreadFresh(it)) { try { showToast('🔔 ' + it.title + (it.body ? ' — ' + it.body : '')); } catch { /* ignore */ } }
        }
      }
      fresh.forEach((it) => known.add(it.id));
      items = fresh; first = false;
      render();
      linkPushToAccount();
    } catch { /* offline or logged out: keep last list */ }
  }
  function isUnreadFresh(it) { return Date.now() - new Date(it.createdAt).getTime() < 5 * 60_000; }

  function go(link) {
    if (!link) return;
    const hash = (link.split('#')[1] || '').trim();
    const pages = ['home', 'shop', 'orders', 'refer', 'account', 'cart'];
    if (pages.includes(hash) && typeof showPage === 'function') { showPage(hash); return; }
    if (/^https:\/\//.test(link) || link.startsWith('/')) window.location.href = link;
  }
  async function openItem(id) {
    const it = items.find((x) => x.id === id);
    if (!it) return;
    if (it.personal && !it.readAt) { it.readAt = new Date().toISOString(); api('/notifications/read', { method: 'POST', body: { ids: [id] } }).catch(() => {}); }
    render(); togglePanel(false); go(it.link);
  }
  async function markAll() {
    lsSet(SEEN_KEY, new Date().toISOString());
    items.forEach((it) => { if (it.personal) it.readAt = it.readAt || new Date().toISOString(); });
    render();
    try { await api('/notifications/read', { method: 'POST', body: { all: true } }); } catch { /* guests have no personal rows */ }
  }

  // ---- Browser push -------------------------------------------------------
  function keyToBytes(b64) {
    const pad = '='.repeat((4 - (b64.length % 4)) % 4);
    const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
  }
  async function getRegistration() {
    await navigator.serviceWorker.register('/sw.js');
    return navigator.serviceWorker.ready;
  }
  async function enablePush() {
    if (pushState() === 'unsupported') return showToast('Add Dhenora to your Home Screen to get notifications on this device', true);
    try {
      const cfg = await api('/notifications/config');
      if (!cfg.pushEnabled) return showToast('Notifications will be switched on soon', true);
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { render(); return showToast('Notifications were not allowed', true); }
      const reg = await getRegistration();
      const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(cfg.vapidPublicKey) });
      await api('/notifications/push/subscribe', { method: 'POST', body: { subscription: sub.toJSON() } });
      lsSet(LINKED_KEY, (state.user && state.user.id) || 'guest');
      showToast('Notifications turned on'); render();
    } catch (e) { showToast(e.message || 'Could not turn on notifications', true); }
  }
  async function disablePush() {
    try {
      const reg = await navigator.serviceWorker.getRegistration('/sw.js');
      const sub = reg && await reg.pushManager.getSubscription();
      if (sub) { await api('/notifications/push/unsubscribe', { method: 'POST', body: { endpoint: sub.endpoint } }); await sub.unsubscribe(); }
      showToast('Notifications turned off for this device. You can allow them again in browser settings.');
    } catch { /* ignore */ }
    render();
  }
  // After login, attach this device's existing subscription to the customer so personal alerts reach it.
  async function linkPushToAccount() {
    try {
      if (pushState() !== 'granted' || !(state.user && state.user.id)) return;
      if (lsGet(LINKED_KEY) === state.user.id) return;
      const reg = await navigator.serviceWorker.getRegistration('/sw.js');
      const sub = reg && await reg.pushManager.getSubscription();
      if (!sub) return;
      await api('/notifications/push/subscribe', { method: 'POST', body: { subscription: sub.toJSON() } });
      lsSet(LINKED_KEY, state.user.id);
    } catch { /* retry on next refresh */ }
  }

  // ---- Wallet withdrawal history -----------------------------------------
  let wd = { at: 0, data: null };
  const STATUS = { Pending: ['Pending', 'wd-pending'], Approved: ['Approved', 'wd-pending'], Transferred: ['Transferred', 'wd-ok'], Rejected: ['Rejected', 'wd-bad'] };
  const fmtDate = (iso) => new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  function drawWithdrawals() {
    const card = document.querySelector('.wallet-card');
    if (!card || !wd.data) return;
    let box = document.getElementById('wd-history');
    if (!box) { box = document.createElement('div'); box.id = 'wd-history'; box.className = 'wd-history'; card.insertAdjacentElement('afterend', box); }
    const money = (n) => (typeof fmtINR === 'function' ? fmtINR(n) : '₹' + n);
    const { items: list, totals } = wd.data;
    box.innerHTML = `<h4><i class="fas fa-clock-rotate-left"></i> Withdrawal history</h4>
      <div class="wd-totals"><span>Pending <b>${money(totals.pending)}</b></span><span>Received <b>${money(totals.transferred)}</b></span><span>Rejected <b>${money(totals.rejected)}</b></span></div>
      ${list.length ? list.map((w) => { const st = STATUS[w.status] || [w.status, 'wd-pending']; return `<div class="wd-row">
        <div><b>${money(w.amount)}</b> <small>via ${safeEsc(w.method)}</small><div class="wd-sub">${safeEsc(w.to || '')}</div>
        <div class="wd-sub">Requested ${fmtDate(w.requestedAt)}${w.status !== 'Pending' ? ' · Updated ' + fmtDate(w.updatedAt) : ''}</div>
        ${w.utr ? `<div class="wd-sub">Ref / UTR: <b>${safeEsc(w.utr)}</b></div>` : ''}</div>
        <span class="wd-chip ${st[1]}">${safeEsc(st[0])}</span></div>`; }).join('')
        : '<div class="wd-empty">No withdrawals yet. You can withdraw from ₹200.</div>'}`;
  }
  async function loadWithdrawals(force) {
    if (!(typeof getToken === 'function' && getToken())) return;
    if (!force && Date.now() - wd.at < 15_000) { drawWithdrawals(); return; }
    try { wd = { at: Date.now(), data: await api('/wallet/withdrawals') }; drawWithdrawals(); } catch { /* keep UI usable */ }
  }

  function hook() {
    if (typeof window.renderAccount === 'function' && !window.renderAccount.__wd) {
      const orig = window.renderAccount;
      window.renderAccount = function () { const r = orig.apply(this, arguments); try { drawWithdrawals(); loadWithdrawals(false); } catch { /* ignore */ } return r; };
      window.renderAccount.__wd = true;
    }
    if (typeof window.submitWithdraw === 'function' && !window.submitWithdraw.__wd) {
      const origSubmit = window.submitWithdraw;
      window.submitWithdraw = async function () { const r = await origSubmit.apply(this, arguments); wd.at = 0; setTimeout(() => loadWithdrawals(true), 1200); return r; };
      window.submitWithdraw.__wd = true;
    }
  }

  function start() {
    injectBell(); hook(); refresh();
    clearInterval(timer);
    timer = setInterval(refresh, 45_000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
    const h = (location.hash || '').replace('#', '');
    if (['orders', 'account', 'refer', 'shop'].includes(h) && typeof showPage === 'function') setTimeout(() => showPage(h), 600);
  }
  window.DhenoraNotif = { enablePush, disablePush, markAll, openItem, refresh, loadWithdrawals };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
