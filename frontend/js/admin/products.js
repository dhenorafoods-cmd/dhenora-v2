let productCategory = 'all';
let editingProductId = null;
let editingMedia = { images: [], videoUrl: '' };
let editingCollectionId = null;

function filterProducts(cat, btn) {
  productCategory = cat;
  document.querySelectorAll('#sec-products .tab').forEach((t) => t.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderProducts();
}

function renderProducts() {
  const q = (document.getElementById('productSearch')?.value || '').toLowerCase();
  const list = products.filter((p) => (productCategory === 'all' || p.category === productCategory) &&
    (!q || p.name.toLowerCase().includes(q) || p.size.toLowerCase().includes(q)));
  const tbody = document.getElementById('productsTable');
  if (!list.length) {
    tbody.innerHTML = '<tr><td colspan="8"><div class="empty-state"><i class="fas fa-box-open"></i><h3>No products</h3><p>Add your first product to get started.</p></div></td></tr>';
    return;
  }
  tbody.innerHTML = list.map((p) => {
    const status = p.stock === 0
      ? '<span class="badge-pill badge-outstock">Out of stock</span>'
      : p.stock <= 10
        ? '<span class="badge-pill badge-lowstock">Low stock</span>'
        : '<span class="badge-pill badge-instock">In stock</span>';
    const imgCount = (p.images || []).length + (p.img ? 1 : 0);
    return `<tr><td><div style="display:flex;align-items:center;gap:10px;">${p.img ? `<img src="${esc(p.img)}" class="cell-thumb" alt="">` : '<div class="cell-thumb" style="display:flex;align-items:center;justify-content:center;color:var(--dim);"><i class="fas fa-image"></i></div>'}<div><div style="font-weight:500;">${esc(p.name)}</div><div class="cell-muted">${esc(p.size)}</div></div></div></td><td class="cell-muted" style="text-transform:capitalize;">${esc(p.category)}</td><td class="cell-muted">${esc(p.size)}</td><td class="cell-price">${fmtINR(p.price)}<div class="cell-muted" style="text-decoration:line-through;">${p.mrp ? fmtINR(p.mrp) : ''}</div></td><td>${p.stock}</td><td class="cell-muted"><i class="fas fa-image"></i> ${imgCount} ${p.videoUrl ? '<i class="fas fa-video" style="color:var(--success);"></i>' : ''}</td><td>${status}</td><td><div class="row-actions"><button class="icon-action" onclick="openProductModal('${esc(p.id)}')"><i class="fas fa-edit"></i></button><button class="icon-action danger" onclick="deleteProduct('${esc(p.id)}')"><i class="fas fa-trash"></i></button></div></td></tr>`;
  }).join('');
}

function openProductModal(id) {
  editingProductId = id || null;
  const p = id ? products.find((x) => x.id === id) : null;
  document.getElementById('productModalTitle').textContent = p ? 'Edit Product' : 'Add Product';
  document.getElementById('saveProductLabel').textContent = p ? 'Update Product' : 'Save Product';
  document.getElementById('pfName').value = p?.name || '';
  document.getElementById('pfCategory').value = p?.category || 'ghee';
  document.getElementById('pfSize').value = p?.size || '';
  document.getElementById('pfPrice').value = p?.price || '';
  document.getElementById('pfMrp').value = p?.mrp || '';
  document.getElementById('pfStock').value = p?.stock ?? 0;
  document.getElementById('pfBadge').value = p?.badge || '';
  document.getElementById('pfRating').value = p?.rating || 4.8;
  document.getElementById('pfBatch').value = p?.batch || '';
  document.getElementById('pfDesc').value = p?.desc || '';
  document.getElementById('pfFarm').value = p?.farm || '';
  document.getElementById('pfHarvest').value = p?.harvestDate || '';
  document.getElementById('pfVideoUrl').value = p?.videoUrl || '';
  editingMedia = { images: [...(p?.images && p.images.length ? p.images : (p?.img ? [p.img] : []))], videoUrl: p?.videoUrl || '' };
  renderImageSlots();
  renderVideoSlot();
  renderLabTests(p?.labTests || []);
  openModal('productModal');
}

function renderImageSlots() {
  const imgs = editingMedia.images;
  let html = '';
  for (let i = 0; i < 4; i++) {
    html += imgs[i]
      ? `<div class="media-slot"><img src="${esc(imgs[i])}" alt=""><button class="media-remove" onclick="event.stopPropagation();removeImage(${i})"><i class="fas fa-times"></i></button></div>`
      : '<div class="media-slot" onclick="document.getElementById(\'imageFileInput\').click()"><div class="media-empty"><i class="fas fa-plus"></i><span>Upload</span></div></div>';
  }
  document.getElementById('imageSlots').innerHTML = html;
  document.getElementById('imgCount').textContent = `${imgs.length} / 4`;
}

function renderVideoSlot() {
  const slot = document.getElementById('videoSlot');
  const v = editingMedia.videoUrl;
  if (v) {
    const isEmbed = v.includes('youtube.com') || v.includes('youtu.be') || v.includes('vimeo.com');
    slot.innerHTML = isEmbed
      ? '<div style="padding:20px;text-align:center;color:var(--gold);"><i class="fas fa-external-link-alt" style="font-size:1.4rem;"></i><div style="font-size:.7rem;margin-top:6px;">External video linked</div></div><button class="media-remove" onclick="event.stopPropagation();removeVideo()"><i class="fas fa-times"></i></button>'
      : `<video src="${esc(v)}" muted></video><button class="media-remove" onclick="event.stopPropagation();removeVideo()"><i class="fas fa-times"></i></button>`;
    document.getElementById('videoStatus').textContent = 'Linked';
  } else {
    slot.innerHTML = '<div class="media-empty"><i class="fas fa-video"></i><span>Upload or paste URL</span></div>';
    document.getElementById('videoStatus').textContent = 'Optional';
  }
}

function removeImage(idx) { editingMedia.images.splice(idx, 1); renderImageSlots(); }
function removeVideo() { editingMedia.videoUrl = ''; document.getElementById('pfVideoUrl').value = ''; renderVideoSlot(); }

async function handleImageUpload(e) {
  const files = Array.from(e.target.files || []);
  const remaining = 4 - editingMedia.images.length;
  for (const f of files.slice(0, remaining)) {
    if (!f.type.startsWith('image/')) continue;
    try {
      const dataUrl = await compressImage(f, 1200, 0.82);
      let stored = dataUrl;
      try {
        const uploaded = await apiFetch('/admin/media/cloudinary', { method: 'POST', body: JSON.stringify({ dataUrl }) });
        if (uploaded && uploaded.url) stored = uploaded.url;
      } catch (err) {
        const msg = (err && err.message) || '';
        if (!/not configured/i.test(msg)) showToast(msg || 'Cloudinary upload failed. Saved the photo in the catalogue instead.', true);
      }
      editingMedia.images.push(stored);
    } catch {}
  }
  renderImageSlots();
  e.target.value = '';
}

async function handleVideoUpload(e) {
  const f = e.target.files?.[0];
  if (!f) return;
  try {
    editingMedia.videoUrl = await readFileAsDataURL(f);
    document.getElementById('pfVideoUrl').value = '';
    renderVideoSlot();
  } catch {}
  e.target.value = '';
}

function updateVideoFromUrl(url) { editingMedia.videoUrl = url.trim(); renderVideoSlot(); }

function renderLabTests(tests) {
  if (!tests.length) tests = [{ name: '', value: '' }];
  document.getElementById('labTestsList').innerHTML = tests.map((t) => `<div class="lab-test-row"><input placeholder="Test name" value="${esc(t.name)}" class="lab-name"><input placeholder="Value" value="${esc(t.value)}" class="lab-value"><button class="lab-test-remove" onclick="this.parentElement.remove()"><i class="fas fa-times"></i></button></div>`).join('');
}

function addLabTestRow() {
  const row = document.createElement('div');
  row.className = 'lab-test-row';
  row.innerHTML = '<input placeholder="Test name" class="lab-name"><input placeholder="Value" class="lab-value"><button class="lab-test-remove" onclick="this.parentElement.remove()"><i class="fas fa-times"></i></button>';
  document.getElementById('labTestsList').appendChild(row);
}

async function saveProduct() {
  const name = document.getElementById('pfName').value.trim();
  const size = document.getElementById('pfSize').value.trim();
  const price = parseFloat(document.getElementById('pfPrice').value);
  if (!name || !size || !price || price <= 0) return showToast('Name, size and valid price required', 'error');

  const labTests = Array.from(document.querySelectorAll('#labTestsList .lab-test-row'))
    .map((row) => ({ name: row.querySelector('.lab-name').value.trim(), value: row.querySelector('.lab-value').value.trim() }))
    .filter((t) => t.name && t.value);

  const productData = {
    id: editingProductId || ('custom_' + Date.now()),
    category: document.getElementById('pfCategory').value,
    name,
    size,
    price,
    mrp: parseFloat(document.getElementById('pfMrp').value) || price,
    stock: parseInt(document.getElementById('pfStock').value, 10) || 0,
    // Only a stock value the admin actually changed may overwrite live stock (see persistAdminState).
    _stockEdited: (() => { const prev = products.find((p) => p.id === editingProductId); return !prev || prev.stock !== (parseInt(document.getElementById('pfStock').value, 10) || 0); })(),
    badge: document.getElementById('pfBadge').value.trim(),
    rating: parseFloat(document.getElementById('pfRating').value) || 4.8,
    batch: document.getElementById('pfBatch').value.trim(),
    desc: document.getElementById('pfDesc').value.trim(),
    farm: document.getElementById('pfFarm').value.trim(),
    harvestDate: document.getElementById('pfHarvest').value.trim(),
    images: editingMedia.images.slice(),
    img: editingMedia.images[0] || '',
    videoUrl: editingMedia.videoUrl || '',
    labTests
  };

  if (editingProductId) {
    const idx = products.findIndex((p) => p.id === editingProductId);
    if (idx >= 0) products[idx] = { ...products[idx], ...productData };
  } else {
    products.push(productData);
  }
  saveProducts();
  showToast(editingProductId ? 'Product updated' : 'Product added');
  closeModal('productModal');
  renderProducts();
}

async function deleteProduct(id) {
  const p = products.find((x) => x.id === id);
  if (!p || !confirm(`Delete "${p.name} ${p.size}"?`)) return;
  products = products.filter((x) => x.id !== id);
  saveProducts();
  renderProducts();
  showToast('Product deleted', 'warn');
}

function renderInventory() {
  const q = (document.getElementById('inventorySearch')?.value || '').toLowerCase();
  const list = products.filter((p) => !q || p.name.toLowerCase().includes(q) || p.size.toLowerCase().includes(q));
  document.getElementById('inventoryTable').innerHTML = list.map((p) => {
    const status = p.stock === 0 ? '<span class="badge-pill badge-outstock">Out of stock</span>' : p.stock <= 10 ? '<span class="badge-pill badge-lowstock">Low stock</span>' : '<span class="badge-pill badge-instock">In stock</span>';
    return `<tr><td><div style="font-weight:500;">${esc(p.name)}</div></td><td class="cell-muted">${esc(p.size)}</td><td><span style="font-family:monospace;font-size:1rem;color:${p.stock <= 10 ? 'var(--danger)' : 'var(--success)'};">${p.stock}</span></td><td><div style="display:flex;gap:4px;"><input type="number" id="inv-${esc(p.id)}" value="${p.stock}" style="width:70px;background:var(--bg);border:1px solid var(--border-strong);padding:4px 8px;border-radius:4px;color:var(--text);" min="0"><button class="btn btn-sm btn-primary" onclick="updateStock('${esc(p.id)}')">Set</button></div></td><td>${status}</td></tr>`;
  }).join('');
}

async function updateStock(id) {
  const val = parseInt(document.getElementById('inv-' + id).value, 10);
  if (Number.isNaN(val) || val < 0) return showToast('Invalid stock', 'error');
  const idx = products.findIndex((p) => p.id === id);
  if (idx >= 0) {
    products[idx].stock = val;
    products[idx]._stockEdited = true;
    saveProducts();
    renderInventory();
    showToast('Stock updated');
  }
}

function renderCollections() {
  const grid = document.getElementById('collectionsGrid');
  if (!collections.length) {
    grid.innerHTML = '<div style="grid-column:1/-1;"><div class="empty-state"><i class="fas fa-layer-group"></i><h3>No collections yet</h3></div></div>';
    return;
  }
  grid.innerHTML = collections.map((c) => `<div class="list-card"><h3>${esc(c.name)}</h3><p style="font-size:.8rem;color:var(--muted);margin-bottom:12px;">${esc(c.desc)}</p><div style="font-size:.75rem;color:var(--dim);margin-bottom:12px;">${c.productIds.length} products</div><div style="display:flex;gap:8px;"><button class="btn btn-sm btn-outline" onclick="editCollection('${esc(c.id)}')">Edit</button><button class="btn btn-sm btn-danger" onclick="deleteCollection('${esc(c.id)}')">Delete</button></div></div>`).join('');
}

function openCollectionModal(id) {
  editingCollectionId = id || null;
  const c = id ? collections.find((x) => x.id === id) : null;
  document.getElementById('collectionModalTitle').textContent = c ? 'Edit Collection' : 'Add Collection';
  document.getElementById('colName').value = c?.name || '';
  document.getElementById('colDesc').value = c?.desc || '';
  document.getElementById('colProductsList').innerHTML = products.map((p) => `<label style="display:flex;align-items:center;gap:8px;font-size:.8rem;margin-bottom:6px;cursor:pointer;"><input type="checkbox" value="${esc(p.id)}" ${c?.productIds.includes(p.id) ? 'checked' : ''} class="col-prod-check"><span>${esc(p.name)} ${esc(p.size)}</span></label>`).join('');
  openModal('collectionModal');
}

function saveCollection() {
  const name = document.getElementById('colName').value.trim();
  const desc = document.getElementById('colDesc').value.trim();
  const productIds = Array.from(document.querySelectorAll('.col-prod-check:checked')).map((el) => el.value);
  if (!name) return showToast('Name required', 'error');
  if (editingCollectionId) {
    const idx = collections.findIndex((c) => c.id === editingCollectionId);
    collections[idx] = { ...collections[idx], name, desc, productIds };
  } else {
    collections.push({ id: 'col_' + Date.now(), name, desc, productIds });
  }
  saveCollections();
  closeModal('collectionModal');
  renderCollections();
  showToast('Collection saved');
}

function editCollection(id) { openCollectionModal(id); }
function deleteCollection(id) {
  if (!confirm('Delete this collection?')) return;
  collections = collections.filter((c) => c.id !== id);
  saveCollections();
  renderCollections();
}

function renderFiles() {
  let imgs = [];
  products.forEach((p) => { if (p.img) imgs.push(p.img); if (p.images) imgs.push(...p.images); });
  if (content && content.heroSlides) content.heroSlides.forEach((h) => { if (h.bgImage) imgs.push(h.bgImage); });
  imgs = [...new Set(imgs)].filter(Boolean);
  document.getElementById('filesGrid').innerHTML = imgs.length
    ? imgs.map((src) => `<div style="aspect-ratio:1;border-radius:var(--r-sm);overflow:hidden;border:1px solid var(--border);"><img src="${esc(src)}" style="width:100%;height:100%;object-fit:cover;"></div>`).join('')
    : '<div style="grid-column:1/-1;text-align:center;padding:40px;color:var(--dim);">No media uploaded yet.</div>';
}