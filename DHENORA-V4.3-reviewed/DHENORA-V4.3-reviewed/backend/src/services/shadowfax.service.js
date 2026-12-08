const { env } = require('../config/supabase');
const { httpError } = require('../utils/http');

let oauthCache = { token: null, expiresAt: 0 };

function baseUrl() {
  return env.shadowfaxEnv === 'production'
    ? 'https://dale.shadowfax.in/api'
    : 'https://dale.staging.shadowfax.in/api';
}

function authConfigured() {
  return env.shadowfaxAuthMode === 'oauth'
    ? Boolean(env.shadowfaxClientId && env.shadowfaxClientSecret)
    : Boolean(env.shadowfaxApiToken);
}

function pickupConfigured() {
  const pin = String(env.shadowfaxPickupPincode || '').replace(/\D/g, '');
  const contact = String(env.shadowfaxPickupContact || '').replace(/\D/g, '');
  return Boolean(env.shadowfaxPickupName && /^[1-9]\d{5}$/.test(pin) &&
    /^[0-9]{10,14}$/.test(contact) && env.shadowfaxPickupAddress1 && env.shadowfaxPickupCity);
}

function returnConfigured() {
  if (env.shadowfaxOrderType === 'marketplace' && env.shadowfaxReturnType === 'seller') return true;
  if (env.shadowfaxOrderType === 'marketplace' && env.shadowfaxReturnType !== 'seller') return false;
  const pin = String(env.shadowfaxReturnPincode || '').replace(/\D/g, '');
  return Boolean(/^[1-9]\d{5}$/.test(pin) && env.shadowfaxReturnAddress1 && env.shadowfaxReturnCity && env.shadowfaxReturnContact);
}

function isConfigured() {
  return authConfigured() && pickupConfigured() && returnConfigured() &&
    ['regular', 'surface'].includes(env.shadowfaxSupplyChain) &&
    ['marketplace', 'warehouse'].includes(env.shadowfaxOrderType);
}

function configStatus() {
  return {
    configured: isConfigured(),
    authConfigured: authConfigured(),
    authMode: env.shadowfaxAuthMode,
    environment: env.shadowfaxEnv,
    pickupConfigured: pickupConfigured(),
    returnConfigured: returnConfigured(),
    orderType: env.shadowfaxOrderType,
    supplyChain: env.shadowfaxSupplyChain,
    serviceTierConfigured: ['regular', 'surface'].includes(env.shadowfaxSupplyChain),
    defaultHsnConfigured: Boolean(env.shadowfaxDefaultHsnCode),
    sellerGstinConfigured: Boolean(env.shadowfaxSellerGstin),
    webhookConfigured: String(env.shadowfaxWebhookSecret || '').length >= 32
  };
}

async function getAccessHeader() {
  if (env.shadowfaxAuthMode !== 'oauth') {
    if (!env.shadowfaxApiToken) throw httpError(503, 'Shadowfax API token is not configured in Render');
    return `Token ${env.shadowfaxApiToken}`;
  }
  if (!env.shadowfaxClientId || !env.shadowfaxClientSecret) {
    throw httpError(503, 'Shadowfax OAuth client credentials are not configured in Render');
  }
  if (oauthCache.token && oauthCache.expiresAt > Date.now() + 60_000) return `Bearer ${oauthCache.token}`;

  const basic = Buffer.from(`${env.shadowfaxClientId}:${env.shadowfaxClientSecret}`).toString('base64');
  const response = await fetch(`${baseUrl()}/v1/clients/token/`, {
    method: 'POST',
    headers: { Authorization: `Basic ${basic}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
    signal: AbortSignal.timeout(20_000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) {
    const err = httpError(502, data.message || 'Shadowfax OAuth authentication failed');
    err.provider = data;
    throw err;
  }
  oauthCache = {
    token: data.access_token,
    expiresAt: Date.now() + Math.max(120, Number(data.expires_in || 3600)) * 1000
  };
  return `Bearer ${oauthCache.token}`;
}

async function shadowfaxRequest(path, options = {}) {
  const authorization = await getAccessHeader();
  const response = await fetch(`${baseUrl()}${path}`, {
    method: options.method || 'GET',
    headers: {
      Authorization: authorization,
      Accept: 'application/json',
      ...(options.body ? { 'Content-Type': 'application/json' } : {})
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
    signal: AbortSignal.timeout(30_000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = httpError(502, data.message || data.responseMsg || 'Shadowfax API request failed');
    err.provider = data;
    throw err;
  }
  return data;
}

async function testConnection() {
  if (!authConfigured()) throw httpError(503, 'Shadowfax credentials are not configured in Render');
  const pin = String(env.shadowfaxPickupPincode || '').replace(/\D/g, '');
  if (!/^[1-9]\d{5}$/.test(pin)) throw httpError(503, 'Set a valid SHADOWFAX_PICKUP_PINCODE in Render before testing');
  await shadowfaxRequest(`/v1/clients/serviceability/?${new URLSearchParams({ service: 'seller_pickup', pincodes: pin }).toString()}`);
  return { ok: true, message: 'Shadowfax authenticated and returned a serviceability response. No shipment was created.' };
}

function cleanAddressPart(value, max = 200) {
  return String(value || '').trim().slice(0, max);
}

function pickupAddress() {
  const pin = String(env.shadowfaxPickupPincode || '').replace(/\D/g, '');
  const contact = String(env.shadowfaxPickupContact || '').replace(/\D/g, '');
  if (!/^[1-9]\d{5}$/.test(pin)) throw httpError(503, 'Set a valid SHADOWFAX_PICKUP_PINCODE in Render');
  if (!/^\d{10,14}$/.test(contact)) throw httpError(503, 'Set a valid SHADOWFAX_PICKUP_CONTACT in Render');
  if (!env.shadowfaxPickupAddress1 || !env.shadowfaxPickupCity || !env.shadowfaxPickupName) {
    throw httpError(503, 'Complete the Shadowfax pickup name, address and city in Render');
  }
  return {
    pickup_type: env.shadowfaxOrderType === 'warehouse' ? 'warehouse' : 'seller',
    name: cleanAddressPart(env.shadowfaxPickupName, 100),
    contact,
    address_line_1: cleanAddressPart(env.shadowfaxPickupAddress1),
    ...(env.shadowfaxPickupAddress2 ? { address_line_2: cleanAddressPart(env.shadowfaxPickupAddress2) } : {}),
    city: cleanAddressPart(env.shadowfaxPickupCity, 50),
    ...(env.shadowfaxPickupState ? { state: cleanAddressPart(env.shadowfaxPickupState, 40) } : {}),
    pincode: Number(pin),
    ...(env.shadowfaxPickupLatitude ? { latitude: String(env.shadowfaxPickupLatitude) } : {}),
    ...(env.shadowfaxPickupLongitude ? { longitude: String(env.shadowfaxPickupLongitude) } : {})
  };
}

function returnAddress(pickup) {
  if (env.shadowfaxOrderType === 'marketplace' && env.shadowfaxReturnType !== 'seller') {
    throw httpError(503, 'This DHENORA marketplace adapter currently requires SHADOWFAX_RETURN_TYPE=seller. Confirm an origin-return serviceability mapping with Shadowfax before changing this.');
  }
  if (env.shadowfaxOrderType === 'marketplace' && env.shadowfaxReturnType === 'seller') {
    return {
      return_type: 'seller',
      name: pickup.name,
      contact: pickup.contact,
      address_line_1: pickup.address_line_1,
      ...(pickup.address_line_2 ? { address_line_2: pickup.address_line_2 } : {}),
      city: pickup.city,
      ...(pickup.state ? { state: pickup.state } : {}),
      pincode: pickup.pincode
    };
  }
  const pin = String(env.shadowfaxReturnPincode || '').replace(/\D/g, '');
  const contact = String(env.shadowfaxReturnContact || '').replace(/\D/g, '');
  if (!/^[1-9]\d{5}$/.test(pin) || !/^\d{10,14}$/.test(contact) || !env.shadowfaxReturnAddress1 || !env.shadowfaxReturnCity) {
    throw httpError(503, 'For an origin/warehouse return, configure the full return address and 10–14 digit contact in Render');
  }
  return {
    return_type: 'origin',
    name: cleanAddressPart(env.shadowfaxReturnName || env.shadowfaxPickupName, 100),
    ...(contact ? { contact } : {}),
    address_line_1: cleanAddressPart(env.shadowfaxReturnAddress1),
    ...(env.shadowfaxReturnAddress2 ? { address_line_2: cleanAddressPart(env.shadowfaxReturnAddress2) } : {}),
    city: cleanAddressPart(env.shadowfaxReturnCity, 50),
    ...(env.shadowfaxReturnState ? { state: cleanAddressPart(env.shadowfaxReturnState, 40) } : {}),
    pincode: Number(pin)
  };
}

function normalizePincode(value) {
  const pin = String(value || '').replace(/\D/g, '');
  return /^[1-9]\d{5}$/.test(pin) ? pin : null;
}

function serviceTier(service) {
  const surface = env.shadowfaxSupplyChain === 'surface';
  const map = {
    seller_pickup: surface ? 'Surface_Mkt' : 'Marketplace',
    seller_delivery: surface ? 'Surface_RTS' : 'RTS',
    customer_delivery: surface ? 'Surface' : 'Regular',
    warehouse_pickup: surface ? 'surface_dc_pickup' : 'dc_pickup',
    warehouse_return: surface ? 'surface_RTO' : 'RTO'
  };
  return map[service];
}

async function checkServiceabilityLeg(service, pincode) {
  const pin = normalizePincode(pincode);
  if (!pin) return { service, pincode: String(pincode || ''), serviceable: false, availableTiers: [], requiredTier: serviceTier(service) };
  const query = new URLSearchParams({ service, pincodes: pin });
  const data = await shadowfaxRequest(`/v1/clients/serviceability/?${query.toString()}`);
  const rows = Array.isArray(data) ? data : Array.isArray(data.data) ? data.data : Array.isArray(data.results) ? data.results : [];
  const row = rows.find(x => String(x.code || x.pincode || '') === pin);
  const availableTiers = Array.isArray(row?.services) ? row.services.map(String) : [];
  const requiredTier = serviceTier(service);
  return { service, pincode: pin, serviceable: Boolean(requiredTier && availableTiers.some(x => x.toLowerCase() === requiredTier.toLowerCase())), availableTiers, requiredTier };
}

async function checkForwardServiceability({ pickupPincode, returnPincode, deliveryPincode }) {
  if (!['regular', 'surface'].includes(env.shadowfaxSupplyChain)) throw httpError(503, 'Set SHADOWFAX_SUPPLY_CHAIN in Render to regular or surface');
  if (!['marketplace', 'warehouse'].includes(env.shadowfaxOrderType)) throw httpError(503, 'Set SHADOWFAX_ORDER_TYPE in Render to marketplace or warehouse after Shadowfax confirms your account model');
  const orderType = env.shadowfaxOrderType;
  const legs = orderType === 'warehouse'
    ? [
        ['warehouse_pickup', pickupPincode],
        ['warehouse_return', returnPincode],
        ['customer_delivery', deliveryPincode]
      ]
    : [
        ['seller_pickup', pickupPincode],
        ['seller_delivery', returnPincode],
        ['customer_delivery', deliveryPincode]
      ];
  const results = await Promise.all(legs.map(([service, pincode]) => checkServiceabilityLeg(service, pincode)));
  return {
    orderType,
    supplyChain: env.shadowfaxSupplyChain,
    results,
    allServiceable: results.length === 3 && results.every(x => x.serviceable)
  };
}

function buildForwardPayload(order, ewayBillNumber, packedWeightKg) {
  const address = order.address || {};
  const destinationPin = normalizePincode(address.pincode);
  if (!destinationPin) throw httpError(400, 'Customer delivery pincode is missing or invalid. Update the address before booking Shadowfax.');
  const customerPhone = String(address.phone || '').replace(/\D/g, '').slice(-10);
  if (!/^\d{10}$/.test(customerPhone)) throw httpError(400, 'Customer delivery mobile number is missing or invalid');
  const customerAddress = cleanAddressPart(address.address, 250);
  const city = cleanAddressPart(address.city, 50);
  if (!customerAddress || !city || !cleanAddressPart(address.name, 100)) {
    throw httpError(400, 'Customer name, complete street address and city are required for Shadowfax');
  }
  const pickup = pickupAddress();
  const returnDetails = returnAddress(pickup);
  const items = Array.isArray(order.items) ? order.items : [];
  if (!items.length) throw httpError(400, 'Order has no shipment items');
  const productValue = Math.max(0, Number(order.subtotal || 0) - Number(order.discount || 0));
  const codAmount = order.paid ? 0 : Number(order.total || 0);
  const paymentMode = codAmount > 0 ? 'cod' : 'prepaid';
  const hsn = env.shadowfaxDefaultHsnCode;
  if (productValue >= 50000 && (!/^[0-9]{12}$/.test(String(ewayBillNumber || '')) || !env.shadowfaxSellerGstin)) {
    throw httpError(400, 'For product value of ₹50,000 or more, provide a valid 12-character e-way bill number and configure seller GSTIN in Render');
  }
  const invoiceNo = cleanAddressPart(order.invoiceNumber || `DHN-${order.id}`, 50);
  const totalUnits = items.reduce((sum, item) => sum + Number(item.qty || 1), 0);
  if (totalUnits > 100) throw httpError(400, 'Shadowfax booking is limited to 100 physical units per order. Split this order before booking.');
  const actualWeightKg = Number(packedWeightKg);
  if (!Number.isFinite(actualWeightKg) || actualWeightKg <= 0 || actualWeightKg > 100) {
    throw httpError(400, 'Enter the final packed parcel weight in kg (greater than 0 and no more than 100 kg) before booking');
  }
  const productDetails = items.flatMap((item, index) => Array.from({ length: Number(item.qty || 1) }, () => {
    const row = {
      sku_name: cleanAddressPart(`${item.name || 'DHENORA Product'} ${item.size || ''}`.trim(), 120),
      sku_id: cleanAddressPart(item.id || `SKU-${index + 1}`, 80),
      price: Number(item.price || 0),
      category: cleanAddressPart(item.category || 'Grocery', 50),
      invoice_no: invoiceNo
    };
    if (hsn) row.hsn_code = hsn;
    if (env.shadowfaxSellerGstin) {
      row.seller_details = {
        seller_name: cleanAddressPart(env.shadowfaxPickupName, 100),
        seller_address: cleanAddressPart([env.shadowfaxPickupAddress1, env.shadowfaxPickupAddress2, env.shadowfaxPickupCity].filter(Boolean).join(', '), 250),
        seller_state: cleanAddressPart(env.shadowfaxPickupState, 40),
        gstin_number: env.shadowfaxSellerGstin
      };
    }
    return row;
  }));

  return {
    customer_details: {
      name: cleanAddressPart(address.name, 100),
      contact: customerPhone,
      address_line_1: customerAddress,
      city,
      pincode: Number(destinationPin),
      ...(address.state ? { state: cleanAddressPart(address.state, 40) } : {}),
      ...(address.address2 ? { address2: cleanAddressPart(address.address2, 200) } : {})
    },
    order_details: {
      client_order_id: String(order.id).slice(0, 100),
      product_value: productValue,
      payment_mode: paymentMode,
      cod_amount: codAmount,
      ...(ewayBillNumber ? { eway_bill: String(ewayBillNumber) } : {}),
      ...(env.shadowfaxOrderService ? { order_service: env.shadowfaxOrderService } : {}),
      ...(actualWeightKg ? { actual_weight: actualWeightKg } : {}),
      total_amount: Number(order.total || 0)
    },
    pickup_details: pickup,
    return_details: returnDetails,
    product_details: productDetails,
    order_type: env.shadowfaxOrderType
  };
}


async function getForwardRate({ originPincode, destinationPincode, weightKg }) {
  const origin = normalizePincode(originPincode);
  const destination = normalizePincode(destinationPincode);
  const weight = Number(weightKg);
  if (!origin || !destination) throw httpError(400, 'Origin and destination must be valid six-digit Indian pincodes');
  if (!Number.isFinite(weight) || weight <= 0 || weight > 100) throw httpError(400, 'Enter the packed shipment weight in kg (greater than 0 and no more than 100 kg)');
  const data = await shadowfaxRequest('/v1/clients/rate_calculator/', {
    method: 'POST',
    body: { origin_pincode: Number(origin), destination_pincode: Number(destination), service: 'forward', weight }
  });
  if (String(data.message || '').toLowerCase() !== 'success' || data.shipping_rate == null || data.gst == null) {
    return { available: false, message: data.message || 'Shadowfax rate is not available for this pincode pair', zone: data.zone || null };
  }
  const base = Number(data.shipping_rate);
  const gst = Number(data.gst);
  if (!Number.isFinite(base) || !Number.isFinite(gst)) throw httpError(502, 'Shadowfax returned an invalid shipping quote');
  return { available: true, originPincode: origin, destinationPincode: destination, weightKg: weight, zone: data.zone || null, shippingRate: base, gst, total: Number((base + gst).toFixed(2)), currency: 'INR', note: 'Quote only; no shipment has been booked.' };
}

async function createForwardOrder(order, ewayBillNumber, packedWeightKg) {
  if (!isConfigured()) throw httpError(503, 'Shadowfax is not fully configured. Complete token/OAuth credentials and pickup/return details in Render.');
  const payload = buildForwardPayload(order, ewayBillNumber, packedWeightKg);
  const pickupPin = env.shadowfaxPickupPincode;
  const returnPin = env.shadowfaxOrderType === 'warehouse' || env.shadowfaxReturnType === 'origin'
    ? env.shadowfaxReturnPincode
    : env.shadowfaxPickupPincode;
  const serviceability = await checkForwardServiceability({
    pickupPincode: pickupPin,
    returnPincode: returnPin,
    deliveryPincode: order.address?.pincode
  });
  if (!serviceability.allServiceable) {
    const failed = serviceability.results.filter(x => !x.serviceable).map(x => `${x.service} (${x.pincode}, required ${x.requiredTier || 'tier not configured'})`).join('; ');
    throw httpError(422, `Shadowfax serviceability failed: ${failed}. Confirm your Regular/Surface service tier and order type with Shadowfax.`);
  }
  const data = await shadowfaxRequest('/v3/clients/orders/', { method: 'POST', body: payload });
  if (String(data.message || '').toLowerCase() !== 'success' || !data.data?.awb_number) {
    const err = httpError(422, data.errors || data.message || 'Shadowfax did not accept this shipment');
    err.provider = data;
    throw err;
  }
  return { awbNumber: String(data.data.awb_number), providerData: data, payloadSummary: { orderType: env.shadowfaxOrderType, destinationPincode: payload.customer_details.pincode, paymentMode: payload.order_details.payment_mode } };
}

async function trackForwardOrder(awbNumber) {
  if (!/^[A-Za-z0-9_-]{5,40}$/.test(String(awbNumber || ''))) throw httpError(400, 'Invalid Shadowfax AWB number');
  return shadowfaxRequest(`/v4/clients/orders/${encodeURIComponent(awbNumber)}/track/`);
}

async function cancelForwardOrder(awbNumber, clientOrderId, remarks) {
  if (!awbNumber && !clientOrderId) throw httpError(400, 'Shadowfax AWB or order ID is required');
  return shadowfaxRequest('/v3/clients/orders/cancel/', {
    method: 'POST',
    body: { request_id: awbNumber || clientOrderId, cancel_remarks: cleanAddressPart(remarks || 'Cancelled by merchant', 250) }
  });
}

module.exports = {
  baseUrl, isConfigured, configStatus, testConnection, checkForwardServiceability, getForwardRate,
  createForwardOrder, trackForwardOrder, cancelForwardOrder
};
