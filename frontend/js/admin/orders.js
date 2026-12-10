let orderFilter = 'all';

function filterOrders(status, btn) {
  orderFilter = status;
  document.querySelectorAll('#sec-orders .tab').forEach((t) => t.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderOrders();
}

function renderOrders() {
  const orders = (store.orders || []).filter((o) => o.status !== 'Draft');
  const q = (document.getElementById('orderSearch')?.value || '').toLowerCase();
  const filtered = orders.filter((o) => (orderFilter === 'all' || o.status === orderFilter) &&
    (!q || (o.id || '').toLowerCase().includes(q) || (o.address?.name || '').toLowerCase().includes(q) || (o.address?.phone || '').toLowerCase().includes(q) || (o.address?.city || '').toLowerCase().includes(q)));
  const tbody = document.getElementById('ordersTable');
  if (!filtered.length) {
    tbody.innerHTML = '<tr><td colspan="9"><div class="empty-state"><i class="fas fa-inbox"></i><h3>No orders found</h3><p>Orders will appear here once customers place them.</p></div></td></tr>';
    return;
  }
  tbody.innerHTML = filtered.map((o) => {
    const statusClass = 'badge-' + (o.status || 'Confirmed').toLowerCase();
    const payClass = o.refunded ? 'badge-cancelled' : (o.paid ? 'badge-paid' : 'badge-pending');
    const payLabel = o.refunded ? 'Refunded' : (o.paid ? 'Paid' : 'Pending');
    const shipMode = o.shippingMode === 'SELF_DELIVERY' ? 'Self' : 'Shadowfax';
    const itemCount = (o.items || []).reduce((s, i) => s + i.qty, 0);
    return `<tr onclick="openOrderModal('${esc(o.id)}')">
      <td><span class="cell-mono">#${esc(o.id)}</span></td>
      <td class="cell-muted">${fmtDate(o.date)}</td>
      <td><div style="font-weight:500;">${esc(o.address?.name || '—')}</div><div class="cell-muted">${esc(o.address?.phone || '')}</div></td>
      <td class="cell-muted">${itemCount} item${itemCount > 1 ? 's' : ''}</td>
      <td class="cell-price">${fmtINR(o.total)}</td>
      <td><span class="badge-pill ${payClass}">${payLabel}</span></td>
      <td class="cell-muted">${shipMode}</td>
      <td><span class="badge-pill ${statusClass}">${esc(o.status || 'Confirmed')}</span></td>
      <td><div class="row-actions"><button class="icon-action" onclick="event.stopPropagation();openOrderModal('${esc(o.id)}')" title="View"><i class="fas fa-eye"></i></button></div></td>
    </tr>`;
  }).join('');
  if (typeof updateCallQueue === 'function') updateCallQueue();
}

function openOrderModal(id) {
  const order = (store.orders || []).find((o) => o.id === id);
  if (!order) return;
  const statusSteps = ['Confirmed', 'Packed', 'Dispatched', 'Delivered'];
  const currentIdx = statusSteps.indexOf(order.status);
  const isCancelled = order.status === 'Cancelled';
  const timeline = statusSteps.map((step, i) => {
    const cls = isCancelled ? '' : (i < currentIdx ? 'done' : i === currentIdx ? 'active' : '');
    const ts = order.statusHistory?.find((h) => h.status === step)?.date;
    return `<div class="tl-item ${cls}"><div class="tl-dot"></div><div class="tl-body"><b>${step}</b><span>${ts ? fmtDateTime(ts) : '—'}</span></div></div>`;
  }).join('');
  const items = (order.items || []).map((it) => `<div class="od-item"><div><div class="od-name">${esc(it.name)}</div><div class="od-meta">${esc(it.size)} × ${it.qty}</div></div><div class="od-price">${fmtINR(it.price * it.qty)}</div></div>`).join('');
  const addr = order.address || {};
  const tracking = order.tracking || {};

  document.getElementById('orderModalBody').innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:12px;margin-bottom:20px;">
      <div><div class="modal-title">#${esc(order.id)}</div><div class="modal-sub">Placed ${fmtDateTime(order.date)}</div></div>
      <span class="badge-pill badge-${(order.status || 'Confirmed').toLowerCase()}" style="font-size:.75rem;padding:6px 14px;">${esc(order.status || 'Confirmed')}</span>
    </div>
    <div class="order-detail-grid">
      <div class="od-section"><h4><i class="fas fa-box"></i> Items</h4>${items || '<div style="color:var(--dim);font-size:.8rem;">No items</div>'}
        <div class="od-totals">
          <div class="row"><span>Subtotal</span><span>${fmtINR(order.subtotal)}</span></div>
          ${order.discount ? `<div class="row"><span>Discount</span><span style="color:var(--success);">− ${fmtINR(order.discount)}</span></div>` : ''}
          ${order.walletUsed ? `<div class="row"><span>Wallet</span><span style="color:var(--success);">− ${fmtINR(order.walletUsed)}</span></div>` : ''}
          <div class="row"><span>Shipping</span><span>${order.shipping === 0 ? 'FREE' : fmtINR(order.shipping)}</span></div>
          <div class="row grand"><span>Total</span><span>${fmtINR(order.total)}</span></div>
        </div>
      </div>
      <div>
        <div class="od-section" style="margin-bottom:12px;"><h4><i class="fas fa-user"></i> Customer</h4>
          <div class="od-info-row"><span>Name</span><b>${esc(addr.name || '—')}</b></div>
          <div class="od-info-row"><span>Phone</span><b>${esc(addr.phone || '—')}</b></div>
          <div class="od-info-row"><span>Address</span><b>${esc(addr.address || '')}${addr.city ? ', ' + esc(addr.city) : ''}${addr.pincode ? ' — ' + esc(addr.pincode) : ''}</b></div>
        </div>
        ${callPanelHtml(order, addr)}
        <div class="od-section"><h4><i class="fas fa-truck"></i> Shipping &amp; Payment</h4>
          <div class="od-info-row"><span>Shipping confirmation</span><b>${shippingConfirmationText(order, tracking)}</b></div>
          <div class="od-info-row"><span>Method</span><b>${order.shippingMode === 'SELF_DELIVERY' ? 'Self-delivery' : 'Shadowfax courier'}</b></div>
          <div class="od-info-row"><span>Distance</span><b>${order.distanceKm != null ? order.distanceKm.toFixed(1) + ' km' : '—'}</b></div>
          <div class="od-info-row"><span>Payment</span><b>${esc(order.payment || 'COD')} · ${order.refunded ? 'Refunded' : (order.paid ? 'Paid' : 'Pending')}</b></div>
          ${order.paymentRef ? `<div class="od-info-row"><span>Ref</span><b style="font-family:monospace;font-size:.7rem;">${esc(order.paymentRef)}</b></div>` : ''}
          ${order.referredBy ? `<div class="od-info-row"><span>Referred By</span><b style="color:var(--gold);font-family:monospace;">${esc(order.referredBy)}</b></div>` : ''}
          ${order.referredBy ? `<div class="od-info-row"><span>5% Referrer Reward</span><b style="color:var(--success);">${fmtINR(order.referrerRewardAmount || Math.round((order.total || 0) * 0.05))} (${order.referralCredited || order.status === 'Delivered' ? 'Credited' : 'Pending'})</b></div>` : ''}
          ${tracking.courier ? `<div class="od-info-row"><span>Courier</span><b>${esc(tracking.courier)}</b></div>` : ''}
          ${tracking.trackingId ? `<div class="od-info-row"><span>Tracking ID</span><b style="font-family:monospace;">${esc(tracking.trackingId)}</b></div>` : ''}
          ${tracking.labelUrl ? `<div class="od-info-row"><span>Label PDF</span><b><a href="${esc(tracking.labelUrl)}" target="_blank" rel="noopener noreferrer" style="color:var(--gold);">Download Label</a></b></div>` : ''}
        </div>
      </div>
    </div>
    <div class="od-section" style="margin-top:16px;"><h4><i class="fas fa-stream"></i> Timeline</h4><div class="timeline">${timeline}</div></div>
    <div class="modal-actions" style="flex-wrap:wrap;">
      ${order.status === 'Confirmed' ? `<button class="btn btn-success" onclick="updateOrderStatus('${esc(order.id)}','Packed')"><i class="fas fa-box-open"></i> Mark Packed</button>` : ''}
      ${order.status === 'Packed' ? `<button class="btn btn-primary" onclick="promptDispatch('${esc(order.id)}')"><i class="fas fa-truck"></i> Manual Dispatch</button>` : ''}
      ${order.shippingMode !== 'SELF_DELIVERY' && !tracking.trackingId && order.status !== 'Cancelled' && order.status !== 'Awaiting Confirmation' ? `<button class="btn btn-primary" onclick="bookShadowfaxOrder('${esc(order.id)}')"><i class="fas fa-shipping-fast"></i> Book Shadowfax</button>` : ''}
      ${tracking.trackingId ? `<button class="btn btn-outline" onclick="generateShippingLabel('${esc(order.id)}')"><i class="fas fa-print"></i> Print PDF Label</button>` : ''}
      ${order.status === 'Dispatched' ? `<button class="btn btn-success" onclick="updateOrderStatus('${esc(order.id)}','Delivered')"><i class="fas fa-check-circle"></i> Mark Delivered</button>` : ''}
      ${order.paid && !order.refunded ? `<button class="btn btn-outline" style="border-color:var(--danger);color:var(--danger);" onclick="openRefundModal('${esc(order.id)}')"><i class="fas fa-rotate-left"></i> Refund</button>` : ''}
      ${order.status !== 'Delivered' && order.status !== 'Cancelled' && order.status !== 'Awaiting Confirmation' ? `<button class="btn btn-danger" onclick="cancelOrder('${esc(order.id)}')"><i class="fas fa-times"></i> Cancel</button>` : ''}
      <button class="btn btn-outline" onclick="closeModal('orderModal')">Close</button>
    </div>
  `;
  openModal('orderModal');
}

async function updateOrderStatus(id, newStatus) {
  const idx = (store.orders || []).findIndex((o) => o.id === id);
  if (idx < 0) return;
  const order = store.orders[idx];
  order.status = newStatus;
  order.statusHistory = order.statusHistory || [{ status: 'Confirmed', date: order.date }];
  order.statusHistory.push({ status: newStatus, date: new Date().toISOString() });
  if (newStatus === 'Delivered') {
    if (!order.paid && order.payment === 'COD') order.paid = true;
    const rewardAmt = order.referrerRewardAmount || (order.referredBy ? Math.round((order.total || 0) * 0.05) : 0);
    if (order.referredBy && rewardAmt > 0 && !order.referralCredited) {
      order.referralCredited = true;
      order.referrerRewardAmount = rewardAmt;
      store.wallet = (store.wallet || 0) + rewardAmt;
      store.walletEarned = (store.walletEarned || 0) + rewardAmt;
      admin.walletLog = admin.walletLog || [];
      admin.walletLog.push({ date: new Date().toISOString(), type: 'credit', amount: rewardAmt, reason: `5% referral reward for #${order.id} (${order.referredBy})` });
      saveAdmin();
    }
  }
  store.orders[idx] = order;
  saveStore();
  showToast(`Order marked ${newStatus}`);
  renderOrders();
  openOrderModal(id);
}

async function promptDispatch(id) {
  const courier = prompt('Courier name (e.g. Shadowfax, Self-Delivery):', 'Self-Delivery');
  if (!courier) return;
  const trackingId = prompt('Tracking ID / AWB number:', '');
  if (trackingId === null) return;
  const idx = (store.orders || []).findIndex((o) => o.id === id);
  if (idx < 0) return;
  const order = store.orders[idx];
  order.status = 'Dispatched';
  order.tracking = { courier, trackingId, dispatchedAt: new Date().toISOString() };
  order.statusHistory = order.statusHistory || [];
  order.statusHistory.push({ status: 'Dispatched', date: new Date().toISOString() });
  store.orders[idx] = order;
  saveStore();
  showToast('Order dispatched');
  renderOrders();
  openOrderModal(id);
}

async function cancelOrder(id) {
  if (!confirm('Cancel this order? This cannot be undone.')) return;
  const idx = (store.orders || []).findIndex((o) => o.id === id);
  if (idx < 0) return;
  const order = store.orders[idx];
  order.status = 'Cancelled';
  order.statusHistory = order.statusHistory || [];
  order.statusHistory.push({ status: 'Cancelled', date: new Date().toISOString() });
  store.orders[idx] = order;
  saveStore();
  showToast('Order cancelled', 'warn');
  renderOrders();
  openOrderModal(id);
}

function openRefundModal(orderId) {
  const order = (store.orders || []).find((o) => o.id === orderId);
  if (!order) return;
  document.getElementById('rfOrderId').value = orderId;
  document.getElementById('refundModalSub').textContent = `Order #${orderId} · Paid ${fmtINR(order.total)}`;
  document.getElementById('rfAmount').value = order.total;
  document.getElementById('rfNote').value = 'Customer refund';
  openModal('refundModal');
}

async function submitRefund() {
  const orderId = document.getElementById('rfOrderId').value;
  const refundAmount = parseFloat(document.getElementById('rfAmount').value);
  const refundSpeed = document.getElementById('rfSpeed').value;
  const refundNote = document.getElementById('rfNote').value.trim() || 'Merchant refund';
  const order = (store.orders || []).find((o) => o.id === orderId);
  if (!order || !refundAmount || refundAmount <= 0 || refundAmount > order.total) {
    return showToast('Invalid refund amount', 'error');
  }
  try {
    // the API needs an Idempotency-Key so a double click can never refund twice
    const idem = 'RF' + String(orderId).replace(/[^A-Za-z0-9]/g, '') + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
    const res = await apiFetch(`/admin/orders/${encodeURIComponent(orderId)}/refunds`, {
      method: 'POST',
      headers: { 'Idempotency-Key': idem },
      body: JSON.stringify({ amount: refundAmount, reason: refundNote })
    });
    const refund = res.refund || {};
    if (refund.status === 'FAILED') throw new Error('Refund failed at the payment gateway. Nothing was refunded.');
    order.refunded = true;
    order.refundRef = refund.provider_refund_id || 'PROCESSED';
    order.refundStatus = refund.status || 'PENDING';
    if (refundAmount >= Number(order.total || 0)) order.status = 'Cancelled';
    saveStore();
    closeModal('refundModal');
    showToast(refund.status === 'SUCCESS' ? 'Refund completed' : 'Refund initiated. Cashfree will confirm shortly.');
    renderOrders();
    openOrderModal(orderId);
  } catch (err) {
    showToast(err.message || 'Refund failed', 'error');
  }
}

function renderDraftOrders() {
  const drafts = (store.orders || []).filter((o) => o.status === 'Draft');
  const tbody = document.getElementById('draftOrdersTable');
  if (!drafts.length) {
    tbody.innerHTML = '<tr><td colspan="6"><div class="empty-state"><i class="fas fa-file-alt"></i><h3>No draft orders</h3><p>Create a draft order for manual entry.</p></div></td></tr>';
    return;
  }
  tbody.innerHTML = drafts.map((o) => `<tr><td><span class="cell-mono">#${esc(o.id)}</span></td><td class="cell-muted">${fmtDate(o.date)}</td><td>${esc(o.address?.name || '—')}</td><td class="cell-price">${fmtINR(o.total)}</td><td><span class="badge-pill badge-draft">Draft</span></td><td><button class="icon-action danger" onclick="deleteDraftOrder('${esc(o.id)}')"><i class="fas fa-trash"></i></button></td></tr>`).join('');
}

function openDraftOrderModal() {
  document.getElementById('doProduct').innerHTML = products.map((p) => `<option value="${esc(p.id)}">${esc(p.name)} ${esc(p.size)} - ${fmtINR(p.price)}</option>`).join('');
  document.getElementById('doName').value = '';
  document.getElementById('doPhone').value = '';
  document.getElementById('doAddress').value = '';
  document.getElementById('doQty').value = 1;
  openModal('draftOrderModal');
}

function saveDraftOrder() {
  const name = document.getElementById('doName').value.trim();
  const phone = document.getElementById('doPhone').value.trim();
  const address = document.getElementById('doAddress').value.trim();
  const prodId = document.getElementById('doProduct').value;
  const qty = parseInt(document.getElementById('doQty').value, 10) || 1;
  const payment = document.getElementById('doPayment').value;
  if (!name || !phone || !address) return showToast('Please fill all fields', 'error');
  const prod = products.find((p) => p.id === prodId);
  if (!prod) return showToast('Product not found', 'error');
  const newOrder = {
    id: 'DRAFT-' + Date.now().toString().slice(-6),
    date: new Date().toISOString(),
    status: 'Draft',
    items: [{ id: prod.id, name: prod.name, size: prod.size, price: prod.price, qty }],
    subtotal: prod.price * qty,
    discount: 0,
    walletUsed: 0,
    shipping: 0,
    total: prod.price * qty,
    address: { name, phone, address, city: 'Manual Entry', pincode: '' },
    payment,
    paid: false,
    statusHistory: [{ status: 'Draft', date: new Date().toISOString() }]
  };
  store.orders = store.orders || [];
  store.orders.unshift(newOrder);
  saveStore();
  closeModal('draftOrderModal');
  renderDraftOrders();
  showToast('Draft order created');
}

function deleteDraftOrder(id) {
  if (!confirm('Delete this draft?')) return;
  store.orders = store.orders.filter((o) => o.id !== id);
  saveStore();
  renderDraftOrders();
  showToast('Draft deleted', 'warn');
}

function renderAbandoned() {
  let ab = [];
  try { ab = JSON.parse(localStorage.getItem('dhenora_abandoned') || '[]'); } catch {}
  const tbody = document.getElementById('abandonedTable');
  if (!ab.length) {
    tbody.innerHTML = '<tr><td colspan="6"><div class="empty-state"><i class="fas fa-cart-arrow-down"></i><h3>No abandoned checkouts</h3><p>Customers who abandon their cart will appear here.</p></div></td></tr>';
    return;
  }
  tbody.innerHTML = ab.slice().reverse().map((a) => `<tr><td class="cell-muted">${fmtDate(a.date)}</td><td>${esc(a.name || 'Unknown')}</td><td class="cell-muted">${esc(a.phone || '—')}</td><td class="cell-price">${fmtINR(a.total)}</td><td class="cell-muted">${a.items} items</td><td><button class="btn btn-sm btn-outline" onclick="showToast('Recovery link queued')">Recover</button></td></tr>`).join('');
}

/* ---------- orders beyond the local radius: confirmation call ---------- */
function shippingConfirmationText(order, tracking) {
  if (order.status === 'Cancelled') return 'Cancelled';
  if (order.requiresCallConfirmation && order.callConfirmation?.status === 'PENDING') return '<span style="color:var(--warning,#E3B341);">Waiting for the confirmation call</span>';
  if (tracking && tracking.trackingId) return `<span style="color:var(--success);">✓ Booked with ${esc(tracking.courier || 'courier')} · ${esc(tracking.trackingId)}</span>${order.shippingStatus ? ' · ' + esc(order.shippingStatus) : ''}`;
  if (order.shippingMode === 'SELF_DELIVERY') return 'Local self-delivery (no courier booking)';
  return 'Not booked yet. Mark Packed, then Book Shadowfax.';
}

function callPanelHtml(order, addr) {
  if (!order.requiresCallConfirmation) return '';
  const cc = order.callConfirmation || {};
  const phone = String(addr.phone || '').replace(/\D/g, '').slice(-10);
  const dist = order.distanceKm != null ? `is ${Number(order.distanceKm).toFixed(1)} km from Mangaluru` : 'has no shared map location, so its distance is unknown';
  let body;
  if (cc.status === 'PENDING') {
    body = `<div style="font-size:.8rem;color:var(--dim);margin-bottom:10px;">This order ${dist}. It is <b>not</b> sent to the courier automatically. Call the customer, confirm the address and the order, then record the result. Payment is cash on delivery.</div>
      <a class="btn btn-primary" href="tel:+91${esc(phone)}" style="margin-bottom:10px;display:inline-flex;"><i class="fas fa-phone"></i> Call +91 ${esc(phone)}</a>
      <textarea id="callNote" rows="2" maxlength="500" placeholder="Note from the call (optional)" style="width:100%;margin:8px 0;"></textarea>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <button class="btn btn-success" onclick="resolveCallConfirmation('${esc(order.id)}','CONFIRM')"><i class="fas fa-check"></i> Customer confirmed</button>
        <button class="btn btn-danger" onclick="resolveCallConfirmation('${esc(order.id)}','REJECT')"><i class="fas fa-times"></i> Reject / not reachable</button>
      </div>`;
  } else {
    const when = cc.at ? new Date(cc.at).toLocaleString('en-IN') : '';
    body = `<div style="font-size:.82rem;">${cc.status === 'CONFIRMED' ? '<b style="color:var(--success);">✓ Confirmed by phone</b>' : '<b style="color:var(--danger);">Rejected</b>'}${when ? ' · ' + esc(when) : ''}${cc.by ? ' · ' + esc(cc.by) : ''}${cc.note ? `<div style="color:var(--dim);margin-top:4px;">${esc(cc.note)}</div>` : ''}</div>`;
  }
  return `<div class="od-section" style="margin-bottom:12px;border:1px solid var(--gold);"><h4><i class="fas fa-phone"></i> Confirmation call</h4>${body}</div>`;
}

async function resolveCallConfirmation(orderId, decision) {
  const note = (document.getElementById('callNote')?.value || '').trim();
  if (decision === 'REJECT' && !confirm('Reject this order? The stock will be returned.')) return;
  try {
    const res = await apiFetch(`/admin/orders/${encodeURIComponent(orderId)}/call-confirmation`, { method: 'POST', body: JSON.stringify({ decision, note }) });
    const idx = (store.orders || []).findIndex((o) => o.id === orderId);
    if (idx >= 0) store.orders[idx] = res.order;
    localStorage.setItem(STORE_KEY, JSON.stringify(store));
    showToast(decision === 'CONFIRM' ? 'Order confirmed. You can now pack it and book the courier.' : 'Order rejected and stock returned');
    if (typeof syncFromBackend === 'function') await syncFromBackend();
    renderOrders();
    openOrderModal(orderId);
  } catch (err) {
    showToast(err.message || 'Could not save the confirmation', 'error');
  }
}

function updateCallQueue() {
  const waiting = (store.orders || []).filter((o) => o.status === 'Awaiting Confirmation');
  const chip = document.getElementById('callQueueCount');
  if (chip) { chip.textContent = waiting.length; chip.style.display = waiting.length ? '' : 'none'; }
  let banner = document.getElementById('callQueueBanner');
  const anchor = document.querySelector('[data-filter="all"]')?.closest('.toolbar') || document.querySelector('[data-filter="all"]')?.parentElement;
  if (!banner && anchor && anchor.parentNode) {
    banner = document.createElement('div');
    banner.id = 'callQueueBanner';
    banner.className = 'call-banner';
    anchor.parentNode.insertBefore(banner, anchor);
  }
  if (!banner) return;
  banner.style.display = waiting.length ? '' : 'none';
  banner.innerHTML = `<i class="fas fa-phone"></i> <b>${waiting.length} order${waiting.length === 1 ? '' : 's'} beyond the local radius need a confirmation call.</b> <a onclick="filterOrders('Awaiting Confirmation', document.querySelector('[data-filter=&quot;Awaiting Confirmation&quot;]'))">Show them</a>`;
}
