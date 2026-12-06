function openCheckout() {
  if (!state.cart.length) return showToast('Your cart is empty', true);
  const saved = state.savedAddress;
  const box = document.getElementById('co-saved-address');
  const form = document.getElementById('co-address-form');
  const quick = document.getElementById('co-quick-note');

  if (saved && saved.name && saved.phone && saved.address) {
    if (box) box.classList.add('show');
    if (form) form.style.display = 'none';
    if (quick) quick.style.display = 'flex';
    document.getElementById('sa-name').textContent = saved.name;
    document.getElementById('sa-line').textContent = `${saved.address}, ${saved.city} — ${saved.pincode}`;
    document.getElementById('sa-phone').textContent = '+91 ' + saved.phone;
  } else {
    if (box) box.classList.remove('show');
    if (form) form.style.display = '';
    if (quick) quick.style.display = 'none';
    if (state.user) {
      document.getElementById('co-name').value = state.user.name || '';
      document.getElementById('co-phone').value = state.user.phone || '';
    }
  }
  setCheckoutStep(2);
  updateCheckoutSummary();
  openModal('checkout-modal');
}

function editCheckoutAddress() {
  const box = document.getElementById('co-saved-address');
  const form = document.getElementById('co-address-form');
  const quick = document.getElementById('co-quick-note');
  if (box) box.classList.remove('show');
  if (form) form.style.display = '';
  if (quick) quick.style.display = 'none';
  const s = state.savedAddress || {};
  document.getElementById('co-name').value = s.name || '';
  document.getElementById('co-phone').value = s.phone || '';
  document.getElementById('co-address').value = s.address || '';
  document.getElementById('co-city').value = s.city || '';
  document.getElementById('co-pincode').value = s.pincode || '';
  const link = document.getElementById('co-use-saved-link');
  if (link) link.style.display = state.savedAddress ? 'block' : 'none';
}

function useSavedCheckoutAddress() {
  if (!state.savedAddress) return;
  openCheckout();
}

function setCheckoutStep(step) {
  const s2 = document.getElementById('co-step-2');
  const s3 = document.getElementById('co-step-3');
  if (s2) s2.style.display = step === 2 ? '' : 'none';
  if (s3) s3.style.display = step === 3 ? '' : 'none';
  const stepsEl = document.getElementById('co-steps');
  if (stepsEl) {
    const steps = [
      { n: 1, lbl: 'Place Order' },
      { n: 2, lbl: 'Checkout' },
      { n: 3, lbl: 'Payment' }
    ];
    stepsEl.innerHTML = steps.map((s, i) => {
      const cls = step === s.n ? 'step active' : step > s.n ? 'step done' : 'step';
      return `<div class="${cls}"><span class="dot">${step > s.n ? '✓' : s.n}</span><span class="lbl">${s.lbl}</span></div>${i < steps.length - 1 ? `<div class="step-line ${step > s.n ? 'done' : ''}"></div>` : ''}`;
    }).join('');
  }
  if (step === 3) updatePayTotals();
}

function updateCheckoutSummary() {
  const t = computeTotals();
  const rows = document.getElementById('checkout-summary-rows');
  if (!rows) return;
  rows.innerHTML = `
    <div class="sum-row"><span>Subtotal (${state.cart.reduce((s, c) => s + c.qty, 0)} items)</span><b>${fmtINR(t.subtotal)}</b></div>
    ${t.discount ? `<div class="sum-row discount"><span>Discount</span><b>− ${fmtINR(t.discount)}</b></div>` : ''}
    ${t.walletUsed ? `<div class="sum-row discount"><span>Wallet</span><b>− ${fmtINR(t.walletUsed)}</b></div>` : ''}
    <div class="sum-row"><span>Shipping</span><b>${t.shipping === 0 ? 'FREE' : fmtINR(t.shipping)}</b></div>
  `;
  document.getElementById('checkout-total').textContent = fmtINR(t.total);
  const s = document.getElementById('checkout-savings');
  const saved = t.mrpTotal - t.subtotal + t.discount + t.walletUsed;
  if (s) s.innerHTML = saved > 0 ? `<div class="savings-note">You save ${fmtINR(saved)}</div>` : '';
}

function detectLocation() {
  if (!navigator.geolocation) return showToast('Geolocation not supported', true);
  const status = document.getElementById('location-status');
  if (status) status.textContent = 'Detecting...';
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const lat = pos.coords.latitude;
      const lng = pos.coords.longitude;
      const result = getShippingMode(lat, lng);
      window.__customerCoords = { lat, lng };
      const distTxt = result.distanceKm != null ? result.distanceKm.toFixed(1) + ' km from store' : 'Location captured';
      const modeTxt = result.mode === 'SELF_DELIVERY' ? 'Self-delivery (within 15 km)' : 'Shadowfax courier (beyond 15 km)';
      if (status) status.innerHTML = `✓ ${esc(distTxt)} — <b>${esc(modeTxt)}</b>`;
    },
    () => { if (status) status.textContent = 'Location permission denied'; },
    { enableHighAccuracy: false, timeout: 8000 }
  );
}

function goToPayment() {
  const saved = state.savedAddress;
  const box = document.getElementById('co-saved-address');
  const boxShown = box && box.classList.contains('show');
  let address;

  if (boxShown && saved) {
    address = { ...saved };
  } else {
    const name = document.getElementById('co-name').value.trim();
    const phone = document.getElementById('co-phone').value.trim();
    const addr = document.getElementById('co-address').value.trim();
    const city = document.getElementById('co-city').value.trim();
    const pincode = document.getElementById('co-pincode').value.trim();
    if (!name || name.length < 2) return showToast('Enter your full name', true);
    if (!/^\d{10}$/.test(phone)) return showToast('Enter a valid 10-digit phone', true);
    if (!addr || addr.length < 5) return showToast('Enter your address', true);
    if (!city) return showToast('Enter your city', true);
    if (!/^\d{6}$/.test(pincode)) return showToast('Enter a valid 6-digit pincode', true);

    address = { name, phone, address: addr, city, pincode };
    if (window.__customerCoords) {
      address.lat = window.__customerCoords.lat;
      address.lng = window.__customerCoords.lng;
    }
    const saveChk = document.getElementById('co-save-address');
    if (saveChk && saveChk.checked) {
      state.savedAddress = address;
      saveState();
    }
  }

  state.pendingAddress = address;
  setCheckoutStep(3);
  updatePayTotals();
}

function updatePayTotals() {
  const t = computeTotals();
  const addr = state.pendingAddress || state.savedAddress || {};
  const ship = getShippingMode(addr.lat, addr.lng);
  const shipLabel = ship.mode === 'SELF_DELIVERY'
    ? `Self-delivery (${ship.distanceKm != null ? ship.distanceKm.toFixed(1) + ' km' : 'local'})`
    : 'Shadowfax courier';

  const recap = document.getElementById('pay-recap');
  if (recap) {
    recap.innerHTML = `
      <div style="display:flex;justify-content:space-between;margin-bottom:6px;">
        <span style="color:var(--muted);">Deliver to</span>
        <b>${esc(addr.name || '')}</b>
      </div>
      <div style="font-size:0.75rem;color:var(--muted);line-height:1.5;">
        ${esc(addr.address || '')}${addr.city ? ', ' + esc(addr.city) : ''}${addr.pincode ? ' — ' + esc(addr.pincode) : ''}<br>
        Phone: ${esc(addr.phone || '')}<br>
        <b>${esc(shipLabel)}</b>
      </div>`;
  }
  document.getElementById('pay-total').textContent = fmtINR(t.total);
  const label = document.getElementById('pay-btn-label');
  if (label) label.textContent = state.payMethod === 'COD' ? 'Place Order' : 'Pay ' + fmtINR(t.total);
}

function selectPayment(el) {
  document.querySelectorAll('.pay-opt').forEach((p) => p.classList.remove('active'));
  el.classList.add('active');
  state.payMethod = el.dataset.pay;
  document.getElementById('pay-cod-note').classList.toggle('show', state.payMethod === 'COD');
  document.getElementById('pay-upi-box').classList.toggle('show', state.payMethod === 'UPI');
  document.getElementById('pay-card-note').classList.toggle('show', state.payMethod === 'CARD');
  updatePayTotals();
}

async function payNow() {
  const btn = document.getElementById('place-order-btn');
  const label = document.getElementById('pay-btn-label');
  const totals = computeTotals();
  const total = totals.total;
  const addr = state.pendingAddress || state.savedAddress;
  if (!addr) return showToast('Delivery address missing', true);

  btn.disabled = true;
  const orig = label ? label.textContent : 'Place Order';
  if (label) label.textContent = 'Processing…';

  const orderId = 'DHN' + Date.now().toString().slice(-8);

  try {
    if (state.payMethod === 'COD' || total === 0) {
      await finalizeOrder({ orderId, total, address: addr, payment: total === 0 ? (totals.walletUsed > 0 ? 'WALLET' : 'FREE') : 'COD', paid: total === 0 });
      return;
    }

    const sessionRes = await apiFetch('/payments/create-order', {
      method: 'POST',
      body: JSON.stringify({
        orderId,
        amount: total,
        items: state.cart.map((item) => ({ id: item.id, qty: item.qty })),
        couponCode: state.coupon || null,
        walletUsed: totals.walletUsed,
        address: addr,
        customerId: (state.user && state.user.id) || ('CUST_' + addr.phone),
        customerName: addr.name,
        customerPhone: '+91' + addr.phone,
        customerEmail: (state.user && state.user.email) || (addr.phone + '@dhenora.in'),
        returnUrl: `${window.location.origin}/track.html?orderId=${orderId}`
      })
    });

    const paymentSessionId = sessionRes.paymentSessionId || sessionRes.payment_session_id;
    if (!paymentSessionId) throw new Error('Missing Cashfree payment session ID');
    if (typeof window.Cashfree !== 'function') throw new Error('Cashfree SDK not loaded');

    const cf = window.Cashfree({ mode: window.DHENORA_CONFIG.CASHFREE_MODE || 'sandbox' });
    const result = await cf.checkout({ paymentSessionId, redirectTarget: '_modal' });

    if (result && result.error) {
      showToast(result.error.message || 'Payment cancelled or failed', true);
      return;
    }
    if (result && result.redirect) return;

    const verifyRes = await apiFetch('/payments/verify', {
      method: 'POST',
      body: JSON.stringify({ orderId })
    });
    if (!verifyRes.paid) {
      showToast('Payment not confirmed. If debited, contact support with #' + orderId, true);
      return;
    }

    await finalizeOrder({
      orderId,
      total,
      address: addr,
      payment: state.payMethod,
      paid: true,
      paymentRef: verifyRes.cfPaymentId || (result && result.paymentDetails && result.paymentDetails.paymentMessage) || null
    });
  } catch (err) {
    console.error('Checkout error:', err);
    showToast(err.message || 'Payment could not be completed. Please try again.', true);
  } finally {
    btn.disabled = false;
    if (label) label.textContent = orig;
  }
}

async function finalizeOrder(payload) {
  const totals = computeTotals();
  const ship = getShippingMode(payload.address.lat, payload.address.lng);
  const refCode = (state.user && state.user.referredBy) || state.referredBy || null;

  const order = {
    id: payload.orderId,
    date: new Date().toISOString(),
    items: state.cart.map((c) => {
      const p = PRODUCTS.find((x) => x.id === c.id);
      return { id: c.id, name: p ? p.name : c.id, size: p ? p.size : '', price: p ? p.price : 0, qty: c.qty };
    }),
    subtotal: totals.subtotal,
    discount: totals.discount,
    couponCode: state.coupon || null,
    walletUsed: totals.walletUsed,
    shipping: totals.shipping,
    total: payload.total,
    address: payload.address,
    payment: payload.payment,
    paid: Boolean(payload.paid),
    paymentRef: payload.paymentRef || null,
    status: 'Confirmed',
    statusHistory: [{ status: 'Confirmed', date: new Date().toISOString() }],
    shippingMode: ship.mode,
    distanceKm: ship.distanceKm,
    referredBy: refCode,
    referrerRewardPct: refCode ? 5 : 0,
    referrerRewardAmount: refCode ? Math.round(payload.total * 0.05) : 0
  };

  await apiFetch('/orders/create', {
    method: 'POST',
    body: JSON.stringify(order)
  });

  if (order.walletUsed > 0) {
    state.wallet = Math.max(0, (state.wallet || 0) - order.walletUsed);
    state.walletUsed = (state.walletUsed || 0) + order.walletUsed;
    state.useWallet = false;
  }

  order.items.forEach((it) => {
    const prod = PRODUCTS.find((x) => x.id === it.id);
    if (prod) prod.stock = Math.max(0, (prod.stock || 0) - it.qty);
  });
  if (typeof saveProductsCatalog === 'function') saveProductsCatalog();

  state.orders.unshift(order);
  state.cart = [];
  state.coupon = null;
  saveState();
  updateHeaderBadges();

  closeModal('checkout-modal');
  const pill = document.getElementById('success-order-id');
  if (pill) pill.textContent = '#' + order.id;
  openModal('success-modal');

  renderCart();
  renderOrders();
  renderAccount();

  // Authoritative wallet balance after debit (pending withdrawals already excluded by API).
  if (typeof refreshWalletBalance === 'function') {
    refreshWalletBalance({ render: true }).catch(() => {});
  }
}