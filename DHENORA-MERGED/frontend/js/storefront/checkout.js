/* Cashfree-integrated checkout */
(function (global) {
  let checkoutStep = 1;
  let selectedPay = 'prepaid'; // prepaid | COD
  let pendingOrderId = null;
  let lastQuote = null; // { subtotal, discount, shipping, walletUsed, total }

  function genOrderId() {
    const t = Date.now().toString(36).toUpperCase();
    const r = Math.random().toString(36).slice(2, 8).toUpperCase();
    return ('DHN' + t + r).slice(0, 24);
  }

  function cartLines() {
    return (state.cart || []).map((i) => ({
      id: String(i.id),
      qty: Number(i.qty || 1)
    }));
  }

  function estimateTotal() {
    const sub = typeof cartSubtotal === 'function' ? cartSubtotal() : 0;
    const shipping = sub >= 999 || (state.isPlus) ? 0 : 49;
    const wallet = 0;
    return { subtotal: sub, discount: 0, shipping, walletUsed: wallet, total: Math.max(0, sub - wallet + shipping) };
  }

  function renderPaySummary() {
    const q = lastQuote || estimateTotal();
    const el = document.getElementById('co-total') || document.getElementById('pay-total');
    if (el) el.textContent = formatINR(q.total);
    const label = document.getElementById('pay-btn-label');
    if (label) {
      if (selectedPay === 'COD') label.textContent = typeof t === 'function' ? (t('place_cod') || 'Place COD Order') : 'Place COD Order';
      else label.textContent = typeof t === 'function' ? (t('pay_online') || 'Pay securely') : 'Pay securely';
    }
  }

  function openCheckout() {
    if (!(state.cart || []).length) return showToast(typeof t === 'function' ? t('cart_empty') : 'Cart is empty', true);
    if (!state.user) {
      showToast(typeof t === 'function' ? t('sign_in_checkout') : 'Sign in to checkout');
      if (typeof openAuth === 'function') openAuth('login');
      return;
    }
    checkoutStep = 1;
    lastQuote = estimateTotal();
    setCheckoutStep(1);
    openModal('checkout-modal');
    const sa = state.savedAddress;
    if (sa) {
      const n = document.getElementById('sa-name');
      const l = document.getElementById('sa-line');
      const p = document.getElementById('sa-phone');
      if (n) n.textContent = sa.name || '';
      if (l) l.textContent = [sa.address, sa.city, sa.pincode].filter(Boolean).join(', ');
      if (p) p.textContent = sa.phone ? '+91 ' + sa.phone : '';
    }
    renderPaySummary();
  }

  function setCheckoutStep(step) {
    checkoutStep = step;
    // Support both co-step-1/2/3 and co-step-2 as address in some builds
    document.querySelectorAll('[id^="co-step-"]').forEach((el) => {
      const n = Number(String(el.id).replace('co-step-', ''));
      el.style.display = n === step ? '' : 'none';
    });
    if (step === 2 || step === 3) renderPaySummary();
  }

  function editCheckoutAddress() {
    if (typeof openAddressModal === 'function') openAddressModal();
  }

  function selectPayment(method) {
    selectedPay = method === 'COD' || method === 'cod' ? 'COD' : 'prepaid';
    document.querySelectorAll('.pay-option').forEach((el) => {
      const m = el.getAttribute('data-pay');
      el.classList.toggle('active', m === selectedPay || (selectedPay === 'prepaid' && (m === 'UPI' || m === 'CARD' || m === 'prepaid')));
    });
    renderPaySummary();
  }

  function goToPayment() {
    if (!state.savedAddress || !/^[6-9]\d{9}$/.test(String(state.savedAddress.phone || ''))) {
      showToast(typeof t === 'function' ? t('save_address') : 'Save a delivery address first', true);
      if (typeof openAddressModal === 'function') openAddressModal();
      return;
    }
    lastQuote = estimateTotal();
    setCheckoutStep(2);
    renderPaySummary();
  }

  async function createPaidOrder(orderId) {
    const address = state.savedAddress;
    const body = {
      id: orderId,
      items: (state.cart || []).map((i) => ({ id: i.id, qty: i.qty || 1 })),
      address: {
        name: address.name,
        phone: address.phone,
        address: address.address,
        city: address.city,
        pincode: address.pincode
      },
      payment: 'PREPAID',
      couponCode: state.couponCode || '',
      walletUsed: lastQuote?.walletUsed || 0
    };
    return apiFetch('/orders/create', { method: 'POST', body });
  }

  async function payNow() {
    const btn = document.getElementById('place-order-btn');
    if (btn) { btn.disabled = true; }
    try {
      if (!(state.cart || []).length) throw new Error(typeof t === 'function' ? t('cart_empty') : 'Cart is empty');
      const address = state.savedAddress;
      if (!address || !/^[6-9]\d{9}$/.test(String(address.phone || ''))) {
        throw new Error(typeof t === 'function' ? t('save_address') : 'Save a valid delivery mobile first');
      }

      lastQuote = estimateTotal();
      const orderId = genOrderId();
      pendingOrderId = orderId;
      try { sessionStorage.setItem('dhenora_pending_order', orderId); } catch {}

      // COD path — no Cashfree
      if (selectedPay === 'COD') {
        const res = await apiFetch('/orders/create', {
          method: 'POST',
          body: {
            id: orderId,
            items: (state.cart || []).map((i) => ({ id: i.id, qty: i.qty || 1 })),
            address: {
              name: address.name,
              phone: address.phone,
              address: address.address,
              city: address.city,
              pincode: address.pincode
            },
            payment: 'COD',
            couponCode: state.couponCode || '',
            walletUsed: 0
          }
        });
        return finishSuccess(orderId, res);
      }

      // Wallet-only zero due
      if (lastQuote.total <= 0) {
        const res = await apiFetch('/orders/create', {
          method: 'POST',
          body: {
            id: orderId,
            items: (state.cart || []).map((i) => ({ id: i.id, qty: i.qty || 1 })),
            address: {
              name: address.name,
              phone: address.phone,
              address: address.address,
              city: address.city,
              pincode: address.pincode
            },
            payment: 'WALLET',
            couponCode: state.couponCode || '',
            walletUsed: lastQuote.walletUsed || 0
          }
        });
        return finishSuccess(orderId, res);
      }

      // Prepaid → Cashfree payment session
      const session = await apiFetch('/payments/create-order', {
        method: 'POST',
        body: {
          orderId,
          amount: lastQuote.total,
          items: cartLines(),
          address: {
            name: address.name,
            phone: address.phone,
            address: address.address,
            city: address.city,
            pincode: address.pincode
          },
          customerName: address.name || state.user?.name || '',
          customerEmail: state.user?.email || '',
          customerPhone: address.phone,
          couponCode: state.couponCode || '',
          walletUsed: lastQuote.walletUsed || 0
        }
      });

      const paymentSessionId = session.paymentSessionId || session.payment_session_id;
      if (!paymentSessionId) throw new Error('Cashfree did not return a payment session');

      if (!window.Cashfree) {
        throw new Error('Cashfree SDK failed to load. Check network and try again.');
      }

      const mode = (session.mode === 'production' || (storefrontData && storefrontData.cashfreeMode === 'production'))
        ? 'production'
        : 'sandbox';

      const cf = new window.Cashfree({ mode });
      // Redirect checkout — user returns to CASHFREE_RETURN_URL with order_id
      cf.checkout({
        paymentSessionId,
        redirectTarget: '_self'
      });
    } catch (e) {
      showToast(e.message || (typeof t === 'function' ? t('checkout_failed') : 'Checkout failed'), true);
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  function finishSuccess(orderId, res) {
    state.cart = [];
    saveState();
    updateHeaderBadges();
    closeModal('checkout-modal');
    const pill = document.getElementById('success-order-id');
    if (pill) pill.textContent = '#' + (orderId || res?.orderId || '');
    if (document.getElementById('success-modal')) openModal('success-modal');
    else showToast(typeof t === 'function' ? t('order_placed') : 'Order placed');
    try { sessionStorage.removeItem('dhenora_pending_order'); } catch {}
    if (typeof renderOrders === 'function') renderOrders();
  }

  /** After Cashfree redirect: verify payment, then create DHENORA order. */
  async function handleCashfreeReturn() {
    const params = new URLSearchParams(location.search);
    const orderId = params.get('order_id') || params.get('orderId') || sessionStorage.getItem('dhenora_pending_order');
    if (!orderId || !/^[A-Za-z0-9_-]{5,50}$/.test(orderId)) return;
    if (!params.get('cf') && !params.get('order_id') && !sessionStorage.getItem('dhenora_pending_order')) return;

    showToast('Confirming payment…');
    try {
      const verified = await apiFetch('/payments/verify', {
        method: 'POST',
        body: { orderId }
      });
      if (!verified || !(verified.verified || verified.status === 'PAID')) {
        throw new Error((verified && verified.status) ? ('Payment status: ' + verified.status) : 'Payment not confirmed yet');
      }
      // Create merchant order now that payment_sessions is PAID
      if (!state.savedAddress) {
        showToast('Payment received. Sign in and contact support with order ' + orderId, true);
        return;
      }
      const res = await createPaidOrder(orderId);
      finishSuccess(orderId, res);
      // Clean query string without reload loop
      if (history.replaceState) {
        const u = new URL(location.href);
        u.searchParams.delete('order_id');
        u.searchParams.delete('orderId');
        u.searchParams.delete('cf');
        history.replaceState({}, '', u.pathname + u.search + u.hash);
      }
    } catch (e) {
      showToast(e.message || 'Could not confirm payment. If money was deducted, contact support with your order ID.', true);
    }
  }

  global.openCheckout = openCheckout;
  global.setCheckoutStep = setCheckoutStep;
  global.editCheckoutAddress = editCheckoutAddress;
  global.selectPayment = selectPayment;
  global.goToPayment = goToPayment;
  global.payNow = payNow;
  global.handleCashfreeReturn = handleCashfreeReturn;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => setTimeout(handleCashfreeReturn, 200));
  } else {
    setTimeout(handleCashfreeReturn, 200);
  }
})(window);
