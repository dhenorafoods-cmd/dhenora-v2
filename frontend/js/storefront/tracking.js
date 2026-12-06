document.addEventListener('DOMContentLoaded', () => {
  const y = document.getElementById('footer-year');
  if (y) y.textContent = new Date().getFullYear();

  const params = new URLSearchParams(window.location.search);
  const oid = params.get('orderId') || params.get('order_id');
  const phone = params.get('phone');
  if (oid) {
    document.getElementById('track-order-id').value = oid;
    if (phone) document.getElementById('track-phone').value = phone;
    submitTrackingLookup();
  }
});

async function submitTrackingLookup() {
  const idInput = document.getElementById('track-order-id').value.trim().replace(/^#/, '');
  const phone = document.getElementById('track-phone').value.trim();
  const btn = document.getElementById('track-submit-btn');
  const out = document.getElementById('track-result');
  if (!idInput) return showToast('Enter an Order ID or AWB number', true);

  btn.disabled = true;
  btn.textContent = 'Checking…';

  try {
    const qs = new URLSearchParams({ orderId: idInput, ...(phone ? { phone } : {}) });
    const data = await apiFetch('/orders/track?' + qs.toString());
    renderTrackingCard(data.order || data, data.liveTracking || null);
  } catch (err) {
    let localOrder = null;
    try {
      const store = JSON.parse(localStorage.getItem('dhenora') || '{}');
      localOrder = (store.orders || []).find(
        (o) => o.id === idInput || (o.tracking && o.tracking.trackingId === idInput)
      );
    } catch {}

    if (localOrder) {
      renderTrackingCard(localOrder, null);
    } else {
      out.innerHTML = `<div class="empty-state">
        <i class="fas fa-box-open"></i>
        <h3>Order Not Found</h3>
        <p>${esc(err.message || 'Check your Order ID and phone number and try again.')}</p>
      </div>`;
    }
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-location-dot"></i> Track Shipment';
  }
}

function renderTrackingCard(order, liveTracking) {
  const out = document.getElementById('track-result');
  if (!out || !order) return;
  const steps = ['Confirmed', 'Packed', 'Dispatched', 'Delivered'];
  const curIdx = steps.indexOf(order.status);
  const tracking = order.tracking || {};
  const timelineHtml = steps.map((step, i) => {
    const cls = order.status === 'Cancelled' ? '' : (i < curIdx ? 'done' : i === curIdx ? 'active' : '');
    const hist = (order.statusHistory || []).find((h) => h.status === step);
    return `<div style="display:flex;align-items:center;gap:12px;padding:10px 0;border-bottom:1px dashed var(--border);">
      <span style="width:26px;height:26px;border-radius:50%;display:inline-flex;align-items:center;justify-content:center;font-size:0.75rem;font-weight:700;background:${cls === 'done' ? '#2E7D32' : cls === 'active' ? 'var(--gold)' : '#eee'};color:${cls ? '#fff' : '#888'};">${cls === 'done' ? '✓' : i + 1}</span>
      <div style="flex:1;"><b style="color:var(--green);">${esc(step)}</b><div style="font-size:0.74rem;color:var(--muted);">${hist ? esc(fmtDateTime(hist.date)) : 'Pending'}</div></div>
    </div>`;
  }).join('');

  const eventsHtml = Array.isArray(liveTracking && liveTracking.tracking_details)
    ? liveTracking.tracking_details.map((ev) => `
      <div class="si-row">
        <span>${esc(ev.created || ev.timestamp || '')}</span>
        <b>${esc(ev.status_display || ev.status || '')}${ev.location ? ' — ' + esc(ev.location) : ''}</b>
      </div>`).join('')
    : '';

  out.innerHTML = `
    <div class="order-detail-card">
      <div class="order-detail-head">
        <div>
          <div class="odh-id">#${esc(order.id)}</div>
          <div class="odh-date">Placed ${esc(fmtDateTime(order.date))}</div>
        </div>
        <div class="order-status ${order.status === 'Delivered' ? 'delivered' : ''}">${esc(order.status)}</div>
      </div>
      <div class="order-detail-grid">
        <div>
          <h4 style="font-family:var(--heading);color:var(--green);margin-bottom:10px;">Shipment Progress</h4>
          ${timelineHtml}
        </div>
        <div class="shipping-info">
          <div class="si-row"><span>Delivery Mode</span><b>${order.shippingMode === 'SELF_DELIVERY' ? 'Mangaluru Self-Delivery' : 'Shadowfax Courier'}</b></div>
          ${tracking.courier ? `<div class="si-row"><span>Courier</span><b>${esc(tracking.courier)}</b></div>` : ''}
          ${tracking.trackingId ? `<div class="si-row"><span>AWB Number</span><b>${esc(tracking.trackingId)}</b></div>` : ''}
          <div class="si-row"><span>Order Total</span><b>${fmtINR(order.total)}</b></div>
          <div class="si-row"><span>Payment</span><b>${esc(order.payment || 'COD')} (${order.paid ? 'Paid' : 'Pending'})</b></div>
          ${eventsHtml}
        </div>
      </div>
    </div>`;
}