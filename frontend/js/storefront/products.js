const PRODUCTS_KEY = 'dhenora_products';

const DEFAULT_PRODUCTS = [
  { id:'p1', category:'ghee', name:'A2 Bilona Cow Ghee', size:'500 ml', price:749, mrp:899, stock:48, badge:'Bestseller', rating:4.9,
    img:'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=600&q=80',
    desc:'Our signature hand-churned A2 bilona ghee. Rich, grainy and aromatic — made from the curd of grass-fed desi cows.',
    batch:'DHN-A2-2026-0821', farm:'Hosakote Co-op, Karnataka', harvestDate:'Aug 2026',
    labTests:[{name:'Butterfat', value:'99.7%'},{name:'Moisture', value:'0.08%'},{name:'Adulterants', value:'Not detected'},{name:'FFA', value:'0.28%'}] },
  { id:'p2', category:'ghee', name:'A2 Bilona Cow Ghee', size:'1 Litre', price:1399, mrp:1699, stock:30, badge:'Best Value', rating:4.9,
    img:'https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=600&q=80',
    desc:'The family-size jar. Same slow-made bilona ghee, better value per litre.',
    batch:'DHN-A2-2026-0815', farm:'Hosakote Co-op, Karnataka', harvestDate:'Aug 2026',
    labTests:[{name:'Butterfat', value:'99.6%'},{name:'Moisture', value:'0.09%'},{name:'Adulterants', value:'Not detected'}] },
  { id:'p3', category:'ghee', name:'A2 Bilona Cow Ghee', size:'250 ml', price:429, mrp:499, stock:60, badge:'Try Me', rating:4.8,
    img:'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=600&q=80',
    desc:'A smaller jar to start your Dhenora journey. Perfect for gifting too.',
    batch:'DHN-A2-2026-0820', farm:'Hosakote Co-op, Karnataka', harvestDate:'Aug 2026',
    labTests:[{name:'Butterfat', value:'99.7%'},{name:'Moisture', value:'0.08%'}] },
  { id:'p4', category:'ghee', name:'Dhenora Gift Box', size:'2 × 250 ml', price:999, mrp:1199, stock:25, badge:'Gift', rating:4.9,
    img:'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=600&q=80',
    desc:'Two elegant 250 ml jars in a festive gift box. Ready to gift for weddings, Diwali and house-warmings.',
    batch:'DHN-GB-2026-0801', farm:'Hosakote Co-op', harvestDate:'Aug 2026',
    labTests:[{name:'Butterfat', value:'99.7%'}] },
  { id:'p5', category:'ghee', name:'A2 Bilona Cow Ghee', size:'5 Litre', price:6499, mrp:7999, stock:12, badge:'Bulk', rating:4.9,
    img:'https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=600&q=80',
    desc:'Bulk tin for large families and small restaurants. Slow-made, same quality as our smaller jars.',
    batch:'DHN-A2-2026-0810', farm:'Hosakote Co-op', harvestDate:'Aug 2026',
    labTests:[{name:'Butterfat', value:'99.6%'},{name:'Moisture', value:'0.10%'}] },
  { id:'p6', category:'ghee', name:'Dhenora Combo Pack', size:'2 × 500 ml', price:1399, mrp:1798, stock:40, badge:'Combo', rating:4.8,
    img:'https://images.unsplash.com/photo-1550583724-b2692b85b150?auto=format&fit=crop&w=600&q=80',
    desc:'Two 500 ml jars at a savings over buying individually. Our most popular two-pack.',
    batch:'DHN-CB-2026-0818', farm:'Hosakote Co-op', harvestDate:'Aug 2026',
    labTests:[{name:'Butterfat', value:'99.7%'}] },
  { id:'p7', category:'oils', name:'Wood-Pressed Coconut Oil', size:'500 ml', price:549, mrp:649, stock:35, badge:'New', rating:4.8,
    img:'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=600&q=80',
    desc:'Cold wood-pressed coconut oil — unrefined, fragrant, ideal for cooking and hair care.',
    batch:'DHN-CO-2026-0905', farm:'Karkala Groves', harvestDate:'Sep 2026',
    labTests:[{name:'Purity', value:'100%'},{name:'Moisture', value:'<0.1%'}] },
  { id:'p8', category:'oils', name:'Wood-Pressed Groundnut Oil', size:'1 Litre', price:429, mrp:499, stock:42, badge:'', rating:4.7,
    img:'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=600&q=80',
    desc:'Traditional wood-pressed groundnut oil, unrefined and rich in natural aroma.',
    batch:'DHN-GO-2026-0901', farm:'Kundapura Fields', harvestDate:'Sep 2026',
    labTests:[{name:'Purity', value:'100%'},{name:'Aflatoxin', value:'Not detected'}] },
  { id:'p9', category:'oils', name:'Cold-Pressed Mustard Oil', size:'1 Litre', price:379, mrp:449, stock:38, badge:'', rating:4.7,
    img:'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=600&q=80',
    desc:'Pungent, cold-pressed mustard oil — the traditional choice for pickles and cooking.',
    batch:'DHN-MO-2026-0825', farm:'Rajasthan Partner Farms', harvestDate:'Aug 2026',
    labTests:[{name:'Purity', value:'100%'},{name:'FFA', value:'0.4%'}] },
  { id:'p10', category:'honey', name:'Raw Forest Honey', size:'500 g', price:499, mrp:599, stock:55, badge:'Raw', rating:4.9,
    img:'https://images.unsplash.com/photo-1587049354843-3c4c1c68c7c1?auto=format&fit=crop&w=600&q=80',
    desc:'Unprocessed, unfiltered forest honey — direct from tribal beekeepers in the Western Ghats.',
    batch:'DHN-HN-2026-0712', farm:'Western Ghats Apiaries', harvestDate:'Jul 2026',
    labTests:[{name:'Purity', value:'100%'},{name:'Moisture', value:'18.2%'},{name:'Sugar Adulteration', value:'Not detected'}] },
  { id:'p11', category:'flours', name:'Khapli Wheat Atta', size:'1 kg', price:199, mrp:249, stock:70, badge:'Ancient Grain', rating:4.8,
    img:'https://images.unsplash.com/photo-1586444248902-2f64eddc13df?auto=format&fit=crop&w=600&q=80',
    desc:'Stone-ground Khapli (emmer) wheat — an ancient grain, easier to digest, low glycemic.',
    batch:'DHN-KA-2026-0830', farm:'Dharwad Grain Co-op', harvestDate:'Aug 2026',
    labTests:[{name:'Fiber', value:'12.1%'},{name:'Moisture', value:'<11%'}] },
  { id:'p12', category:'flours', name:'Multi-Millet Atta', size:'1 kg', price:229, mrp:279, stock:50, badge:'', rating:4.7,
    img:'https://images.unsplash.com/photo-1586444248902-2f64eddc13df?auto=format&fit=crop&w=600&q=80',
    desc:'Five-millet blend — ragi, jowar, bajra, foxtail and kodo — stone-ground for chapatis.',
    batch:'DHN-MM-2026-0828', farm:'Dharwad Grain Co-op', harvestDate:'Aug 2026',
    labTests:[{name:'Protein', value:'11.3%'},{name:'Fiber', value:'9.8%'}] }
];

let PRODUCTS = loadProductsCatalog();
let currentShopCategory = 'all';

function loadProductsCatalog() {
  try {
    const raw = localStorage.getItem(PRODUCTS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length) return parsed;
    }
  } catch {}
  return DEFAULT_PRODUCTS.map((p) => ({ ...p, images: p.images || [], labTests: p.labTests || [] }));
}

function saveProductsCatalog() {
  try { localStorage.setItem(PRODUCTS_KEY, JSON.stringify(PRODUCTS)); } catch {}
}

function normalizeProduct(row) {
  return {
    id: row.id,
    category: row.category || 'ghee',
    name: row.name,
    size: row.size || '',
    price: Number(row.price || 0),
    mrp: Number(row.mrp || row.price || 0),
    stock: Number(row.stock ?? 0),
    badge: row.badge || '',
    rating: Number(row.rating || 4.8),
    img: row.img || (Array.isArray(row.images) && row.images[0]) || '',
    images: Array.isArray(row.images) ? row.images : [],
    videoUrl: row.video_url || row.videoUrl || '',
    desc: row.description || row.desc || '',
    batch: row.batch || '',
    farm: row.farm || '',
    harvestDate: row.harvest_date || row.harvestDate || '',
    labTests: Array.isArray(row.lab_tests) ? row.lab_tests : (Array.isArray(row.labTests) ? row.labTests : [])
  };
}

async function fetchProductsFromSupabase() {
  if (window.sb) {
    try {
      const { data, error } = await window.sb
        .from('products')
        .select('*')
        .eq('is_active', true)
        .order('sort_order', { ascending: true });
      if (!error && Array.isArray(data) && data.length) {
        PRODUCTS = data.map(normalizeProduct);
        saveProductsCatalog();
        return PRODUCTS;
      }
    } catch (err) {
      console.warn('Supabase products query skipped:', err.message);
    }
  }
  try {
    const res = await apiFetch('/products');
    const arr = Array.isArray(res) ? res : res.products;
    if (Array.isArray(arr) && arr.length) {
      PRODUCTS = arr.map(normalizeProduct);
      saveProductsCatalog();
    }
  } catch {}
  return PRODUCTS;
}

function filterShopCategory(cat, btn) {
  currentShopCategory = cat || 'all';
  document.querySelectorAll('#shop-filters .filter-pill').forEach((b) => b.classList.remove('active'));
  const targetBtn = btn || document.querySelector(`#shop-filters .filter-pill[data-cat="${currentShopCategory}"]`);
  if (targetBtn) targetBtn.classList.add('active');
  const filtered = currentShopCategory === 'all'
    ? PRODUCTS
    : PRODUCTS.filter((p) => p.category === currentShopCategory);
  renderProducts('shop-products', filtered);
}

function renderProducts(targetId, list) {
  const el = document.getElementById(targetId);
  if (!el) return;
  const data = list || PRODUCTS;
  if (!data.length) {
    el.innerHTML = `<div style="grid-column:1/-1;"><div class="empty-state">
      <i class="fas fa-search"></i>
      <h3>No products found</h3>
      <p>Try a different search term or category.</p>
      <button class="btn-outline" onclick="filterShopCategory('all')">Show all products</button>
    </div></div>`;
    return;
  }
  el.innerHTML = data.map((p) => productCardHTML(p)).join('');
}

function productCardHTML(p) {
  const inW = state.wishlist.includes(p.id);
  const out = p.stock === 0;
  return `
    <div class="product-card" id="card-${esc(p.id)}" onclick="openProductModal('${esc(p.id)}')">
      ${p.badge ? `<span class="badge">${esc(p.badge)}</span>` : ''}
      <button class="wishlist-heart ${inW ? 'active' : ''}" aria-label="Wishlist"
        onclick="event.stopPropagation();toggleWishlist('${esc(p.id)}')">
        <i class="${inW ? 'fas' : 'far'} fa-heart"></i>
      </button>
      <img src="${esc(p.img)}" alt="${esc(p.name)} ${esc(p.size)}" loading="lazy" id="img-${esc(p.id)}">
      <h3>${esc(p.name)}</h3>
      <div class="size">${esc(p.size)}</div>
      <div class="price">${fmtINR(p.price)} <small>${fmtINR(p.mrp)}</small></div>
      <div class="stock-status ${out ? 'out' : ''}">${out ? 'Out of stock' : `In stock (${p.stock})`}</div>
      <div class="card-actions">
        <div class="qty-selector" onclick="event.stopPropagation()">
          <button onclick="changeCardQty('${esc(p.id)}', -1)">−</button>
          <input type="text" value="1" id="qty-${esc(p.id)}" readonly aria-label="Quantity">
          <button onclick="changeCardQty('${esc(p.id)}', 1)">+</button>
        </div>
        <button class="btn-add" ${out ? 'disabled' : ''}
          onclick="event.stopPropagation();addToCartFromCard('${esc(p.id)}')">
          ${out ? 'Sold Out' : 'Add to Cart'}
        </button>
      </div>
    </div>`;
}

function changeCardQty(id, delta) {
  const p = PRODUCTS.find((x) => x.id === id);
  const input = document.getElementById('qty-' + id);
  if (!p || !input) return;
  let v = parseInt(input.value, 10) || 1;
  v = Math.min(p.stock || 1, Math.max(1, v + delta));
  input.value = v;
}

function addToCartFromCard(id) {
  const input = document.getElementById('qty-' + id);
  const qty = Math.max(1, parseInt(input && input.value, 10) || 1);
  const img = document.getElementById('img-' + id);
  flyToCart(img);
  addToCart(id, qty);
  if (input) input.value = 1;
}

function showBestsellersOnSearch() {
  const inp = document.getElementById('search-input');
  if (!inp || inp.value.trim()) return;
  const box = document.getElementById('search-suggestions');
  if (!box || box.classList.contains('show')) return;
  const top = PRODUCTS.filter((p) => p.badge === 'Bestseller' || p.badge === 'Best Value' || p.rating >= 4.9).slice(0, 4);
  if (!top.length) return;
  box.innerHTML = `
    <div class="ss-header">Bestsellers</div>
    ${top.map((p) => `
      <div class="search-suggestion" onclick="selectSearchProduct('${esc(p.id)}')">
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
  const matches = PRODUCTS.filter((p) =>
    p.name.toLowerCase().includes(q) || p.size.toLowerCase().includes(q)
  ).slice(0, 6);
  if (!matches.length) { box.classList.remove('show'); box.innerHTML = ''; return; }
  box.innerHTML = matches.map((p) => `
    <div class="search-suggestion" onclick="selectSearchProduct('${esc(p.id)}')">
      <img src="${esc(p.img)}" alt="${esc(p.name)}">
      <div class="ss-info">
        <div class="ss-name">${esc(p.name)}</div>
        <div class="ss-size">${esc(p.size)}</div>
      </div>
      <div class="ss-price">${fmtINR(p.price)}</div>
    </div>`).join('');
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
  const matches = PRODUCTS.filter((p) =>
    p.name.toLowerCase().includes(ql) || p.size.toLowerCase().includes(ql)
  );
  renderProducts('shop-products', matches);
}

function openProductModal(id) {
  const p = PRODUCTS.find((x) => x.id === id);
  if (!p) return;
  const inW = state.wishlist.includes(id);
  const labBtn = p.labTests && p.labTests.length ? `
    <button class="view-lab-btn" onclick="openLabReport('${esc(p.id)}')">
      <i class="fas fa-flask-vial"></i> View Lab Report
    </button>` : '';
  const galleryImgs = (p.images && p.images.length) ? p.images : (p.img ? [p.img] : []);
  const thumbsHtml = galleryImgs.length > 1
    ? `<div style="display:flex;gap:8px;justify-content:center;margin-top:10px;flex-wrap:wrap;">${galleryImgs.map((u, idx) => `<img src="${esc(u)}" alt="${esc(p.name)} ${idx + 1}" onclick="document.getElementById('pm-main-img').src=this.src" style="width:48px;height:48px;object-fit:cover;border-radius:6px;border:1px solid var(--border);cursor:pointer;">`).join('')}</div>`
    : '';
  const videoHtml = p.videoUrl
    ? `<div style="margin:12px 0;"><a href="${esc(p.videoUrl)}" target="_blank" rel="noopener noreferrer" style="font-size:0.75rem;color:var(--gold);font-weight:700;text-decoration:none;"><i class="fas fa-play-circle"></i> Watch Product Video</a></div>`
    : '';
  const farmMeta = (p.farm || p.harvestDate)
    ? `<p style="font-size:0.74rem;color:var(--muted);margin-bottom:10px;">${p.farm ? 'Source: ' + esc(p.farm) : ''}${p.farm && p.harvestDate ? ' · ' : ''}${p.harvestDate ? 'Batch: ' + esc(p.harvestDate) : ''}</p>`
    : '';

  document.getElementById('product-modal-body').innerHTML = `
    <div style="text-align:center;">
      <img id="pm-main-img" src="${esc(galleryImgs[0] || p.img || '')}" alt="${esc(p.name)}" style="width:100%;max-width:280px;height:220px;object-fit:contain;">
      ${thumbsHtml}
      ${videoHtml}
      ${p.badge ? `<span class="badge" style="position:static;display:inline-block;margin-top:10px;">${esc(p.badge)}</span>` : ''}
      <h2 class="modal-title" style="margin-top:14px;">${esc(p.name)}</h2>
      <p class="modal-sub" style="margin-bottom:10px;">${esc(p.size)} · ${esc(p.rating)} ★</p>
      ${farmMeta}
      <p style="font-size:0.88rem;line-height:1.6;color:var(--text);margin-bottom:16px;">${esc(p.desc)}</p>
      <div style="font-family:var(--heading);font-size:1.8rem;color:var(--green);margin-bottom:14px;">
        ${fmtINR(p.price)} <small style="text-decoration:line-through;color:#999;font-size:0.9rem;">${fmtINR(p.mrp)}</small>
      </div>
      ${labBtn}
      <div style="display:flex;gap:8px;justify-content:center;">
        <button class="btn-outline" style="flex:1;" onclick="event.stopPropagation();toggleWishlist('${esc(p.id)}');openProductModal('${esc(p.id)}')">
          <i class="${inW ? 'fas' : 'far'} fa-heart"></i> ${inW ? 'Saved' : 'Save'}
        </button>
        <button class="btn-primary" style="flex:2;" ${p.stock === 0 ? 'disabled' : ''}
          onclick="addToCartFromModal('${esc(p.id)}')">
          <i class="fas fa-shopping-bag"></i> ${p.stock === 0 ? 'Sold Out' : 'Add to Cart'}
        </button>
      </div>
    </div>`;
  openModal('product-modal');
}

function addToCartFromModal(id) {
  const modalImg = document.getElementById('pm-main-img');
  flyToCart(modalImg);
  addToCart(id, 1);
  setTimeout(() => closeModal('product-modal'), 300);
}

function openLabReport(id) {
  const p = PRODUCTS.find((x) => x.id === id);
  if (!p || !p.labTests) return;
  const rows = p.labTests.map((t) => `
    <div class="lab-row">
      <span>${esc(t.name)}</span>
      <b>${esc(t.value)} <i class="fas fa-check-circle"></i></b>
    </div>`).join('');
  document.getElementById('product-modal-body').innerHTML = `
    <div>
      <button class="btn-outline" style="margin-bottom:16px;" onclick="openProductModal('${esc(p.id)}')">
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