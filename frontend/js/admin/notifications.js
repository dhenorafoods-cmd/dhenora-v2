/* DHENORA admin notifications: bell + live feed, sound/desktop/push alerts, and the campaign & offer sender. */
(function () {
  let items = [], unread = 0, open = false, timer = null, first = true;
  const known = new Set();
  const lsGet = (k) => { try { return localStorage.getItem(k) || ''; } catch { return ''; } };
  const lsSet = (k, v) => { try { localStorage.setItem(k, v); } catch { /* ignore */ } };
  const E = (v) => (typeof esc === 'function' ? esc(v) : String(v == null ? '' : v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])));
  const hasToken = () => { try { return Boolean(sessionStorage.getItem('dhenora_admin_token')); } catch { return false; } };
  const appVisible = () => { const a = document.getElementById('app'); return a && a.style.display !== 'none'; };
  const soundOn = () => lsGet('dhenora_admin_sound') !== 'off';
  const ICON = { order_new: 'fa-bag-shopping', payment_received: 'fa-circle-check', order_status: 'fa-box', withdrawal_request: 'fa-money-bill-transfer',
    ticket_new: 'fa-headset', ticket_message: 'fa-comment-dots', customer_new: 'fa-user-plus', refund_new: 'fa-rotate-left', refund_failed: 'fa-triangle-exclamation' };
  const SECTION_OF = { orders: 'orders', customers: 'customers', support: 'support', referrals: 'referrals' };

  function ago(iso) {
    const s = Math.max(1, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
    if (s < 60) return 'just now'; if (s < 3600) return Math.floor(s / 60) + ' min ago';
    if (s < 86400) return Math.floor(s / 3600) + ' h ago'; return Math.floor(s / 86400) + ' d ago';
  }
  function beep() {
    if (!soundOn()) return;
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'sine'; o.frequency.value = 880; g.gain.value = 0.08; o.connect(g); g.connect(ctx.destination);
      o.start(); o.stop(ctx.currentTime + 0.18); setTimeout(() => ctx.close(), 400);
    } catch { /* autoplay blocked */ }
  }

  function injectBell() {
    if (document.getElementById('adm-bell')) return;
    const right = document.querySelector('.tb-right');
    if (!right) return;
    const wrap = document.createElement('div');
    wrap.className = 'adm-bell-wrap';
    wrap.innerHTML = '<button class="tb-icon-btn" id="adm-bell" title="Notifications"><i class="fas fa-bell"></i><span class="adm-badge" id="adm-badge" hidden>0</span></button><div class="adm-panel" id="adm-panel" hidden></div>';
    right.insertBefore(wrap, right.firstChild);
    wrap.querySelector('#adm-bell').onclick = (e) => { e.stopPropagation(); toggle(); };
    wrap.querySelector('#adm-panel').addEventListener('click', (e) => e.stopPropagation());
    document.addEventListener('click', () => { if (open) toggle(false); });
  }
  function alertState() {
    const p = ('Notification' in window) ? Notification.permission : 'unsupported';
    const label = p === 'granted' ? 'Alerts on for this device' : p === 'denied' ? 'Alerts blocked in browser settings' : p === 'unsupported' ? 'Alerts not supported here' : 'Turn on alerts on this device';
    return `<div class="adm-tools"><button ${p === 'granted' || p === 'denied' || p === 'unsupported' ? 'disabled' : ''} onclick="DhenoraAdminNotif.enableAlerts()"><i class="fas fa-mobile-screen"></i> ${label}</button>
      <button onclick="DhenoraAdminNotif.toggleSound()"><i class="fas ${soundOn() ? 'fa-volume-high' : 'fa-volume-xmark'}"></i> Sound ${soundOn() ? 'on' : 'off'}</button></div>`;
  }
  function render() {
    const badge = document.getElementById('adm-badge');
    if (badge) { badge.textContent = unread > 99 ? '99+' : String(unread); badge.hidden = unread === 0; }
    const panel = document.getElementById('adm-panel');
    if (!panel) return;
    const list = items.length ? items.map((n) => `<button class="adm-item ${n.readAt ? '' : 'unread'}" onclick="DhenoraAdminNotif.openItem('${E(n.id)}')">
      <span class="ai-icon"><i class="fas ${ICON[n.type] || 'fa-bell'}"></i></span><span class="ai-body"><b>${E(n.title)}</b><span>${E(n.body)}</span><em>${ago(n.createdAt)}</em></span></button>`).join('')
      : '<div class="adm-empty">No notifications yet</div>';
    panel.innerHTML = `<div class="adm-head"><b>Notifications</b>${unread ? '<button onclick="DhenoraAdminNotif.markAll()">Mark all read</button>' : ''}</div>${alertState()}<div class="adm-list">${list}</div>
      <div class="adm-foot"><a onclick="DhenoraAdminNotif.showAll()">Open notification centre</a></div>`;
  }
  function toggle(force) { open = typeof force === 'boolean' ? force : !open; const p = document.getElementById('adm-panel'); if (p) p.hidden = !open; if (open) render(); }

  async function refresh() {
    if (!hasToken() || !appVisible()) return;
    try {
      const data = await apiFetch('/admin/notifications?limit=50');
      const fresh = data.items || [];
      if (!first) {
        const newOnes = fresh.filter((n) => !known.has(n.id) && !n.readAt);
        if (newOnes.length) {
          beep();
          newOnes.slice(0, 3).forEach((n) => { try { showToast('🔔 ' + n.title + ' — ' + n.body); } catch { /* ignore */ } });
          if ('Notification' in window && Notification.permission === 'granted' && document.hidden) {
            newOnes.slice(0, 3).forEach((n) => { try { new Notification(n.title, { body: n.body, icon: '/assets/pwa-icon-192.png', tag: n.id }); } catch { /* ignore */ } });
          }
          // keep the visible lists fresh when something relevant arrived
          if (typeof syncFromBackend === 'function' && newOnes.some((n) => /^(order|payment|refund)/.test(n.type))) { try { await syncFromBackend(); if (typeof renderAll === 'function') renderAll(); } catch { /* ignore */ } }
        }
      }
      fresh.forEach((n) => known.add(n.id));
      items = fresh; unread = data.unread || 0; first = false;
      render();
      if (document.getElementById('sec-notifications')?.classList.contains('active')) drawFeed();
    } catch { /* offline / token expired: ignore */ }
  }
  function go(link) {
    const hash = String(link || '').split('#')[1] || '';
    if (hash && typeof switchSection === 'function') { switchSection(SECTION_OF[hash] || hash); }
  }
  async function openItem(id) {
    const n = items.find((x) => x.id === id);
    if (!n) return;
    if (!n.readAt) { n.readAt = new Date().toISOString(); unread = Math.max(0, unread - 1); apiFetch('/admin/notifications/read', { method: 'POST', body: JSON.stringify({ ids: [id] }) }).catch(() => {}); }
    render(); toggle(false); go(n.link);
  }
  async function markAll() {
    items.forEach((n) => { n.readAt = n.readAt || new Date().toISOString(); }); unread = 0; render();
    try { await apiFetch('/admin/notifications/read', { method: 'POST', body: JSON.stringify({ all: true }) }); } catch { /* ignore */ }
  }
  function toggleSound() { lsSet('dhenora_admin_sound', soundOn() ? 'off' : 'on'); if (soundOn()) beep(); render(); }

  function keyToBytes(b64) { const pad = '='.repeat((4 - (b64.length % 4)) % 4); const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...raw].map((c) => c.charCodeAt(0))); }
  async function enableAlerts() {
    try {
      if (!('Notification' in window)) return showToast('This browser does not support alerts', true);
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { render(); return showToast('Alerts were not allowed', true); }
      if ('serviceWorker' in navigator && 'PushManager' in window) {
        const cfg = await apiFetch('/notifications/config');
        if (cfg.pushEnabled) {
          await navigator.serviceWorker.register('/sw.js');
          const reg = await navigator.serviceWorker.ready;
          const sub = (await reg.pushManager.getSubscription()) || await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(cfg.vapidPublicKey) });
          await apiFetch('/admin/notifications/push/subscribe', { method: 'POST', body: JSON.stringify({ subscription: sub.toJSON() }) });
          showToast('Alerts are on. You will be notified even when this tab is closed.');
        } else showToast('Alerts on while this tab is open. Add the VAPID keys on Render for background alerts.');
      }
      render();
    } catch (e) { showToast(e.message || 'Could not turn on alerts', true); }
  }

  // ---- Notification centre + campaign sender (section) --------------------
  function drawFeed() {
    const el = document.getElementById('admNotifFeed');
    if (!el) return;
    el.innerHTML = items.length ? items.map((n) => `<div class="nf-row ${n.readAt ? '' : 'unread'}"><span class="ai-icon"><i class="fas ${ICON[n.type] || 'fa-bell'}"></i></span>
      <div><b>${E(n.title)}</b><div class="cell-muted">${E(n.body)}</div></div><span class="cell-muted">${new Date(n.createdAt).toLocaleString('en-IN')}</span></div>`).join('') : '<div class="empty-state" style="padding:24px"><h3>No notifications yet</h3></div>';
  }
  async function loadCampaigns() {
    const el = document.getElementById('admCampaignHistory');
    if (!el) return;
    try {
      const { campaigns } = await apiFetch('/admin/notifications/campaigns');
      el.innerHTML = campaigns.length ? campaigns.map((c) => `<tr><td>${new Date(c.created_at).toLocaleString('en-IN')}</td><td><span class="badge-pill badge-confirmed">${E(c.kind)}</span></td><td><b>${E(c.title)}</b><div class="cell-muted">${E(c.body)}</div></td><td>${E(c.audience)}</td><td>${c.recipients}</td><td><button class="icon-action danger" title="Delete (removes it from customers' lists)" onclick="DhenoraAdminNotif.deleteCampaign('${E(c.id)}')"><i class="fas fa-trash"></i></button></td></tr>`).join('')
        : '<tr><td colspan="6"><div class="empty-state" style="padding:20px"><h3>No campaigns sent yet</h3></div></td></tr>';
    } catch (e) { el.innerHTML = `<tr><td colspan="6" class="cell-muted">${E(e.message || 'Could not load campaigns')}</td></tr>`; }
  }
  async function sendCampaign() {
    const val = (id) => (document.getElementById(id) || {}).value || '';
    const body = { kind: val('ncKind'), audience: val('ncAudience'), title: val('ncTitle').trim(), body: val('ncBody').trim(), link: val('ncLink').trim() };
    if (body.title.length < 3 || body.body.length < 3) return showToast('Enter a title and a message', true);
    if (!confirm(`Send this ${body.kind} to ${({ all: 'ALL customers and visitors', members: 'Plus members', buyers: 'past buyers', new: 'customers who joined in the last 30 days' })[body.audience]}?`)) return;
    try {
      const res = await apiFetch('/admin/notifications/campaigns', { method: 'POST', body: JSON.stringify(body) });
      showToast(`Sent to ${res.campaign.recipients} customer(s). Push goes out within seconds.`);
      ['ncTitle', 'ncBody', 'ncLink'].forEach((id) => { const e = document.getElementById(id); if (e) e.value = ''; });
      loadCampaigns();
    } catch (e) { showToast(e.message || 'Could not send', true); }
  }
  async function deleteCampaign(id) {
    if (!confirm('Delete this campaign? It disappears from customers\' notification lists.')) return;
    try { await apiFetch('/admin/notifications/campaigns/' + encodeURIComponent(id), { method: 'DELETE' }); loadCampaigns(); } catch (e) { showToast(e.message || 'Could not delete', true); }
  }
  function showAll() { toggle(false); if (typeof switchSection === 'function') switchSection('notifications'); }
  function loadSection() { refresh(); drawFeed(); loadCampaigns(); }
  function preview() {
    const t = (document.getElementById('ncTitle') || {}).value || 'Your title'; const b = (document.getElementById('ncBody') || {}).value || 'Your message appears here';
    const el = document.getElementById('ncPreview'); if (el) el.innerHTML = `<b>${E(t)}</b><span>${E(b)}</span>`;
  }

  function start() {
    injectBell();
    clearInterval(timer);
    timer = setInterval(refresh, 20_000);
    setTimeout(refresh, 1500);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
    window.addEventListener('hashchange', () => { const h = location.hash.replace('#', ''); if (h && document.getElementById('sec-' + h) && typeof switchSection === 'function' && appVisible()) switchSection(h); });
  }
  window.DhenoraAdminNotif = { openItem, markAll, toggleSound, enableAlerts, showAll, loadSection, sendCampaign, deleteCampaign, preview, refresh };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
