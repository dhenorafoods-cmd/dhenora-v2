const DEFAULT_STATE = {
  lang: 'en',
  cart: [],
  wishlist: [],
  orders: [],
  user: null,
  wallet: 0,
  walletEarned: 0,
  walletUsed: 0,
  walletWithdrawn: 0,
  savedAddress: null,
  coupon: null,
  useWallet: false,
  payMethod: 'COD',
  isPlus: false,
};

let state = loadState();

function loadState() {
  try {
    const raw = localStorage.getItem('dhenora');
    if (!raw) return { ...DEFAULT_STATE };
    const parsed = JSON.parse(raw);
    const merged = { ...DEFAULT_STATE, ...parsed };
    if (typeof parsed.wallet === 'number' && typeof parsed.walletEarned !== 'number') {
      merged.walletEarned = parsed.wallet;
      merged.walletUsed = 0;
      merged.walletWithdrawn = 0;
    }
    return merged;
  } catch {
    return { ...DEFAULT_STATE };
  }
}

function saveState() {
  try { localStorage.setItem('dhenora', JSON.stringify(state)); } catch {}
}

function computeSubtotalOnly() {
  let subtotal = 0;
  state.cart.forEach((c) => {
    const p = PRODUCTS.find((x) => x.id === c.id);
    if (p) subtotal += p.price * c.qty;
  });
  return subtotal;
}

function availableWalletBalance() {
  // /wallet/me already returns spendable balance (ledger − pending withdrawals).
  if (!state.user) return 0;
  const spendable = Number(state.wallet || 0);
  return Number.isFinite(spendable) && spendable > 0 ? spendable : 0;
}

function computeTotals() {
  let subtotal = 0;
  let mrpTotal = 0;
  state.cart.forEach((c) => {
    const p = PRODUCTS.find((x) => x.id === c.id);
    if (p) {
      subtotal += p.price * c.qty;
      mrpTotal += (p.mrp || p.price) * c.qty;
    }
  });

  if (typeof reconcileAppliedCoupon === 'function') reconcileAppliedCoupon(subtotal);

  let discount = 0;
  if (state.coupon) {
    if (typeof couponDiscountForSubtotal === 'function') {
      discount = couponDiscountForSubtotal(state.coupon, subtotal);
    } else if (COUPONS[state.coupon]) {
      const cp = COUPONS[state.coupon];
      if (subtotal >= (cp.min || 0)) {
        const rawDiscount = cp.type === 'pct' ? Math.round((subtotal * cp.value) / 100) : Number(cp.value || 0);
        discount = Math.min(subtotal, Math.max(0, rawDiscount));
      }
    }
  }

  const afterDiscount = Math.max(0, subtotal - discount);

  // Wallet requires sign-in; cannot cover shipping (capped at merchandise after discount).
  if ((!state.user || availableWalletBalance() <= 0) && state.useWallet) {
    state.useWallet = false;
    saveState();
  }
  const walletUsed = state.useWallet ? Math.min(availableWalletBalance(), afterDiscount) : 0;

  const freeShip = afterDiscount >= 999 || Boolean(state.isPlus);
  const shipping = state.cart.length && !freeShip ? 49 : 0;
  const total = Math.max(0, afterDiscount - walletUsed + shipping);
  return { subtotal, mrpTotal, discount, walletUsed, shipping, total, afterDiscount };
}

function toggleWishlist(id) {
  const i = state.wishlist.indexOf(id);
  if (i >= 0) state.wishlist.splice(i, 1);
  else state.wishlist.push(id);
  saveState();
  updateHeaderBadges();
  renderProducts('home-products', PRODUCTS.slice(0, 4));
  const shopPage = document.getElementById('page-shop');
  if (shopPage && shopPage.classList.contains('active')) renderProducts('shop-products');
  const wishPage = document.getElementById('page-wishlist');
  if (wishPage && wishPage.classList.contains('active')) renderWishlist();
}

function renderWishlist() {
  const el = document.getElementById('wishlist-content');
  if (!el) return;
  if (!state.wishlist.length) {
    el.innerHTML = `<div class="empty-state">
      <i class="far fa-heart"></i>
      <h3>Your wishlist is empty</h3>
      <p>Tap the heart on any product to save it for later.</p>
      <button class="btn-outline" onclick="showPage('shop')">Browse Products</button>
    </div>`;
    return;
  }
  const items = PRODUCTS.filter((p) => state.wishlist.includes(p.id));
  el.innerHTML = `<div class="products-grid">${items.map(productCardHTML).join('')}</div>`;
}

function addToCart(id, qty) {
  const p = PRODUCTS.find((x) => x.id === id);
  if (!p || p.stock <= 0) return showToast('Product out of stock', true);
  const existing = state.cart.find((c) => c.id === id);
  if (existing) existing.qty = Math.min(p.stock, existing.qty + qty);
  else state.cart.push({ id, qty: Math.min(p.stock, qty) });
  saveState();
  updateHeaderBadges();
  showToast(`${p.name} ${p.size} added to cart`);
}

function changeQty(id, delta) {
  const c = state.cart.find((x) => x.id === id);
  if (!c) return;
  const p = PRODUCTS.find((x) => x.id === id);
  if (!p) return;
  c.qty = Math.min(p.stock, Math.max(1, c.qty + delta));
  saveState();
  updateHeaderBadges();
  renderCart();
}

function removeFromCart(id) {
  state.cart = state.cart.filter((c) => c.id !== id);
  saveState();
  updateHeaderBadges();
  renderCart();
  showToast('Item removed');
}

function toggleWallet(on) {
  if (on && !state.user) {
    state.useWallet = false;
    saveState();
    renderCart();
    showToast('Sign in to redeem your Dhenora wallet balance.', true);
    if (typeof openAuth === 'function') openAuth('login');
    return;
  }
  state.useWallet = Boolean(on) && availableWalletBalance() > 0;
  if (on && availableWalletBalance() <= 0) {
    showToast('No spendable wallet balance available.', true);
  }
  saveState();
  renderCart();
  if (typeof updateCheckoutSummary === 'function') updateCheckoutSummary();
}

function renderCart() {
  const el = document.getElementById('cart-content');
  if (!el) return;
  if (!state.cart.length) {
    el.innerHTML = `<div class="empty-state">
      <i class="fas fa-shopping-bag"></i>
      <h3>Your cart is empty</h3>
      <p>Add some pure ghee to your cart and come back.</p>
      <button class="btn-outline" onclick="showPage('shop')">Shop Now</button>
    </div>`;
    return;
  }
  const itemsHTML = state.cart.map((c) => {
    const p = PRODUCTS.find((x) => x.id === c.id);
    if (!p) return '';
    return `
      <div class="cart-item">
        <img src="${esc(p.img)}" alt="${esc(p.name)}">
        <div class="cart-item-info">
          <h4>${esc(p.name)}</h4>
          <div class="ci-meta">${esc(p.size)}</div>
          <div class="ci-price">${fmtINR(p.price * c.qty)}</div>
        </div>
        <div class="qty-selector">
          <button onclick="changeQty('${esc(p.id)}', -1)">−</button>
          <input value="${c.qty}" readonly aria-label="Quantity">
          <button onclick="changeQty('${esc(p.id)}', 1)">+</button>
        </div>
        <button class="ci-remove" onclick="removeFromCart('${esc(p.id)}')" aria-label="Remove"><i class="fas fa-times"></i></button>
      </div>`;
  }).join('');

  const t = computeTotals();
  const availCoupons = Object.entries(COUPONS || {})
    .filter(([k]) => k !== state.coupon)
    .map(([k, v]) => `<div class="avail-coupon">
      <div><span class="ac-code">${esc(k)}</span><span class="ac-desc">${esc(v.label || '')}</span></div>
      <button type="button" onclick="applyCouponCode('${esc(k)}')">Apply</button>
    </div>`).join('');

  el.innerHTML = `<div class="cart-layout">
    <div class="cart-items-wrap">${itemsHTML}</div>
    <div class="cart-summary">
      <h3>Order Summary</h3>
      <div class="sum-row"><span>Subtotal</span><b>${fmtINR(t.subtotal)}</b></div>
      ${t.discount ? `<div class="sum-row discount"><span>Discount${state.coupon ? ` <a onclick="removeCoupon()">remove</a>` : ''}</span><b>− ${fmtINR(t.discount)}</b></div>` : ''}
      ${t.walletUsed ? `<div class="sum-row discount"><span>Wallet</span><b>− ${fmtINR(t.walletUsed)}</b></div>` : ''}
      <div class="sum-row"><span>Shipping</span><b>${t.shipping === 0 ? 'FREE' : fmtINR(t.shipping)}</b></div>
      <div class="total-row"><span>Total</span><b>${fmtINR(t.total)}</b></div>
      ${t.mrpTotal > t.subtotal ? `<div class="savings-note">You save ${fmtINR(t.mrpTotal - t.subtotal + t.discount + t.walletUsed)}</div>` : ''}

      <div class="discount-box">
        <h4><i class="fas fa-tag"></i> Coupons</h4>
        ${state.coupon ? `
          <div class="applied-chip">
            <span><i class="fas fa-check-circle"></i> ${esc(state.coupon)} applied</span>
            <button onclick="removeCoupon()"><i class="fas fa-times"></i></button>
          </div>` : `
          <div class="coupon-row">
            <input id="coupon-input" placeholder="Coupon code" oninput="this.value=this.value.toUpperCase()">
            <button onclick="applyCouponCode(document.getElementById('coupon-input').value)">Apply</button>
          </div>
          <div class="coupon-msg" id="coupon-msg"></div>
        `}
        <div class="wallet-redemption">
          <div class="wallet-redemption-head">
            <span><i class="fas fa-wallet"></i> Use / Redeem Wallet</span>
            ${state.user ? `<b>${fmtINR(availableWalletBalance())} available</b>` : '<b>Sign in required</b>'}
          </div>
          ${state.user
            ? (availableWalletBalance() > 0
              ? `<label class="wallet-toggle">
                  <input id="cart-use-wallet" type="checkbox" ${state.useWallet ? 'checked' : ''} onchange="toggleWallet(this.checked)">
                  <span>Apply wallet balance to this order</span>
                  <b>${fmtINR(t.walletUsed)} applied</b>
                </label>
                <div class="wallet-redemption-note">${state.useWallet ? `${fmtINR(t.walletUsed)} will be redeemed from your wallet. Remaining balance: ${fmtINR(Math.max(0, availableWalletBalance() - t.walletUsed))}.` : 'Tick the box to use your available wallet balance at checkout.'}</div>`
              : '<div class="wallet-redemption-note">Your wallet balance is currently ₹0. Earn referral rewards to use them on future orders.</div>')
            : '<div class="wallet-redemption-note">Sign in to view and redeem your wallet rewards. <button type="button" class="wallet-signin-link" onclick="openAuth(\'login\')">Sign in</button></div>'}
        </div>
        ${availCoupons ? `<div class="avail-coupons-label">Available coupons</div>${availCoupons}` : ''}
      </div>

      <button class="btn-primary" style="margin-top:18px;" onclick="openCheckout()">
        <i class="fas fa-lock"></i> Proceed to Checkout
      </button>
    </div>
  </div>`;
}

function updateHeaderBadges() {
  const cartCount = state.cart.reduce((s, c) => s + c.qty, 0);
  const wishCount = state.wishlist.length;
  ['cart-badge', 'floating-cart-badge'].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = cartCount;
    el.style.display = cartCount ? '' : 'none';
    el.classList.remove('pop');
    void el.offsetWidth;
    el.classList.add('pop');
  });
  const wb = document.getElementById('wishlist-badge');
  if (wb) {
    wb.textContent = wishCount;
    wb.style.display = wishCount ? '' : 'none';
  }
}

function flyToCart(sourceEl) {
  if (!sourceEl) return;
  const target = document.getElementById('floating-cart');
  if (!target) return;
  const prefMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (prefMotion.matches) return;

  const sRect = sourceEl.getBoundingClientRect();
  const tRect = target.getBoundingClientRect();
  const fly = document.createElement('img');
  fly.className = 'fly-to-cart';
  fly.src = sourceEl.tagName === 'IMG' ? sourceEl.src : (sourceEl.querySelector('img')?.src || '');
  fly.style.left = (sRect.left + sRect.width / 2 - 27.5) + 'px';
  fly.style.top = (sRect.top + sRect.height / 2 - 27.5) + 'px';
  document.body.appendChild(fly);

  requestAnimationFrame(() => {
    fly.style.left = (tRect.left + tRect.width / 2 - 27.5) + 'px';
    fly.style.top = (tRect.top + tRect.height / 2 - 27.5) + 'px';
    fly.style.transform = 'scale(0.4) rotate(45deg)';
    fly.style.opacity = '0.85';
  });

  setTimeout(() => fly.classList.add('arrive'), 750);
  setTimeout(() => {
    fly.remove();
    clearTimeout(flyToCart._bumpTimer);
    target.classList.remove('bump');
    void target.offsetWidth;
    target.classList.add('bump');
    flyToCart._bumpTimer = setTimeout(() => target.classList.remove('bump'), 500);
  }, 900);
}