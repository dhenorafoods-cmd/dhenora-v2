const { env } = require('../config/supabase');
const { httpError } = require('../utils/http');

function baseUrl() {
  return env.cashfreeEnv === 'production' ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg';
}
function ensureConfigured() {
  if (!env.cashfreeClientId || !env.cashfreeClientSecret) throw httpError(503, 'Cashfree is not configured on the backend');
}
async function cashfreeRequest(path, options = {}) {
  ensureConfigured();
  let response;
  try {
    response = await fetch(`${baseUrl()}${path}`, {
    ...options,
    signal: AbortSignal.timeout(15_000),
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      'x-client-id': env.cashfreeClientId,
      'x-client-secret': env.cashfreeClientSecret,
      'x-api-version': env.cashfreeApiVersion,
      ...(options.headers || {})
    }
    });
  } catch (cause) {
    const err = httpError(504, 'Cashfree did not respond in time. Please try again.');
    err.cause = cause;
    throw err;
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const err = httpError(502, data.message || data.type || 'Cashfree request failed');
    err.provider = data;
    throw err;
  }
  return data;
}

async function createCashfreeOrder({ orderId, amount, customer }) {
  const body = {
    order_id: orderId,
    order_amount: Number(amount),
    order_currency: 'INR',
    customer_details: {
      customer_id: String(customer.phone || orderId).replace(/\D/g, '').slice(-20),
      customer_name: customer.name,
      customer_email: customer.email || `${customer.phone}@dhenora.in`,
      customer_phone: String(customer.phone).replace(/\D/g, '').slice(-10)
    }
  };
  const returnBase = (env.cashfreeReturnUrl || '').replace(/\/$/, '');
  if (returnBase) {
    // Cashfree replaces {order_id} on redirect back to the storefront.
    const join = returnBase.includes('?') ? '&' : '?';
    body.order_meta = {
      return_url: `${returnBase}${join}order_id={order_id}&cf=1`
    };
  }
  return cashfreeRequest('/orders', { method: 'POST', body: JSON.stringify(body) });
}

async function getCashfreeOrder(orderId) {
  return cashfreeRequest(`/orders/${encodeURIComponent(orderId)}`, { method: 'GET' });
}

async function createCashfreeRefund({ orderId, refundId, amount, reason }) {
  if (!orderId || !refundId || !Number.isFinite(Number(amount)) || Number(amount) <= 0) {
    throw httpError(400, 'Valid order, refund ID and amount are required');
  }
  return cashfreeRequest(`/orders/${encodeURIComponent(orderId)}/refunds`, {
    method: 'POST',
    headers: { 'x-idempotency-key': refundId },
    body: JSON.stringify({
      refund_id: refundId,
      refund_amount: Number(Number(amount).toFixed(2)),
      refund_note: String(reason || 'Customer refund').slice(0, 200)
    })
  });
}

async function getCashfreeRefund(orderId, refundId) {
  return cashfreeRequest(`/orders/${encodeURIComponent(orderId)}/refunds/${encodeURIComponent(refundId)}`, { method: 'GET' });
}

module.exports = { createCashfreeOrder, getCashfreeOrder, createCashfreeRefund, getCashfreeRefund };
