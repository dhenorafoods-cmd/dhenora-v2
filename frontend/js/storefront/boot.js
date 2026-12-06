const HERO_DURATION = 5000;
let heroIndex = 0;
let heroElapsed = 0;
let heroTimer = null;
let heroPaused = false;
let supportInitialized = false;

function showPage(page) {
  document.querySelectorAll('.page').forEach((p) => p.classList.remove('active'));
  const el = document.getElementById('page-' + page);
  if (el) el.classList.add('active');
  document.querySelectorAll('.desktop-nav a, .bottom-nav a').forEach((a) => {
    a.classList.toggle('active', a.dataset.page === page);
  });
  window.scrollTo({ top: 0, behavior: 'smooth' });

  if (page === 'shop') renderProducts('shop-products');
  if (page === 'wishlist') renderWishlist();
  if (page === 'cart') renderCart();
  if (page === 'orders') renderOrders();
  if (page === 'account') renderAccount();
  if (page === 'refer') renderRefer();

  const sFab = document.getElementById('support-fab');
  if (sFab) sFab.classList.add('visible');
}

function initHero() {
  const slides = document.querySelectorAll('.hero-slide');
  const dots = document.getElementById('hero-dots');
  if (!slides.length || !dots) return;
  dots.innerHTML = '';
  slides.forEach((_, i) => {
    const b = document.createElement('button');
    b.className = 'hero-dot' + (i === 0 ? ' active' : '');
    b.setAttribute('aria-label', 'Slide ' + (i + 1));
    b.onclick = (e) => { e.stopPropagation(); goToSlide(i); resetHeroTimer(); };
    dots.appendChild(b);
  });
  const wrap = document.getElementById('hero-slideshow');
  if (wrap) {
    let touchStartX = 0;
    let touchStartY = 0;
    let lastSwipeTime = 0;
    wrap.addEventListener('touchstart', (e) => {
      if (e.touches.length !== 1) return;
      touchStartX = e.touches[0].clientX;
      touchStartY = e.touches[0].clientY;
    }, { passive: true });
    wrap.addEventListener('touchend', (e) => {
      if (!e.changedTouches.length) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      const dy = e.changedTouches[0].clientY - touchStartY;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) {
        lastSwipeTime = Date.now();
        if (dx < 0) nextSlide();
        else prevSlide();
      }
    }, { passive: true });
    wrap.addEventListener('click', (e) => {
      if (Date.now() - lastSwipeTime < 400) return;
      if (e.target.closest('.hero-shop-btn') || e.target.closest('.hero-dot') || e.target.closest('.hero-arrow')) return;
      const rect = wrap.getBoundingClientRect();
      const relX = e.clientX - rect.left;
      if (relX < rect.width * 0.35) prevSlide();
      else if (relX > rect.width * 0.65) nextSlide();
      else toggleHeroPause(e);
    });
  }
  startHeroTimer();
}

function prevSlide() {
  const total = document.querySelectorAll('.hero-slide').length;
  if (!total) return;
  goToSlide((heroIndex - 1 + total) % total);
  resetHeroTimer();
}

function nextSlide() {
  const total = document.querySelectorAll('.hero-slide').length;
  if (!total) return;
  goToSlide((heroIndex + 1) % total);
  resetHeroTimer();
}

function goToSlide(i) {
  const slides = document.querySelectorAll('.hero-slide');
  const dots = document.querySelectorAll('.hero-dot');
  slides.forEach((s) => s.classList.remove('active'));
  dots.forEach((d) => d.classList.remove('active'));
  heroIndex = i;
  if (slides[i]) slides[i].classList.add('active');
  if (dots[i]) dots[i].classList.add('active');
  heroElapsed = 0;
  const fill = document.getElementById('hero-progress-fill');
  if (fill) fill.style.width = '0%';
}

function toggleHeroPause(e) {
  if (e && (e.target.closest('.hero-shop-btn') || e.target.closest('.hero-dot') || e.target.closest('.hero-arrow'))) return;
  heroPaused = !heroPaused;
  const badge = document.getElementById('hero-pause-badge');
  if (badge) badge.classList.toggle('show', heroPaused);
}

function startHeroTimer() {
  clearInterval(heroTimer);
  const fill = document.getElementById('hero-progress-fill');
  heroElapsed = 0;
  if (fill) fill.style.width = '0%';
  heroTimer = setInterval(() => {
    if (heroPaused) return;
    heroElapsed += 100;
    if (fill) fill.style.width = Math.min(100, (heroElapsed / HERO_DURATION) * 100) + '%';
    if (heroElapsed >= HERO_DURATION) {
      const total = document.querySelectorAll('.hero-slide').length;
      if (total) goToSlide((heroIndex + 1) % total);
    }
  }, 100);
}

function resetHeroTimer() {
  startHeroTimer();
}

function openBulkInquiry() {
  const title = document.getElementById('policy-modal-title');
  const sub = document.getElementById('policy-modal-sub');
  const body = document.getElementById('policy-modal-body');
  if (!title || !body) return;
  title.textContent = 'Bulk & B2B Ghee Supply';
  sub.textContent = 'For restaurants, sweet shops, and retail partners';
  body.innerHTML = '<p>Dhenora supplies 5 Litre and bulk A2 Bilona Desi Cow Ghee packs across Mangalore, coastal Karnataka, and India.</p><p style="margin-top:10px;">Email <a href="mailto:dhenorafoods@gmail.com" style="color:var(--green);font-weight:700;">dhenorafoods@gmail.com</a> or message us on WhatsApp with your quantity, pack size, and delivery city.</p><a href="https://wa.me/message/2B2AH7JDPJPPF1" target="_blank" rel="noopener noreferrer" class="btn-primary" style="margin-top:16px;text-decoration:none;"><i class="fab fa-whatsapp"></i> Message on WhatsApp Business</a>';
  openModal('policy-modal');
}

function openPolicyModal(type) {
  const title = document.getElementById('policy-modal-title');
  const sub = document.getElementById('policy-modal-sub');
  const body = document.getElementById('policy-modal-body');
  if (!title || !body) return;
  if (type === 'shipping') {
    title.textContent = 'Shipping & Returns Policy';
    sub.textContent = 'Mangalore local delivery & pan-India courier';
    body.innerHTML = '<p><b>Local Delivery:</b> Self-delivery within 15 km of Mangaluru, Karnataka, India.</p><p style="margin-top:8px;"><b>Pan-India Shipping:</b> Tracked courier dispatch across India. Free shipping on orders ₹999+ and for Dhenora Plus members.</p><p style="margin-top:8px;"><b>Returns:</b> Contact dhenorafoods@gmail.com within 7 days of delivery for damaged or unsatisfactory items.</p>';
  } else {
    title.textContent = 'Privacy Policy & Terms';
    sub.textContent = 'Dhenora (dhenora.in)';
    body.innerHTML = '<p>We collect only the contact and delivery details needed to process orders, payments, and shipping updates.</p><p style="margin-top:8px;">For data requests or questions, write to <b>dhenorafoods@gmail.com</b>.</p>';
  }
  openModal('policy-modal');
}

function toggleSupportBot(forceState) {
  const panel = document.getElementById('support-panel');
  if (!panel) return;
  const open = typeof forceState === 'boolean' ? forceState : !panel.classList.contains('show');
  panel.classList.toggle('show', open);
  if (open) {
    if (!supportInitialized) {
      supportInitialized = true;
      appendBotMessage(
        'Namaste! Welcome to Dhenora Customer Care. Ask me about our A2 Bilona Ghee, Mangalore & pan-India delivery, festive/corporate gifting, bulk B2B orders, or returns.',
        [
          { label: 'WhatsApp Support', href: window.DHENORA_CONFIG.SUPPORT_WA, external: true },
          { label: 'Call +91 76767 44265', href: 'tel:' + window.DHENORA_CONFIG.SUPPORT_PHONE }
        ]
      );
    }
    setTimeout(() => document.getElementById('support-input')?.focus(), 120);
  }
}

function appendUserMessage(text) {
  const box = document.getElementById('support-messages');
  if (!box) return;
  const div = document.createElement('div');
  div.className = 'sup-msg user';
  div.textContent = text;
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

function appendBotMessage(text, actions) {
  const box = document.getElementById('support-messages');
  if (!box) return;
  const div = document.createElement('div');
  div.className = 'sup-msg bot';
  const p = document.createElement('div');
  p.textContent = text;
  div.appendChild(p);
  if (actions && actions.length) {
    const row = document.createElement('div');
    row.className = 'sup-actions';
    actions.forEach((a) => {
      if (a.href) {
        const link = document.createElement('a');
        link.className = 'sup-action-link';
        link.href = a.href;
        link.textContent = a.label;
        if (a.external) { link.target = '_blank'; link.rel = 'noopener noreferrer'; }
        row.appendChild(link);
      } else if (a.onClick) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'sup-action-link';
        btn.textContent = a.label;
        btn.onclick = a.onClick;
        row.appendChild(btn);
      }
    });
    div.appendChild(row);
  }
  box.appendChild(div);
  box.scrollTop = box.scrollHeight;
}

function getSupportReply(query) {
  const q = (query || '').toLowerCase();
  if (/deliver|ship|mangal|coastal|karnataka|courier|time|pincode|free/.test(q)) {
    return {
      text: 'We offer local self-delivery within 15 km of Mangaluru, Karnataka, India, and tracked pan-India courier delivery across India. Shipping is ₹49 and FREE on orders ₹999+ (or for Dhenora Plus members).',
      actions: [
        { label: 'Shop Now', onClick: () => { toggleSupportBot(false); showPage('shop'); } },
        { label: 'Check Shipping Policy', onClick: () => openPolicyModal('shipping') }
      ]
    };
  }
  if (/pure|purity|bilona|lab|test|a2|fssai|cow|gir|hallikar|quality/.test(q)) {
    return {
      text: 'Dhenora A2 Bilona Desi Cow Ghee is churned from whole curd of indigenous desi cows and slow-simmered in small batches. Tap "View Lab Report" on any product to inspect batch purity parameters.',
      actions: [
        { label: 'Why Trust Us', onClick: () => { toggleSupportBot(false); showPage('trust'); } },
        { label: 'Browse Ghee', onClick: () => { toggleSupportBot(false); showPage('shop'); } }
      ]
    };
  }
  if (/gift|festiv|diwali|wedding|corporat|hamper|box/.test(q)) {
    return {
      text: 'We offer Dhenora Gift Boxes (2 × 250 ml) as well as custom festive and corporate gifting hampers with pan-India dispatch.',
      actions: [
        { label: 'WhatsApp for Gifting', href: window.DHENORA_CONFIG.SUPPORT_WA, external: true },
        { label: 'Email Us', href: 'mailto:' + window.DHENORA_CONFIG.SUPPORT_EMAIL }
      ]
    };
  }
  if (/bulk|b2b|wholesal|restaur|sweet|shop|retail|5 l|5l|tin|moq/.test(q)) {
    return {
      text: 'We supply 5 Litre and commercial bulk A2 Desi Cow Ghee packs for restaurants, sweet shops, and retailers in Mangalore, coastal Karnataka, and across India.',
      actions: [
        { label: 'Open B2B Inquiry', onClick: () => { toggleSupportBot(false); openBulkInquiry(); } },
        { label: 'WhatsApp B2B Desk', href: window.DHENORA_CONFIG.SUPPORT_WA, external: true }
      ]
    };
  }
  if (/order|track|return|refund|cancel|status|help|damaged/.test(q)) {
    return {
      text: 'You can view your order status in My Orders or track live via Track Order. We offer a 7-day return window for damaged or unsatisfactory items.',
      actions: [
        { label: 'View My Orders', onClick: () => { toggleSupportBot(false); showPage('orders'); } },
        { label: 'Track Shipment', href: '/track.html' }
      ]
    };
  }
  if (/coupon|offer|discount|plus|refer|wallet|welcome50|save/.test(q)) {
    return {
      text: 'Use WELCOME50 for ₹50 off your first order, or DHENORA100 for ₹100 off orders ₹999+. Join Dhenora Plus (₹499/year) for 5% off every order + free shipping, or earn 5% referral wallet cashback!',
      actions: [
        { label: 'Refer & Earn', onClick: () => { toggleSupportBot(false); showPage('refer'); } },
        { label: 'Dhenora Plus', onClick: () => { toggleSupportBot(false); openSubModal(); } }
      ]
    };
  }
  return {
    text: 'Thanks for reaching out! Our team is available on WhatsApp Business or at dhenorafoods@gmail.com.',
    actions: [
      { label: 'Chat on WhatsApp', href: window.DHENORA_CONFIG.SUPPORT_WA, external: true },
      { label: 'Contact Page', href: '/contact.html' }
    ]
  };
}

function sendSupportQuery(text) {
  appendUserMessage(text);
  const reply = getSupportReply(text);
  setTimeout(() => appendBotMessage(reply.text, reply.actions), 180);
}

function submitSupportInput() {
  const inp = document.getElementById('support-input');
  if (!inp) return;
  const val = inp.value.trim();
  if (!val) return;
  inp.value = '';
  sendSupportQuery(val);
}

async function syncStorefrontFromApi() {
  try {
    const data = await apiFetch('/public/storefront');
    if (data && data.coupons && typeof applyServerCoupons === 'function') {
      applyServerCoupons(data.coupons);
      // Drop applied coupon if it disappeared from the live catalogue.
      if (state.coupon && !COUPONS[String(state.coupon).toUpperCase()]) {
        state.coupon = null;
        saveState();
      }
    }
    if (data && Array.isArray(data.products) && data.products.length && typeof normalizeProduct === 'function') {
      PRODUCTS = data.products.map(normalizeProduct);
      if (typeof saveProductsCatalog === 'function') saveProductsCatalog();
    }
    if (data && data.cashfreeMode && window.DHENORA_CONFIG) {
      window.DHENORA_CONFIG.CASHFREE_MODE = data.cashfreeMode;
    }
    if (data && data.deliveryConfig && window.DHENORA_CONFIG) {
      const d = data.deliveryConfig;
      if (Number.isFinite(d.lat) && Number.isFinite(d.lng)) {
        window.DHENORA_CONFIG.STORE_LOCATION = { lat: d.lat, lng: d.lng };
      }
      if (Number.isFinite(d.radiusKm)) window.DHENORA_CONFIG.DELIVERY_RADIUS_KM = d.radiusKm;
    }
  } catch (err) {
    console.warn('Storefront catalogue sync skipped:', err.message || err);
  }
}

async function initStorefront() {
  await syncStorefrontFromApi();
  await fetchProductsFromSupabase();
  if (state.user && localStorage.getItem('dhenora_auth_token')) {
    await refreshWalletBalance({ render: false });
  }
  renderProducts('home-products', PRODUCTS.slice(0, 4));
  renderProducts('shop-products');
  updateHeaderBadges();
  updateSubBanner();
  applyLanguage(state.lang);
  initHero();
  setCheckoutStep(2);
  updateCheckoutSummary();

  const y = document.getElementById('footer-year');
  if (y) y.textContent = new Date().getFullYear();

  document.querySelectorAll('.modal-overlay').forEach((m) => {
    m.setAttribute('role', 'dialog');
    m.setAttribute('aria-modal', 'true');
    m.addEventListener('click', (e) => {
      if (e.target === m) closeModal(m.id);
    });
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const open = document.querySelector('.modal-overlay.show');
      if (open) closeModal(open.id);
    }
  });

  document.addEventListener('click', (e) => {
    const box = document.getElementById('search-suggestions');
    const bar = document.querySelector('.search-bar');
    if (box && bar && !bar.contains(e.target)) box.classList.remove('show');
  });

  const params = new URLSearchParams(window.location.search);
  const refParam = params.get('ref');
  if (refParam) {
    const refInput = document.getElementById('auth-ref');
    if (refInput) refInput.value = refParam.toUpperCase();
  }

  const hashPage = window.location.hash.replace('#', '');
  if (hashPage && document.getElementById('page-' + hashPage)) {
    showPage(hashPage);
  }
}

document.addEventListener('DOMContentLoaded', initStorefront);