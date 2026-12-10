/* =========================================================
   DHENORA — App Script (EN / KN / HI)
   ========================================================= */

const LOGO = '/assets/logo.png';

let STORE_LOCATION = { lat: 12.8171, lng: 74.8606 };
let DELIVERY_RADIUS_KM = 15;
let LOCAL_PINCODES = '575001-575030';

const DEFAULT_PRODUCTS = [
  { id:'p1', category:'ghee', name:'A2 Bilona Cow Ghee', size:'500 ml', price:749, mrp:899, stock:48, badge:'Bestseller', rating:4.9,
    img:'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=600&q=80',
    desc:'Our signature hand-churned A2 bilona ghee. Rich, grainy and aromatic — made from the curd of grass-fed desi cows.',
    batch:'',
    labTests:[] },
  { id:'p2', category:'ghee', name:'A2 Bilona Cow Ghee', size:'1 Litre', price:1399, mrp:1699, stock:30, badge:'Best Value', rating:4.9,
    img:'https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=600&q=80',
    desc:'The family-size jar. Same slow-made bilona ghee, better value per litre.',
    batch:'',
    labTests:[] },
  { id:'p3', category:'ghee', name:'A2 Bilona Cow Ghee', size:'250 ml', price:429, mrp:499, stock:60, badge:'Try Me', rating:4.8,
    img:'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=600&q=80',
    desc:'A smaller jar to start your Dhenora journey. Perfect for gifting too.',
    batch:'',
    labTests:[] },
  { id:'p4', category:'ghee', name:'Dhenora Gift Box', size:'2 × 250 ml', price:999, mrp:1199, stock:25, badge:'Gift', rating:4.9,
    img:'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=600&q=80',
    desc:'Two elegant 250 ml jars in a festive gift box. Ready to gift for weddings, Diwali and house-warmings.',
    batch:'',
    labTests:[] },
  { id:'p5', category:'ghee', name:'A2 Bilona Cow Ghee', size:'5 Litre', price:6499, mrp:7999, stock:12, badge:'Bulk', rating:4.9,
    img:'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=600&q=80',
    desc:'Bulk tin for large families and small restaurants. Slow-made, same quality as our smaller jars.',
    batch:'',
    labTests:[] },
  { id:'p6', category:'ghee', name:'Dhenora Combo Pack', size:'2 × 500 ml', price:1399, mrp:1798, stock:40, badge:'Combo', rating:4.8,
    img:'https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=600&q=80',
    desc:'Two 500 ml jars at a savings over buying individually. Our most popular two-pack.',
    batch:'',
    labTests:[] },
  { id:'p7', category:'oils', name:'Wood-Pressed Coconut Oil', size:'500 ml', price:549, mrp:649, stock:35, badge:'New', rating:4.8,
    img:'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=600&q=80',
    desc:'Cold wood-pressed coconut oil — unrefined, fragrant, ideal for cooking and hair care.',
    batch:'',
    labTests:[] },
  { id:'p8', category:'oils', name:'Wood-Pressed Groundnut Oil', size:'1 Litre', price:429, mrp:499, stock:42, badge:'', rating:4.7,
    img:'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=600&q=80',
    desc:'Traditional wood-pressed groundnut oil, unrefined and rich in natural aroma.',
    batch:'',
    labTests:[] },
  { id:'p9', category:'oils', name:'Cold-Pressed Mustard Oil', size:'1 Litre', price:379, mrp:449, stock:38, badge:'', rating:4.7,
    img:'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=600&q=80',
    desc:'Pungent, cold-pressed mustard oil — the traditional choice for pickles and cooking.',
    batch:'',
    labTests:[] },
  { id:'p10', category:'honey', name:'Raw Forest Honey', size:'500 g', price:499, mrp:599, stock:55, badge:'Raw', rating:4.9,
    img:'https://images.unsplash.com/photo-1587049354843-3c4c1c68c7c1?auto=format&fit=crop&w=600&q=80',
    desc:'Unprocessed, unfiltered forest honey — direct from tribal beekeepers in the Western Ghats.',
    batch:'',
    labTests:[] },
  { id:'p11', category:'flours', name:'Khapli Wheat Atta', size:'1 kg', price:199, mrp:249, stock:70, badge:'Ancient Grain', rating:4.8,
    img:'https://images.unsplash.com/photo-1586444248902-2f64eddc13df?auto=format&fit=crop&w=600&q=80',
    desc:'Stone-ground Khapli (emmer) wheat — an ancient grain, easier to digest, low glycemic.',
    batch:'',
    labTests:[] },
  { id:'p12', category:'flours', name:'Multi-Millet Atta', size:'1 kg', price:229, mrp:279, stock:50, badge:'', rating:4.7,
    img:'https://images.unsplash.com/photo-1586444248902-2f64eddc13df?auto=format&fit=crop&w=600&q=80',
    desc:'Five-millet blend — ragi, jowar, bajra, foxtail and kodo — stone-ground for chapatis.',
    batch:'',
    labTests:[] }
];



let PRODUCTS = loadProductsCatalog();

const DEFAULT_COUPONS = {
  WELCOME50:  { type:'flat', value:50,  min:0,    label:'Flat ₹50 off' },
  DHENORA100: { type:'flat', value:100, min:999,  label:'₹100 off on ₹999+' },
  SAVE10:     { type:'pct',  value:10,  min:0,    label:'10% off' },
  PLUS5:      { type:'pct',  value:5,   min:0,    label:'Plus member 5% off' }
};

let COUPONS = loadCouponsCatalog();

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
  referrals: null
};

let state = loadState();




/* Referral code: first 4 letters of surname + 3 random digits */


function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[c]));
}
function showToast(msg, isErr) {
  const t = document.getElementById('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.toggle('err', !!isErr);
  t.classList.add('show');
  clearTimeout(showToast._t);
  showToast._t = setTimeout(() => t.classList.remove('show'), 2600);
}
function copyText(text) {
  const done = () => showToast('Copied: ' + text);
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(done).catch(() => showToast('Copy failed', true));
  } else {
    const ta = document.createElement('textarea');
    ta.value = text; ta.style.position='fixed'; ta.style.opacity='0';
    document.body.appendChild(ta); ta.select();
    try { document.execCommand('copy'); done(); } catch { showToast('Copy failed', true); }
    ta.remove();
  }
}
function haversineKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const toRad = d => d * Math.PI / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat/2)**2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
function getShippingMode(lat, lng) {
  if (typeof lat !== 'number' || typeof lng !== 'number') return { mode: 'SHADOWFAX', distanceKm: null };
  const km = haversineKm(STORE_LOCATION.lat, STORE_LOCATION.lng, lat, lng);
  return { mode: km <= DELIVERY_RADIUS_KM ? 'SELF_DELIVERY' : 'SHADOWFAX', distanceKm: km };
}
function fmtINR(n) { return '₹' + Number(n).toLocaleString('en-IN'); }

function openModal(id) {
  const m = document.getElementById(id);
  if (!m) return;
  m.classList.add('show');
  document.body.style.overflow = 'hidden';
  const first = m.querySelector('input, button, textarea');
  if (first) setTimeout(() => first.focus(), 80);
}
function closeModal(id) {
  const m = document.getElementById(id);
  if (!m) return;
  m.classList.remove('show');
  if (!document.querySelector('.modal-overlay.show')) document.body.style.overflow = '';
}

const LANG_ORDER = ['en', 'kn', 'hi'];
const LANG_LABEL = { en: 'ಕನ್ನಡ', kn: 'हिन्दी', hi: 'English' };

function applyLanguage(lang) {
  if (!LANG_ORDER.includes(lang)) lang = 'en';
  state.lang = lang;
  saveState();
  document.body.classList.remove('lang-kn', 'lang-hi');
  if (lang === 'kn') document.body.classList.add('lang-kn');
  if (lang === 'hi') document.body.classList.add('lang-hi');
  document.documentElement.lang = lang;

  document.querySelectorAll('[data-en]').forEach(el => {
    el.textContent = el.dataset[lang] || el.dataset.en;
  });
  document.querySelectorAll('[data-html-en]').forEach(el => {
    const key = 'html' + lang.charAt(0).toUpperCase() + lang.slice(1);
    el.innerHTML = el.dataset[key] || el.dataset.htmlEn;
  });
  document.querySelectorAll('[data-placeholder-en]').forEach(el => {
    const key = 'placeholder' + lang.charAt(0).toUpperCase() + lang.slice(1);
    el.placeholder = el.dataset[key] || el.dataset.placeholderEn;
  });
  const btn = document.getElementById('lang-btn');
  if (btn) btn.textContent = LANG_LABEL[lang];
}
function toggleLanguage() {
  const next = LANG_ORDER[(LANG_ORDER.indexOf(state.lang) + 1) % 3];
  applyLanguage(next);
}

function showPage(page) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  const el = document.getElementById('page-' + page);
  if (el) el.classList.add('active');
  document.querySelectorAll('.desktop-nav a, .bottom-nav a').forEach(a => {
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
  if (sFab) sFab.classList.toggle('visible', page === 'account');
  if (page !== 'account') {
    const sPanel = document.getElementById('support-panel');
    if (sPanel) sPanel.classList.remove('show');
  }
}

function showBestsellersOnSearch() {
  const q = document.getElementById('search-input').value.trim();
  if (q) return;
  const box = document.getElementById('search-suggestions');
  if (!box || box.classList.contains('show')) return;
  const top = PRODUCTS.filter(p => p.badge === 'Bestseller' || p.badge === 'Best Value' || p.rating >= 4.9).slice(0, 4);
  if (!top.length) return;
  box.innerHTML = `
    <div class="ss-header">Bestsellers</div>
    ${top.map(p => `
      <div class="search-suggestion" onclick="selectSearchProduct('${p.id}')">
        <img src="${esc(p.img)}" alt="${esc(p.name)}">
        <div class="ss-info">
          <div class="ss-name">${esc(p.name)}</div>
          <div class="ss-size">${esc(p.size)}</div>
        </div>
        <div class="ss-price">${fmtINR(p.price)}</div>
      </div>`).join('')}`;
  box.classList.add('show');
}
function handleSearchInput() {
  const q = document.getElementById('search-input').value.trim().toLowerCase();
  const box = document.getElementById('search-suggestions');
  if (!q) { box.classList.remove('show'); box.innerHTML = ''; return; }
  const matches = PRODUCTS.filter(p =>
    p.name.toLowerCase().includes(q) || p.size.toLowerCase().includes(q)
  ).slice(0, 6);
  if (!matches.length) { box.classList.remove('show'); box.innerHTML = ''; return; }
  box.innerHTML = matches.map(p => `
    <div class="search-suggestion" onclick="selectSearchProduct('${p.id}')">
      <img src="${esc(p.img)}" alt="${esc(p.name)}">
      <div class="ss-info">
        <div class="ss-name">${esc(p.name)}</div>
        <div class="ss-size">${esc(p.size)}</div>
      </div>
      <div class="ss-price">${fmtINR(p.price)}</div>
    </div>
  `).join('');
  box.classList.add('show');
}
function selectSearchProduct(id) {
  document.getElementById('search-suggestions').classList.remove('show');
  document.getElementById('search-input').value = '';
  openProductModal(id);
}
function doSearch() {
  const q = document.getElementById('search-input').value.trim();
  if (!q) return;
  document.getElementById('search-suggestions').classList.remove('show');
  showPage('shop');
  const ql = q.toLowerCase();
  const matches = PRODUCTS.filter(p =>
    p.name.toLowerCase().includes(ql) || p.size.toLowerCase().includes(ql)
  );
  renderProducts('shop-products', matches);
}

function renderProducts(targetId, list) {
  const el = document.getElementById(targetId);
  if (!el) return;
  const data = list || PRODUCTS;
  if (!data.length) {
    el.innerHTML = `<div style="grid-column:1/-1;"><div class="empty-state">
      <i class="fas fa-search"></i>
      <h3>No products found</h3>
      <p>Try a different search term.</p>
      <button class="btn-outline" onclick="showPage('shop')">Show all products</button>
    </div></div>`;
    return;
  }
  el.innerHTML = data.map(p => productCardHTML(p)).join('');
}

function productCardHTML(p) {
  const inW = state.wishlist.includes(p.id);
  const out = p.stock === 0;
  return `
    <div class="product-card" id="card-${p.id}" onclick="openProductModal('${p.id}')">
      ${p.badge ? `<span class="badge">${esc(p.badge)}</span>` : ''}
      <button class="wishlist-heart ${inW ? 'active' : ''}" aria-label="Wishlist"
        onclick="event.stopPropagation();toggleWishlist('${p.id}')">
        <i class="${inW ? 'fas' : 'far'} fa-heart"></i>
      </button>
      <img src="${esc(p.img)}" alt="${esc(p.name)} ${esc(p.size)}" loading="lazy" id="img-${p.id}">
      <h3>${esc(p.name)}</h3>
      <div class="size">${esc(p.size)}</div>
      <div class="price">${fmtINR(p.price)} <small>${fmtINR(p.mrp)}</small></div>
      <div class="stock-status ${out ? 'out' : ''}">${out ? 'Out of stock' : `In stock (${p.stock})`}</div>
      <div class="card-actions">
        <div class="qty-selector" onclick="event.stopPropagation()">
          <button onclick="changeCardQty('${p.id}', -1)">−</button>
          <input type="text" value="1" id="qty-${p.id}" readonly aria-label="Quantity">
          <button onclick="changeCardQty('${p.id}', 1)">+</button>
        </div>
        <button class="btn-add" ${out ? 'disabled' : ''}
          onclick="event.stopPropagation();addToCartFromCard('${p.id}')">
          ${out ? 'Sold Out' : 'Add to Cart'}
        </button>
      </div>
    </div>
  `;
}
function changeCardQty(id, delta) {
  const p = PRODUCTS.find(x => x.id === id);
  const input = document.getElementById('qty-' + id);
  if (!p || !input) return;
  let v = parseInt(input.value) || 1;
  v = Math.min(p.stock || 1, Math.max(1, v + delta));
  input.value = v;
}
function addToCartFromCard(id) {
  const input = document.getElementById('qty-' + id);
  const qty = Math.max(1, parseInt(input?.value) || 1);
  const img = document.getElementById('img-' + id);
  flyToCart(img);
  addToCart(id, qty);
  if (input) input.value = 1;
}

/* Fly-to-cart animation */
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
    target.classList.add('bump');
    setTimeout(() => target.classList.remove('bump'), 500);
  }, 900);
}

function openProductModal(id) {
  const p = PRODUCTS.find(x => x.id === id);
  if (!p) return;
  const inW = state.wishlist.includes(id);
  const labBtn = p.labTests ? `
    <button class="view-lab-btn" onclick="openLabReport('${p.id}')">
      <i class="fas fa-flask-vial"></i> View Lab Report
    </button>` : '';
  const galleryImgs = (p.images && p.images.length) ? p.images : (p.img ? [p.img] : []);
  const thumbsHtml = galleryImgs.length > 1 ? `<div style="display:flex;gap:8px;justify-content:center;margin-top:10px;flex-wrap:wrap;">${galleryImgs.map((u, idx) => `<img src="${esc(u)}" alt="${esc(p.name)} ${idx+1}" onclick="document.getElementById('pm-main-img').src=this.src" style="width:48px;height:48px;object-fit:cover;border-radius:6px;border:1px solid var(--border);cursor:pointer;">`).join('')}</div>` : '';
  const videoHtml = p.videoUrl ? `<div style="margin:12px 0;"><a href="${esc(p.videoUrl)}" target="_blank" rel="noopener noreferrer" style="font-size:0.75rem;color:var(--gold);font-weight:700;text-decoration:none;"><i class="fas fa-play-circle"></i> Watch Product Video</a></div>` : '';
  const farmMeta = (p.farm || p.harvestDate) ? `<p style="font-size:0.74rem;color:var(--muted);margin-bottom:10px;">${p.farm ? 'Source: ' + esc(p.farm) : ''}${p.farm && p.harvestDate ? ' · ' : ''}${p.harvestDate ? 'Batch: ' + esc(p.harvestDate) : ''}</p>` : '';
  document.getElementById('product-modal-body').innerHTML = `
    <div style="text-align:center;">
      <img id="pm-main-img" src="${esc(galleryImgs[0] || p.img || '')}" alt="${esc(p.name)}" style="width:100%;max-width:280px;height:220px;object-fit:contain;">
      ${thumbsHtml}
      ${videoHtml}
      ${p.badge ? `<span class="badge" style="position:static;display:inline-block;margin-top:10px;">${esc(p.badge)}</span>` : ''}
      <h2 class="modal-title" style="margin-top:14px;">${esc(p.name)}</h2>
      <p class="modal-sub" style="margin-bottom:10px;">${esc(p.size)} · ${p.rating} ★</p>
      ${farmMeta}
      <p style="font-size:0.88rem;line-height:1.6;color:var(--text);margin-bottom:16px;">${esc(p.desc)}</p>
      <div style="font-family:var(--heading);font-size:1.8rem;color:var(--green);margin-bottom:14px;">
        ${fmtINR(p.price)} <small style="text-decoration:line-through;color:#999;font-size:0.9rem;">${fmtINR(p.mrp)}</small>
      </div>
      ${labBtn}
      <div style="display:flex;gap:8px;justify-content:center;">
        <button class="btn-outline" style="flex:1;" onclick="event.stopPropagation();toggleWishlist('${p.id}');openProductModal('${p.id}')">
          <i class="${inW ? 'fas' : 'far'} fa-heart"></i> ${inW ? 'Saved' : 'Save'}
        </button>
        <button class="btn-primary" style="flex:2;" ${p.stock === 0 ? 'disabled' : ''}
          onclick="addToCartFromModal('${p.id}')">
          <i class="fas fa-shopping-bag"></i> ${p.stock === 0 ? 'Sold Out' : 'Add to Cart'}
        </button>
      </div>
    </div>
  `;
  openModal('product-modal');
}

function addToCartFromModal(id) {
  const modalImg = document.querySelector('#product-modal-body img');
  flyToCart(modalImg);
  addToCart(id, 1);
  setTimeout(() => closeModal('product-modal'), 300);
}

function openLabReport(id) {
  const p = PRODUCTS.find(x => x.id === id);
  if (!p || !p.labTests) return;
  const rows = p.labTests.map(t => `
    <div class="lab-row">
      <span>${esc(t.name)}</span>
      <b>${esc(t.value)} <i class="fas fa-check-circle"></i></b>
    </div>`).join('');
  document.getElementById('product-modal-body').innerHTML = `
    <div>
      <button class="btn-outline" style="margin-bottom:16px;" onclick="openProductModal('${p.id}')">
        <i class="fas fa-arrow-left"></i> Back to product
      </button>
      <h2 class="modal-title"><i class="fas fa-flask-vial" style="color:var(--gold);"></i> Lab Report</h2>
      <p class="modal-sub">${esc(p.name)} · Batch ${esc(p.batch)}</p>
      <div class="lab-card">
        <div class="lab-meta">
          <div><span>Tested by</span><b>NABL-accredited lab</b></div>
        </div>
        <div class="lab-rows">${rows}</div>
        <p style="font-size:0.72rem;color:var(--muted);margin-top:14px;line-height:1.5;">
          Every batch is independently tested for purity, adulterants and freshness before packing.
          Contact dhenorafoods@gmail.com for a signed PDF report.
        </p>
      </div>
    </div>`;
}

function toggleWishlist(id) {
  const i = state.wishlist.indexOf(id);
  if (i >= 0) state.wishlist.splice(i, 1);
  else state.wishlist.push(id);
  saveState();
  updateHeaderBadges();
  renderProducts('home-products', PRODUCTS.slice(0, 4));
  if (document.getElementById('page-shop').classList.contains('active')) renderProducts('shop-products');
  if (document.getElementById('page-wishlist').classList.contains('active')) renderWishlist();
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
  const items = PRODUCTS.filter(p => state.wishlist.includes(p.id));
  el.innerHTML = `<div class="products-grid">${items.map(productCardHTML).join('')}</div>`;
}

function addToCart(id, qty) {
  const p = PRODUCTS.find(x => x.id === id);
  if (!p) return;
  const existing = state.cart.find(c => c.id === id);
  if (existing) existing.qty = Math.min(p.stock, existing.qty + qty);
  else state.cart.push({ id, qty });
  saveState();
  updateHeaderBadges();
  showToast(`${p.name} ${p.size} added to cart`);
}
function changeQty(id, delta) {
  const c = state.cart.find(x => x.id === id);
  if (!c) return;
  const p = PRODUCTS.find(x => x.id === id);
  c.qty = Math.min(p.stock, Math.max(1, c.qty + delta));
  saveState();
  updateHeaderBadges();
  renderCart();
}
function removeFromCart(id) {
  state.cart = state.cart.filter(c => c.id !== id);
  saveState();
  updateHeaderBadges();
  renderCart();
  showToast('Item removed');
}

function computeTotals() {
  let subtotal = 0, mrpTotal = 0;
  state.cart.forEach(c => {
    const p = PRODUCTS.find(x => x.id === c.id);
    if (p) { subtotal += p.price * c.qty; mrpTotal += p.mrp * c.qty; }
  });
  let discount = 0;
  if (state.coupon && COUPONS[state.coupon]) {
    const cp = COUPONS[state.coupon];
    if (subtotal >= cp.min) {
      discount = Math.min(subtotal, cp.type === 'flat' ? cp.value : Math.round(subtotal * cp.value / 100));
    }
  }
  const walletUsed = state.useWallet ? Math.min(state.wallet, subtotal - discount) : 0;
  const freeShip = subtotal - discount >= 999 || state.isPlus;
  const shipping = state.cart.length && !freeShip ? 49 : 0;
  const total = Math.max(0, subtotal - discount - walletUsed + shipping);
  return { subtotal, mrpTotal, discount, walletUsed, shipping, total };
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
  const itemsHTML = state.cart.map(c => {
    const p = PRODUCTS.find(x => x.id === c.id);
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
          <button onclick="changeQty('${p.id}', -1)">−</button>
          <input value="${c.qty}" readonly aria-label="Quantity">
          <button onclick="changeQty('${p.id}', 1)">+</button>
        </div>
        <button class="ci-remove" onclick="removeFromCart('${p.id}')" aria-label="Remove"><i class="fas fa-times"></i></button>
      </div>`;
  }).join('');

  const t = computeTotals();
  const availCoupons = Object.entries(COUPONS).filter(([k]) => k !== state.coupon)
    .map(([k, v]) => `<div class="avail-coupon">
        <div><span class="ac-code">${k}</span><span class="ac-desc">${esc(v.label)}</span></div>
        <button onclick="applyCouponCode('${k}')">Apply</button>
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
            <span><i class="fas fa-check-circle"></i> ${state.coupon} applied</span>
            <button onclick="removeCoupon()"><i class="fas fa-times"></i></button>
          </div>` : `
          <div class="coupon-row">
            <input id="coupon-input" placeholder="Coupon code" oninput="this.value=this.value.toUpperCase()">
            <button onclick="applyCouponCode(document.getElementById('coupon-input').value)">Apply</button>
          </div>
          <div class="coupon-msg" id="coupon-msg"></div>
        `}
        ${state.wallet > 0 ? `
          <label class="wallet-toggle">
            <input type="checkbox" ${state.useWallet ? 'checked' : ''} onchange="toggleWallet(this.checked)">
            <span>Use wallet balance</span>
            <b>${fmtINR(state.wallet)}</b>
          </label>` : ''}
        ${availCoupons ? `<div class="avail-coupons-label">Available coupons</div>${availCoupons}` : ''}
      </div>

      <button class="btn-primary" style="margin-top:18px;" onclick="openCheckout()">
        <i class="fas fa-lock"></i> Proceed to Checkout
      </button>
    </div>
  </div>`;
}

function applyCouponCode(code) {
  code = (code || '').trim().toUpperCase();
  const msg = document.getElementById('coupon-msg');
  if (!code) { if (msg) { msg.textContent = 'Enter a code'; msg.className = 'coupon-msg err'; } return; }
  const cp = COUPONS[code];
  if (!cp) { if (msg) { msg.textContent = 'Invalid code'; msg.className = 'coupon-msg err'; } return; }
  const t = computeTotals();
  if (t.subtotal < cp.min) {
    if (msg) { msg.textContent = `Minimum order ${fmtINR(cp.min)} required`; msg.className = 'coupon-msg err'; }
    return;
  }
  state.coupon = code;
  saveState();
  showToast('Coupon applied');
  renderCart();
}
function removeCoupon() {
  state.coupon = null;
  saveState();
  renderCart();
}
function toggleWallet(on) {
  state.useWallet = !!on;
  saveState();
  renderCart();
}

function updateHeaderBadges() {
  const cartCount = state.cart.reduce((s, c) => s + c.qty, 0);
  const wishCount = state.wishlist.length;
  const cb = document.getElementById('cart-badge');
  const wb = document.getElementById('wishlist-badge');
  const fcb = document.getElementById('floating-cart-badge');
  if (cb) {
    cb.textContent = cartCount;
    cb.style.display = cartCount ? '' : 'none';
    cb.classList.remove('pop'); void cb.offsetWidth; cb.classList.add('pop');
  }
  if (fcb) {
    fcb.textContent = cartCount;
    fcb.style.display = cartCount ? '' : 'none';
    fcb.classList.remove('pop'); void fcb.offsetWidth; fcb.classList.add('pop');
  }
  if (wb) {
    wb.textContent = wishCount;
    wb.style.display = wishCount ? '' : 'none';
  }
}

function openCheckout() {
  if (!state.cart.length) { showToast('Your cart is empty', true); return; }
  const saved = state.savedAddress;
  const box = document.getElementById('co-saved-address');
  const form = document.getElementById('co-address-form');
  const quick = document.getElementById('co-quick-note');

  if (saved && saved.name && saved.phone && saved.address) {
    box.classList.add('show');
    form.style.display = 'none';
    quick.style.display = 'flex';
    document.getElementById('sa-name').textContent = saved.name;
    document.getElementById('sa-line').textContent = `${saved.address}, ${saved.city} — ${saved.pincode}`;
    document.getElementById('sa-phone').textContent = '+91 ' + saved.phone;
  } else {
    box.classList.remove('show');
    form.style.display = '';
    quick.style.display = 'none';
    if (state.user) {
      document.getElementById('co-name').value = state.user.name || '';
      document.getElementById('co-phone').value = state.user.phone || '';
    }
  }
  setCheckoutStep(2);
  updateCheckoutSummary();
  openModal('checkout-modal');
}

function setCheckoutStep(step) {
  document.getElementById('co-step-2').style.display = step === 2 ? '' : 'none';
  document.getElementById('co-step-3').style.display = step === 3 ? '' : 'none';
  const stepsEl = document.getElementById('co-steps');
  const steps = [
    { n: 1, lbl: 'Place Order' },
    { n: 2, lbl: 'Checkout' },
    { n: 3, lbl: 'Payment' }
  ];
  stepsEl.innerHTML = steps.map((s, i) => {
    const cls = step === s.n ? 'step active' : step > s.n ? 'step done' : 'step';
    return `
      <div class="${cls}"><span class="dot">${step > s.n ? '✓' : s.n}</span><span class="lbl">${s.lbl}</span></div>
      ${i < steps.length - 1 ? `<div class="step-line ${step > s.n ? 'done' : ''}"></div>` : ''}
    `;
  }).join('');
  if (step === 3) updatePayTotals();
}

function updateCheckoutSummary() {
  const t = computeTotals();
  const rows = document.getElementById('checkout-summary-rows');
  rows.innerHTML = `
    <div class="sum-row"><span>Subtotal (${state.cart.reduce((s,c)=>s+c.qty,0)} items)</span><b>${fmtINR(t.subtotal)}</b></div>
    ${t.discount ? `<div class="sum-row discount"><span>Discount</span><b>− ${fmtINR(t.discount)}</b></div>` : ''}
    ${t.walletUsed ? `<div class="sum-row discount"><span>Wallet</span><b>− ${fmtINR(t.walletUsed)}</b></div>` : ''}
    <div class="sum-row"><span>Shipping</span><b>${t.shipping === 0 ? 'FREE' : fmtINR(t.shipping)}</b></div>
  `;
  document.getElementById('checkout-total').textContent = fmtINR(t.total);
  const s = document.getElementById('checkout-savings');
  const saved = t.mrpTotal - t.subtotal + t.discount + t.walletUsed;
  s.innerHTML = saved > 0 ? `<div class="savings-note">You save ${fmtINR(saved)}</div>` : '';
}

function editCheckoutAddress() {
  const box = document.getElementById('co-saved-address');
  const form = document.getElementById('co-address-form');
  const quick = document.getElementById('co-quick-note');
  box.classList.remove('show');
  form.style.display = '';
  quick.style.display = 'none';
  const s = state.savedAddress || {};
  document.getElementById('co-name').value = s.name || '';
  document.getElementById('co-phone').value = s.phone || '';
  document.getElementById('co-address').value = s.address || '';
  document.getElementById('co-city').value = s.city || '';
  document.getElementById('co-pincode').value = s.pincode || '';
  document.getElementById('co-use-saved-link').style.display = 'block';
}
function useSavedCheckoutAddress() {
  if (!state.savedAddress) return;
  openCheckout();
}

function detectLocation() {
  if (!navigator.geolocation) return showToast('Geolocation not supported', true);
  const status = document.getElementById('location-status');
  if (status) status.textContent = 'Detecting...';
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      const lat = pos.coords.latitude, lng = pos.coords.longitude;
      const result = getShippingMode(lat, lng);
      window.__customerCoords = { lat, lng };
      const distTxt = result.distanceKm != null ? result.distanceKm.toFixed(1) + ' km from store' : 'Location captured';
      const modeTxt = result.mode === 'SELF_DELIVERY' ? 'Self-delivery (within 15 km)' : 'Shadowfax courier (beyond 15 km)';
      if (status) status.innerHTML = `✓ ${distTxt} — <b>${modeTxt}</b>`;
    },
    () => { if (status) status.textContent = 'Location permission denied'; },
    { enableHighAccuracy: false, timeout: 8000 }
  );
}

function goToPayment() {
  const saved = state.savedAddress;
  const boxShown = document.getElementById('co-saved-address').classList.contains('show');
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

    if (document.getElementById('co-save-address').checked) {
      state.savedAddress = address;
      saveState();
    }
  }

  state.pendingAddress = address;
  setCheckoutStep(3);
  updatePayTotals();
}

function updatePayTotals() {
  const addr = state.pendingAddress || state.savedAddress || {};
  applyFarDeliveryRules(addr);
  document.querySelectorAll('.pay-choice').forEach(p => {
    const active = p.dataset.pay === state.payMethod;
    p.classList.toggle('active', active);
    p.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  document.getElementById('pay-cod-note').classList.toggle('show', state.payMethod === 'COD');
  document.getElementById('pay-upi-box').classList.toggle('show', state.payMethod === 'UPI');
  document.getElementById('pay-card-note').classList.toggle('show', state.payMethod === 'CARD');
  document.getElementById('pay-other-note').classList.toggle('show', state.payMethod === 'OTHER');
  const t = computeTotals();
  const ship = getShippingMode(addr.lat, addr.lng);
  const shipLabel = !isFarDelivery(addr)
    ? `Local delivery (${ship.distanceKm ? ship.distanceKm.toFixed(1) + ' km' : 'local'})`
    : 'Courier delivery — we will call you to confirm';

  document.getElementById('pay-recap').innerHTML = `
    <div style="display:flex;justify-content:space-between;margin-bottom:6px;">
      <span style="color:var(--muted);">Deliver to</span>
      <b>${esc(addr.name || '')}</b>
    </div>
    <div style="font-size:0.75rem;color:var(--muted);line-height:1.5;">
      ${esc(addr.address || '')}${addr.city ? ', ' + esc(addr.city) : ''}${addr.pincode ? ' — ' + esc(addr.pincode) : ''}<br>
      Phone: ${esc(addr.phone || '')}<br>
      <b>${esc(shipLabel)}</b>
    </div>
  `;
  document.getElementById('pay-total').textContent = fmtINR(t.total);
  const label = document.getElementById('pay-btn-label');
  if (label) label.textContent = state.payMethod === 'COD' ? 'Place Order' : 'Continue securely · ' + fmtINR(t.total);
}

function selectPayment(el) {
  document.querySelectorAll('.pay-choice').forEach(p => {
    const active = p === el;
    p.classList.toggle('active', active);
    p.setAttribute('aria-pressed', active ? 'true' : 'false');
  });
  state.payMethod = el.dataset.pay;
  document.getElementById('pay-cod-note').classList.toggle('show', state.payMethod === 'COD');
  document.getElementById('pay-upi-box').classList.toggle('show', state.payMethod === 'UPI');
  document.getElementById('pay-card-note').classList.toggle('show', state.payMethod === 'CARD');
  document.getElementById('pay-other-note').classList.toggle('show', state.payMethod === 'OTHER');
  updatePayTotals();
}





function renderOrders() {
  const el = document.getElementById('orders-content');
  if (!el) return;
  if (!state.orders.length) {
    el.innerHTML = `<div class="empty-state">
      <i class="fas fa-box-open"></i>
      <h3>No orders yet</h3>
      <p>Your first jar of Dhenora ghee is one tap away.</p>
      <button class="btn-outline" onclick="showPage('shop')">Start Shopping</button>
    </div>`;
    return;
  }
  el.innerHTML = state.orders.map(o => {
    const items = o.items.map(it => `
      <div class="order-detail-item">
        <div>
          <div class="odi-name">${esc(it.name)}</div>
          <div class="odi-meta">${esc(it.size)} × ${it.qty}</div>
        </div>
        <div class="odi-price">${fmtINR(it.price * it.qty)}</div>
      </div>
    `).join('');
    const date = new Date(o.date).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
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
              <div class="si-row"><span>Name</span><b>${esc(o.address.name)}</b></div>
              <div class="si-row"><span>Phone</span><b>${esc(o.address.phone)}</b></div>
              <div class="si-row"><span>Address</span><b>${esc(o.address.address)}${o.address.city ? ', ' + esc(o.address.city) : ''}${o.address.pincode ? ' — ' + esc(o.address.pincode) : ''}</b></div>
              <div class="si-row"><span>Method</span><b>${o.shippingMode === 'SELF_DELIVERY' ? 'Self-delivery' : 'Shadowfax courier'}</b></div>
              <div class="si-row"><span>Payment</span><b>${esc(o.payment)}${o.paid ? ' · Paid' : ' · Pay on delivery'}</b></div>
              ${o.requiresCallConfirmation && o.callConfirmation && o.callConfirmation.status === 'PENDING' ? '<div class="si-row"><span>Next step</span><b>Our team will call you to confirm this order</b></div>' : ''}
            </div>
            <div class="order-actions">
              <button class="btn-outline" onclick="copyText('${esc(o.id)}')"><i class="fas fa-copy"></i> Copy ID</button>
              <a class="btn-outline" href="https://wa.me/message/2B2AH7JDPJPPF1" target="_blank" rel="noopener noreferrer" style="text-decoration:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;"><i class="fab fa-whatsapp"></i> Support</a>
            </div>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

function renderAccount() {
  const el = document.getElementById('account-content');
  if (!el) return;
  if (!state.user) {
    el.innerHTML = `<div class="empty-state">
      <i class="far fa-user"></i>
      <h3>Welcome to Dhenora</h3>
      <p>Sign in to sync your wallet, orders and saved addresses.</p>
      <div style="display:flex;flex-direction:column;gap:10px;max-width:300px;margin:0 auto;">
        
        <button class="btn-primary" style="width:100%;" onclick="openAuth('login')">
          <i class="fas fa-sign-in-alt"></i> Login / Sign Up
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
    </div>` : '';

  const wEarned = state.walletEarned || 0;
  const wUsed = state.walletUsed || 0;
  const wWithdrawn = state.walletWithdrawn || 0;
  const wBalance = state.wallet || 0;
  const canWithdraw = wBalance >= 200;

  el.innerHTML = `<div class="account-grid">
    <div class="profile-card">
      <div class="profile-avatar">${esc(initials)}</div>
      <h3>${esc(state.user.name || 'Dhenora Customer')}</h3>
      <div class="pc-email">${state.user.phone ? '+91 ' + esc(state.user.phone) : ''}${state.user.phone && state.user.email ? ' · ' : ''}${state.user.email ? esc(state.user.email) : ''}</div>
      <button class="btn-outline" style="width:100%;" onclick="signOut()"><i class="fas fa-sign-out-alt"></i> Sign Out</button>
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
      ${state.orders.length ? state.orders.slice(0, 5).map(o => `
        <div class="order-card">
          <div class="order-head">
            <div class="oh-id">#${esc(o.id)}</div>
            <div class="order-status ${o.status === 'Delivered' ? 'delivered' : ''}">${esc(o.status)}</div>
          </div>
          <div class="order-items">${o.items.map(i => `${esc(i.name)} ${esc(i.size)} × ${i.qty}`).join('<br>')}</div>
          <div class="order-foot">
            <span style="color:var(--muted);">${new Date(o.date).toLocaleDateString('en-IN')}</span>
            <b>${fmtINR(o.total)}</b>
          </div>
        </div>
      `).join('') : `<div class="empty-state"><i class="fas fa-box-open"></i><h3>No orders yet</h3><button class="btn-outline" onclick="showPage('shop')">Shop Now</button></div>`}
    </div>
  </div>`;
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





function copyReferralCode() {
  const code = state.user && state.user.referralCode;
  if (!code) return showToast('Sign in to get your referral code', true);
  copyText(code);
}

function shareReferWhatsApp() {
  const code = state.user && state.user.referralCode;
  if (!code) return showToast('Sign in to get your referral code', true);
  const origin = window.location.origin;
  const msg = `Hey! I'm using Dhenora for pure A2 bilona ghee. Order with my referral code *${code}* here: ${origin}/?ref=${code}`;
  const url = `https://wa.me/?text=${encodeURIComponent(msg)}`;
  window.open(url, '_blank');
}

function shareReferNative() {
  const code = state.user && state.user.referralCode;
  if (!code) return showToast('Sign in to get your referral code', true);
  const origin = window.location.origin;
  const msg = `Order pure A2 bilona ghee from Dhenora using my referral code ${code}: ${origin}/?ref=${code}`;
  if (navigator.share) {
    navigator.share({
      title: 'Dhenora Refer & Earn — 5% Cashback',
      text: msg,
      url: `${origin}/?ref=${code}`
    }).catch(() => {});
  } else {
    copyText(msg);
    showToast('Link copied — paste it anywhere');
  }
}

let authMode = 'login';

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
  document.querySelectorAll('.auth-signup-only').forEach(el => {
    el.style.display = isSignup ? '' : 'none';
  });
  document.querySelectorAll('.auth-login-only').forEach(el => {
    el.style.display = isSignup ? 'none' : '';
  });
  document.getElementById('auth-title').textContent = isSignup ? 'Create Account' : 'Login';
  document.getElementById('auth-sub').textContent = isSignup
    ? 'Create your Dhenora account with your mobile number and email.'
    : 'Welcome to Dhenora. Sign in with your mobile number or email and password.';
  // Keep the submit action distinct from the account-creation heading/link.
  document.getElementById('auth-submit-btn').textContent = isSignup ? 'Sign Up' : 'Login';
  document.getElementById('auth-switch-text').textContent = isSignup ? 'Already have an account?' : 'New to Dhenora?';
  document.getElementById('auth-switch-link').textContent = isSignup ? 'Login' : 'Create Account';
  const passwordInput = document.getElementById('auth-password');
  if (passwordInput) passwordInput.autocomplete = isSignup ? 'new-password' : 'current-password';
  const sf = document.getElementById('auth-step-form');
  if (sf) sf.style.display = '';
  setTimeout(initGoogleSignInUI, 80);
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
    const pct = (score / 5) * 100;
    bar.style.width = pct + '%';
    bar.style.background = score <= 2 ? '#c0392b' : score === 3 ? '#e67e22' : score === 4 ? '#f1c40f' : '#2e7d32';
  }
  if (label) label.textContent = ['', 'Very weak', 'Weak', 'Fair', 'Strong', 'Very strong'][score];
  document.querySelectorAll('#pw-rules li').forEach(li => {
    li.classList.toggle('ok', !!c[li.dataset.rule]);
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



















let otpResendTimer = null;












function openSubModal() {
  if (state.isPlus) {
    showToast('You are already a Dhenora Plus member');
    return;
  }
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

function openAddressModal() {
  const s = state.savedAddress || {};
  document.getElementById('ad-name').value = s.name || '';
  document.getElementById('ad-phone').value = s.phone || '';
  document.getElementById('ad-address').value = s.address || '';
  document.getElementById('ad-city').value = s.city || '';
  document.getElementById('ad-pincode').value = s.pincode || '';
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

const HERO_DURATION = 5000;
let heroIndex = 0;
let heroElapsed = 0;
let heroTimer = null;
let heroPaused = false;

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
    let touchStartX = 0, touchStartY = 0, justSwiped = false;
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
        justSwiped = true;
        if (dx < 0) nextSlide(); else prevSlide();
        setTimeout(() => { justSwiped = false; }, 300);
      }
    }, { passive: true });
    wrap.addEventListener('click', (e) => {
      if (justSwiped) return;
      if (e.target.closest('.hero-shop-btn') || e.target.closest('.hero-dot') || e.target.closest('.hero-arrow')) return;
      const rect = wrap.getBoundingClientRect();
      const relX = e.clientX - rect.left;
      if (relX < rect.width * 0.35) {
        prevSlide();
      } else if (relX > rect.width * 0.65) {
        nextSlide();
      } else {
        toggleHeroPause(e);
      }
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
  slides.forEach(s => s.classList.remove('active'));
  dots.forEach(d => d.classList.remove('active'));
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
    if (fill) fill.style.width = Math.min(100, heroElapsed / HERO_DURATION * 100) + '%';
    if (heroElapsed >= HERO_DURATION) {
      const total = document.querySelectorAll('.hero-slide').length;
      goToSlide((heroIndex + 1) % total);
    }
  }, 100);
}
function resetHeroTimer() { startHeroTimer(); }

function init() {
  renderProducts('home-products', PRODUCTS.slice(0, 4));
  renderProducts('shop-products');
  updateHeaderBadges();
  updateSubBanner();
  applyLanguage(state.lang);
  initHero();
  setCheckoutStep(2);
  updateCheckoutSummary();

  document.querySelectorAll('.modal-overlay').forEach(m => {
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

  window.__cashfreeMode = window.__cashfreeMode || 'sandbox';

  // Handle ?ref= referral from URL — prefill signup referral code
  const params = new URLSearchParams(window.location.search);
  const refParam = params.get('ref');
  if (refParam) {
    const refInput = document.getElementById('auth-ref');
    if (refInput) refInput.value = refParam.toUpperCase();
    state.referredBy = refParam.toUpperCase().slice(0, 15);
    saveState();
  }
  bootBackend();

  // Invite first-time visitors to sign in 15 seconds after the storefront loads.
  // Existing customer sessions and admin sessions are never interrupted.
  setTimeout(async () => {
    if (sessionStorage.getItem('dhenora_auth_prompted')) return;

    // Revalidate a stored session before deciding that this is a guest visitor.
    if (!state.user && getToken()) await loadAccountData();

    const adminOpen = document.getElementById('dhenora-admin-root')?.classList.contains('active');
    if (state.user || adminOpen) return;

    // Avoid stacking the login popup over another active dialog; show it
    // as soon as that dialog closes, without prompting repeatedly afterward.
    const tryOpenLoginPrompt = () => {
      if (sessionStorage.getItem('dhenora_auth_prompted') || state.user) return;
      if (document.getElementById('dhenora-admin-root')?.classList.contains('active')) return;
      if (document.querySelector('.modal-overlay.show')) {
        setTimeout(tryOpenLoginPrompt, 1000);
        return;
      }
      sessionStorage.setItem('dhenora_auth_prompted', '1');
      openAuth('login');
    };
    tryOpenLoginPrompt();
  }, 15000);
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


const SUPPORT_WA = 'https://wa.me/message/2B2AH7JDPJPPF1';
const SUPPORT_EMAIL = 'dhenorafoods@gmail.com';
const SUPPORT_PHONE = '+917676744265';
let supportInitialized = false;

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
          { label: 'WhatsApp Support', href: SUPPORT_WA, external: true },
          { label: 'Call +91 76767 44265', href: 'tel:' + SUPPORT_PHONE }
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
    actions.forEach(a => {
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
      text: 'We offer Dhenora Gift Boxes (2 x 250 ml) as well as custom festive and corporate gifting hampers with pan-India dispatch. Message us on WhatsApp or email for bulk gifting quotes.',
      actions: [
        { label: 'WhatsApp for Gifting', href: SUPPORT_WA, external: true },
        { label: 'Email Us', href: 'mailto:' + SUPPORT_EMAIL }
      ]
    };
  }
  if (/bulk|b2b|wholesal|restaur|sweet|shop|retail|5 l|5l|tin|moq/.test(q)) {
    return {
      text: 'We supply 5 Litre and commercial bulk A2 Desi Cow Ghee packs for restaurants, sweet shops, and retailers in Mangalore, coastal Karnataka, and across India.',
      actions: [
        { label: 'Open B2B Inquiry', onClick: () => { toggleSupportBot(false); openBulkInquiry(); } },
        { label: 'WhatsApp B2B Desk', href: SUPPORT_WA, external: true }
      ]
    };
  }
  if (/order|track|return|refund|cancel|status|help|damaged/.test(q)) {
    return {
      text: 'You can view your order status in My Orders. We also offer a 7-day return window for damaged or unsatisfactory items—reach out on WhatsApp or email with your Order ID.',
      actions: [
        { label: 'View My Orders', onClick: () => { toggleSupportBot(false); showPage('orders'); } },
        { label: 'WhatsApp Support', href: SUPPORT_WA, external: true }
      ]
    };
  }
  if (/coupon|offer|discount|plus|refer|wallet|welcome50|save/.test(q)) {
    return {
      text: 'Use WELCOME50 for ₹50 off your first order, or DHENORA100 for ₹100 off orders ₹999+. You can also join Dhenora Plus (₹499/year) for 5% off every order + free shipping, or earn 5% wallet cashback on every referral order (redeem at checkout or withdraw to UPI at ₹200+)!',
      actions: [
        { label: 'Refer & Earn', onClick: () => { toggleSupportBot(false); showPage('refer'); } },
        { label: 'Dhenora Plus', onClick: () => { toggleSupportBot(false); openSubModal(); } }
      ]
    };
  }
  if (/human|agent|call|phone|contact|whatsapp|email|talk/.test(q)) {
    return {
      text: 'You can reach our team directly on WhatsApp Business, by phone at +91 76767 44265, or by email at dhenorafoods@gmail.com.',
      actions: [
        { label: 'Chat on WhatsApp', href: SUPPORT_WA, external: true },
        { label: 'Call Now', href: 'tel:' + SUPPORT_PHONE },
        { label: 'Email Us', href: 'mailto:' + SUPPORT_EMAIL }
      ]
    };
  }
  return {
    text: 'Thanks for reaching out! I can help with delivery, A2 Bilona purity, festive/corporate gifting, bulk B2B supply, or order tracking. For anything specific, our team is available on WhatsApp Business or at dhenorafoods@gmail.com.',
    actions: [
      { label: 'Chat on WhatsApp', href: SUPPORT_WA, external: true },
      { label: 'Email dhenorafoods@gmail.com', href: 'mailto:' + SUPPORT_EMAIL }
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


document.addEventListener('DOMContentLoaded', init);


/* =========================================================
   DHENORA — backend data layer (V4)
   Replaces the browser-only demo logic of the original page:
   real sign-in (JWT sessions), orders, wallet, referrals,
   catalogue and Cashfree payments are all served by the API.
   ========================================================= */

const TOKEN_KEY = 'dhenora_auth_token';
const PHONE_RE = /^[6-9]\d{9}$/;                     // Indian mobile: 10 digits, starts 6-9
const EMAIL_RE = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/;
const IFSC_RE = /^[A-Z]{4}0[A-Z0-9]{6}$/;

function apiBase() {
  const cfg = window.DHENORA_CONFIG || {};
  return String(cfg.API_BASE || cfg.apiBaseUrl || '/api').replace(/\/$/, '');
}
// Some phone browsers (in-app browsers, strict privacy modes, full storage) refuse localStorage writes.
// Keep the token in memory too, and fall back to sessionStorage, so sign-in still works for this visit.
let memoryToken = '';
function getToken() {
  if (memoryToken) return memoryToken;
  try { const t = localStorage.getItem(TOKEN_KEY); if (t) return t; } catch {}
  try { return sessionStorage.getItem(TOKEN_KEY) || ''; } catch { return ''; }
}
function setToken(t) {
  memoryToken = t || '';
  try { t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY); } catch {}
  try { t ? sessionStorage.setItem(TOKEN_KEY, t) : sessionStorage.removeItem(TOKEN_KEY); } catch {}
}

async function api(path, options = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const token = options.token || getToken();
  if (token) headers.Authorization = 'Bearer ' + token;
  let res;
  try {
    res = await fetch(apiBase() + path, {
      method: options.method || 'GET',
      headers,
      body: options.body != null ? JSON.stringify(options.body) : undefined
    });
  } catch {
    const err = new Error('Cannot reach the Dhenora server. Check your internet connection and try again.');
    err.status = 0;
    throw err;
  }
  let data = null;
  const text = await res.text();
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!res.ok) {
    const err = new Error((data && (data.error || data.message)) || 'Request failed (' + res.status + ')');
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

/* ---------- catalogue ---------- */
function loadProductsCatalog() {
  return DEFAULT_PRODUCTS.map(p => ({ ...p, images: p.images || [], labTests: p.labTests || [] }));
}
function saveProductsCatalog() { /* the server owns stock and prices */ }
function loadCouponsCatalog() { return {}; }

async function loadStorefrontData() {
  try {
    const data = await api('/public/storefront');
    if (Array.isArray(data.products) && data.products.length) {
      PRODUCTS = data.products.map(p => ({ ...p, images: p.images || [], labTests: p.labTests || [] }));
    }
    COUPONS = data.coupons || {};
    window.__cashfreeMode = data.cashfreeMode === 'production' ? 'production' : 'sandbox';
    window.__googleClientId = data.googleClientId || (data.preferences && data.preferences.googleClientId) || '';
    const d = data.deliveryConfig || {};
    if (d.localDeliveryConfigured && Number.isFinite(d.lat) && Number.isFinite(d.lng)) {
      STORE_LOCATION = { lat: d.lat, lng: d.lng };
      if (Number.isFinite(d.radiusKm)) DELIVERY_RADIUS_KM = d.radiusKm;
      if (typeof d.localPincodes === 'string' && d.localPincodes) LOCAL_PINCODES = d.localPincodes;
    }
    window.__storefrontContent = data.content || {};
    // drop cart lines whose product no longer exists
    const before = state.cart.length;
    state.cart = state.cart.filter(c => PRODUCTS.some(p => p.id === c.id));
    if (state.cart.length !== before) saveState();
    if (state.coupon && !COUPONS[state.coupon]) state.coupon = null;
  } catch (e) {
    console.warn('Storefront data unavailable:', e.message);
    showToast('Showing offline catalogue — some details may be out of date', true);
  }
  renderProducts('home-products', PRODUCTS.slice(0, 4));
  renderProducts('shop-products');
  updateHeaderBadges();
  if (document.getElementById('page-cart').classList.contains('active')) renderCart();
}

/* ---------- local (non-sensitive) state ---------- */
const PERSIST_KEYS = ['lang', 'cart', 'wishlist', 'savedAddress', 'coupon', 'useWallet', 'payMethod', 'referredBy'];
function loadState() {
  const base = { ...DEFAULT_STATE };
  try {
    const raw = localStorage.getItem('dhenora');
    if (!raw) return base;
    const parsed = JSON.parse(raw) || {};
    PERSIST_KEYS.forEach(k => { if (parsed[k] !== undefined) base[k] = parsed[k]; });
    if (Array.isArray(parsed.guestOrders)) base.orders = parsed.guestOrders;
  } catch {}
  return base;
}
function saveState() {
  try {
    const out = {};
    PERSIST_KEYS.forEach(k => { out[k] = state[k]; });
    out.guestOrders = state.user ? [] : (state.orders || []).slice(0, 20);
    localStorage.setItem('dhenora', JSON.stringify(out));
  } catch {}
}

/* ---------- account data from the server ---------- */
async function loadAccountData() {
  const usedToken = getToken();
  if (!usedToken) return false;
  // The page checks the saved session at start-up, which can be slow while the server wakes up.
  // If the customer signs in meanwhile, the late answer for the OLD token must not sign them out again.
  const stillCurrent = () => getToken() === usedToken;
  try {
    const me = await api('/auth/me', { token: usedToken });
    if (!stillCurrent()) return false;
    state.user = me.user;
    state.isPlus = !!me.user.isPlus;
  } catch (e) {
    if (!stillCurrent()) return false;
    window.__lastAccountError = { status: e.status || 0, message: e.message || '' };
    console.warn('Account check failed:', e.status, e.message);
    if (e.status === 401) { setToken(''); state.user = null; state.orders = []; state.wallet = 0; renderAll(); }
    return false;
  }
  const [wallet, orders, refs] = await Promise.allSettled([
    api('/wallet/me', { token: usedToken }), api('/orders/mine', { token: usedToken }), api('/wallet/referrals', { token: usedToken })
  ]);
  if (!stillCurrent()) return false;
  if (wallet.status === 'fulfilled') {
    const w = wallet.value;
    state.wallet = Number(w.balance || 0);
    state.walletEarned = Number(w.earned || 0);
    state.walletUsed = Number(w.used || 0);
    state.walletWithdrawn = Number(w.withdrawn || 0);
    state.isPlus = !!w.isPlus;
    if (state.user && w.referralCode) state.user.referralCode = w.referralCode;
  }
  if (orders.status === 'fulfilled') state.orders = orders.value.orders || [];
  state.referrals = refs.status === 'fulfilled' ? refs.value : null;
  saveState();
  renderAll();
  return true;
}
function renderAll() {
  updateHeaderBadges();
  updateSubBanner();
  renderAccount();
  renderOrders();
  renderRefer();
  if (document.getElementById('page-cart').classList.contains('active')) renderCart();
}

/* ---------- sign in / create account ---------- */
async function finishLogin(res, toastMsg) {
  setToken(res.token);
  state.user = res.user;
  state.isPlus = !!(res.user && res.user.isPlus);
  state.orders = [];
  saveState();
  closeModal('auth-modal');
  ['auth-password', 'auth-password2'].forEach(id => { const el = document.getElementById(id); if (el) el.value = ''; });
  showToast(toastMsg);
  renderAll();                       // show the signed-in account at once; wallet and orders load next
  await loadAccountData();
  if (!state.user) {
    // One quiet retry: the server may need a moment right after sign-in (slow mobile network, waking server).
    await new Promise(r => setTimeout(r, 1500));
    setToken(res.token); state.user = res.user; state.isPlus = !!(res.user && res.user.isPlus);
    renderAll();
    await loadAccountData();
  }
  if (!state.user) {
    const why = window.__lastAccountError || {};
    showToast('Signed in, but the server did not accept the session (' + (why.status || 'no reply') + (why.message ? ': ' + why.message : '') + '). Please try again.', true);
  }
}

async function doAuth() {
  const btn = document.getElementById('auth-submit-btn');
  const pw = document.getElementById('auth-password').value;
  try {
    if (authMode === 'signup') {
      const name = document.getElementById('auth-name').value.trim().replace(/\s+/g, ' ');
      const phone = normalizeIndianMobile(document.getElementById('auth-phone').value);
      const email = (document.getElementById('auth-email').value || '').trim().toLowerCase();
      if (name.length < 2 || name.length > 100) return showToast('Enter your full name', true);
      if (!PHONE_RE.test(phone)) return showToast('Enter a valid 10-digit Indian mobile number (starts with 6, 7, 8 or 9)', true);
      if (!EMAIL_RE.test(email)) return showToast('Enter a valid email address, e.g. name@example.com', true);
      const c = pwChecks(pw);
      if (!c.len || !c.upper || !c.lower || !c.num || !c.sym) return showToast('Password is too weak', true);
      if (pw !== document.getElementById('auth-password2').value) return showToast('Passwords do not match', true);
      const terms = document.getElementById('auth-terms');
      if (!terms || !terms.checked) return showToast('Please accept the Terms and Privacy Policy', true);
      const ref = document.getElementById('auth-ref').value.trim().toUpperCase();
      btn.disabled = true;
      const res = await api('/auth/register', {
        method: 'POST',
        body: { name, phone, email, password: pw, acceptedTerms: true, referralCode: ref || state.referredBy || null }
      });
      await finishLogin(res, 'Welcome to Dhenora!');
    } else {
      const idVal = (document.getElementById('auth-identifier').value || '').trim();
      if (!idVal) return showToast('Enter your mobile number or email', true);
      const isEmail = idVal.includes('@');
      if (isEmail && !EMAIL_RE.test(idVal)) return showToast('Enter a valid email address', true);
      if (!isEmail && !PHONE_RE.test(normalizeIndianMobile(idVal))) return showToast('Enter a valid 10-digit Indian mobile number', true);
      if (!pw) return showToast('Enter your password', true);
      btn.disabled = true;
      const res = await api('/auth/login', { method: 'POST', body: { identifier: idVal, password: pw } });
      await finishLogin(res, 'Welcome back, ' + String(res.user.name || '').split(' ')[0] + '!');
    }
  } catch (e) {
    showToast(e.message, true);
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function signOut() {
  try { if (getToken()) await api('/auth/logout', { method: 'POST' }); } catch {}
  setToken('');
  state.user = null; state.orders = []; state.wallet = 0; state.walletEarned = 0;
  state.walletUsed = 0; state.walletWithdrawn = 0; state.isPlus = false; state.referrals = null; state.useWallet = false;
  saveState();
  showToast('Signed out');
  renderAll();
}

/* ---------- Google (server-verified ID token) ---------- */
function getGoogleClientId() {
  return window.__googleClientId || (window.DHENORA_CONFIG && window.DHENORA_CONFIG.GOOGLE_CLIENT_ID) || '';
}
async function handleGoogleCredentialResponse(response) {
  try {
    if (!response || !response.credential) throw new Error('Google did not return a credential');
    const ref = (document.getElementById('auth-ref') || {}).value || state.referredBy || '';
    const res = await api('/auth/google', { method: 'POST', body: { credential: response.credential, referralCode: ref.trim().toUpperCase() || null } });
    await finishLogin(res, 'Welcome to Dhenora!');
  } catch (e) {
    showToast(e.message || 'Google Sign-In failed', true);
  }
}
function initGoogleSignInUI() {
  const clientId = getGoogleClientId();
  const btnWrap = document.getElementById('google-signin-btn');
  const block = document.getElementById('google-block');
  if (!btnWrap || !block) return;
  if (clientId && window.google && google.accounts && google.accounts.id) {
    btnWrap.innerHTML = '';
    google.accounts.id.initialize({ client_id: clientId, callback: handleGoogleCredentialResponse });
    google.accounts.id.renderButton(btnWrap, { theme: 'outline', size: 'large', shape: 'rectangular', logo_alignment: 'left', width: Math.min(360, Math.max(240, (btnWrap.clientWidth || 340))), text: authMode === 'signup' ? 'signup_with' : 'signin_with' });
    block.style.display = '';
  } else {
    // Google sign-in is only offered once a Google Client ID is configured
    block.style.display = 'none';
  }
}
function triggerGoogleAccountSignIn() { initGoogleSignInUI(); }

/* ---------- Plus membership (granted by Dhenora, not self-served) ---------- */
function joinPlus() {
  closeModal('sub-modal');
  const msg = encodeURIComponent('Hi Dhenora, I would like to join Dhenora Plus.');
  window.open('https://wa.me/917676744265?text=' + msg, '_blank', 'noopener');
}

/* ---------- wallet withdrawal ---------- */
async function submitWithdraw() {
  const amount = parseFloat(document.getElementById('withdraw-amount').value);
  const method = (document.getElementById('withdraw-method') || {}).value || 'UPI';
  const balance = state.wallet || 0;
  if (!state.user) return showToast('Sign in to withdraw', true);
  if (!amount || isNaN(amount)) return showToast('Enter an amount', true);
  if (amount < 200) return showToast('Minimum withdrawal is ₹200', true);
  if (amount > balance) return showToast('Amount exceeds wallet balance', true);
  const body = { amount, method };
  if (method === 'UPI') {
    const upi = document.getElementById('withdraw-upi').value.trim();
    if (!/^[A-Za-z0-9._-]{2,}@[A-Za-z]{2,}$/.test(upi)) return showToast('Enter a valid UPI ID (e.g. name@upi)', true);
    body.upiId = upi;
  } else {
    const holder = document.getElementById('withdraw-holder').value.trim();
    const acc = document.getElementById('withdraw-acc').value.trim();
    const ifsc = document.getElementById('withdraw-ifsc').value.trim().toUpperCase();
    if (holder.length < 2 || !/^\d{6,30}$/.test(acc) || !IFSC_RE.test(ifsc)) return showToast('Enter valid bank account details', true);
    body.method = 'BANK'; body.accountHolder = holder; body.accountNumber = acc; body.ifsc = ifsc;
  }
  try {
    await api('/wallet/withdraw', { method: 'POST', body });
    closeModal('withdraw-modal');
    showToast('₹' + amount + ' withdrawal requested. It will be processed within 24 hours.');
    await loadAccountData();
  } catch (e) { showToast(e.message, true); }
}

/* ---------- referral dashboard (server data) ---------- */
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
    dash.innerHTML = '<h3>Your Referral Dashboard</h3><p style="font-size:0.84rem;color:var(--muted);">Sign in to track the friends you refer and your 5% reward on each of their orders.</p>';
    return;
  }
  const myCode = state.user.referralCode;
  const refOrders = ((state.referrals && state.referrals.orders) || []).filter(o => o.status !== 'Draft');
  const activeOrders = refOrders.filter(o => o.status !== 'Cancelled');
  const uniqueFriends = new Set(activeOrders.map(o => o.friendId || o.id));
  const creditedAmt = activeOrders.filter(o => o.referralCredited).reduce((s, o) => s + (o.referrerRewardCreditedAmount || o.referrerRewardAmount || 0), 0);
  const pendingAmt = activeOrders.filter(o => !o.referralCredited && o.status !== 'Delivered').reduce((s, o) => s + (o.referrerRewardAmount || 0), 0);
  const rowsHtml = refOrders.map(o => {
    const isCanc = o.status === 'Cancelled';
    const pill = isCanc ? '<span class="ref-pill canc">Cancelled</span>' : o.referralCredited ? '<span class="ref-pill ok">Credited</span>' : '<span class="ref-pill pend">Pending Delivery</span>';
    return `<tr>
      <td><b>${esc(o.friendName || 'Referred Friend')}</b></td>
      <td>#${esc(o.id)}<div style="font-size:0.72rem;color:var(--muted);">${esc(new Date(o.date).toLocaleDateString('en-IN'))}</div></td>
      <td>${fmtINR(o.total)}</td>
      <td style="font-weight:700;color:#2E7D32;">${fmtINR(o.referrerRewardAmount || 0)}</td>
      <td>${pill}</td></tr>`;
  }).join('');
  dash.innerHTML = `
    <h3>Your Referral Dashboard</h3>
    <div class="refer-kpis">
      <div class="refer-kpi"><span>Referred Friends</span><b>${uniqueFriends.size}</b></div>
      <div class="refer-kpi"><span>Referral Orders</span><b>${activeOrders.length}</b></div>
      <div class="refer-kpi"><span>5% Credited</span><b style="color:#2E7D32;">${fmtINR(creditedAmt)}</b></div>
      <div class="refer-kpi"><span>Pending Delivery</span><b style="color:#B26A00;">${fmtINR(pendingAmt)}</b></div>
    </div>
    ${refOrders.length ? `
      <div class="refer-table-wrap"><table class="refer-table">
        <thead><tr><th>Referred Customer</th><th>Order</th><th>Order Total</th><th>Your 5% Reward</th><th>Status</th></tr></thead>
        <tbody>${rowsHtml}</tbody></table></div>`
      : `<p style="font-size:0.84rem;color:var(--muted);">No referral orders yet. Share your code <b>${esc(myCode)}</b> — you earn 5% when a friend's order is delivered.</p>`}
  `;
}

/* ---------- checkout & payments ---------- */
function newOrderId() {
  // unguessable: 12 random base-36 characters from the browser's crypto source
  const bytes = new Uint8Array(12);
  (window.crypto || window.msCrypto).getRandomValues(bytes);
  return 'DHN' + Array.from(bytes, b => (b % 36).toString(36)).join('').toUpperCase();
}

function buildOrderBody(addr, t) {
  const ship = getShippingMode(addr.lat, addr.lng);
  return {
    items: state.cart.filter(c => PRODUCTS.some(p => p.id === c.id)).map(c => ({ id: c.id, qty: c.qty })),
    address: { name: addr.name, phone: addr.phone, address: addr.address, city: addr.city, pincode: addr.pincode,
               ...(Number.isFinite(addr.lat) ? { lat: addr.lat, lng: addr.lng } : {}) },
    couponCode: state.coupon || '',
    walletUsed: t.walletUsed,
    total: t.total,
    shippingMode: ship.mode,
    distanceKm: ship.distanceKm || null,
    customerName: addr.name,
    customerEmail: (state.user && state.user.email) || ''
  };
}

async function payNow() {
  const btn = document.getElementById('place-order-btn');
  const label = document.getElementById('pay-btn-label');
  const addr = state.pendingAddress || state.savedAddress;
  if (!addr) return showToast('Address missing', true);
  if (isFarDelivery(addr)) { state.useWallet = false; state.payMethod = 'COD'; }
  const t = computeTotals();
  const body = buildOrderBody(addr, t);
  if (!body.items.length) return showToast('Your cart is empty', true);
  if (btn) btn.disabled = true;
  const orig = label ? label.textContent : 'Place Order';
  if (label) label.textContent = 'Processing…';
  const orderId = newOrderId();
  try {
    if (t.total <= 0) {
      const payment = t.walletUsed > 0 ? 'WALLET' : 'FREE';
      const res = await api('/orders/create', { method: 'POST', body: { ...body, id: orderId, payment } });
      return onOrderPlaced(res.order);
    }
    if (state.payMethod === 'COD') {
      const res = await api('/orders/create', { method: 'POST', body: { ...body, id: orderId, payment: 'COD' } });
      return onOrderPlaced(res.order);
    }
    // Online payment: the server saves the cart with the payment session and
    // creates the order itself once Cashfree confirms the money is received.
    const session = await api('/payments/create-order', { method: 'POST', body: { ...body, orderId, amount: t.total } });
    if (!session.paymentSessionId) throw new Error('Payment session could not be created');
    if (typeof Cashfree !== 'function') throw new Error('Payment gateway failed to load. Check your connection and try again.');
    try { sessionStorage.setItem('dhenora_pending_order', orderId); } catch {}
    const cf = Cashfree({ mode: session.mode === 'production' ? 'production' : 'sandbox' });
    const result = await cf.checkout({ paymentSessionId: session.paymentSessionId, redirectTarget: '_modal' });
    if (result && result.error) {
      try { sessionStorage.removeItem('dhenora_pending_order'); } catch {}
      return showToast('Payment cancelled or failed', true);
    }
    await confirmOnlinePayment(orderId);
  } catch (e) {
    showToast(e.message || 'Checkout failed', true);
  } finally {
    if (btn) btn.disabled = false;
    if (label) label.textContent = orig;
  }
}

async function confirmOnlinePayment(orderId) {
  showToast('Confirming your payment…');
  try {
    const res = await api('/payments/verify', { method: 'POST', body: { orderId } });
    try { sessionStorage.removeItem('dhenora_pending_order'); } catch {}
    if (res && res.order) return onOrderPlaced(res.order);
    showToast('Payment received. Your order will appear shortly.');
    await loadAccountData();
  } catch (e) {
    showToast(e.status === 402 ? 'Payment is still processing. Check My Orders in a minute.' : e.message, true);
  }
}

async function handleCashfreeReturn() {
  const params = new URLSearchParams(location.search);
  const orderId = params.get('order_id') || (function () { try { return sessionStorage.getItem('dhenora_pending_order'); } catch { return null; } })();
  if (!orderId || !/^[A-Za-z0-9_-]{5,50}$/.test(orderId)) return;
  if (!params.get('cf') && !params.get('order_id') && !sessionStorage.getItem('dhenora_pending_order')) return;
  await confirmOnlinePayment(orderId);
  if (history.replaceState) {
    const u = new URL(location.href);
    ['order_id', 'orderId', 'cf'].forEach(k => u.searchParams.delete(k));
    history.replaceState({}, '', u.pathname + u.search + u.hash);
  }
}

function onOrderPlaced(order) {
  if (state.useWallet) state.useWallet = false;
  state.cart = [];
  state.coupon = null;
  if (!state.user && order) state.orders.unshift(order);
  saveState();
  closeModal('checkout-modal');
  const held = !!(order && order.requiresCallConfirmation && order.callConfirmation && order.callConfirmation.status === 'PENDING');
  const stEl = document.getElementById('success-title'), txEl = document.getElementById('success-text');
  if (stEl) stEl.textContent = held ? 'Order Request Received' : 'Order Placed!';
  if (txEl) txEl.textContent = held
    ? 'Because your address is beyond ' + DELIVERY_RADIUS_KM + ' km of Mangaluru, our team will call you to confirm the order before it is dispatched.'
    : 'Thank you for choosing Dhenora. Your order is confirmed.';
  const idEl = document.getElementById('success-order-id');
  if (idEl && order) idEl.textContent = '#' + order.id;
  openModal('success-modal');
  if (state.user) loadAccountData(); else renderAll();
  loadStorefrontData();   // refresh stock
}

/* ---------- boot ---------- */
async function bootBackend() {
  await loadStorefrontData();
  await loadAccountData();
  handleCashfreeReturn();
}


/* ---------- forgot password (reset link is sent by Dhenora support on WhatsApp) ---------- */
async function forgotPassword() {
  const idVal = (document.getElementById('auth-identifier').value || '').trim().toLowerCase();
  if (!EMAIL_RE.test(idVal)) return showToast('Type your account email in the box above, then tap "Forgot password?"', true);
  try {
    const res = await api('/auth/password/forgot', { method: 'POST', body: { email: idVal } });
    showToast(res.message || 'Reset request sent to Dhenora support.');
  } catch (e) { showToast(e.message, true); }
}

/* ---------- hash routing (#shop, #orders, #policy-shipping …) ---------- */
function routeFromHash() {
  const h = (location.hash || '').replace('#', '');
  if (!h) return;
  if (h === 'policy-shipping') { openPolicyModal('shipping'); return; }
  if (document.getElementById('page-' + h)) showPage(h);
}
window.addEventListener('hashchange', routeFromHash);
document.addEventListener('DOMContentLoaded', () => setTimeout(routeFromHash, 50));


/* ---------- Indian mobile numbers ---------- */
function normalizeIndianMobile(raw) {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);        // +91 98765 43210
  else if (d.length === 11 && d.startsWith('0')) d = d.slice(1);    // 098765 43210
  return d.slice(0, 10);
}
function phoneHintFor(d) {
  if (!d) return { cls: '', msg: '10-digit Indian mobile number starting with 6, 7, 8 or 9' };
  if (!/^[6-9]/.test(d)) return { cls: 'bad', msg: 'Indian mobile numbers start with 6, 7, 8 or 9' };
  if (d.length < 10) return { cls: 'bad', msg: (10 - d.length) + ' more digit' + (10 - d.length > 1 ? 's' : '') + ' needed' };
  return { cls: 'ok', msg: '\u2713 Valid Indian mobile number' };
}
document.addEventListener('DOMContentLoaded', () => {
  const bind = (id, hintId) => {
    const el = document.getElementById(id);
    if (!el) return;
    const sync = () => {
      const d = normalizeIndianMobile(el.value);
      if (el.value !== d) el.value = d;
      const hint = hintId && document.getElementById(hintId);
      if (hint) { const h = phoneHintFor(d); hint.textContent = h.msg; hint.className = 'phone-hint ' + h.cls; }
    };
    el.addEventListener('input', sync);
    el.addEventListener('paste', () => setTimeout(sync, 0));
  };
  bind('auth-phone', 'auth-phone-hint');
  bind('co-phone', null);
});

/* ---------- delivery beyond the local radius: cash on delivery + confirmation call ---------- */
function pincodeIsLocal(pincode) {
  const pin = Number(String(pincode || '').replace(/\D/g, '').slice(0, 6));
  if (!Number.isInteger(pin) || pin < 100000) return false;
  return String(LOCAL_PINCODES).split(',').some(part => {
    const [lo, hi] = part.trim().split('-').map(Number);
    return Number.isInteger(lo) && (Number.isInteger(hi) ? pin >= lo && pin <= hi : pin === lo);
  });
}
// same rule as the server: exact distance when a map location was shared, otherwise the local pincode list
function isFarDelivery(addr) {
  const ship = getShippingMode(addr && addr.lat, addr && addr.lng);
  if (ship.distanceKm !== null) return ship.distanceKm > DELIVERY_RADIUS_KM;
  return !pincodeIsLocal(addr && addr.pincode);
}
function applyFarDeliveryRules(addr) {
  const far = isFarDelivery(addr);
  document.querySelectorAll('.pay-choice').forEach(p => { p.style.display = far && p.dataset.pay !== 'COD' ? 'none' : ''; });
  document.querySelectorAll('.payment-group').forEach(group => {
    const choices = Array.from(group.querySelectorAll('.pay-choice'));
    group.style.display = choices.length && choices.every(p => p.style.display === 'none') ? 'none' : '';
  });
  let note = document.getElementById('far-delivery-note');
  const opts = document.querySelector('.payment-group');
  if (!note && opts) {
    note = document.createElement('div');
    note.id = 'far-delivery-note';
    note.className = 'far-note';
    opts.parentNode.insertBefore(note, opts);
  }
  if (note) {
    note.style.display = far ? 'block' : 'none';
    note.innerHTML = '<i class="fas fa-phone"></i> <b>Delivery beyond ' + DELIVERY_RADIUS_KM + ' km of Mangaluru</b><br>Cash on delivery only. Our team will call you to confirm your order before it is dispatched.';
  }
  if (far) {
    if (state.useWallet) { state.useWallet = false; saveState(); }
    if (state.payMethod !== 'COD') {
      const cod = document.querySelector('.pay-choice[data-pay="COD"]');
      if (cod) selectPayment(cod);
    }
  }
}
