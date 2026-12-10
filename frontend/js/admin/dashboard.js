let revChartInstance = null;
let statusChartInstance = null;
let moneyChartInstance = null;
let payChartInstance = null;
let liveInterval = null;

function kpiCard(label, value, icon, color, glow, delta) {
  return `<div class="kpi" style="--kpi-color:${color};--kpi-glow:${glow};"><div class="kpi-icon"><i class="fas ${icon}"></i></div><div class="kpi-label">${esc(label)}</div><div class="kpi-value">${esc(value)}</div><div class="kpi-delta">${esc(delta)}</div></div>`;
}

function renderDashboard() {
  const orders = store.orders || [];
  const paidOrders = orders.filter((o) => o.status !== 'Cancelled' && o.status !== 'Draft');
  const revenue = paidOrders.reduce((s, o) => s + (o.total || 0), 0);
  const today = new Date().toDateString();
  const todayOrders = paidOrders.filter((o) => new Date(o.date).toDateString() === today);
  const todayRevenue = todayOrders.reduce((s, o) => s + (o.total || 0), 0);
  const totalCustomers = new Set(orders.map((o) => o.address && o.address.phone).filter(Boolean)).size;
  const aov = paidOrders.length ? Math.round(revenue / paidOrders.length) : 0;

  document.getElementById('kpiGrid').innerHTML = `
    ${kpiCard('Revenue', fmtINR(revenue), 'fa-indian-rupee-sign', '#C5A059', 'rgba(197,160,89,0.15)', `${paidOrders.length} paid orders`)}
    ${kpiCard('Orders', paidOrders.length, 'fa-shopping-bag', '#3498DB', 'rgba(52,152,219,0.15)', `Today: ${todayOrders.length}`)}
    ${kpiCard('Customers', totalCustomers, 'fa-users', '#9B59B6', 'rgba(155,89,182,0.15)', 'Unique phones')}
    ${kpiCard('Avg Order', fmtINR(aov), 'fa-chart-line', '#2ECC71', 'rgba(46,204,113,0.15)', `Today: ${fmtINR(todayRevenue)}`)}
  `;

  const days = [];
  const revData = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    days.push(d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }));
    revData.push(paidOrders.filter((o) => new Date(o.date).toDateString() === d.toDateString()).reduce((s, o) => s + (o.total || 0), 0));
  }
  if (revChartInstance) revChartInstance.destroy();
  revChartInstance = new Chart(document.getElementById('revChart'), {
    type: 'line',
    data: { labels: days, datasets: [{ label: 'Revenue', data: revData, borderColor: '#C5A059', backgroundColor: 'rgba(197,160,89,0.15)', fill: true, tension: 0.35, borderWidth: 2, pointRadius: 3, pointBackgroundColor: '#C5A059', pointHoverRadius: 6 }] },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#8A8F8C', font: { size: 10 } } }, x: { grid: { display: false }, ticks: { color: '#8A8F8C', font: { size: 10 } } } } }
  });

  const statusCounts = { Confirmed: 0, Packed: 0, Dispatched: 0, Delivered: 0, Cancelled: 0 };
  orders.forEach((o) => { if (statusCounts[o.status] !== undefined) statusCounts[o.status]++; });
  if (statusChartInstance) statusChartInstance.destroy();
  statusChartInstance = new Chart(document.getElementById('statusChart'), {
    type: 'doughnut',
    data: { labels: Object.keys(statusCounts), datasets: [{ data: Object.values(statusCounts), backgroundColor: ['#3498DB', '#9B59B6', '#F39C12', '#2ECC71', '#E74C3C'], borderColor: '#131C18', borderWidth: 3 }] },
    options: { responsive: true, maintainAspectRatio: false, cutout: '65%', plugins: { legend: { position: 'bottom', labels: { color: '#8A8F8C', font: { size: 10 }, padding: 10, usePointStyle: true, pointStyle: 'circle' } } } }
  });

  const recent = orders.filter((o) => o.status !== 'Draft').slice(0, 5);
  document.getElementById('recentOrdersList').innerHTML = recent.length
    ? recent.map((o) => `<div class="mini-item" onclick="openOrderModal('${esc(o.id)}')" style="cursor:pointer;"><div style="width:34px;height:34px;border-radius:6px;background:var(--surface-2);display:flex;align-items:center;justify-content:center;color:var(--gold);flex-shrink:0;"><i class="fas fa-receipt"></i></div><div class="mini-item-body"><b>#${esc(o.id)}</b><span>${esc((o.address && o.address.name) || '—')} · ${new Date(o.date).toLocaleDateString('en-IN')}</span></div><div class="mini-item-meta">${fmtINR(o.total)}</div></div>`).join('')
    : '<div class="mini-empty">No orders yet</div>';

  const prodSales = {};
  paidOrders.forEach((o) => (o.items || []).forEach((it) => {
    prodSales[it.id] = prodSales[it.id] || { name: it.name, size: it.size, qty: 0, rev: 0 };
    prodSales[it.id].qty += it.qty;
    prodSales[it.id].rev += it.price * it.qty;
  }));
  const top = Object.entries(prodSales).sort((a, b) => b[1].rev - a[1].rev).slice(0, 5);
  document.getElementById('topProductsList').innerHTML = top.length
    ? top.map(([id, p]) => {
        const prod = products.find((x) => x.id === id);
        const img = (prod && prod.img) || '';
        return `<div class="mini-item">${img ? `<img src="${esc(img)}" alt="">` : '<div style="width:34px;height:34px;border-radius:6px;background:var(--surface-2);display:flex;align-items:center;justify-content:center;color:var(--dim);"><i class="fas fa-box"></i></div>'}<div class="mini-item-body"><b>${esc(p.name)}</b><span>${esc(p.size)} · ${p.qty} sold</span></div><div class="mini-item-meta">${fmtINR(p.rev)}</div></div>`;
      }).join('')
    : '<div class="mini-empty">No sales yet</div>';

  const low = products.filter((p) => p.stock <= 10 && p.stock > 0).sort((a, b) => a.stock - b.stock).slice(0, 5);
  document.getElementById('lowStockList').innerHTML = low.length
    ? low.map((p) => `<div class="mini-item">${p.img ? `<img src="${esc(p.img)}" alt="">` : ''}<div class="mini-item-body"><b>${esc(p.name)}</b><span>${esc(p.size)}</span></div><div class="mini-item-meta" style="color:${p.stock <= 5 ? 'var(--danger)' : 'var(--warning)'};">${p.stock} left</div></div>`).join('')
    : '<div class="mini-empty">All products well stocked</div>';
}

function renderMoney() {
  const orders = store.orders || [];
  const paid = orders.filter((o) => o.status !== 'Cancelled' && o.status !== 'Draft');
  const gross = paid.reduce((s, o) => s + (o.total || 0), 0);
  const discounts = paid.reduce((s, o) => s + (o.discount || 0), 0);
  const shipping = paid.reduce((s, o) => s + (o.shipping || 0), 0);
  const walletUsed = paid.reduce((s, o) => s + (o.walletUsed || 0), 0);
  const walletBalance = store.wallet || 0;

  document.getElementById('moneyKpiGrid').innerHTML = `
    ${kpiCard('Gross Revenue', fmtINR(gross), 'fa-indian-rupee-sign', '#C5A059', 'rgba(197,160,89,0.15)', `${paid.length} orders`)}
    ${kpiCard('Discounts Given', fmtINR(discounts), 'fa-tag', '#F39C12', 'rgba(243,156,18,0.15)', 'Coupons & promos')}
    ${kpiCard('Shipping Collected', fmtINR(shipping), 'fa-truck', '#3498DB', 'rgba(52,152,219,0.15)', 'Delivery fees')}
    ${kpiCard('Wallet Used', fmtINR(walletUsed), 'fa-wallet', '#9B59B6', 'rgba(155,89,182,0.15)', `Balance: ${fmtINR(walletBalance)}`)}`;

  const days = [];
  const data = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    days.push(d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }));
    data.push(paid.filter((o) => new Date(o.date).toDateString() === d.toDateString()).reduce((s, o) => s + (o.total || 0), 0));
  }
  if (moneyChartInstance) moneyChartInstance.destroy();
  moneyChartInstance = new Chart(document.getElementById('moneyChart'), {
    type: 'bar',
    data: { labels: days, datasets: [{ label: 'Revenue', data, backgroundColor: 'rgba(197,160,89,0.7)', borderColor: '#C5A059', borderWidth: 1, borderRadius: 4 }] },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true, grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#8A8F8C', font: { size: 10 } } }, x: { grid: { display: false }, ticks: { color: '#8A8F8C', font: { size: 10 } } } } }
  });

  const payCounts = { COD: 0, UPI: 0, CARD: 0 };
  paid.forEach((o) => { if (payCounts[o.payment] !== undefined) payCounts[o.payment]++; });
  if (payChartInstance) payChartInstance.destroy();
  payChartInstance = new Chart(document.getElementById('payChart'), {
    type: 'pie',
    data: { labels: Object.keys(payCounts), datasets: [{ data: Object.values(payCounts), backgroundColor: ['#3498DB', '#9B59B6', '#F39C12'], borderColor: '#131C18', borderWidth: 3 }] },
    options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom', labels: { color: '#8A8F8C', font: { size: 10 }, padding: 10, usePointStyle: true, pointStyle: 'circle' } } } }
  });

  loadAdminWalletTransactions();
}

async function loadAdminWalletTransactions() {
  const wl = document.getElementById('walletLogTable');
  if (!wl) return;
  wl.innerHTML = '<tr><td colspan="6" class="cell-muted" style="text-align:center;padding:20px;">Loading wallet ledger…</td></tr>';
  try {
    const res = await apiFetch('/admin/wallet/transactions?limit=200');
    const log = Array.isArray(res.transactions) ? res.transactions : [];
    window.__walletTxCache = log;
    if (!log.length) {
      wl.innerHTML = '<tr><td colspan="6"><div class="empty-state" style="padding:30px;"><i class="fas fa-wallet"></i><h3>No wallet activity</h3><p>Referral credits, order redemptions and adjustments will appear here.</p></div></td></tr>';
      return;
    }
    wl.innerHTML = log.map((l) => {
      const credit = l.type === 'credit';
      const who = esc(l.customerName || 'Customer') + (l.phone ? ` <span class="cell-muted">(${esc(l.phone)})</span>` : '');
      const reason = esc(l.reason || '') + (l.orderId ? ` <span class="cell-muted">#${esc(l.orderId)}</span>` : '');
      return `<tr>
        <td class="cell-muted">${fmtDateTime(l.date || l.createdAt)}</td>
        <td>${who}</td>
        <td><span class="badge-pill ${credit ? 'badge-paid' : 'badge-pending'}">${esc(l.type)}</span></td>
        <td>${reason}</td>
        <td class="cell-price" style="color:${credit ? 'var(--success)' : 'var(--danger)'};">${credit ? '+' : '−'} ${fmtINR(l.amount)}</td>
        <td class="cell-muted">${esc((l.id || '').toString().slice(0, 8))}</td>
      </tr>`;
    }).join('');
  } catch (err) {
    wl.innerHTML = `<tr><td colspan="6" style="color:var(--danger);padding:16px;">Could not load wallet transactions: ${esc(err.message || 'error')}</td></tr>`;
  }
}

async function openWalletAdjust() {
  document.getElementById('waAmount').value = '';
  document.getElementById('waReason').value = '';
  const sel = document.getElementById('waCustomer');
  if (sel) {
    sel.innerHTML = '<option value="">Loading customers…</option>';
    try {
      const res = await apiFetch('/admin/customers');
      const customers = res.customers || [];
      sel.innerHTML = '<option value="">Select customer</option>' + customers.map((c) =>
        `<option value="${esc(c.id)}">${esc(c.name || 'Customer')} — ${esc(c.phone || '')} (₹${Number(c.wallet_balance || 0)})</option>`
      ).join('');
    } catch {
      sel.innerHTML = '<option value="">Could not load customers</option>';
    }
  }
  openModal('walletModal');
}

async function submitWalletAdjust() {
  const type = document.getElementById('waType').value;
  const amount = parseFloat(document.getElementById('waAmount').value);
  const reason = document.getElementById('waReason').value.trim() || 'Manual adjustment';
  const customerId = (document.getElementById('waCustomer')?.value || '').trim();
  if (!customerId) return showToast('Select a customer', 'error');
  if (!amount || amount <= 0) return showToast('Enter valid amount', 'error');
  try {
    await apiFetch('/admin/wallet/adjust', {
      method: 'POST',
      body: JSON.stringify({ customerId, type, amount, reason })
    });
    closeModal('walletModal');
    await loadAdminWalletTransactions();
    showToast('Wallet adjusted and logged');
  } catch (err) {
    showToast(err.message || 'Wallet adjustment failed', 'error');
  }
}

function renderReports() {
  const orders = (store.orders || []).filter((o) => o.status !== 'Cancelled' && o.status !== 'Draft');
  const grouped = {};
  orders.forEach((o) => {
    const d = new Date(o.date).toDateString();
    if (!grouped[d]) grouped[d] = { orders: 0, gross: 0, discount: 0 };
    grouped[d].orders++;
    grouped[d].gross += (o.subtotal || 0);
    grouped[d].discount += (o.discount || 0);
  });
  const rows = Object.entries(grouped).sort((a, b) => new Date(b[0]) - new Date(a[0]));
  const tbody = document.getElementById('reportsTable');
  tbody.innerHTML = rows.length
    ? rows.map(([date, d]) => `<tr><td>${fmtDate(date)}</td><td>${d.orders}</td><td class="cell-price">${fmtINR(d.gross)}</td><td class="cell-price" style="color:var(--danger);">-${fmtINR(d.discount)}</td><td class="cell-price" style="color:var(--success);">${fmtINR(d.gross - d.discount)}</td></tr>`).join('')
    : '<tr><td colspan="5"><div class="empty-state"><i class="fas fa-chart-line"></i><h3>No sales data</h3></div></td></tr>';
}

function exportOrdersCSV() {
  const rows = [['Order ID', 'Date', 'Customer', 'Phone', 'Items', 'Total', 'Status']];
  (store.orders || []).forEach((o) => rows.push([o.id, fmtDate(o.date), o.address && o.address.name, o.address && o.address.phone, (o.items || []).length, o.total, o.status]));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([rows.map((r) => r.map((v) => `"${String(v || '').replace(/"/g, '""')}"`).join(',')).join('\n')], { type: 'text/csv' }));
  a.download = 'dhenora-orders.csv';
  a.click();
}

function renderLiveView() {
  clearInterval(liveInterval);
  let users = Math.floor(Math.random() * 5) + 2;
  document.getElementById('liveUsers').textContent = users;
  liveInterval = setInterval(() => {
    users = Math.max(1, users + Math.floor(Math.random() * 3) - 1);
    const el = document.getElementById('liveUsers');
    if (el) el.textContent = users;
  }, 3000);
  const orders = (store.orders || []).filter((o) => o.status !== 'Draft');
  document.getElementById('liveFeed').innerHTML = orders.length
    ? orders.slice(0, 5).map((o) => `<div class="mini-item"><div style="width:34px;height:34px;border-radius:50%;background:var(--success);color:#fff;display:flex;align-items:center;justify-content:center;flex-shrink:0;"><i class="fas fa-shopping-bag"></i></div><div class="mini-item-body"><b>${esc((o.address && o.address.name) || 'Someone')} placed an order</b><span>${fmtINR(o.total)} · ${fmtDateTime(o.date)}</span></div></div>`).join('')
    : '<div class="mini-empty">Waiting for orders...</div>';
}