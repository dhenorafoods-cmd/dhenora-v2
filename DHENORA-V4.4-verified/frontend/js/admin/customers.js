function getCustomers() {
  const map = {};
  (store.orders || []).forEach((o) => {
    const phone = o.address?.phone;
    if (!phone || o.status === 'Draft') return;
    if (!map[phone]) {
      map[phone] = { phone, name: o.address.name || '—', orders: 0, totalSpent: 0, lastOrder: o.date, firstOrder: o.date, cities: new Set(), referredBy: o.referredBy || '' };
    }
    const c = map[phone];
    c.orders++;
    if (o.status !== 'Cancelled') c.totalSpent += (o.total || 0);
    if (new Date(o.date) > new Date(c.lastOrder)) c.lastOrder = o.date;
    if (new Date(o.date) < new Date(c.firstOrder)) c.firstOrder = o.date;
    if (o.address.city) c.cities.add(o.address.city);
  });
  return Object.values(map).map((c) => ({ ...c, cities: Array.from(c.cities).join(', ') }));
}

function renderCustomers() {
  const q = (document.getElementById('customerSearch')?.value || '').toLowerCase();
  const customers = getCustomers().filter((c) => !q || c.name.toLowerCase().includes(q) || c.phone.includes(q));
  const tbody = document.getElementById('customersTable');
  if (!customers.length) {
    tbody.innerHTML = '<tr><td colspan="7"><div class="empty-state"><i class="fas fa-users"></i><h3>No customers yet</h3></div></td></tr>';
    return;
  }
  tbody.innerHTML = customers.map((c) => {
    const wallet = store.user?.phone === c.phone ? (store.wallet || 0) : 0;
    return `<tr onclick="openCustomerModal('${esc(c.phone)}')"><td><div style="display:flex;align-items:center;gap:10px;"><div class="sb-user-avatar" style="width:32px;height:32px;font-size:.75rem;">${esc((c.name || 'D')[0].toUpperCase())}</div><div><div style="font-weight:500;">${esc(c.name)}</div><div class="cell-muted">${esc(c.cities || '—')}</div></div></div></td><td class="cell-muted">${esc(c.phone)}</td><td>${c.orders}</td><td class="cell-price">${fmtINR(c.totalSpent)}</td><td class="cell-price">${fmtINR(wallet)}</td><td class="cell-muted">${fmtDate(c.lastOrder)}</td><td><button class="icon-action" onclick="event.stopPropagation();openCustomerModal('${esc(c.phone)}')"><i class="fas fa-eye"></i></button></td></tr>`;
  }).join('');
}

function openCustomerModal(phone) {
  const c = getCustomers().find((x) => x.phone === phone);
  if (!c) return;
  const orders = (store.orders || []).filter((o) => o.address?.phone === phone && o.status !== 'Draft');
  const wallet = store.user?.phone === phone ? (store.wallet || 0) : 0;
  const orderList = orders.map((o) => `<div class="od-item"><div><div class="od-name">#${esc(o.id)}</div><div class="od-meta">${fmtDate(o.date)} · ${esc(o.status)}</div></div><div class="od-price">${fmtINR(o.total)}</div></div>`).join('');
  document.getElementById('customerModalBody').innerHTML = `<div style="text-align:center;margin-bottom:20px;"><div class="sb-user-avatar" style="width:60px;height:60px;font-size:1.4rem;margin:0 auto 10px;">${esc((c.name || 'D')[0].toUpperCase())}</div><div class="modal-title" style="font-size:1.2rem;">${esc(c.name)}</div><div class="modal-sub" style="margin-bottom:0;">${esc(c.phone)}</div></div><div class="kpi-grid" style="grid-template-columns:repeat(3,1fr);margin-bottom:16px;">${kpiCard('Orders', c.orders, 'fa-shopping-bag', '#3498DB', 'rgba(52,152,219,0.15)', '')}${kpiCard('Spent', fmtINR(c.totalSpent), 'fa-indian-rupee-sign', '#C5A059', 'rgba(197,160,89,0.15)', '')}${kpiCard('Wallet', fmtINR(wallet), 'fa-wallet', '#2ECC71', 'rgba(46,204,113,0.15)', '')}</div><div class="od-section"><h4><i class="fas fa-receipt"></i> Order History</h4>${orderList || '<div style="color:var(--dim);font-size:.8rem;">No orders</div>'}</div><div class="modal-actions"><button class="btn btn-outline" onclick="closeModal('customerModal')">Close</button></div>`;
  openModal('customerModal');
}

function exportCustomers() {
  const rows = [['Name', 'Phone', 'Orders', 'Total Spent', 'Last Order', 'City']];
  getCustomers().forEach((c) => rows.push([c.name, c.phone, c.orders, c.totalSpent, fmtDate(c.lastOrder), c.cities]));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' }));
  a.download = 'dhenora-customers.csv';
  a.click();
}

function renderSegments() {
  const customers = getCustomers();
  const buildList = (arr, meta) => (arr.length ? arr.map((c) => `<div class="mini-item"><div class="mini-item-body"><b>${esc(c.name)}</b><span>${esc(c.phone)}</span></div><div class="mini-item-meta">${esc(meta(c))}</div></div>`).join('') : '<div class="mini-empty">No customers</div>');
  document.getElementById('segHighValue').innerHTML = buildList(customers.filter((c) => c.totalSpent >= 5000).slice(0, 10), (c) => fmtINR(c.totalSpent));
  document.getElementById('segReturning').innerHTML = buildList(customers.filter((c) => c.orders >= 2).slice(0, 10), (c) => c.orders + ' orders');
  document.getElementById('segNew').innerHTML = buildList(customers.filter((c) => c.orders === 1).slice(0, 10), (c) => fmtDate(c.firstOrder));
}

function renderCampaigns() {
  const list = admin.campaigns || [
    { name: 'Diwali Sale Announcement', type: 'WhatsApp', status: 'Sent', sent: 450, rev: '₹45,200' },
    { name: 'Weekend Ghee Restock', type: 'Email', status: 'Draft', sent: 0, rev: '₹0' }
  ];
  document.getElementById('campaignsTable').innerHTML = list.map((c, idx) => `<tr><td>${esc(c.name)}</td><td>${esc(c.type)}</td><td><span class="badge-pill ${c.status === 'Sent' ? 'badge-paid' : 'badge-draft'}">${esc(c.status)}</span></td><td>${c.sent}</td><td class="cell-price">${esc(c.rev || '₹0')}</td><td><button class="icon-action danger" onclick="deleteCampaign(${idx})"><i class="fas fa-trash"></i></button></td></tr>`).join('');
}

function openCampaignModal() {
  document.getElementById('cmpName').value = '';
  document.getElementById('cmpSent').value = '0';
  openModal('campaignModal');
}

function saveCampaign() {
  const name = document.getElementById('cmpName').value.trim();
  if (!name) return showToast('Campaign name required', 'error');
  admin.campaigns = admin.campaigns || [
    { name: 'Diwali Sale Announcement', type: 'WhatsApp', status: 'Sent', sent: 450, rev: '₹45,200' }
  ];
  admin.campaigns.unshift({
    name,
    type: document.getElementById('cmpType').value,
    status: document.getElementById('cmpStatus').value,
    sent: parseInt(document.getElementById('cmpSent').value, 10) || 0,
    rev: '₹0'
  });
  saveAdmin();
  closeModal('campaignModal');
  renderCampaigns();
  showToast('Campaign saved');
}

function deleteCampaign(idx) {
  if (!confirm('Delete campaign?')) return;
  admin.campaigns = (admin.campaigns || []).filter((_, i) => i !== idx);
  saveAdmin();
  renderCampaigns();
}

function renderReferrals() {
  const refOrders = (store.orders || []).filter((o) => o.referredBy && o.status !== 'Draft');
  const activeOrders = refOrders.filter((o) => o.status !== 'Cancelled');
  const deliveredOrders = activeOrders.filter((o) => o.referralCredited || o.status === 'Delivered');
  const totalRewards = deliveredOrders.reduce((s, o) => s + (o.referrerRewardAmount || Math.round((o.total || 0) * 0.05)), 0);
  const withdrawals = store.withdrawRequests || [];
  const pendingPayoutAmt = withdrawals.filter((w) => w.status !== 'Transferred' && w.status !== 'Rejected').reduce((s, w) => s + (w.amount || 0), 0);

  document.getElementById('refTotal').textContent = refOrders.length;
  document.getElementById('refSuccess').textContent = deliveredOrders.length;
  document.getElementById('refPaid').textContent = fmtINR(totalRewards);
  document.getElementById('refPendingPayout').textContent = fmtINR(pendingPayoutAmt);

  const network = {};
  activeOrders.forEach((o) => {
    const code = o.referredBy;
    if (!network[code]) network[code] = { code, buyers: new Set(), orders: 0, credited: 0, pending: 0 };
    const n = network[code];
    n.orders++;
    n.buyers.add((o.address?.name || 'Customer') + (o.address?.phone ? ' (' + o.address.phone + ')' : ''));
    const rew = o.referrerRewardAmount || Math.round((o.total || 0) * 0.05);
    if (o.referralCredited || o.status === 'Delivered') n.credited += rew;
    else n.pending += rew;
  });

  const netRows = Object.values(network);
  document.getElementById('referrerNetworkTable').innerHTML = netRows.length
    ? netRows.map((n) => `<tr><td><span class="cell-mono">${esc(n.code)}</span></td><td>${Array.from(n.buyers).map((b) => esc(b)).join(', ')}</td><td>${n.orders}</td><td class="cell-price" style="color:var(--success);">${fmtINR(n.credited)}</td><td class="cell-price" style="color:var(--warning);">${fmtINR(n.pending)}</td></tr>`).join('')
    : '<tr><td colspan="5"><div class="empty-state" style="padding:24px;"><i class="fas fa-sitemap"></i><h3>No referral network activity yet</h3></div></td></tr>';

  document.getElementById('referralsTable').innerHTML = refOrders.length
    ? refOrders.map((o) => {
        const rew = o.referrerRewardAmount || Math.round((o.total || 0) * 0.05);
        const isCredited = o.status !== 'Cancelled' && (o.referralCredited || o.status === 'Delivered');
        const badge = o.status === 'Cancelled' ? '<span class="badge-pill badge-cancelled">Cancelled</span>' : isCredited ? '<span class="badge-pill badge-paid">Credited</span>' : '<span class="badge-pill badge-pending">Pending Delivery</span>';
        return `<tr onclick="openOrderModal('${esc(o.id)}')"><td>${fmtDate(o.date)}</td><td><span class="cell-mono">#${esc(o.id)}</span></td><td><span class="cell-mono">${esc(o.referredBy)}</span></td><td>${esc(o.address?.name || '—')}</td><td class="cell-price">${fmtINR(o.total)}</td><td class="cell-price" style="color:var(--success);">${fmtINR(rew)}</td><td>${badge}</td></tr>`;
      }).join('')
    : '<tr><td colspan="7"><div class="empty-state" style="padding:24px;"><i class="fas fa-gift"></i><h3>No referral orders yet</h3></div></td></tr>';

  document.getElementById('withdrawRequestsTable').innerHTML = withdrawals.length
    ? withdrawals.map((w, idx) => {
        const details = w.method === 'BANK' ? `${esc(w.accountHolder || '')} · A/C ${esc(w.accountNumber || '')} · IFSC ${esc(w.ifsc || '')}` : `UPI: ${esc(w.upiId || '')}`;
        return `<tr><td class="cell-muted">${fmtDateTime(w.date)}</td><td><div><b>${esc(w.customerName || 'Customer')}</b></div><div class="cell-muted">${esc(w.phone || '')}</div></td><td><span class="badge-pill badge-confirmed">${esc(w.method || 'UPI')}</span></td><td class="cell-muted">${details}${w.utr ? '<br>Ref: ' + esc(w.utr) : ''}</td><td class="cell-price">${fmtINR(w.amount)}</td><td><span class="badge-pill ${w.status === 'Transferred' ? 'badge-paid' : (w.status === 'Rejected' ? 'badge-cancelled' : 'badge-pending')}">${esc(w.status || 'Pending')}</span></td><td>${(w.status === 'Transferred' || w.status === 'Rejected') ? '<span class="cell-muted">Done</span>' : `<button class="btn btn-sm btn-success" onclick="markWithdrawalTransferred(${idx})"><i class="fas fa-check"></i> Mark Transferred</button> <button class="btn btn-sm btn-outline" onclick="markWithdrawalRejected(${idx})">Reject</button>`}</td></tr>`;
      }).join('')
    : '<tr><td colspan="7"><div class="empty-state" style="padding:24px;"><i class="fas fa-money-bill-transfer"></i><h3>No withdrawal requests yet</h3><p>Minimum ₹200 withdrawals via UPI or Bank Account appear here.</p></div></td></tr>';
}

function togglePayoutFields() {
  const m = document.getElementById('poMethod').value;
  document.getElementById('poUpiGroup').style.display = m === 'UPI' ? 'flex' : 'none';
  document.getElementById('poBankGroup').style.display = m === 'BANK' ? 'flex' : 'none';
}

function openPayoutModal() {
  document.getElementById('poCustomer').value = '';
  document.getElementById('poAmount').value = '';
  document.getElementById('poUpi').value = '';
  document.getElementById('poHolder').value = '';
  document.getElementById('poAccNo').value = '';
  document.getElementById('poIfsc').value = '';
  document.getElementById('poRef').value = '';
  togglePayoutFields();
  openModal('payoutModal');
}

async function submitPayoutTransfer() {
  const customerName = document.getElementById('poCustomer').value.trim();
  const amount = parseFloat(document.getElementById('poAmount').value);
  const method = document.getElementById('poMethod').value;
  const utr = document.getElementById('poRef').value.trim();
  if (!customerName || !amount || amount < 200) return showToast('Enter customer and amount (min ₹200)', 'error');
  const req = { id: 'WD-' + Date.now().toString().slice(-6), date: new Date().toISOString(), customerName, amount, method, status: 'Transferred', utr };
  if (method === 'UPI') {
    req.upiId = document.getElementById('poUpi').value.trim();
    if (!req.upiId || !req.upiId.includes('@')) return showToast('Enter valid UPI ID', 'error');
  } else {
    req.accountHolder = document.getElementById('poHolder').value.trim();
    req.accountNumber = document.getElementById('poAccNo').value.trim();
    req.ifsc = document.getElementById('poIfsc').value.trim().toUpperCase();
    if (!req.accountHolder || !req.accountNumber || !req.ifsc) return showToast('Complete all bank details', 'error');
  }
  store.withdrawRequests = store.withdrawRequests || [];
  store.withdrawRequests.unshift(req);
  if ((store.wallet || 0) >= amount) {
    store.wallet -= amount;
    store.walletWithdrawn = (store.walletWithdrawn || 0) + amount;
  }
  admin.walletLog = admin.walletLog || [];
  admin.walletLog.push({ date: req.date, type: 'debit', amount, reason: `Payout via ${method} to ${customerName}${utr ? ' (' + utr + ')' : ''}` });
  saveStore();
  saveAdmin();
  try { await apiFetch('/admin/payouts', { method: 'POST', body: JSON.stringify(req) }); } catch {}
  closeModal('payoutModal');
  renderReferrals();
  showToast('Payout recorded');
}

async function completeWithdrawal(idx, status) {
  const list = store.withdrawRequests || [];
  const w = list[idx];
  if (!w) return;
  let utr = '';
  if (status === 'Transferred') {
    utr = prompt('Enter UPI / Bank UTR reference (optional):', '');
    if (utr === null) return;
  } else if (!confirm('Reject this withdrawal? The amount stays in the customer wallet.')) {
    return;
  }
  try {
    // the server is the source of truth: only update the screen after it accepted the change
    await apiFetch(`/admin/withdrawals/${encodeURIComponent(w.id)}`, { method: 'PATCH', body: JSON.stringify({ status, utr: utr || '' }) });
    showToast(status === 'Transferred' ? 'Marked as Transferred' : 'Withdrawal rejected');
    if (typeof syncFromBackend === 'function') await syncFromBackend();
    renderReferrals();
  } catch (err) {
    showToast(err.message || 'Could not update the withdrawal', 'error');
  }
}
function markWithdrawalTransferred(idx) { return completeWithdrawal(idx, 'Transferred'); }
function markWithdrawalRejected(idx) { return completeWithdrawal(idx, 'Rejected'); }
