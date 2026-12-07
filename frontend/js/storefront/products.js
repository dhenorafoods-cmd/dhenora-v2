/* Products + shop — supports name_en / name_kn / name_hi (or name.en etc.) on storefront */
(function (global) {
  global.storefrontData = global.storefrontData || { products: [], coupons: {}, content: {}, preferences: {} };

  function normalizeProducts(raw) {
    if (Array.isArray(raw)) return raw;
    if (raw && typeof raw === 'object') return Object.values(raw);
    return [];
  }

  function lang() {
    return (global.state && global.state.lang) || 'en';
  }

  /** Resolve product display name for current language (storefront only). */
  function productName(p) {
    if (!p) return '';
    const L = lang();
    // Flat fields: name_en, name_kn, name_hi
    if (p['name_' + L]) return String(p['name_' + L]);
    // Nested: name: { en, kn, hi }
    if (p.name && typeof p.name === 'object') {
      return String(p.name[L] || p.name.en || p.name.kn || p.name.hi || '');
    }
    // names map
    if (p.names && typeof p.names === 'object') {
      return String(p.names[L] || p.names.en || '');
    }
    // Fallback single name
    return String(p.name || p.title || 'Product');
  }

  function productDesc(p) {
    if (!p) return '';
    const L = lang();
    if (p['description_' + L]) return String(p['description_' + L]);
    if (p['shortDescription_' + L]) return String(p['shortDescription_' + L]);
    if (p.description && typeof p.description === 'object') {
      return String(p.description[L] || p.description.en || '');
    }
    if (p.shortDescription && typeof p.shortDescription === 'object') {
      return String(p.shortDescription[L] || p.shortDescription.en || '');
    }
    return String(p.shortDescription || p.description || '');
  }

  async function loadStorefront() {
    try {
      const data = await apiFetch('/public/storefront');
      global.storefrontData = {
        products: normalizeProducts(data.products),
        coupons: data.coupons || {},
        content: data.content || {},
        preferences: data.preferences || {},
        deliveryConfig: data.deliveryConfig || {},
        cashfreeMode: data.cashfreeMode || 'sandbox'
      };
      return global.storefrontData;
    } catch (e) {
      console.warn('Storefront load failed', e);
      if (typeof showToast === 'function') showToast(e.message || 'Could not load catalogue', true);
      return global.storefrontData;
    }
  }

  function productCard(p) {
    const id = p.id || p.sku || '';
    const name = esc(productName(p));
    const price = formatINR(p.price || p.salePrice || 0);
    const img = esc(p.image || p.imageUrl || '/assets/logo.png');
    const desc = esc(productDesc(p).slice(0, 90));
    const addLabel = typeof t === 'function' ? t('add_to_cart') : 'Add';
    return `<div class="product-card" data-id="${esc(id)}">
      <img src="${img}" alt="${name}" loading="lazy" onerror="this.src='/assets/logo.png'">
      <h3>${name}</h3>
      <p class="product-desc">${desc}</p>
      <div class="product-meta"><span class="price">${price}</span>
        <button class="btn-primary btn-sm" onclick="addToCart('${esc(id)}')">${addLabel}</button>
      </div>
    </div>`;
  }

  function renderShop(filterCat) {
    const grid = document.getElementById('shop-products') || document.getElementById('shop-grid') || document.querySelector('.products-grid');
    if (!grid) return;
    let list = global.storefrontData.products || [];
    if (filterCat && filterCat !== 'all') {
      list = list.filter((p) => String(p.category || '').toLowerCase() === String(filterCat).toLowerCase());
    }
    if (!list.length) {
      grid.innerHTML = '<p class="empty-state">' + (typeof t === 'function' ? t('no_products') : 'No products yet.') + '</p>';
      return;
    }
    grid.innerHTML = list.map(productCard).join('');
  }

  function filterShopCategory(cat) {
    document.querySelectorAll('[data-shop-cat]').forEach((el) => {
      el.classList.toggle('active', el.getAttribute('data-shop-cat') === cat);
    });
    renderShop(cat);
  }

  function findProduct(id) {
    return (global.storefrontData.products || []).find((p) => String(p.id || p.sku) === String(id));
  }

  function doSearch() {
    const q = (document.getElementById('search-input')?.value || '').trim().toLowerCase();
    showPage('shop');
    const grid = document.getElementById('shop-products') || document.getElementById('shop-grid') || document.querySelector('#page-shop .products-grid');
    if (!grid) return;
    const list = (global.storefrontData.products || []).filter((p) => {
      const hay = [productName(p), productDesc(p), p.category, p.sku].join(' ').toLowerCase();
      return !q || hay.includes(q);
    });
    grid.innerHTML = list.length
      ? list.map(productCard).join('')
      : '<p class="empty-state">' + (typeof t === 'function' ? t('no_matches') : 'No matches.') + '</p>';
  }

  function handleSearchInput() {
    const box = document.getElementById('search-suggestions');
    if (!box) return;
    const q = (document.getElementById('search-input')?.value || '').trim().toLowerCase();
    if (q.length < 2) { box.innerHTML = ''; box.style.display = 'none'; return; }
    const hits = (global.storefrontData.products || []).filter((p) => productName(p).toLowerCase().includes(q)).slice(0, 6);
    box.innerHTML = hits.map((p) => {
      const n = esc(productName(p));
      return `<button type="button" data-name="${n}" onclick="document.getElementById('search-input').value=this.dataset.name;doSearch();">${n}</button>`;
    }).join('');
    box.style.display = hits.length ? 'block' : 'none';
  }

  function showBestsellersOnSearch() {}

  // When language changes, re-render product grids
  const prevToggle = global.toggleLanguage;
  global.toggleLanguage = function () {
    if (typeof prevToggle === 'function') prevToggle();
    else if (typeof applyI18n === 'function') applyI18n(document);
    try { renderShop(); } catch (e) {}
    const homeGrid = document.getElementById('home-products');
    if (homeGrid && global.storefrontData.products?.length) {
      homeGrid.innerHTML = global.storefrontData.products.slice(0, 8).map(productCard).join('');
    }
    if (typeof renderCart === 'function') {
      // keep cart line names in current lang if products known
      (state.cart || []).forEach((line) => {
        const p = findProduct(line.id);
        if (p) line.name = productName(p);
      });
      if (document.getElementById('page-cart')?.classList.contains('active')) renderCart();
    }
  };

  global.loadStorefront = loadStorefront;
  global.renderShop = renderShop;
  global.filterShopCategory = filterShopCategory;
  global.findProduct = findProduct;
  global.doSearch = doSearch;
  global.handleSearchInput = handleSearchInput;
  global.showBestsellersOnSearch = showBestsellersOnSearch;
  global.productCard = productCard;
  global.productName = productName;
  global.productDesc = productDesc;
})(window);
