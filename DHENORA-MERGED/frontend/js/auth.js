let authMode = 'login';

function generateReferralCode(name) {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  const surname = parts.length > 1 ? parts[parts.length - 1] : (parts[0] || 'DHEN');
  const first4 = surname.substring(0, 4).toUpperCase().padEnd(4, 'X');
  const random = Math.floor(100 + Math.random() * 900);
  return first4 + random;
}

function getGoogleClientId() {
  try {
    const prefs = JSON.parse(localStorage.getItem('dhenora_preferences') || '{}') || {};
    if (prefs.googleClientId) return prefs.googleClientId.trim();
  } catch {}
  return (window.DHENORA_CONFIG && window.DHENORA_CONFIG.GOOGLE_CLIENT_ID) || window.__googleClientId || '';
}

function decodeJwtPayload(token) {
  const base64Url = token.split('.')[1];
  const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
  const jsonPayload = decodeURIComponent(
    atob(base64).split('').map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)).join('')
  );
  return JSON.parse(jsonPayload);
}

function openAuth(mode) {
  authMode = mode || 'login';
  updateAuthModeUI();
  openModal('auth-modal');
  setTimeout(initGoogleSignInUI, 80);
}

function toggleAuthMode() {
  authMode = authMode === 'login' ? 'signup' : 'login';
  updateAuthModeUI();
}

function updateAuthModeUI() {
  const isSignup = authMode === 'signup';
  document.querySelectorAll('.auth-signup-only').forEach((el) => {
    el.style.display = isSignup ? '' : 'none';
  });
  document.querySelectorAll('.auth-login-only').forEach((el) => {
    el.style.display = isSignup ? 'none' : '';
  });
  const tt = (k, fb) => (typeof t === 'function' ? t(k) : fb);
  const title = document.getElementById('auth-title');
  const sub = document.getElementById('auth-sub');
  const btn = document.getElementById('auth-submit-btn');
  const sw = document.getElementById('auth-switch-text');
  const sl = document.getElementById('auth-switch-link');
  if (title) title.textContent = isSignup ? tt('auth_create', 'Create Account') : tt('auth_welcome', 'Welcome Back');
  if (sub) sub.textContent = isSignup ? tt('auth_sub_signup', 'Continue with Google or create an account with your email.') : tt('auth_sub_login', 'Sign in with Google or your email / mobile number and password.');
  if (btn) btn.textContent = isSignup ? tt('auth_submit_signup', 'Create Account') : tt('auth_submit_login', 'Sign In');
  if (sw) sw.textContent = isSignup ? tt('auth_switch_have', 'Already have an account?') : tt('auth_switch_new', 'New here?');
  if (sl) sl.textContent = isSignup ? tt('auth_signin_link', 'Sign in') : tt('auth_create_link', 'Create account');
  const sf = document.getElementById('auth-step-form');
  if (sf) sf.style.display = '';
}

function initGoogleSignInUI() {
  const clientId = getGoogleClientId();
  const btnWrap = document.getElementById('google-signin-btn');
  const fallbackBtn = document.getElementById('google-fallback-btn');
  if (!btnWrap || !fallbackBtn) return;

  if (clientId && window.google && google.accounts && google.accounts.id) {
    btnWrap.innerHTML = '';
    google.accounts.id.initialize({
      client_id: clientId,
      callback: handleGoogleCredentialResponse,
      auto_select: true
    });
    google.accounts.id.renderButton(btnWrap, {
      theme: 'outline',
      size: 'large',
      shape: 'pill',
      width: 340,
      text: 'continue_with'
    });
    btnWrap.style.display = 'flex';
    fallbackBtn.style.display = 'none';
    let autoPrompt = true;
    try {
      const p = JSON.parse(localStorage.getItem('dhenora_preferences') || '{}') || {};
      if (p.googleAutoPrompt === false) autoPrompt = false;
    } catch {}
    if (autoPrompt) google.accounts.id.prompt();
  } else {
    btnWrap.style.display = 'none';
    fallbackBtn.style.display = 'flex';
  }
}

async function triggerGoogleAccountSignIn() {
  const clientId = getGoogleClientId();
  if (clientId && window.google && google.accounts && google.accounts.id) {
    initGoogleSignInUI();
    google.accounts.id.prompt();
    return;
  }
  if (window.sb && window.sb.auth) {
    const { error } = await window.sb.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: window.location.origin + '/index.html#account' }
    });
    if (error) showToast(error.message || 'Google Sign-In failed', true);
    return;
  }
  showToast('Configure GOOGLE_CLIENT_ID in js/config.js or Admin Preferences to enable Google Sign-In', true);
}

async function handleGoogleCredentialResponse(response) {
  try {
    const payload = decodeJwtPayload(response.credential);
    const email = (payload.email || '').toLowerCase();
    const fallbackName = payload.name || (email ? email.split('@')[0] : 'Dhenora Customer');
    if (!email) return showToast('Could not read Google account email', true);

    const refInput = document.getElementById('auth-ref');
    const refVal = refInput ? refInput.value.trim().toUpperCase() : '';
    let serverUser = {};

    if (window.sb && window.sb.auth) {
      const { data, error } = await window.sb.auth.signInWithIdToken({
        provider: 'google',
        token: response.credential
      });
      if (!error && data && data.session) {
        localStorage.setItem('dhenora_auth_token', data.session.access_token);
        serverUser.id = data.user && data.user.id;
      }
    }

    try {
      const res = await apiFetch('/auth/google', {
        method: 'POST',
        body: JSON.stringify({
          credential: response.credential,
          email,
          name: fallbackName,
          referredBy: refVal || state.referredBy || null
        })
      });
      if (res.token) localStorage.setItem('dhenora_auth_token', res.token);
      if (res.user) serverUser = { ...serverUser, ...res.user };
    } catch {}

    const name = serverUser.name || fallbackName;
    const referralCode = serverUser.referralCode || generateReferralCode(name);
    const referredBy = serverUser.referredBy || refVal || state.referredBy || null;

    state.user = {
      id: serverUser.id || payload.sub || null,
      name,
      phone: serverUser.phone || (state.savedAddress && state.savedAddress.phone) || '',
      email,
      picture: payload.picture || '',
      provider: 'google',
      referralCode,
      referredBy
    };
    if (typeof serverUser.wallet === 'number') state.wallet = serverUser.wallet;
    if (typeof serverUser.isPlus === 'boolean') state.isPlus = serverUser.isPlus;

    saveState();
    closeModal('auth-modal');
    showToast('Welcome to Dhenora, ' + name.split(' ')[0] + '!');
    updateSubBanner();
    renderAccount();
    renderRefer();
    updateHeaderBadges();
  } catch (err) {
    console.error(err);
    showToast('Google Sign-In failed', true);
  }
}

function togglePw(id, btn) {
  const el = document.getElementById(id);
  if (!el) return;
  const show = el.type === 'password';
  el.type = show ? 'text' : 'password';
  btn.innerHTML = `<i class="fas fa-eye${show ? '-slash' : ''}"></i>`;
}

function pwChecks(p) {
  return {
    len: p.length >= 8,
    upper: /[A-Z]/.test(p),
    lower: /[a-z]/.test(p),
    num: /\d/.test(p),
    sym: /[^A-Za-z0-9]/.test(p)
  };
}

function updatePwUI() {
  const pw = document.getElementById('auth-password').value;
  const pw2 = document.getElementById('auth-password2').value;
  const c = pwChecks(pw);
  const score = Object.values(c).filter(Boolean).length;
  const bar = document.getElementById('pw-meter-bar');
  const label = document.getElementById('pw-meter-label');
  if (bar) {
    bar.style.width = ((score / 5) * 100) + '%';
    bar.style.background = score <= 2 ? '#c0392b' : score === 3 ? '#e67e22' : score === 4 ? '#f1c40f' : '#2e7d32';
  }
  if (label) label.textContent = ['', 'Very weak', 'Weak', 'Fair', 'Strong', 'Very strong'][score];
  document.querySelectorAll('#pw-rules li').forEach((li) => {
    li.classList.toggle('ok', Boolean(c[li.dataset.rule]));
  });
  const m = document.getElementById('pw-match-msg');
  if (m) {
    if (!pw2) { m.textContent = ''; m.className = 'pw-match'; }
    else if (pw === pw2) { m.textContent = '✓ Passwords match'; m.className = 'pw-match ok'; }
    else { m.textContent = '✗ Passwords do not match'; m.className = 'pw-match bad'; }
  }
}

function suggestPassword() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%';
  let pw = '';
  for (let i = 0; i < 14; i++) pw += chars[Math.floor(Math.random() * chars.length)];
  document.getElementById('auth-password').value = pw;
  document.getElementById('auth-password2').value = pw;
  updatePwUI();
  showToast('Strong password generated');
}

function isValidIndianPhone(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  let v = digits;
  if (v.startsWith('91') && v.length === 12) v = v.slice(2);
  return /^[6-9]\d{9}$/.test(v) ? v : null;
}

function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

async function doAuth() {
  const pw = document.getElementById('auth-password').value;
  const btn = document.getElementById('auth-submit-btn');
  const orig = btn.textContent;

  let nameInput = '';
  let phoneInput = '';
  let email = '';
  let refInput = '';
  let identifier = '';

  if (authMode === 'signup') {
    nameInput = (document.getElementById('auth-name').value || '').trim();
    if (nameInput.length < 2) return showToast(typeof t==='function'?t('full_name'):'Enter your full name', true);

    phoneInput = isValidIndianPhone(document.getElementById('auth-phone').value);
    if (!phoneInput) return showToast(typeof t==='function'?t('invalid_phone'):'Enter a valid Indian mobile number', true);

    email = (document.getElementById('auth-email').value || '').trim().toLowerCase();
    if (!isValidEmail(email)) return showToast(typeof t==='function'?t('invalid_email'):'Enter a valid email address', true);

    const c = pwChecks(pw);
    if (!c.len || !c.upper || !c.lower || !c.num || !c.sym) return showToast(typeof t==='function'?t('weak_password'):'Password is too weak', true);
    if (pw !== document.getElementById('auth-password2').value) return showToast(typeof t==='function'?t('pw_mismatch'):'Passwords do not match', true);

    const terms = document.getElementById('auth-terms');
    if (terms && !terms.checked) return showToast(typeof t==='function'?t('accept_terms'):'Please accept the Terms', true);

    refInput = (document.getElementById('auth-ref').value || '').trim().toUpperCase();
  } else {
    identifier = (document.getElementById('auth-identifier').value || '').trim();
    if (!identifier) return showToast(typeof t==='function'?t('enter_identifier'):'Enter your email or mobile', true);
    if (pw.length < 6) return showToast(typeof t==='function'?t('enter_password'):'Enter your password', true);
  }

  btn.disabled = true;
  btn.textContent = authMode === 'signup' ? 'Creating account…' : 'Signing in…';

  try {
    let res;
    if (authMode === 'signup') {
      res = await apiFetch('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: nameInput,
          phone: phoneInput,
          email,
          password: pw,
          acceptedTerms: true,
          referralCode: refInput || state.referredBy || null
        })
      });
    } else {
      res = await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          identifier,
          password: pw
        })
      });
    }

    if (res.token) localStorage.setItem('dhenora_auth_token', res.token);
    const serverUser = res.user || {};
    const name = serverUser.name || nameInput || (email ? email.split('@')[0] : 'Customer');
    const referralCode = serverUser.referralCode || generateReferralCode(name);
    const referredBy = serverUser.referredBy || refInput || state.referredBy || null;
    const finalEmail = serverUser.email || email || '';

    state.user = {
      id: serverUser.id || null,
      name,
      phone: serverUser.phone || phoneInput || (state.savedAddress && state.savedAddress.phone) || '',
      email: finalEmail,
      provider: 'email',
      referralCode,
      referredBy
    };
    if (typeof serverUser.wallet === 'number') state.wallet = serverUser.wallet;
    if (typeof serverUser.isPlus === 'boolean') state.isPlus = serverUser.isPlus;
    if (refInput) {
      state.referredBy = refInput;
      showToast('Referral linked — your referrer earns 5% on every order');
    } else {
      showToast('Welcome to Dhenora, ' + name.split(' ')[0] + '!');
    }
    saveState();
    closeModal('auth-modal');
    updateSubBanner();
    renderAccount();
    renderRefer();
    updateHeaderBadges();
  } catch (err) {
    showToast(err.message || (typeof t==='function'?t('auth_failed'):'Authentication failed'), true);
  } finally {
    btn.disabled = false;
    btn.textContent = orig;
  }
}

async function signOut() {
  try { if (typeof apiFetch === 'function' && localStorage.getItem('dhenora_auth_token')) await apiFetch('/auth/logout', { method: 'POST' }); } catch (e) { console.warn('Server logout could not be confirmed:', e.message); }
  state.user = null;
  localStorage.removeItem('dhenora_auth_token');
  if (window.sb && window.sb.auth) {
    try { await window.sb.auth.signOut(); } catch {}
  }
  if (window.google && google.accounts && google.accounts.id) {
    try { google.accounts.id.disableAutoSelect(); } catch {}
  }
  saveState();
  showToast(typeof t==='function'?t('signed_out'):'Signed out');
  renderAccount();
  renderRefer();
}

async function signOutAllDevices() {
  if (!confirm('Sign out of DHENORA on every device? You will need to sign in again here.')) return;
  try {
    await apiFetch('/auth/logout-all', { method: 'POST' });
    state.user = null;
    localStorage.removeItem('dhenora_auth_token');
    saveState();
    showToast('All devices have been signed out.');
    renderAccount();
    renderRefer();
  } catch (error) { showToast(error.message || 'Could not sign out all devices.', true); }
}

function renderAccount() {
  const el = document.getElementById('account-content');
  if (!el) return;
  if (!state.user) {
    el.innerHTML = `<div class="empty-state">
      <i class="far fa-user"></i>
      <h3>Welcome to Dhenora</h3>
      <p>Sign in with your Google Account to sync your wallet, orders and saved addresses.</p>
      <div style="display:flex;flex-direction:column;gap:10px;max-width:300px;margin:0 auto;">
        <button type="button" class="btn-google-pill" onclick="openAuth('login');setTimeout(triggerGoogleAccountSignIn,150);">
          <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"/></svg>
          <span>Continue with Google</span>
        </button>
        <button class="btn-primary" style="width:100%;" onclick="openAuth('login')">
          <i class="fas fa-sign-in-alt"></i> Sign In / Create Account
        </button>
      </div>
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
  const identityLine = [state.user.email || '', state.user.phone ? '+91 ' + state.user.phone : ''].filter(Boolean).join(' · ');

  el.innerHTML = `<div class="account-grid">
    <div class="profile-card">
      <div class="profile-avatar">${state.user.picture ? `<img src="${esc(state.user.picture)}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:50%;">` : esc(initials)}</div>
      <h3>${esc(state.user.name || 'Dhenora Customer')}</h3>
      <div class="pc-email">${esc(identityLine)}</div>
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
      body: JSON.stringify({
        phone: state.user.phone || (state.savedAddress && state.savedAddress.phone) || '',
        email: state.user.email || '',
        amount: 499
      })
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