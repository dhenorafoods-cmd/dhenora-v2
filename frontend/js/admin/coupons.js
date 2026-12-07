function renderDiscounts() {
  const keys = Object.keys(coupons);
  const tbody = document.getElementById('discountsTable');
  if (!keys.length) {
    tbody.innerHTML = '<tr><td colspan="6"><div class="empty-state"><i class="fas fa-tag"></i><h3>No coupons</h3></div></td></tr>';
    return;
  }
  tbody.innerHTML = keys.map((code) => {
    const c = coupons[code];
    return `<tr><td class="cell-mono" style="font-weight:700;color:var(--gold);">${esc(code)}</td><td>${c.type === 'flat' ? 'Flat Amount' : 'Percentage'}</td><td class="cell-price">${c.type === 'flat' ? fmtINR(c.value) : esc(c.value) + '%'}</td><td>${fmtINR(c.min)}</td><td><span class="badge-pill badge-instock">Active</span></td><td><button class="icon-action danger" onclick="deleteCoupon('${esc(code)}')"><i class="fas fa-trash"></i></button></td></tr>`;
  }).join('');
}

function openDiscountModal() {
  document.getElementById('dcCode').value = '';
  document.getElementById('dcValue').value = '';
  document.getElementById('dcMin').value = '0';
  document.getElementById('dcLabel').value = '';
  openModal('discountModal');
}

async function saveDiscount() {
  const code = document.getElementById('dcCode').value.trim().toUpperCase();
  const type = document.getElementById('dcType').value;
  const value = parseFloat(document.getElementById('dcValue').value);
  const min = parseFloat(document.getElementById('dcMin').value) || 0;
  const label = document.getElementById('dcLabel').value.trim() || `Save ${value}${type === 'pct' ? '%' : ' ₹'}`;
  if (!code || !value || value <= 0) return showToast('Invalid values', 'error');

  coupons[code] = { type, value, min, label };
  saveCoupons();
  closeModal('discountModal');
  renderDiscounts();
  showToast('Coupon created');
}

async function deleteCoupon(code) {
  if (!confirm('Delete coupon ' + code + '?')) return;
  delete coupons[code];
  saveCoupons();
  renderDiscounts();
  showToast('Coupon deleted', 'warn');
}

function renderGiftCards() {
  const tbody = document.getElementById('giftCardsTable');
  if (!giftcards.length) {
    tbody.innerHTML = '<tr><td colspan="6"><div class="empty-state"><i class="fas fa-gift"></i><h3>No gift cards</h3></div></td></tr>';
    return;
  }
  tbody.innerHTML = giftcards.map((g) => `<tr><td class="cell-mono" style="font-weight:700;">${esc(g.code)}</td><td class="cell-price">${fmtINR(g.amount)}</td><td class="cell-price" style="color:var(--success);">${fmtINR(g.balance)}</td><td><span class="badge-pill ${g.balance > 0 ? 'badge-instock' : 'badge-outstock'}">${g.balance > 0 ? 'Active' : 'Used'}</span></td><td class="cell-muted">${fmtDate(g.created)}</td><td><button class="icon-action danger" onclick="deleteGiftCard('${esc(g.code)}')"><i class="fas fa-trash"></i></button></td></tr>`).join('');
}

function openGiftCardModal() {
  document.getElementById('gcAmount').value = '';
  document.getElementById('gcEmail').value = '';
  openModal('giftCardModal');
}

function saveGiftCard() {
  const amount = parseFloat(document.getElementById('gcAmount').value);
  if (!amount || amount < 100) return showToast('Minimum ₹100', 'error');
  const code = 'DHN-GC-' + Math.random().toString(36).substring(2, 8).toUpperCase();
  giftcards.unshift({ code, amount, balance: amount, created: new Date().toISOString() });
  saveGiftCards();
  closeModal('giftCardModal');
  renderGiftCards();
  showToast('Gift card: ' + code);
}

function deleteGiftCard(code) {
  if (!confirm('Delete?')) return;
  giftcards = giftcards.filter((g) => g.code !== code);
  saveGiftCards();
  renderGiftCards();
}