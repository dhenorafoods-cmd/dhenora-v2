(function (global) {
  async function renderOrders() {
    const el = document.getElementById('orders-content');
    if (!el) return;
    if (!state.user) {
      el.innerHTML = '<p class="empty-state">' + (typeof t==='function'?t('orders_signin'):'Sign in to view orders.') + ' <button class="btn-primary" onclick="openAuth(\'login\')">' + (typeof t==='function'?t('sign_in'):'Sign in') + '</button></p>';
      return;
    }
    el.innerHTML = '<p>' + (typeof t==='function'?t('loading'):'Loading…') + '</p>';
    try {
      const data = await apiFetch('/orders/mine');
      const orders = data.orders || data || [];
      if (!orders.length) {
        el.innerHTML = '<p class="empty-state">' + (typeof t==='function'?t('orders_empty'):'No orders yet.') + '</p>';
        return;
      }
      el.innerHTML = orders.map((o) => `
        <div class="order-card">
          <div><strong>${esc(o.id || o.order_id || '')}</strong> · ${esc(o.status || '')}</div>
          <div>${formatINR(o.total || o.grand_total || 0)} · ${esc(o.created_at || o.createdAt || '')}</div>
        </div>`).join('');
    } catch (e) {
      el.innerHTML = '<p class="empty-state">' + esc(e.message || 'Could not load orders') + '</p>';
    }
  }

  function renderRefer() {
    const codeEl = document.getElementById('refer-code-display');
    if (codeEl && state.user) codeEl.textContent = state.user.referralCode || '—';
  }

  function copyReferralCode() {
    const code = state.user && state.user.referralCode;
    if (!code) return showToast('Sign in to get a referral code', true);
    navigator.clipboard?.writeText(code).then(() => showToast('Copied ' + code)).catch(() => showToast(code));
  }

  global.renderOrders = renderOrders;
  global.renderRefer = renderRefer;
  global.copyReferralCode = copyReferralCode;
})(window);
