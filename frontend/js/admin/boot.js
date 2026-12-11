const STORE_KEY = 'dhenora';
const PRODUCTS_KEY = 'dhenora_products';
const ADMIN_KEY = 'dhenora_admin';
const CONTENT_KEY = 'dhenora_content';
const COUPONS_KEY = 'dhenora_coupons';
const COLLECTIONS_KEY = 'dhenora_collections';
const GIFTCARDS_KEY = 'dhenora_giftcards';
const PREFERENCES_KEY = 'dhenora_preferences';
const INTEGRATIONS_KEY = 'dhenora_integrations';

const DEFAULT_PRODUCTS = [
  { id:'p1', category:'ghee', name:'A2 Bilona Cow Ghee', size:'500 ml', price:749, mrp:899, stock:48, badge:'Bestseller', rating:4.9, img:'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=600&q=80', images:[], videoUrl:'', desc:'Our signature hand-churned A2 bilona ghee.', batch:'', farm:'Hosakote Co-op, Karnataka', harvestDate:'Aug 2026', labTests:[] },
  { id:'p2', category:'ghee', name:'A2 Bilona Cow Ghee', size:'1 Litre', price:1399, mrp:1699, stock:30, badge:'Best Value', rating:4.9, img:'https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=600&q=80', images:[], videoUrl:'', desc:'The family-size jar.', batch:'', farm:'Hosakote Co-op, Karnataka', harvestDate:'Aug 2026', labTests:[] },
  { id:'p3', category:'ghee', name:'A2 Bilona Cow Ghee', size:'250 ml', price:429, mrp:499, stock:60, badge:'Try Me', rating:4.8, img:'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=600&q=80', images:[], videoUrl:'', desc:'A smaller jar to start.', batch:'', farm:'Hosakote Co-op, Karnataka', harvestDate:'Aug 2026', labTests:[] },
  { id:'p4', category:'ghee', name:'Dhenora Gift Box', size:'2 × 250 ml', price:999, mrp:1199, stock:25, badge:'Gift', rating:4.9, img:'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=600&q=80', images:[], videoUrl:'', desc:'Two elegant 250 ml jars in a festive gift box.', batch:'', farm:'Hosakote Co-op', harvestDate:'Aug 2026', labTests:[] },
  { id:'p5', category:'ghee', name:'A2 Bilona Cow Ghee', size:'5 Litre', price:6499, mrp:7999, stock:12, badge:'Bulk', rating:4.9, img:'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=600&q=80', images:[], videoUrl:'', desc:'Bulk tin for large families.', batch:'', farm:'Hosakote Co-op', harvestDate:'Aug 2026', labTests:[] },
  { id:'p6', category:'ghee', name:'Dhenora Combo Pack', size:'2 × 500 ml', price:1399, mrp:1798, stock:40, badge:'Combo', rating:4.8, img:'https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=600&q=80', images:[], videoUrl:'', desc:'Two 500 ml jars.', batch:'', farm:'Hosakote Co-op', harvestDate:'Aug 2026', labTests:[] },
  { id:'p7', category:'oils', name:'Wood-Pressed Coconut Oil', size:'500 ml', price:549, mrp:649, stock:35, badge:'New', rating:4.8, img:'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=600&q=80', images:[], videoUrl:'', desc:'Cold wood-pressed coconut oil.', batch:'', farm:'Karkala Groves', harvestDate:'Sep 2026', labTests:[] },
  { id:'p8', category:'oils', name:'Wood-Pressed Groundnut Oil', size:'1 Litre', price:429, mrp:499, stock:42, badge:'', rating:4.7, img:'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=600&q=80', images:[], videoUrl:'', desc:'Traditional wood-pressed groundnut oil.', batch:'', farm:'Kundapura Fields', harvestDate:'Sep 2026', labTests:[] },
  { id:'p9', category:'oils', name:'Cold-Pressed Mustard Oil', size:'1 Litre', price:379, mrp:449, stock:38, badge:'', rating:4.7, img:'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=600&q=80', images:[], videoUrl:'', desc:'Pungent, cold-pressed mustard oil.', batch:'', farm:'Rajasthan Partner Farms', harvestDate:'Aug 2026', labTests:[] },
  { id:'p10', category:'honey', name:'Raw Forest Honey', size:'500 g', price:499, mrp:599, stock:55, badge:'Raw', rating:4.9, img:'https://images.unsplash.com/photo-1587049354843-3c4c1c68c7c1?auto=format&fit=crop&w=600&q=80', images:[], videoUrl:'', desc:'Unprocessed, unfiltered forest honey.', batch:'', farm:'Western Ghats Apiaries', harvestDate:'Jul 2026', labTests:[] },
  { id:'p11', category:'flours', name:'Khapli Wheat Atta', size:'1 kg', price:199, mrp:249, stock:70, badge:'Ancient Grain', rating:4.8, img:'https://images.unsplash.com/photo-1586444248902-2f64eddc13df?auto=format&fit=crop&w=600&q=80', images:[], videoUrl:'', desc:'Stone-ground Khapli wheat.', batch:'', farm:'Dharwad Grain Co-op', harvestDate:'Aug 2026', labTests:[] },
  { id:'p12', category:'flours', name:'Multi-Millet Atta', size:'1 kg', price:229, mrp:279, stock:50, badge:'', rating:4.7, img:'https://images.unsplash.com/photo-1586444248902-2f64eddc13df?auto=format&fit=crop&w=600&q=80', images:[], videoUrl:'', desc:'Five-millet blend.', batch:'', farm:'Dharwad Grain Co-op', harvestDate:'Aug 2026', labTests:[] }
];

const DEFAULT_CONTENT = {
  heroSlides: [
    { id:'h1', bgImage:'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=1600&q=80', tag:'100% A2 Bilona Ghee', title:'Pure Desi Cow Ghee, <em>Made the Old Way</em>', subtitle:'Hand-Churned • Grass-Fed • Lab Tested' },
    { id:'h2', bgImage:'https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=1600&q=80', tag:'Farm to Family', title:'From Our Village <em>To Your Kitchen</em>', subtitle:'No Preservatives • No Adulteration' },
    { id:'h3', bgImage:'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=1600&q=80', tag:'Festive Gifting', title:'Gift Health, <em>Gift Dhenora</em>', subtitle:'Premium Gift Boxes Available' }
  ],
  story: {
    heroTitle: 'Our Story', heroSub: 'A Family Tradition Since 1987',
    sections: [
      { heading: 'It Started in a Village Kitchen', body: 'Dhenora began in a small village in Karnataka, where our grandmother churned fresh curd every morning using a wooden bilona.' },
      { heading: 'Our Promise', body: 'Every jar of Dhenora is made from the milk of grass-fed desi cows, tested in accredited labs, and packed within 48 hours of preparation.' }
    ],
    campaign: { title: 'Try Your First Jar', text: 'Use code WELCOME50 on your first order and save ₹50 instantly.', code: 'WELCOME50' }
  },
  trust: {
    heroTitle: 'Why Trust Us', heroSub: 'Purity You Can Verify',
    cards: [
      { icon:'fas fa-flask-vial', title:'Lab Tests', body:'Each batch is tested for adulterants, moisture and purity.' },
      { icon:'fas fa-cow', title:'Certified A2 Milk', body:'Sourced from indigenous cow breeds — Gir, Sahiwal and Hallikar.' }
    ],
    certBadges: [{ icon:'fas fa-certificate', label:'FSSAI Certified' }, { icon:'fas fa-leaf', label:'Organic India' }, { icon:'fas fa-shield-halved', label:'ISO 22000' }]
  }
};

const DEFAULT_INTEGRATIONS = { cfClientId: '', cfSecret: '', cfEnv: 'sandbox', sfApiKey: '', sfEnv: 'staging', sfBrandId: '', sfPickupLat: '12.8171', sfPickupLng: '74.8606', sfRadius: '15' };

const SECTION_META = {
  dashboard: { title: 'Home', sub: 'Overview of your store performance' },
  orders: { title: 'Orders', sub: 'Track, confirm and dispatch customer orders' },
  'draft-orders': { title: 'Draft Orders', sub: 'Manually created orders' },
  abandoned: { title: 'Abandoned Checkouts', sub: 'Customers who did not complete checkout' },
  products: { title: 'Products', sub: 'Add, edit and manage your catalog' },
  inventory: { title: 'Inventory', sub: 'Adjust stock levels across variants' },
  collections: { title: 'Collections', sub: 'Group products into categories' },
  'gift-cards': { title: 'Gift Cards', sub: 'Generate and track gift cards' },
  customers: { title: 'Customers', sub: 'Everyone who has ordered from Dhenora' },
  segments: { title: 'Segments', sub: 'Filter customers by value and behavior' },
  campaigns: { title: 'Campaigns', sub: 'Email and WhatsApp marketing blasts' },
  notifications: { title: 'Notifications & Offers', sub: 'Live alerts and customer campaign / offer messages' },
  referrals: { title: 'Referrals & Payouts', sub: 'Track Customer A -> B, C, D referrals & UPI/Bank transfers' },
  discounts: { title: 'Discounts', sub: 'Manage coupon codes' },
  support: { title: 'Support Tickets', sub: 'Customer queries and support replies' },
  'content-hero': { title: 'Content - Hero', sub: 'Manage homepage slides' },
  'content-story': { title: 'Content - Story', sub: 'Edit the Our Story page' },
  'content-trust': { title: 'Content - Trust', sub: 'Edit the Why Trust Us page' },
  files: { title: 'Files', sub: 'Media library' },
  money: { title: 'Money Flow', sub: 'Revenue, payments, wallet activity' },
  reports: { title: 'Reports', sub: 'Export sales data' },
  'live-view': { title: 'Live View', sub: 'Real-time visitor count' },
  payments: { title: 'Payment Gateway', sub: 'Configure Cashfree integration' },
  shipping: { title: 'Shipping Gateway', sub: 'Configure Shadowfax & local delivery' },
  preferences: { title: 'Store Preferences', sub: 'Store details and tracking pixels' },
  'system-config': { title: 'System Configuration', sub: 'Secure integration status and connection tests' },
  settings: { title: 'Admin Settings', sub: 'Credentials, data export and system info' }
};

let store = {}, products = [], admin = {}, content = null, coupons = {}, collections = [], giftcards = [], preferences = {}, integrations = {};

function loadStore() { try { return JSON.parse(localStorage.getItem(STORE_KEY) || '{}') || {}; } catch { return {}; } }
function loadProducts() { try { const raw = localStorage.getItem(PRODUCTS_KEY); if (raw) { const arr = JSON.parse(raw); if (Array.isArray(arr) && arr.length) return arr; } } catch {} return DEFAULT_PRODUCTS.map((p) => ({ ...p, images: p.images || [], labTests: p.labTests || [] })); }
function loadAdmin() { try { return JSON.parse(localStorage.getItem(ADMIN_KEY) || '{}') || {}; } catch { return {}; } }
function loadContent() { try { const raw = localStorage.getItem(CONTENT_KEY); if (raw) { const parsed = JSON.parse(raw); return { heroSlides: parsed.heroSlides || DEFAULT_CONTENT.heroSlides, story: { ...DEFAULT_CONTENT.story, ...(parsed.story || {}) }, trust: { ...DEFAULT_CONTENT.trust, ...(parsed.trust || {}) } }; } } catch {} return JSON.parse(JSON.stringify(DEFAULT_CONTENT)); }
function loadCoupons() { try { const raw = localStorage.getItem(COUPONS_KEY); if (raw) return JSON.parse(raw); } catch {} return { WELCOME50: { type:'flat', value:50, min:0, label:'Flat ₹50 off' }, DHENORA100: { type:'flat', value:100, min:999, label:'₹100 off on ₹999+' }, SAVE10: { type:'pct', value:10, min:0, label:'10% off' }, PLUS5: { type:'pct', value:5, min:0, label:'Plus member 5% off' } }; }
function loadCollections() { try { return JSON.parse(localStorage.getItem(COLLECTIONS_KEY) || '[]'); } catch { return []; } }
function loadGiftCards() { try { return JSON.parse(localStorage.getItem(GIFTCARDS_KEY) || '[]'); } catch { return []; } }
function loadPreferences() { try { return JSON.parse(localStorage.getItem(PREFERENCES_KEY) || '{"storeName":"Dhenora","email":"dhenorafoods@gmail.com","phone":"+91 76767 44265"}'); } catch { return {}; } }
function loadIntegrations() { try { const value = JSON.parse(localStorage.getItem(INTEGRATIONS_KEY) || JSON.stringify(DEFAULT_INTEGRATIONS)) || {}; delete value.cfSecret; delete value.sfApiKey; return { ...DEFAULT_INTEGRATIONS, ...value }; } catch { return { ...DEFAULT_INTEGRATIONS }; } }

function persistAdminState(key, value) {
  if (!sessionStorage.getItem('dhenora_admin_token')) return;
  let payload = value;
  if (key === 'products' && Array.isArray(value)) {
    // Send stock only for products whose stock was edited, so stale numbers never overwrite live stock.
    payload = value.map((p) => { const { _stockEdited, ...rest } = p; if (!_stockEdited) delete rest.stock; return rest; });
  }
  apiFetch(`/admin/state/${encodeURIComponent(key)}`, {
    method: 'PUT', body: JSON.stringify({ value: payload })
  }).then(() => {
    if (key === 'products' && Array.isArray(value)) value.forEach((p) => { delete p._stockEdited; });
  }).catch((error) => console.warn(`Could not persist admin ${key}:`, error.message));
}
function saveProducts() { localStorage.setItem(PRODUCTS_KEY, JSON.stringify(products)); persistAdminState('products', products); }
function saveStore() { localStorage.setItem(STORE_KEY, JSON.stringify(store)); persistAdminState('store', store); }
function saveAdmin() { localStorage.setItem(ADMIN_KEY, JSON.stringify(admin)); persistAdminState('admin', admin); }
async function saveContent() {
  localStorage.setItem(CONTENT_KEY, JSON.stringify(content));
  persistAdminState('content', content);
  showToast('Content saved');
}
function saveCoupons() { localStorage.setItem(COUPONS_KEY, JSON.stringify(coupons)); persistAdminState('coupons', coupons); }
function saveCollections() { localStorage.setItem(COLLECTIONS_KEY, JSON.stringify(collections)); persistAdminState('collections', collections); }
function saveGiftCards() { localStorage.setItem(GIFTCARDS_KEY, JSON.stringify(giftcards)); persistAdminState('giftcards', giftcards); }
function saveIntegrations() { localStorage.setItem(INTEGRATIONS_KEY, JSON.stringify(integrations)); }

function toggleGroup(el) { el.parentElement.classList.toggle('open'); }
function toggleSidebar(force) {
  const sb = document.getElementById('sidebar');
  const bd = document.getElementById('sidebarBackdrop');
  if (!sb) return;
  const open = typeof force === 'boolean' ? force : !sb.classList.contains('open');
  sb.classList.toggle('open', open);
  bd.classList.toggle('show', open);
}

function switchSection(name) {
  document.querySelectorAll('.section').forEach((s) => s.classList.remove('active'));
  const sec = document.getElementById('sec-' + name);
  if (sec) sec.classList.add('active');
  document.querySelectorAll('.sb-item').forEach((a) => a.classList.toggle('active', a.dataset.sec === name));
  document.querySelectorAll('.sb-sub a').forEach((a) => a.classList.toggle('active', a.dataset.sec === name));
  const meta = SECTION_META[name] || { title: name, sub: '' };
  document.getElementById('tbTitle').textContent = meta.title;
  document.getElementById('tbSub').textContent = meta.sub;
  toggleSidebar(false);
  if (name === 'dashboard') renderDashboard();
  if (name === 'orders') renderOrders();
  if (name === 'draft-orders') renderDraftOrders();
  if (name === 'abandoned') renderAbandoned();
  if (name === 'products') renderProducts();
  if (name === 'inventory') renderInventory();
  if (name === 'collections') renderCollections();
  if (name === 'gift-cards') renderGiftCards();
  if (name === 'customers') renderCustomers();
  if (name === 'segments') renderSegments();
  if (name === 'campaigns') renderCampaigns();
  if (name === 'notifications' && window.DhenoraAdminNotif) DhenoraAdminNotif.loadSection();
  if (name === 'referrals') renderReferrals();
  if (name === 'discounts') renderDiscounts();
  if (name === 'support') loadSupportTickets();
  if (name === 'content-hero') renderContentHero();
  if (name === 'content-story') renderContentStory();
  if (name === 'content-trust') renderContentTrust();
  if (name === 'files') renderFiles();
  if (name === 'money') renderMoney();
  if (name === 'reports') renderReports();
  if (name === 'live-view') renderLiveView();
  if (name === 'integration-hub') loadIntegrationHub();
  if (name === 'payments') renderPayments();
  if (name === 'shipping') renderShipping();
  if (name === 'preferences') renderPreferences();
  if (name === 'settings') renderSettings();
  if (name === 'system-config') loadSystemConfiguration();
}

function globalSearch(q) {
  q = (q || '').trim().toLowerCase();
  if (!q) return;
  if (document.getElementById('sec-orders').classList.contains('active')) { document.getElementById('orderSearch').value = q; renderOrders(); }
  else if (document.getElementById('sec-products').classList.contains('active')) { document.getElementById('productSearch').value = q; renderProducts(); }
  else if (document.getElementById('sec-customers').classList.contains('active')) { document.getElementById('customerSearch').value = q; renderCustomers(); }
}

async function syncFromBackend() {
  try {
    // The Render API exposes a consolidated /admin/state endpoint (not /admin/dashboard).
    const res = await apiFetch('/admin/state');
    if (res.store && typeof res.store === 'object') {
      store = { ...store, ...res.store };
      localStorage.setItem(STORE_KEY, JSON.stringify(store));
    }
    if (Array.isArray(res.products)) { products = res.products; localStorage.setItem(PRODUCTS_KEY, JSON.stringify(products)); }
    if (res.admin && typeof res.admin === 'object') { admin = res.admin; localStorage.setItem(ADMIN_KEY, JSON.stringify(admin)); }
    if (res.content && typeof res.content === 'object') { content = { heroSlides: res.content.heroSlides || DEFAULT_CONTENT.heroSlides, story: { ...DEFAULT_CONTENT.story, ...(res.content.story || {}) }, trust: { ...DEFAULT_CONTENT.trust, ...(res.content.trust || {}) } }; localStorage.setItem(CONTENT_KEY, JSON.stringify(content)); }
    if (res.coupons && typeof res.coupons === 'object') { coupons = res.coupons; localStorage.setItem(COUPONS_KEY, JSON.stringify(coupons)); }
    if (Array.isArray(res.collections)) { collections = res.collections; localStorage.setItem(COLLECTIONS_KEY, JSON.stringify(collections)); }
    if (Array.isArray(res.giftcards)) { giftcards = res.giftcards; localStorage.setItem(GIFTCARDS_KEY, JSON.stringify(giftcards)); }
    if (res.preferences && typeof res.preferences === 'object') { preferences = { storeName: 'Dhenora', email: 'dhenorafoods@gmail.com', phone: '+91 76767 44265', ...res.preferences }; localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences)); }
  } catch (err) {
    if (err.status === 401) {
      showToast('Admin session expired. Please sign in again.', 'error');
      doLogout();
    } else {
      console.warn('Admin state sync unavailable; displaying saved local data:', err.message);
    }
  }
}

async function refreshAll() {
  store = loadStore();
  products = loadProducts();
  admin = loadAdmin();
  content = loadContent();
  coupons = loadCoupons();
  collections = loadCollections();
  giftcards = loadGiftCards();
  preferences = loadPreferences();
  integrations = loadIntegrations();
  await syncFromBackend();
  renderAll();
  showToast('Data refreshed');
}

function openStorefront() { window.open('/index.html', '_blank'); }

async function initApp() {
  await refreshAll();
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const open = document.querySelector('.modal.show');
      if (open) closeModal(open.id);
    }
  });
  document.querySelectorAll('.modal').forEach((m) => m.addEventListener('click', (e) => { if (e.target === m) closeModal(m.id); }));
}

function renderAll() {
  const current = document.querySelector('.section.active')?.id?.replace('sec-', '') || 'dashboard';
  switchSection(current);
}

document.addEventListener('DOMContentLoaded', () => {
  store = loadStore();
  products = loadProducts();
  admin = loadAdmin();
  content = loadContent();
  coupons = loadCoupons();
  collections = loadCollections();
  giftcards = loadGiftCards();
  preferences = loadPreferences();
  integrations = loadIntegrations();

  // Enter key is handled by the login <form> submit (admin.html); no extra keydown handler (it caused a double sign-in).

  if (sessionStorage.getItem('dhenora_admin_token')) {
    document.getElementById('loginGate').style.display = 'none';
    document.getElementById('app').style.display = 'grid';
    const nameEl = document.getElementById('sbAdminName');
    if (nameEl) nameEl.textContent = sessionStorage.getItem('dhenora_admin_email') || 'Administrator';
    initApp();
  }
});