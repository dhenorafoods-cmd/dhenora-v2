function renderShipping() {
  document.getElementById('sfApiKey').value = '';
  document.getElementById('sfApiKey').placeholder = 'Set SHADOWFAX_API_TOKEN in Render';
  document.getElementById('sfEnv').value = integrations.sfEnv || 'staging';
  document.getElementById('sfBrandId').value = integrations.sfBrandId || '';
  document.getElementById('sfPickupLat').value = integrations.sfPickupLat || '12.8171';
  document.getElementById('sfPickupLng').value = integrations.sfPickupLng || '74.8606';
  document.getElementById('sfRadius').value = integrations.sfRadius || '15';
  const status = 'Configure in Render';
  const el = document.getElementById('sfStatus');
  if (el) {
    el.textContent = status;
    el.className = 'int-status' + (status === 'Active' ? '' : ' inactive');
  }
}

async function saveShippingSettings() {
  showToast('For security, Shadowfax credentials and pickup/return details must be configured in Render environment variables. They are not saved in this browser.', 'warn');
}

async function checkShadowfaxServiceability() {
  const pin = document.getElementById('sfCheckPin').value.trim();
  if (!/^\d{6}$/.test(pin)) return showToast('Enter a valid 6-digit pincode', 'error');
  try {
    const res = await apiFetch(`/shipping/serviceability/${pin}`);
    showToast(res.serviceable ? `Pincode ${pin} is serviceable via Shadowfax` : `Pincode ${pin} is not serviceable`, res.serviceable ? '' : 'warn');
  } catch (err) {
    showToast(err.message || 'Serviceability check failed', 'error');
  }
}

async function bookShadowfaxOrder(orderId) {
  const order = (store.orders || []).find((o) => o.id === orderId);
  if (!order) return;
  try {
    const res = await apiFetch(`/shipping/book/${encodeURIComponent(orderId)}`, {
      method: 'POST',
      body: JSON.stringify({ order })
    });
    const awb = res.awbNumber || res.awb_number || res.tracking?.trackingId || res.data?.awb_number || res.trackingId;
    if (!awb) throw new Error('Shadowfax did not return an AWB number');

    order.tracking = {
      courier: 'Shadowfax',
      trackingId: awb,
      sortCode: (res.data && res.data.sort_code) || '',
      dispatchedAt: new Date().toISOString()
    };
    if (order.status === 'Confirmed' || order.status === 'Packed') {
      order.status = 'Dispatched';
      order.statusHistory = order.statusHistory || [];
      order.statusHistory.push({ status: 'Dispatched', date: new Date().toISOString() });
    }
    saveStore();
    showToast('Shadowfax AWB assigned: ' + awb);
    renderOrders();
    openOrderModal(orderId);
  } catch (err) {
    showToast(err.message || 'Failed to book Shadowfax shipment', 'error');
  }
}

async function generateShippingLabel() {
  showToast('PDF label generation is not yet exposed by the current Render API. Use the AWB in the Shadowfax portal until that endpoint is added.', 'warn');
}