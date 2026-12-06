async function renderOrders() {
  const el = document.getElementById('orders-content');
  if (!el) return;

  if (state.user && localStorage.getItem('dhenora_auth_token')) {
    try {
      const res = await apiFetch('/orders/my');
      if (Array.isArray(res.orders)) {
        state.orders = res.orders;
        saveState();
      }
    } catch {}
  }

  if (!state.orders.length) {
    el.innerHTML = `<div class="empty-state">
      <i class="fas fa-box-open"></i>
      <h3>No orders yet</h3>
      <p>Your first jar of Dhenora ghee is one tap away.</p>
      <button class="btn-outline" onclick="showPage('shop')">Start Shopping</button>
    </div>`;
    return;
  }

  el.innerHTML = state.orders.map((o) => {
    const items = (o.items || []).map((it) => `
      <div class="order-detail-item">
        <div>
          <div class="odi-name">${esc(it.name)}</div>
          <div class="odi-meta">${esc(it.size)} × ${it.qty}</div>
        </div>
        <div class="odi-price">${fmtINR(it.price * it.qty)}</div>
      </div>`).join('');
    const date = new Date(o.date).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
    const addr = o.address || {};
    return `
      <div class="order-detail-card">
        <div class="order-detail-head">
          <div>
            <div class="odh-id">#${esc(o.id)}</div>
            <div class="odh-date">${esc(date)}</div>
          </div>
          <div class="order-status ${o.status === 'Delivered' ? 'delivered' : ''}">${esc(o.status)}</div>
        </div>
        <div class="order-detail-grid">
          <div class="order-detail-section">
            <h4><i class="fas fa-box"></i> Items</h4>
            ${items}
            <div class="order-detail-totals">
              <div class="sum-row"><span>Subtotal</span><b>${fmtINR(o.subtotal)}</b></div>
              ${o.discount ? `<div class="sum-row discount"><span>Discount</span><b>− ${fmtINR(o.discount)}</b></div>` : ''}
              ${o.walletUsed ? `<div class="sum-row discount"><span>Wallet</span><b>− ${fmtINR(o.walletUsed)}</b></div>` : ''}
              <div class="sum-row"><span>Shipping</span><b>${o.shipping === 0 ? 'FREE' : fmtINR(o.shipping)}</b></div>
              <div class="total-row"><span>Total</span><b>${fmtINR(o.total)}</b></div>
            </div>
          </div>
          <div class="order-detail-section">
            <h4><i class="fas fa-location-dot"></i> Shipping</h4>
            <div class="shipping-info">
              <div class="si-row"><span>Name</span><b>${esc(addr.name || '—')}</b></div>
              <div class="si-row"><span>Phone</span><b>${esc(addr.phone || '—')}</b></div>
              <div class="si-row"><span>Address</span><b>${esc(addr.address || '')}${addr.city ? ', ' + esc(addr.city) : ''}${addr.pincode ? ' — ' + esc(addr.pincode) : ''}</b></div>
              <div class="si-row"><span>Method</span><b>${o.shippingMode === 'SELF_DELIVERY' ? 'Self-delivery' : 'Shadowfax courier'}</b></div>
              <div class="si-row"><span>Payment</span><b>${esc(o.payment || 'COD')}${o.paid ? ' · Paid' : ' · Pay on delivery'}</b></div>
              ${o.tracking && o.tracking.trackingId ? `<div class="si-row"><span>AWB</span><b>${esc(o.tracking.trackingId)}</b></div>` : ''}
            </div>
            <div class="order-actions">
              <a class="btn-outline" href="/track.html?orderId=${encodeURIComponent(o.id)}"><i class="fas fa-truck"></i> Track</a>
              <button class="btn-outline" onclick="copyText('${esc(o.id)}')"><i class="fas fa-copy"></i> Copy ID</button>
              <a class="btn-outline" href="https://wa.me/message/2B2AH7JDPJPPF1" target="_blank" rel="noopener noreferrer"><i class="fab fa-whatsapp"></i> Support</a>
            </div>
          </div>
        </div>
      </div>`;
  }).join('');
}

function renderRefer() {
  const codeEl = document.getElementById('refer-code');
  const walletEl = document.getElementById('refer-wallet');
  const code = (state.user && state.user.referralCode) || 'Sign in to see code';
  if (codeEl) codeEl.textContent = code;
  if (walletEl) walletEl.textContent = fmtINR(state.wallet || 0);
  const wWrap = document.getElementById('refer-withdraw-wrap');
  if (wWrap) {
    const bal = state.wallet || 0;
    wWrap.innerHTML = bal >= 200
      ? '<button type="button" class="wc-withdraw" onclick="openWithdrawModal()"><i class="fas fa-arrow-up-from-bracket"></i> Withdraw (UPI / Bank)</button>'
      : '<div class="wc-hint">Withdrawal available at ₹200+ (UPI or Bank Account)</div>';
  }
  const dash = document.getElementById('refer-dashboard');
  if (!dash) return;
  if (!state.user || !state.user.referralCode) {
    dash.innerHTML = '<h3>Your Referral Dashboard</h3><p style="font-size:0.84rem;color:var(--muted);">Sign in to track the friends you refer (User B, C, D…) and your 5% reward on each of their orders.</p><button class="btn-outline" style="margin-top:12px;" onclick="openAuth(\'login\')">Sign In to View</button>';
    return;
  }
  const myCode = state.user.referralCode;
  const refOrders = (state.orders || []).filter((o) => o.referredBy === myCode && o.status !== 'Draft');
  const activeOrders = refOrders.filter((o) => o.status !== 'Cancelled');
  const uniqueFriends = new Set(activeOrders.map((o) => (o.address && o.address.phone) || (o.address && o.address.name) || o.id));
  const creditedAmt = activeOrders.filter((o) => o.referralCredited || o.status === 'Delivered').reduce((s, o) => s + (o.referrerRewardAmount || Math.round((o.total || 0) * 0.05)), 0);
  const pendingAmt = activeOrders.filter((o) => !o.referralCredited && o.status !== 'Delivered').reduce((s, o) => s + (o.referrerRewardAmount || Math.round((o.total || 0) * 0.05)), 0);

  const rowsHtml = refOrders.length ? refOrders.map((o) => {
    const rew = o.referrerRewardAmount || Math.round((o.total || 0) * 0.05);
    const isCanc = o.status === 'Cancelled';
    const isCred = !isCanc && (o.referralCredited || o.status === 'Delivered');
    const pill = isCanc ? '<span class="ref-pill canc">Cancelled</span>' : isCred ? '<span class="ref-pill ok">Credited</span>' : '<span class="ref-pill pend">Pending Delivery</span>';
    const friendName = (o.address && o.address.name) || 'Referred Friend';
    const friendPhone = (o.address && o.address.phone) ? ' (' + esc(o.address.phone) + ')' : '';
    return `<tr>
      <td><b>${esc(friendName)}</b><span style="color:var(--muted);font-size:0.75rem;">${friendPhone}</span></td>
      <td>#${esc(o.id)}<div style="font-size:0.72rem;color:var(--muted);">${new Date(o.date).toLocaleDateString('en-IN')}</div></td>
      <td>${fmtINR(o.total)}</td>
      <td style="font-weight:700;color:#2E7D32;">${fmtINR(rew)}</td>
      <td>${pill}</td>
    </tr>`;
  }).join('') : '';

  dash.innerHTML = `
    <h3>Your Referral Dashboard</h3>
    <div class="refer-kpis">
      <div class="refer-kpi"><span>Referred Friends</span><b>${uniqueFriends.size}</b></div>
      <div class="refer-kpi"><span>Referral Orders</span><b>${activeOrders.length}</b></div>
      <div class="refer-kpi"><span>5% Credited</span><b style="color:#2E7D32;">${fmtINR(creditedAmt)}</b></div>
      <div class="refer-kpi"><span>Pending Delivery</span><b style="color:#B26A00;">${fmtINR(pendingAmt)}</b></div>
    </div>
    ${refOrders.length ? `
      <div class="refer-table-wrap">
        <table class="refer-table">
          <thead><tr><th>Referred Customer</th><th>Order</th><th>Order Total</th><th>Your 5% Reward</th><th>Status</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>` : `<p style="font-size:0.84rem;color:var(--muted);">No referral orders yet. Share your code <b>${esc(myCode)}</b>—whenever friends B, C, or D order, your 5% reward per order will appear here.</p>`}`;
}

function copyReferralCode() {
  const code = state.user && state.user.referralCode;
  if (!code) return showToast('Sign in to get your referral code', true);
  copyText(code);
}

function shareReferWhatsApp() {
  const code = state.user && state.user.referralCode;
  if (!code) return showToast('Sign in to get your referral code', true);
  const msg = `Hey! I'm using Dhenora for pure A2 bilona ghee. Order with my referral code *${code}* here: ${window.location.origin}/?ref=${code}`;
  window.open(`https://wa.me/?text=${encodeURIComponent(msg)}`, '_blank', 'noopener,noreferrer');
}

function shareReferNative() {
  const code = state.user && state.user.referralCode;
  if (!code) return showToast('Sign in to get your referral code', true);
  const url = `${window.location.origin}/?ref=${code}`;
  const msg = `Order pure A2 bilona ghee from Dhenora using my referral code ${code}: ${url}`;
  if (navigator.share) {
    navigator.share({ title: 'Dhenora Refer & Earn — 5% Cashback', text: msg, url }).catch(() => {});
  } else {
    copyText(msg);
    showToast('Link copied — paste it anywhere');
  }
}

function toggleWithdrawMethod() {
  const m = document.getElementById('withdraw-method')?.value || 'UPI';
  const upiG = document.getElementById('withdraw-upi-group');
  const bankG = document.getElementById('withdraw-bank-group');
  if (upiG) upiG.style.display = m === 'UPI' ? '' : 'none';
  if (bankG) bankG.style.display = m === 'BANK' ? '' : 'none';
}

function openWithdrawModal() {
  const balance = state.wallet || 0;
  if (balance < 200) return showToast('Minimum withdrawal is ₹200', true);
  const note = document.getElementById('withdraw-available-note');
  if (note) note.innerHTML = `<b>${fmtINR(balance)}</b> available in your wallet. Minimum withdrawal: ₹200.`;
  document.getElementById('withdraw-amount').value = '';
  document.getElementById('withdraw-upi').value = '';
  if (document.getElementById('withdraw-holder')) document.getElementById('withdraw-holder').value = '';
  if (document.getElementById('withdraw-acc')) document.getElementById('withdraw-acc').value = '';
  if (document.getElementById('withdraw-ifsc')) document.getElementById('withdraw-ifsc').value = '';
  toggleWithdrawMethod();
  openModal('withdraw-modal');
}

async function submitWithdraw() {
  const amount = parseFloat(document.getElementById('withdraw-amount').value);
  const method = document.getElementById('withdraw-method')?.value || 'UPI';
  const balance = state.wallet || 0;

  if (!amount || Number.isNaN(amount)) return showToast('Enter an amount', true);
  if (amount < 200) return showToast('Minimum withdrawal is ₹200', true);
  if (amount > balance) return showToast('Amount exceeds wallet balance', true);

  const req = {
    id: 'WD-' + Date.now().toString().slice(-6),
    date: new Date().toISOString(),
    customerName: (state.user && state.user.name) || 'Dhenora Customer',
    phone: (state.user && state.user.phone) || '',
    amount,
    method,
    status: 'Pending'
  };

  if (method === 'UPI') {
    const upi = document.getElementById('withdraw-upi').value.trim();
    if (!upi || !upi.includes('@') || upi.length < 5) return showToast('Enter a valid UPI ID', true);
    req.upiId = upi;
  } else {
    const holder = document.getElementById('withdraw-holder').value.trim();
    const acc = document.getElementById('withdraw-acc').value.trim();
    const ifsc = document.getElementById('withdraw-ifsc').value.trim().toUpperCase();
    if (!holder || acc.length < 6 || ifsc.length < 8) return showToast('Complete bank account details', true);
    req.accountHolder = holder;
    req.accountNumber = acc;
    req.ifsc = ifsc;
  }

  try {
    await apiFetch('/wallet/withdraw', { method: 'POST', body: JSON.stringify(req) });
    state.wallet = Math.max(0, balance - amount);
    state.walletWithdrawn = (state.walletWithdrawn || 0) + amount;
    state.withdrawRequests = state.withdrawRequests || [];
    state.withdrawRequests.unshift(req);
    saveState();
    closeModal('withdraw-modal');
    showToast(`₹${amount} withdrawal requested via ${method}. Credited within 24 hours.`);
    renderAccount();
    renderRefer();
  } catch (err) {
    showToast(err.message || 'Withdrawal request failed', true);
  }
}