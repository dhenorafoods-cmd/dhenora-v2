let authMode = 'login';

function openAuth(mode) {
  authMode = mode || 'login';
  updateAuthModeUI();
  openModal('auth-modal');
}
function toggleAuthMode() {
  authMode = authMode === 'login' ? 'signup' : 'login';
  updateAuthModeUI();
}
function updateAuthModeUI() {
  const signup = authMode === 'signup';
  document.querySelectorAll('.auth-signup-only').forEach(el => { el.style.display = signup ? '' : 'none'; });
  document.querySelectorAll('.auth-login-only').forEach(el => { el.style.display = signup ? 'none' : ''; });
  const title = document.getElementById('auth-title');
  const sub = document.getElementById('auth-sub');
  const btn = document.getElementById('auth-submit-btn');
  if (title) title.textContent = signup ? 'Create Account' : 'Welcome Back';
  if (sub) sub.textContent = signup ? 'Create your DHENORA account using your details and password.' : 'Sign in using your email, username or mobile number and password.';
  if (btn) btn.textContent = signup ? 'Create Account' : 'Sign In';
  const switchText = document.getElementById('auth-switch-text');
  const switchLink = document.getElementById('auth-switch-link');
  if (switchText) switchText.textContent = signup ? 'Already have an account?' : 'New here?';
  if (switchLink) switchLink.textContent = signup ? 'Sign in' : 'Create account';
}
function togglePw(id, btn) {
  const el = document.getElementById(id); if (!el) return;
  const show = el.type === 'password'; el.type = show ? 'text' : 'password';
  if (btn) btn.innerHTML = `<i class="fas fa-eye${show ? '-slash' : ''}"></i>`;
}
function pwChecks(p) {
  return { len:p.length>=8, upper:/[A-Z]/.test(p), lower:/[a-z]/.test(p), num:/\d/.test(p), sym:/[^A-Za-z0-9]/.test(p) };
}
function updatePwUI() {
  const pw = document.getElementById('auth-password')?.value || '';
  const pw2 = document.getElementById('auth-password2')?.value || '';
  const checks = pwChecks(pw), score = Object.values(checks).filter(Boolean).length;
  const bar = document.getElementById('pw-meter-bar'), label = document.getElementById('pw-meter-label');
  if (bar) { bar.style.width = `${score*20}%`; bar.style.background = score<=2?'#c0392b':score===3?'#e67e22':score===4?'#f1c40f':'#2e7d32'; }
  if (label) label.textContent = ['', 'Very weak', 'Weak', 'Fair', 'Strong', 'Very strong'][score];
  document.querySelectorAll('#pw-rules li').forEach(li => li.classList.toggle('ok', !!checks[li.dataset.rule]));
  const match = document.getElementById('pw-match-msg');
  if (match) { match.textContent = !pw2?'':pw===pw2?'✓ Passwords match':'✗ Passwords do not match'; match.className = 'pw-match'+(pw2?(pw===pw2?' ok':' bad'):''); }
}
async function doAuth() {
  const button = document.getElementById('auth-submit-btn');
  const password = document.getElementById('auth-password')?.value || '';
  const signup = authMode === 'signup';
  if (button) button.disabled = true;
  try {
    let result;
    if (signup) {
      const name = document.getElementById('auth-name')?.value.trim() || '';
      const username = (document.getElementById('auth-username')?.value || '').trim().toLowerCase();
      const phone = (document.getElementById('auth-phone')?.value || '').replace(/\D/g,'').slice(-10);
      const email = (document.getElementById('auth-email')?.value || '').trim().toLowerCase();
      const referralCode = (document.getElementById('auth-ref')?.value || '').trim().toUpperCase() || null;
      const acceptedTerms = !!document.getElementById('auth-terms')?.checked;
      if (name.length < 2) throw new Error('Enter your full name.');
      if (!/^[a-z0-9._]{3,24}$/.test(username)) throw new Error('Username must be 3–24 characters: letters, numbers, dot or underscore.');
      if (!/^[6-9]\d{9}$/.test(phone)) throw new Error('Enter a valid 10-digit Indian mobile number.');
      if (!/^[^\s@]+@gmail\.com$/i.test(email)) throw new Error('Enter a valid Gmail address.');
      const checks = pwChecks(password);
      if (!Object.values(checks).every(Boolean)) throw new Error('Password must have 8+ characters, uppercase, lowercase, a number and a symbol.');
      if (password !== (document.getElementById('auth-password2')?.value || '')) throw new Error('Passwords do not match.');
      if (!acceptedTerms) throw new Error('Please accept the Terms and Privacy Policy.');
      result = await apiFetch('/auth/register', { method:'POST', body:JSON.stringify({ name, username, phone, email, password, referralCode, acceptedTerms }) });
    } else {
      const identifier = (document.getElementById('auth-identifier')?.value || '').trim();
      if (!identifier || password.length < 8) throw new Error('Enter your email, username or mobile number and password.');
      result = await apiFetch('/auth/login', { method:'POST', body:JSON.stringify({ identifier, password }) });
    }
    if (!result?.token || !result?.user) throw new Error('The server did not return a valid customer session.');
    localStorage.setItem('dhenora_auth_token', result.token);
    state.user = result.user;
    state.referredBy = result.user.referredBy || state.referredBy || null;
    try {
      const [orders, wallet, referrals] = await Promise.all([
        apiFetch('/orders/mine'), apiFetch('/wallet/me'), apiFetch('/wallet/referrals').catch(()=>({orders:[]}))
      ]);
      state.orders = orders.orders || [];
      state.wallet = Number(wallet.balance || 0);
      if (typeof wallet.earned === 'number') state.walletEarned = wallet.earned;
      if (typeof wallet.used === 'number') state.walletUsed = wallet.used;
      if (typeof wallet.withdrawn === 'number') state.walletWithdrawn = wallet.withdrawn;
      state.walletTransactions = Array.isArray(wallet.transactions) ? wallet.transactions : [];
      state.referralOrders = referrals.orders || [];
    } catch (syncError) { console.warn('Customer profile refresh incomplete:', syncError.message); }
    state.isPlus = !!result.user.isPlus;
    saveState(); closeModal('auth-modal');
    showToast(signup ? 'Your DHENORA account has been created.' : `Welcome back, ${(result.user.name || 'Customer').split(' ')[0]}!`);
    updateSubBanner(); renderAccount(); renderRefer(); renderCart(); updateHeaderBadges();
  } catch (error) {
    showToast(error.message || 'Could not sign in. Please try again.', true);
  } finally { if (button) button.disabled = false; }
}
async function requestPasswordReset() {
  const email = (window.prompt('Enter the Gmail address linked to your DHENORA account:') || '').trim().toLowerCase();
  if (!email) return;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return showToast('Enter a valid email address.', true);
  try {
    const result = await apiFetch('/auth/password/forgot', { method:'POST', body:JSON.stringify({ email }) });
    showToast(result.message || 'If the account exists, DHENORA support will share a secure reset link.');
  } catch (error) { showToast(error.message || 'Could not request a password reset.', true); }
}

async function refreshWalletBalance(options = {}) {
  if (!state.user || !localStorage.getItem('dhenora_auth_token')) return null;
  try {
    const wallet = await apiFetch('/wallet/me', { cache: 'no-store' });
    state.wallet = Math.max(0, Number(wallet.balance || 0));
    if (state.wallet <= 0) state.useWallet = false;
    if (typeof wallet.walletBalance === 'number') state.walletLedgerBalance = wallet.walletBalance;
    if (typeof wallet.pendingWithdrawals === 'number') state.walletPendingWithdrawals = wallet.pendingWithdrawals;
    if (typeof wallet.earned === 'number') state.walletEarned = wallet.earned;
    if (typeof wallet.used === 'number') state.walletUsed = wallet.used;
    if (typeof wallet.withdrawn === 'number') state.walletWithdrawn = wallet.withdrawn;
    state.walletTransactions = Array.isArray(wallet.transactions) ? wallet.transactions : [];
    state.walletCreditLots = Array.isArray(wallet.creditLots) ? wallet.creditLots : [];
    saveState();
    if (options.render !== false) {
      renderCart();
      renderAccount();
      if (typeof renderRefer === 'function') renderRefer();
    }
    return wallet;
  } catch (error) {
    console.warn('Wallet balance refresh failed:', error.message);
    return null;
  }
}

function formatWalletTxCategory(category) {
  const map = {
    referral_reward: 'Referral',
    order_redemption: 'Order',
    order_related: 'Order',
    refund: 'Refund',
    expiry: 'Expired',
    withdrawal: 'Withdrawal',
    adjustment: 'Adjustment',
    credit: 'Credit',
    debit: 'Debit'
  };
  return map[category] || 'Wallet';
}

function renderWalletTransactionRows(transactions) {
  if (!transactions || !transactions.length) {
    return `<div class="wallet-tx-empty">No wallet transactions yet. Referral rewards and order redemptions will appear here.</div>`;
  }
  return `<div class="wallet-tx-list">
    ${transactions.slice(0, 30).map((tx) => {
      const credit = tx.type === 'credit';
      const amt = Number(tx.amount || 0);
      const when = typeof fmtDateTime === 'function' ? fmtDateTime(tx.createdAt || tx.date) : (tx.date || '');
      const orderBit = tx.orderId ? `<span class="wallet-tx-order">#${esc(tx.orderId)}</span>` : '';
      return `<div class="wallet-tx-row ${credit ? 'credit' : 'debit'}">
        <div class="wallet-tx-main">
          <div class="wallet-tx-reason">${esc(tx.reason || formatWalletTxCategory(tx.category))}</div>
          <div class="wallet-tx-meta">
            <span class="wallet-tx-cat">${esc(formatWalletTxCategory(tx.category))}</span>
            ${orderBit}
            <span class="wallet-tx-date">${esc(when)}</span>
          </div>
        </div>
        <div class="wallet-tx-amount">${credit ? '+' : '−'} ${fmtINR(amt)}</div>
      </div>`;
    }).join('')}
  </div>`;
}

async function signOut() {
  try { if (localStorage.getItem('dhenora_auth_token')) await apiFetch('/auth/logout', { method: 'POST' }); }
  catch (error) { console.warn('Server logout could not be confirmed:', error.message); }
  state.user = null; state.orders = []; state.wallet = 0; state.useWallet = false; state.walletTransactions = []; state.walletEarned = 0; state.walletUsed = 0; state.walletWithdrawn = 0;
  localStorage.removeItem('dhenora_auth_token'); saveState();
  showToast('Signed out'); renderAccount(); renderRefer(); renderCart(); updateHeaderBadges();
}

async function signOutAllDevices() {
  if (!confirm('Sign out of DHENORA on every device? You will need to sign in again here.')) return;
  try {
    await apiFetch('/auth/logout-all', { method: 'POST' });
    state.user = null; state.orders = []; state.wallet = 0; state.useWallet = false; state.walletTransactions = []; state.walletEarned = 0; state.walletUsed = 0; state.walletWithdrawn = 0;
    localStorage.removeItem('dhenora_auth_token'); saveState();
    showToast('All devices have been signed out.');
    renderAccount(); renderRefer(); renderCart(); updateHeaderBadges();
  } catch (error) { showToast(error.message || 'Could not sign out all devices.', true); }
}

function renderAccount() {
  const el = document.getElementById('account-content');
  if (!el) return;
  if (!state.user) {
    el.innerHTML = `<div class="empty-state">
      <i class="far fa-user"></i>
      <h3>Welcome to Dhenora</h3>
      <p>Sign in with your WhatsApp number to sync your wallet, orders and saved addresses.</p>
      <button class="btn-primary" style="max-width:280px;margin:0 auto;" onclick="openAuth('login')">
        <i class="fas fa-sign-in-alt"></i> Sign In / Create Account
      </button>
    </div>`;
    return;
  }

  const initials = (state.user.name || 'D').trim().charAt(0).toUpperCase();
  const savedHtml = state.savedAddress ? `
    <div class="saved-addr-card">
      <div class="sac-head">
        <span class="sac-title"><i class="fas fa-location-dot"></i> Saved Address</span>
        <button class="sa-edit" onclick="openAddressModal()">Edit</button>
      </div>
      <div class="sac-body">
        <b>${esc(state.savedAddress.name)}</b><br>
        ${esc(state.savedAddress.address)}, ${esc(state.savedAddress.city)} — ${esc(state.savedAddress.pincode)}
        <div class="sac-phone">+91 ${esc(state.savedAddress.phone)}</div>
      </div>
    </div>` : `<button class="btn-outline" style="width:100%;margin-top:14px;" onclick="openAddressModal()">Add Delivery Address</button>`;

  const wEarned = state.walletEarned || 0;
  const wUsed = state.walletUsed || 0;
  const wWithdrawn = state.walletWithdrawn || 0;
  const wBalance = state.wallet || 0;
  const canWithdraw = wBalance >= 200;

  el.innerHTML = `<div class="account-grid">
    <div class="profile-card">
      <div class="profile-avatar">${esc(initials)}</div>
      <h3>${esc(state.user.name || 'Dhenora Customer')}</h3>
      <div class="pc-email">+91 ${esc(state.user.phone || '')}</div>
      <button class="btn-outline" style="width:100%;" onclick="signOut()"><i class="fas fa-sign-out-alt"></i> Sign Out</button>
      <button class="btn-outline" style="width:100%;margin-top:8px;" onclick="signOutAllDevices()"><i class="fas fa-shield-alt"></i> Sign Out All Devices</button>
      <div class="wallet-card">
        <div class="wc-label">Wallet Balance</div>
        <div class="wc-amt">${fmtINR(wBalance)}</div>
        <div class="wc-breakdown">
          <div><span>Earned</span><b>${fmtINR(wEarned)}</b></div>
          <div><span>Used</span><b>${fmtINR(wUsed)}</b></div>
          <div><span>Withdrawn</span><b>${fmtINR(wWithdrawn)}</b></div>
        </div>
        ${canWithdraw
          ? `<button class="wc-withdraw" onclick="openWithdrawModal()"><i class="fas fa-arrow-up-from-bracket"></i> Withdraw</button>`
          : `<div class="wc-hint">Withdrawal available at ₹200+</div>`}
      </div>
      <div class="wallet-tx-panel">
        <div class="wallet-tx-head">
          <h4><i class="fas fa-list"></i> Wallet transactions</h4>
          <button type="button" class="btn-outline wallet-tx-refresh" onclick="refreshWalletBalance({ render: true })">Refresh</button>
        </div>
        ${renderWalletTransactionRows(state.walletTransactions || [])}
      </div>
      ${savedHtml}
    </div>
    <div>
      <h3 class="section-title" style="text-align:left;margin-bottom:16px;">Recent Orders</h3>
      ${state.orders.length ? state.orders.slice(0, 5).map((o) => `
        <div class="order-card">
          <div class="order-head">
            <div class="oh-id">#${esc(o.id)}</div>
            <div class="order-status ${o.status === 'Delivered' ? 'delivered' : ''}">${esc(o.status)}</div>
          </div>
          <div class="order-items">${o.items.map((i) => `${esc(i.name)} ${esc(i.size)} × ${i.qty}`).join('<br>')}</div>
          <div class="order-foot">
            <span style="color:var(--muted);">${new Date(o.date).toLocaleDateString('en-IN')}</span>
            <b>${fmtINR(o.total)}</b>
          </div>
        </div>`).join('') : `<div class="empty-state"><i class="fas fa-box-open"></i><h3>No orders yet</h3><button class="btn-outline" onclick="showPage('shop')">Shop Now</button></div>`}
    </div>
  </div>`;
}

function openAddressModal() {
  const s = state.savedAddress || {};
  const setVal = (id, v) => { const el = document.getElementById(id); if (el) el.value = v || ''; };
  setVal('ad-name', s.name || (state.user && state.user.name) || '');
  setVal('ad-phone', s.phone || (state.user && state.user.phone) || '');
  setVal('ad-address', s.address);
  setVal('ad-city', s.city);
  setVal('ad-pincode', s.pincode);
  openModal('address-modal');
}

function saveAddressFromModal() {
  const name = document.getElementById('ad-name').value.trim();
  const phone = document.getElementById('ad-phone').value.trim();
  const address = document.getElementById('ad-address').value.trim();
  const city = document.getElementById('ad-city').value.trim();
  const pincode = document.getElementById('ad-pincode').value.trim();
  if (!name || !/^\d{10}$/.test(phone) || !address || !city || !/^\d{6}$/.test(pincode)) {
    return showToast('Please complete all fields correctly', true);
  }
  state.savedAddress = { ...(state.savedAddress || {}), name, phone, address, city, pincode };
  saveState();
  closeModal('address-modal');
  showToast('Address saved');
  renderAccount();
}

function openSubModal() {
  openModal('sub-modal');
}

function updateSubBanner() {
  const banner = document.getElementById('sub-banner');
  const badge = document.getElementById('sub-badge');
  const title = document.getElementById('sub-title');
  const desc = document.getElementById('sub-desc');
  const btn = document.getElementById('sub-btn');
  if (!banner) return;
  if (state.isPlus) {
    banner.classList.add('sub-banner-active');
    if (badge) badge.textContent = 'Plus Active';
    if (title) title.innerHTML = 'You save 5% <em>on every order</em>';
    if (desc) desc.textContent = 'Your Dhenora Plus membership is active. Enjoy free shipping and priority support.';
    if (btn) { btn.textContent = 'Active'; btn.disabled = true; }
  } else {
    banner.classList.remove('sub-banner-active');
    if (badge) badge.textContent = 'Dhenora Plus';
    if (title) title.innerHTML = 'Save 5% On <em>Every Order</em>';
    if (desc) desc.textContent = 'Join Dhenora Plus for ₹499/year — extra 5% off, free shipping & priority support.';
    if (btn) { btn.textContent = 'Join Plus'; btn.disabled = false; }
  }
}

async function joinPlus() {
  if (!state.user) {
    closeModal('sub-modal');
    showToast('Please sign in first to join Dhenora Plus', true);
    return openAuth('login');
  }
  const btn = document.getElementById('sub-join-btn');
  if (btn) { btn.disabled = true; btn.textContent = 'Activating...'; }
  try {
    await apiFetch('/subscriptions/plus', {
      method: 'POST',
      body: JSON.stringify({ phone: state.user.phone, amount: 499 })
    });
    state.isPlus = true;
    saveState();
    closeModal('sub-modal');
    showToast('Welcome to Dhenora Plus! 5% off every order.');
    updateSubBanner();
  } catch (err) {
    showToast(err.message || 'Subscription activation failed', true);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Join Dhenora Plus'; }
  }
}