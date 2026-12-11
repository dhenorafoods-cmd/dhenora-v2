/* DHENORA core utilities — required by storefront + auth */
(function (global) {
  const STATE_KEY = 'dhenora_state_v2';

  const defaultState = () => ({
    user: null,
    cart: [],
    wishlist: [],
    wallet: 0,
    isPlus: false,
    referredBy: null,
    savedAddress: null,
    lang: 'en'
  });

  function loadState() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (!raw) return defaultState();
      return { ...defaultState(), ...JSON.parse(raw) };
    } catch {
      return defaultState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(global.state || defaultState()));
    } catch (e) {
      console.warn('Could not save state', e);
    }
  }

  global.state = loadState();

  function apiBase() {
    const cfg = global.DHENORA_CONFIG || {};
    return (cfg.API_BASE || cfg.apiBaseUrl || '/api').replace(/\/$/, '');
  }

  async function apiFetch(path, options = {}) {
    const url = path.startsWith('http') ? path : apiBase() + (path.startsWith('/') ? path : '/' + path);
    const headers = Object.assign({ 'Content-Type': 'application/json' }, options.headers || {});
    // Do not overwrite an explicit Authorization header (admin MFA setup uses a short-lived token).
    if (!headers.Authorization && !headers.authorization) {
      const adminToken = global.sessionStorage && global.sessionStorage.getItem('dhenora_admin_token');
      const customerToken = global.localStorage && global.localStorage.getItem('dhenora_auth_token');
      // Production serves the dashboard at /admin (vercel.json redirects /admin.html -> /admin), so match both.
      const onAdminPage = /(^|\/)admin(\.html?)?\/?$/i.test((global.location && global.location.pathname) || '');
      const token = onAdminPage ? adminToken : customerToken;
      if (token) headers.Authorization = 'Bearer ' + token;
    }
    let res;
    try {
      res = await fetch(url, {
        method: options.method || 'GET',
        headers,
        body: options.body != null ? (typeof options.body === 'string' ? options.body : JSON.stringify(options.body)) : undefined
      });
    } catch (networkError) {
      const offline = new Error('Cannot reach the Dhenora server. Check your internet connection and try again.');
      offline.status = 0;
      throw offline;
    }
    let data = null;
    const text = await res.text();
    try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
    if (!res.ok) {
      // 502/503/504 come from Vercel/Render (not from the API) while the API instance is starting up.
      const gateway = [502, 503, 504].includes(res.status) && !(data && data.error);
      // Chrome over HTTP/2 has an EMPTY res.statusText, so never rely on it for the message.
      const msg = gateway
        ? 'The server is starting up. Please wait about a minute and try again.'
        : ((data && (data.error || data.message)) ||
           (res.status === 429 ? 'Too many attempts. Please wait a few minutes and try again.' :
            res.status === 401 ? 'Sign-in failed. Check the email and password.' :
            res.status === 403 ? 'This site address is not allowed by the server (CORS). Contact support.' :
            `Request failed (error ${res.status}). Please try again.`));
      const err = new Error(msg);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  function showToast(message, isError) {
    let el = document.getElementById('toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'toast';
      el.className = 'toast';
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.classList.toggle('error', !!isError);
    el.classList.add('show');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('show'), 3200);
  }

  function openModal(id) {
    const m = document.getElementById(id);
    if (m) {
      m.classList.add('open');
      m.style.display = 'flex';
      document.body.style.overflow = 'hidden';
    }
  }

  function closeModal(id) {
    const m = document.getElementById(id);
    if (m) {
      m.classList.remove('open');
      m.style.display = 'none';
      document.body.style.overflow = '';
    }
  }

  function showPage(name) {
    document.querySelectorAll('section.page').forEach((s) => s.classList.remove('active'));
    const page = document.getElementById('page-' + name);
    if (page) page.classList.add('active');
    document.querySelectorAll('.desktop-nav a[data-page]').forEach((a) => {
      a.classList.toggle('active', a.getAttribute('data-page') === name);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
    if (name === 'cart' && typeof renderCart === 'function') renderCart();
    if (name === 'shop' && typeof renderShop === 'function') renderShop();
    if (name === 'account' && typeof renderAccount === 'function') renderAccount();
    if (name === 'orders' && typeof renderOrders === 'function') renderOrders();
    if (name === 'refer' && typeof renderRefer === 'function') renderRefer();
    if (name === 'wishlist' && typeof renderWishlist === 'function') renderWishlist();
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatINR(n) {
    const v = Number(n) || 0;
    return '₹' + v.toLocaleString('en-IN');
  }

  function updateHeaderBadges() {
    const cartCount = (global.state.cart || []).reduce((s, i) => s + (i.qty || 1), 0);
    ['cart-badge', 'floating-cart-badge'].forEach((id) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.textContent = String(cartCount);
      el.style.display = cartCount ? '' : 'none';
    });
    const wish = (global.state.wishlist || []).length;
    const wb = document.getElementById('wishlist-badge');
    if (wb) {
      wb.textContent = String(wish);
      wb.style.display = wish ? '' : 'none';
    }
  }

  function toggleLanguage() {
    if (typeof global.applyLanguage === 'function') {
      const order = ['en', 'kn', 'hi'];
      const cur = global.state.lang || 'en';
      global.applyLanguage(order[(order.indexOf(cur) + 1) % order.length]);
      return;
    }
    const order = ['en', 'kn', 'hi'];
    const i = order.indexOf(global.state.lang || 'en');
    global.state.lang = order[(i + 1) % order.length];
    saveState();
  }

  global.apiFetch = apiFetch;
  global.showToast = showToast;
  global.openModal = openModal;
  global.closeModal = closeModal;
  global.showPage = showPage;
  global.esc = esc;
  global.formatINR = formatINR;
  global.fmtINR = formatINR;
  global.saveState = saveState;
  global.loadState = loadState;
  global.updateHeaderBadges = updateHeaderBadges;
  global.toggleLanguage = toggleLanguage;
})(window);
