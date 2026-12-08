let editingHeroId = null;
let heroTempImage = '';

function safeHeroTitle(str) {
  return esc(str || 'No title')
    .replace(/&lt;em&gt;/g, '<em>')
    .replace(/&lt;\/em&gt;/g, '</em>');
}

function renderPayments() {
  document.getElementById('cfClientId').value = integrations.cfClientId || '';
  document.getElementById('cfSecret').value = '';
  document.getElementById('cfSecret').placeholder = 'Set CASHFREE_CLIENT_SECRET in Render';
  document.getElementById('cfEnv').value = integrations.cfEnv || 'sandbox';
  const status = 'Configure in Render';
  const el = document.getElementById('cfStatus');
  if (el) {
    el.textContent = status;
    el.className = 'int-status' + (status === 'Active' ? '' : ' inactive');
  }
}

async function savePaymentSettings() {
  const clientId = document.getElementById('cfClientId')?.value.trim();
  const secret = document.getElementById('cfSecret')?.value.trim();
  if (!clientId || !secret) return showToast('Add the Cashfree credentials in Render environment variables.', 'warn');
  showToast('For security, Cashfree secrets are not saved in the browser. Configure CASHFREE_CLIENT_ID, CASHFREE_CLIENT_SECRET and CASHFREE_ENV in Render.', 'warn');
}

function exportEnvVars() {
  const env = `CASHFREE_CLIENT_ID=
CASHFREE_CLIENT_SECRET=
CASHFREE_ENV=sandbox
SHADOWFAX_API_TOKEN=
SHADOWFAX_ENV=sandbox
SHADOWFAX_PICKUP_PINCODE=
SHADOWFAX_RETURN_PINCODE=
STORE_LOCATION_LAT=12.8171
STORE_LOCATION_LNG=74.8606
LOCAL_DELIVERY_RADIUS_KM=15`; 
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([env], { type: 'text/plain' }));
  a.download = '.env.example';
  a.click();
  showToast('Environment variables downloaded');
}

function renderPreferences() {
  document.getElementById('prefStoreName').value = preferences.storeName || 'Dhenora';
  document.getElementById('prefEmail').value = preferences.email || 'dhenorafoods@gmail.com';
  document.getElementById('prefPhone').value = preferences.phone || '+91 76767 44265';
  document.getElementById('prefMetaPixel').value = preferences.metaPixel || '';
  document.getElementById('prefGA4').value = preferences.ga4 || '';
  const googleId = document.getElementById('prefGoogleClientId');
  if (googleId) googleId.value = preferences.googleClientId || '';
}

function saveGoogleSignInSettings() {
  const input = document.getElementById('prefGoogleClientId');
  const clientId = (input?.value || '').trim();
  if (!clientId || !/^[0-9]+-[a-z0-9-]+\\.apps\\.googleusercontent\\.com$/i.test(clientId)) {
    return showToast('Enter a valid Google OAuth Web Client ID ending in .apps.googleusercontent.com', 'warn');
  }
  preferences = { ...(preferences || {}), googleClientId: clientId };
  localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
  persistAdminState('preferences', preferences);
  showToast('Google Client ID saved in this admin browser. Add it to js/config.js and redeploy to enable it for all customers.');
}

function copyGoogleConfigSnippet() {
  const clientId = (document.getElementById('prefGoogleClientId')?.value || '').trim();
  if (!clientId) return showToast('Enter the Google Client ID first.', 'warn');
  const snippet = `GOOGLE_CLIENT_ID: "${clientId}",`;
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(snippet).then(
      () => showToast('config.js snippet copied'),
      () => showToast('Copy failed. Copy this manually: ' + snippet, 'warn')
    );
  } else {
    window.prompt('Copy this line into js/config.js:', snippet);
  }
}

async function savePreferences() {
  preferences = {
    storeName: document.getElementById('prefStoreName').value.trim() || 'Dhenora',
    email: document.getElementById('prefEmail').value.trim(),
    phone: document.getElementById('prefPhone').value.trim(),
    metaPixel: document.getElementById('prefMetaPixel').value.trim(),
    ga4: document.getElementById('prefGA4').value.trim(),
    googleClientId: document.getElementById('prefGoogleClientId')?.value.trim() || preferences.googleClientId || ''
  };
  localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
  persistAdminState('preferences', preferences);
  showToast('Preferences saved');
}

function renderSettings() {
  document.getElementById('systemInfo').innerHTML = `
    <div class="od-info-row"><span>Storage used</span><b>${(JSON.stringify(localStorage).length / 1024).toFixed(1)} KB</b></div>
    <div class="od-info-row"><span>Orders</span><b>${(store.orders || []).length}</b></div>
    <div class="od-info-row"><span>Products</span><b>${products.length}</b></div>
    <div class="od-info-row"><span>Supabase</span><b>${window.sb ? 'Connected' : 'Configure js/config.js'}</b></div>`;
}

async function changePin() {
  showToast('Admin password changes are managed securely in Render using ADMIN_EMAIL and ADMIN_PASSWORD_HASH. This dashboard does not change server credentials.', 'warn');
}

function exportAllData() {
  const payload = { exportedAt: new Date().toISOString(), store, products, content, coupons, collections, giftcards, preferences, integrations };
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
  a.download = 'dhenora-backup.json';
  a.click();
}

function importAllData(e) {
  const f = e.target.files?.[0];
  if (!f) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (!confirm('Overwrite current local data?')) return;
      if (data.store) { store = data.store; saveStore(); }
      if (data.products) { products = data.products; saveProducts(); }
      if (data.content) { content = data.content; saveContent(); }
      if (data.coupons) { coupons = data.coupons; saveCoupons(); }
      if (data.collections) { collections = data.collections; saveCollections(); }
      if (data.giftcards) { giftcards = data.giftcards; saveGiftCards(); }
      if (data.preferences) { preferences = data.preferences; localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences)); }
      if (data.integrations) { integrations = data.integrations; saveIntegrations(); }
      renderAll();
      showToast('Data imported');
    } catch {
      showToast('Import failed', 'error');
    }
    e.target.value = '';
  };
  reader.readAsText(f);
}

function clearOrders() {
  if (!confirm('Clear local cached orders? (Server database records remain intact.)')) return;
  store.orders = [];
  saveStore();
  renderAll();
  showToast('Local orders cache cleared', 'warn');
}

function resetProducts() {
  if (!confirm('Reset local catalog cache to default?')) return;
  localStorage.removeItem(PRODUCTS_KEY);
  refreshAll();
  showToast('Catalog reset', 'warn');
}

function renderContentHero() {
  const slides = content.heroSlides || [];
  const grid = document.getElementById('heroGrid');
  grid.innerHTML = slides.length
    ? slides.map((s, i) => `<div class="hero-card"><div class="hero-card-order">Slide ${i + 1}</div><div class="hero-card-img" style="background-image:url('${esc(s.bgImage)}');"></div><div class="hero-card-body"><div class="hero-card-tag">${esc(s.tag || 'No tag')}</div><div class="hero-card-title">${safeHeroTitle(s.title)}</div><div class="hero-card-sub">${esc(s.subtitle || 'No subtitle')}</div><div class="hero-card-actions"><button class="btn btn-sm btn-outline" onclick="editHeroSlide('${esc(s.id)}')"><i class="fas fa-edit"></i> Edit</button><button class="btn btn-sm btn-danger" onclick="deleteHeroSlide('${esc(s.id)}')"><i class="fas fa-trash"></i></button></div></div></div>`).join('')
    : '<div style="grid-column:1/-1;"><div class="empty-state"><i class="fas fa-image"></i><h3>No hero slides</h3></div></div>';
}

function addHeroSlide() {
  editingHeroId = null;
  heroTempImage = '';
  document.getElementById('heroSlideTitle').textContent = 'Add Hero Slide';
  document.getElementById('hsTag').value = '';
  document.getElementById('hsTitle').value = '';
  document.getElementById('hsSubtitle').value = '';
  renderHeroImageSlot();
  openModal('heroSlideModal');
}

function editHeroSlide(id) {
  const s = (content.heroSlides || []).find((x) => x.id === id);
  if (!s) return;
  editingHeroId = id;
  heroTempImage = s.bgImage || '';
  document.getElementById('heroSlideTitle').textContent = 'Edit Hero Slide';
  document.getElementById('hsTag').value = s.tag || '';
  document.getElementById('hsTitle').value = s.title || '';
  document.getElementById('hsSubtitle').value = s.subtitle || '';
  renderHeroImageSlot();
  openModal('heroSlideModal');
}

function renderHeroImageSlot() {
  const slot = document.getElementById('heroImageSlot');
  slot.innerHTML = heroTempImage
    ? `<div class="media-slot" style="aspect-ratio:16/9;"><img src="${esc(heroTempImage)}" alt=""><button class="media-remove" onclick="removeHeroImage()"><i class="fas fa-times"></i></button></div>`
    : '<div class="media-slot" style="aspect-ratio:16/9;" onclick="document.getElementById(\'heroImageFile\').click()"><div class="media-empty"><i class="fas fa-plus"></i><span>Upload Image</span></div></div>';
}

function removeHeroImage() { heroTempImage = ''; renderHeroImageSlot(); }

async function handleHeroImage(e) {
  const f = e.target.files?.[0];
  if (!f || !f.type.startsWith('image/')) return;
  try { heroTempImage = await compressImage(f, 1600, 0.75); renderHeroImageSlot(); } catch {}
  e.target.value = '';
}

function saveHeroSlide() {
  if (!heroTempImage) return showToast('Upload image', 'error');
  const tag = document.getElementById('hsTag').value.trim();
  const title = document.getElementById('hsTitle').value.trim();
  const subtitle = document.getElementById('hsSubtitle').value.trim();
  if (!title) return showToast('Title required', 'error');
  if (editingHeroId) {
    const idx = content.heroSlides.findIndex((s) => s.id === editingHeroId);
    if (idx >= 0) content.heroSlides[idx] = { ...content.heroSlides[idx], bgImage: heroTempImage, tag, title, subtitle };
  } else {
    content.heroSlides.push({ id: 'h' + Date.now(), bgImage: heroTempImage, tag, title, subtitle });
  }
  saveContent();
  closeModal('heroSlideModal');
  renderContentHero();
}

function deleteHeroSlide(id) {
  if (!confirm('Delete?')) return;
  content.heroSlides = content.heroSlides.filter((s) => s.id !== id);
  saveContent();
  renderContentHero();
}

function renderContentStory() {
  const story = content.story;
  const sections = story.sections.map((sec, i) => `<div class="content-item"><div class="content-item-head"><b>Section ${i + 1}</b><button class="btn btn-sm btn-danger" onclick="removeStorySection(${i})"><i class="fas fa-trash"></i></button></div><div class="form-group"><label>Heading</label><input value="${esc(sec.heading)}" onchange="updateStorySection(${i},'heading',this.value)"></div><div class="form-group"><label>Body</label><textarea rows="4" onchange="updateStorySection(${i},'body',this.value)">${esc(sec.body)}</textarea></div></div>`).join('');
  document.getElementById('storyEditor').innerHTML = `<div class="content-block"><h3>Page Hero</h3><div class="form-grid"><div class="form-group"><label>Hero Title</label><input value="${esc(story.heroTitle)}" onchange="updateStory('heroTitle',this.value)"></div><div class="form-group"><label>Hero Subtitle</label><input value="${esc(story.heroSub)}" onchange="updateStory('heroSub',this.value)"></div></div></div><div class="content-block"><h3>Story Sections <button class="btn btn-sm btn-outline" onclick="addStorySection()"><i class="fas fa-plus"></i> Add Section</button></h3>${sections}</div><div class="content-block"><h3>Campaign Box</h3><div class="form-grid"><div class="form-group full"><label>Title</label><input value="${esc(story.campaign.title)}" onchange="updateStoryCampaign('title',this.value)"></div><div class="form-group full"><label>Description</label><textarea rows="2" onchange="updateStoryCampaign('text',this.value)">${esc(story.campaign.text)}</textarea></div><div class="form-group"><label>Coupon Code</label><input value="${esc(story.campaign.code)}" onchange="updateStoryCampaign('code',this.value)"></div></div></div>`;
}

function updateStory(k, v) { content.story[k] = v; saveContent(); }
function updateStoryCampaign(k, v) { content.story.campaign[k] = v; saveContent(); }
function updateStorySection(i, k, v) { if (content.story.sections[i]) { content.story.sections[i][k] = v; saveContent(); } }
function addStorySection() { content.story.sections.push({ heading: 'New Section', body: 'Content here...' }); saveContent(); renderContentStory(); }
function removeStorySection(i) { content.story.sections.splice(i, 1); saveContent(); renderContentStory(); }

function renderContentTrust() {
  const trust = content.trust;
  const cards = trust.cards.map((c, i) => `<div class="content-item"><div class="content-item-head"><b>Card ${i + 1}</b><button class="btn btn-sm btn-danger" onclick="removeTrustCard(${i})"><i class="fas fa-trash"></i></button></div><div class="form-grid"><div class="form-group"><label>Icon class</label><input value="${esc(c.icon)}" onchange="updateTrustCard(${i},'icon',this.value)"></div><div class="form-group"><label>Title</label><input value="${esc(c.title)}" onchange="updateTrustCard(${i},'title',this.value)"></div><div class="form-group full"><label>Body</label><textarea rows="2" onchange="updateTrustCard(${i},'body',this.value)">${esc(c.body)}</textarea></div></div></div>`).join('');
  const badges = trust.certBadges.map((b, i) => `<div class="content-item" style="margin-bottom:8px;"><div style="display:grid;grid-template-columns:1fr 1fr 40px;gap:8px;align-items:center;"><input style="padding:8px 10px;background:var(--bg);border:1px solid var(--border-strong);border-radius:var(--r-sm);color:var(--text);" value="${esc(b.icon)}" onchange="updateCertBadge(${i},'icon',this.value)"><input style="padding:8px 10px;background:var(--bg);border:1px solid var(--border-strong);border-radius:var(--r-sm);color:var(--text);" value="${esc(b.label)}" onchange="updateCertBadge(${i},'label',this.value)"><button class="btn btn-sm btn-danger" onclick="removeCertBadge(${i})"><i class="fas fa-trash"></i></button></div></div>`).join('');
  document.getElementById('trustEditor').innerHTML = `<div class="content-block"><h3>Page Hero</h3><div class="form-grid"><div class="form-group"><label>Hero Title</label><input value="${esc(trust.heroTitle)}" onchange="updateTrust('heroTitle',this.value)"></div><div class="form-group"><label>Hero Subtitle</label><input value="${esc(trust.heroSub)}" onchange="updateTrust('heroSub',this.value)"></div></div></div><div class="content-block"><h3>Trust Cards <button class="btn btn-sm btn-outline" onclick="addTrustCard()"><i class="fas fa-plus"></i> Add Card</button></h3>${cards}</div><div class="content-block"><h3>Certification Badges <button class="btn btn-sm btn-outline" onclick="addCertBadge()"><i class="fas fa-plus"></i> Add Badge</button></h3>${badges}</div>`;
}

function updateTrust(k, v) { content.trust[k] = v; saveContent(); }
function updateTrustCard(i, k, v) { if (content.trust.cards[i]) { content.trust.cards[i][k] = v; saveContent(); } }
function addTrustCard() { content.trust.cards.push({ icon: 'fas fa-check', title: 'New Card', body: 'Description' }); saveContent(); renderContentTrust(); }
function removeTrustCard(i) { content.trust.cards.splice(i, 1); saveContent(); renderContentTrust(); }
function updateCertBadge(i, k, v) { if (content.trust.certBadges[i]) { content.trust.certBadges[i][k] = v; saveContent(); } }
function addCertBadge() { content.trust.certBadges.push({ icon: 'fas fa-certificate', label: 'New Badge' }); saveContent(); renderContentTrust(); }
function removeCertBadge(i) { content.trust.certBadges.splice(i, 1); saveContent(); renderContentTrust(); }

function systemConfigCard(title, detail, status, action = '') {
  const label = status ? 'Configured' : 'Needs setup';
  const color = status ? 'var(--success, #27834a)' : 'var(--dim)';
  return `<div class="settings-card"><h3>${title}</h3><p>${detail}</p><div class="od-info-row"><span>Status</span><b style="color:${color};">${label}</b></div>${action}</div>`;
}

async function loadSystemConfiguration() {
  const host = document.getElementById('systemConfigCards');
  if (!host) return;
  host.innerHTML = '<div class="settings-card"><b>Checking backend configuration…</b></div>';
  try {
    const data = await apiFetch('/admin/system-config/status');
    const services = data.services || {};
    const testButton = (provider, label) => `<button class="btn btn-outline btn-sm" onclick="testSystemConnection('${provider}')">Test connection</button><div id="system-test-${provider}" class="caption" style="margin-top:8px;"></div>`;
    host.innerHTML = [
      systemConfigCard('Supabase Database', 'Backend database connectivity and service-role configuration.', Boolean(services.database?.connected), testButton('database','Test')),
      systemConfigCard('Cashfree Payments', `Environment: ${esc(services.cashfree?.environment || 'unknown')}. Credentials and webhook status are checked without revealing values.`, Boolean(services.cashfree?.configured), testButton('cashfree','Test')),
      systemConfigCard('Shadowfax Shipping', `Auth mode: ${esc(services.shadowfax?.authMode || 'not set')}; environment: ${esc(services.shadowfax?.environment || 'unknown')}. Pickup/return setup is also checked.`, Boolean(services.shadowfax?.configured), testButton('shadowfax','Test')),
      systemConfigCard('Email (Resend)', 'Backend email API key and sender configuration.', Boolean(services.email?.configured && services.email?.senderConfigured), ''),
      systemConfigCard('Google Sign-In', 'Public OAuth Client ID belongs in frontend js/config.js. No Client Secret is required for the current GIS button flow.', Boolean(preferences.googleClientId), '')
    ].join('');
    const access = document.getElementById('systemConfigAccess');
    if (access) access.innerHTML = `<span>Access</span><b>${esc(data.access?.role || 'owner')} · team accounts ${data.access?.teamAccountsEnabled ? 'enabled' : 'not enabled'}</b>`;
  } catch (error) {
    host.innerHTML = `<div class="settings-card"><b>Could not load configuration</b><p>${esc(error.message)}</p><p>Confirm the backend is deployed with this staging build and you are signed in as the owner.</p></div>`;
  }
}

async function testSystemConnection(provider) {
  const target = document.getElementById(`system-test-${provider}`);
  if (target) target.textContent = 'Testing…';
  try {
    const result = await apiFetch(`/admin/system-config/test/${encodeURIComponent(provider)}`, { method: 'POST', body: '{}' });
    if (target) target.textContent = `Success: ${result.message || 'Connection verified.'}`;
    showToast(`${provider} connection test passed`);
  } catch (error) {
    if (target) target.textContent = `Not verified: ${error.message}`;
    showToast(`${provider} connection test failed`, 'warn');
  }
}


// Owner-only integration control center. It stores feature enable flags in Supabase;
// credentials are intentionally managed as Render environment variables, never browser storage.
const INTEGRATION_CATALOG = [
  { key:'cashfree', title:'Cashfree Payments', desc:'UPI, cards, netbanking, payment verification and refunds.', icon:'fa-credit-card', setup:'CASHFREE_CLIENT_ID / CASHFREE_CLIENT_SECRET / CASHFREE_WEBHOOK_SECRET' },
  { key:'shadowfax', title:'Shadowfax Shipping', desc:'Courier allocation, AWB, tracking and shipping webhooks.', icon:'fa-truck', setup:'SHADOWFAX_* credentials and pickup/return profile' },
  { key:'email', title:'Transactional Email', desc:'Order and account emails through Resend.', icon:'fa-envelope', setup:'RESEND_API_KEY / RESEND_FROM_EMAIL' },
  { key:'whatsapp', title:'WhatsApp Business', desc:'WhatsApp Cloud API credentials and approved message templates.', icon:'fa-whatsapp', setup:'WHATSAPP_PHONE_NUMBER_ID / WHATSAPP_ACCESS_TOKEN' },
  { key:'analytics', title:'Analytics & Pixels', desc:'Google Analytics 4 and Meta Pixel measurement configuration.', icon:'fa-chart-line', setup:'GA4_MEASUREMENT_ID and/or META_PIXEL_ID' },
  { key:'aiSupport', title:'AI Customer Support', desc:'Secure AI provider configuration; customer-facing automation is not yet activated.', icon:'fa-robot', setup:'OPENAI_API_KEY' },
  { key:'gst', title:'GST Invoicing', desc:'GST identity and invoice numbering configuration; tax rules require verification.', icon:'fa-file-invoice', setup:'GSTIN / GST_INVOICE_PREFIX' },
  { key:'marketing', title:'Marketing & Referrals', desc:'Existing campaign, coupon and referral features.', icon:'fa-bullhorn', setup:'Native DHENORA feature' },
  { key:'inventory', title:'Inventory Management', desc:'Existing product stock and inventory administration.', icon:'fa-boxes-stacked', setup:'Native DHENORA feature' },
  { key:'loyalty', title:'Loyalty & Wallet', desc:'Existing DHENORA Plus, referral rewards and customer wallet.', icon:'fa-award', setup:'Native DHENORA feature' }
];
let integrationHubState = null;
async function loadIntegrationHub() {
  const host = document.getElementById('integrationHubCards');
  if (!host) return;
  host.innerHTML = '<div class="settings-card"><b>Loading integration services…</b></div>';
  try {
    integrationHubState = await apiFetch('/admin/integrations/manage');
    renderIntegrationHub();
  } catch (error) {
    host.innerHTML = `<div class="settings-card"><b>Could not load integrations</b><p>${esc(error.message)}</p><p>Sign in as the owner and confirm the latest Render backend is deployed.</p></div>`;
  }
}
function renderIntegrationHub() {
  const host = document.getElementById('integrationHubCards');
  if (!host || !integrationHubState) return;
  const { enabled = {}, available = {}, providers = {} } = integrationHubState;
  host.innerHTML = INTEGRATION_CATALOG.map(item => {
    const ready = Boolean(available[item.key]);
    const active = Boolean(enabled[item.key]);
    const status = ready ? (active ? 'Enabled' : 'Ready · disabled') : 'Needs configuration';
    const color = ready && active ? 'var(--success, #27834a)' : 'var(--dim)';
    const provider = providers[item.key] || {};
    const detail = item.key === 'cashfree' ? `Environment: ${esc(provider.environment || 'not set')} · webhook ${provider.webhook ? 'configured' : 'missing'}`
      : item.key === 'shadowfax' ? `Environment: ${esc(provider.environment || 'not set')}`
      : item.key === 'analytics' ? `GA4: ${provider.ga4 ? 'configured' : 'not set'} · Meta: ${provider.meta ? 'configured' : 'not set'}`
      : item.key === 'gst' ? `GSTIN: ${provider.gstinConfigured ? 'configured' : 'not set'} · Prefix: ${esc(provider.invoicePrefix || 'DHN')}`
      : item.key === 'marketing' || item.key === 'inventory' || item.key === 'loyalty' ? 'Built into the current DHENORA application'
      : '';
    const disabled = !ready ? 'disabled' : '';
    return `<div class="settings-card"><div class="int-header"><div class="int-logo"><i class="fas ${item.icon}"></i></div><div style="flex:1;min-width:0"><div class="int-title">${item.title}</div><div class="int-desc">${item.desc}</div></div></div><div class="od-info-row"><span>Status</span><b style="color:${color}">${status}</b></div>${detail ? `<p class="cell-muted">${detail}</p>` : ''}<p class="cell-muted">Setup: <code>${item.setup}</code></p><label style="display:flex;align-items:center;gap:10px;margin-top:12px;cursor:pointer"><input type="checkbox" ${active && ready ? 'checked' : ''} ${disabled} onchange="setIntegrationEnabled('${item.key}',this.checked)"> <span>${active ? 'Enabled in control center' : 'Disabled in control center'}</span></label>${!ready ? '<p class="caption">Configure the required environment variables in Render before enabling.</p>' : ''}</div>`;
  }).join('');
}
async function setIntegrationEnabled(key, enabled) {
  if (!integrationHubState || !INTEGRATION_CATALOG.some(item => item.key === key)) return;
  const next = { ...integrationHubState.enabled, [key]: Boolean(enabled) };
  try {
    const result = await apiFetch('/admin/integrations/manage', { method:'PUT', body:JSON.stringify({ enabled:next }) });
    integrationHubState.enabled = result.enabled;
    renderIntegrationHub();
    showToast(`${key} ${enabled ? 'enabled' : 'disabled'}`);
  } catch (error) {
    renderIntegrationHub();
    showToast(error.message || 'Could not update integration', 'warn');
  }
}
