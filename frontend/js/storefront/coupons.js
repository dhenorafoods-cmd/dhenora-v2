// Server-backed coupons only. Do not invent codes client-side.
const COUPONS_KEY = 'dhenora_coupons';

/** Live catalogue from /api/public/storefront (or last successful sync). */
let COUPONS = loadCouponsCatalog();

function loadCouponsCatalog() {
  try {
    const raw = localStorage.getItem(COUPONS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return normalizeClientCoupons(parsed);
    }
  } catch {}
  return {};
}

function normalizeClientCoupons(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [key, value] of Object.entries(raw)) {
    const code = String(key || '').trim().toUpperCase();
    if (!code || !value || typeof value !== 'object') continue;
    const type = String(value.type || '').toLowerCase() === 'pct' ? 'pct' : 'flat';
    const couponValue = Number(value.value);
    if (!Number.isFinite(couponValue) || couponValue <= 0) continue;
    out[code] = {
      type,
      value: couponValue,
      min: Math.max(0, Number(value.min || 0) || 0),
      label: String(value.label || (type === 'pct' ? `${couponValue}% off` : `Flat ₹${couponValue} off`))
    };
  }
  return out;
}

function saveCouponsCatalog(map) {
  COUPONS = normalizeClientCoupons(map || {});
  try { localStorage.setItem(COUPONS_KEY, JSON.stringify(COUPONS)); } catch {}
  return COUPONS;
}

/** Merge coupons from public storefront payload. */
function applyServerCoupons(serverCoupons) {
  if (!serverCoupons || typeof serverCoupons !== 'object') return COUPONS;
  return saveCouponsCatalog(serverCoupons);
}

function couponDiscountForSubtotal(code, subtotal) {
  const cp = COUPONS[String(code || '').toUpperCase()];
  if (!cp) return 0;
  if (subtotal < (cp.min || 0)) return 0;
  const raw = cp.type === 'pct' ? Math.round(subtotal * cp.value / 100) : Number(cp.value || 0);
  return Math.min(subtotal, Math.max(0, raw));
}

/**
 * Validate + apply via API. On network failure, only allow codes already
 * present in the last server-synced catalogue (never invent new ones).
 */
async function applyCouponCode(code) {
  code = (code || '').trim().toUpperCase();
  const msg = document.getElementById('coupon-msg');
  if (!code) {
    if (msg) { msg.textContent = 'Enter a code'; msg.className = 'coupon-msg err'; }
    return;
  }

  const subtotal = computeSubtotalOnly();
  if (subtotal <= 0) {
    if (msg) { msg.textContent = 'Add items to the cart first'; msg.className = 'coupon-msg err'; }
    return;
  }

  try {
    const res = await apiFetch('/public/coupons/validate', {
      method: 'POST',
      body: JSON.stringify({ code, subtotal })
    });
    if (!res.valid) {
      if (msg) { msg.textContent = res.message || 'Invalid coupon code'; msg.className = 'coupon-msg err'; }
      return;
    }
    if (res.coupon) {
      COUPONS[code] = {
        type: res.coupon.type === 'pct' ? 'pct' : 'flat',
        value: Number(res.coupon.value),
        min: Math.max(0, Number(res.coupon.min || 0)),
        label: res.coupon.label || code
      };
      saveCouponsCatalog(COUPONS);
    }
    state.coupon = code;
    saveState();
    if (msg) { msg.textContent = res.message || 'Coupon applied'; msg.className = 'coupon-msg ok'; }
    showToast('Coupon applied');
    renderCart();
    if (typeof updateCheckoutSummary === 'function') updateCheckoutSummary();
  } catch (err) {
    // Offline / API down: only honour codes already synced from the server catalogue.
    const cp = COUPONS[code];
    if (!cp) {
      if (msg) {
        msg.textContent = err.message || 'Could not validate coupon. Try again.';
        msg.className = 'coupon-msg err';
      }
      return;
    }
    if (subtotal < (cp.min || 0)) {
      if (msg) {
        msg.textContent = `Minimum order ${fmtINR(cp.min)} required`;
        msg.className = 'coupon-msg err';
      }
      return;
    }
    state.coupon = code;
    saveState();
    if (msg) { msg.textContent = 'Coupon applied (offline catalogue)'; msg.className = 'coupon-msg ok'; }
    showToast('Coupon applied');
    renderCart();
    if (typeof updateCheckoutSummary === 'function') updateCheckoutSummary();
  }
}

function removeCoupon() {
  state.coupon = null;
  saveState();
  const msg = document.getElementById('coupon-msg');
  if (msg) { msg.textContent = ''; msg.className = 'coupon-msg'; }
  renderCart();
  if (typeof updateCheckoutSummary === 'function') updateCheckoutSummary();
}

/** Drop applied coupon if it no longer meets min or is unknown. */
function reconcileAppliedCoupon(subtotal) {
  if (!state.coupon) return;
  const code = String(state.coupon).toUpperCase();
  const cp = COUPONS[code];
  if (!cp || subtotal < (cp.min || 0)) {
    state.coupon = null;
    saveState();
  } else {
    state.coupon = code;
  }
}
