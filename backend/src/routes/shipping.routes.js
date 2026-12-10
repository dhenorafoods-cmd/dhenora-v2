const express = require('express');
const crypto = require('node:crypto');
const { supabase, env } = require('../config/supabase');
const { asyncRoute, httpError } = require('../utils/http');
const { requireAdmin } = require('../middleware/auth');
const shadowfax = require('../services/shadowfax.service');

const router = express.Router();

// Register this private callback URL with the Shadowfax Account Manager.
// Confirm the exact callback JSON key mapping before enabling production callbacks.
// The URL token is private; never expose it in frontend code or public documents.
router.post('/webhook/:secret', asyncRoute(async (req, res) => {
  const secret = String(env.shadowfaxWebhookSecret || '');
  const provided = String(req.params.secret || '');
  if (secret.length < 32) throw httpError(503, 'Set SHADOWFAX_WEBHOOK_SECRET to a random secret of at least 32 characters');
  const expectedBuffer = Buffer.from(secret);
  const providedBuffer = Buffer.from(provided);
  if (expectedBuffer.length !== providedBuffer.length || !crypto.timingSafeEqual(expectedBuffer, providedBuffer)) {
    throw httpError(401, 'Invalid Shadowfax webhook authentication');
  }

  const body = req.body || {};
  const orderDetails = body.order_details || {};
  const orderId = String(body.client_order_id || body.order_id || orderDetails.client_order_id || '').trim();
  const awb = String(body.awb_number || body.awb || body.tracking_id || orderDetails.awb_number || '').trim();
  const statusId = String(body.status_id || body.event || body.status_code || '').trim().toLowerCase();
  const statusText = String(body.status || body.status_display || orderDetails.status_display || 'Shipment updated').trim().slice(0, 160);
  const remarks = String(body.remarks || body.comments || body.cancellation_remarks || '').trim().slice(0, 500);
  const location = String(body.current_location || body.location || '').trim().slice(0, 160);
  const eventTimeRaw = body.last_updated || body.event_timestamp || body.updated_at || body.timestamp || (body.updated_date && body.updated_time ? `${body.updated_date} ${body.updated_time}` : '') || (body.created_date && body.created_time ? `${body.created_date} ${body.created_time}` : '');
  const parsedEventTime = eventTimeRaw ? Date.parse(eventTimeRaw) : NaN;
  const hasProviderTimestamp = Number.isFinite(parsedEventTime);
  const eventTime = hasProviderTimestamp ? new Date(parsedEventTime).toISOString() : new Date().toISOString();
  if (!orderId || !awb || !statusId) throw httpError(400, 'Shadowfax callback must include client_order_id, awb_number and status_id');

  const { data: row, error } = await supabase.from('orders')
    .select('order_id,status,payment_method,order_data,shipping_awb')
    .eq('order_id', orderId).maybeSingle();
  if (error) throw httpError(500, 'Could not locate the DHENORA order for this Shadowfax callback');
  if (!row || !row.shipping_awb || row.shipping_awb !== awb) throw httpError(404, 'Shadowfax callback does not match a booked DHENORA AWB');

  const eventKey = crypto.createHash('sha256').update([orderId, awb, statusId, hasProviderTimestamp ? eventTime : '', statusText, remarks, location].join('|')).digest('hex');
  const { data: priorEvent, error: priorError } = await supabase.from('shadowfax_webhook_events')
    .select('event_key,processed_at').eq('event_key', eventKey).maybeSingle();
  if (priorError) throw httpError(500, 'Could not check Shadowfax callback history');
  if (priorEvent?.processed_at) return res.status(200).json({ ok: true, duplicate: true });
  if (!priorEvent) {
    const { error: insertError } = await supabase.from('shadowfax_webhook_events').insert({
      event_key: eventKey, order_id: orderId, awb_number: awb, status_id: statusId, payload: body
    });
    if (insertError?.code === '23505') {
      const { data: racedEvent, error: racedError } = await supabase.from('shadowfax_webhook_events')
        .select('processed_at').eq('event_key', eventKey).maybeSingle();
      if (racedError) throw httpError(500, 'Could not confirm duplicate Shadowfax callback');
      if (racedEvent?.processed_at) return res.status(200).json({ ok: true, duplicate: true });
    } else if (insertError) throw httpError(500, 'Could not record Shadowfax callback');
  }

  const orderData = row.order_data || {};
  const history = Array.isArray(orderData.statusHistory) ? [...orderData.statusHistory] : [];
  const displayStatus = statusText || statusId;
  const terminalDelivered = statusId === 'delivered' || displayStatus.toLowerCase() === 'delivered';
  const terminalCancelled = ['cancelled', 'canceled', 'cancelled_by_customer'].includes(statusId) || ['cancelled', 'canceled'].includes(displayStatus.toLowerCase());
  const returned = ['rts_d', 'rto_d'].includes(statusId);
  const returnInTransit = ['rts', 'rts_in_process', 'rto', 'rto_nd', 'rts_nd'].includes(statusId);
  const deliveryException = ['cid', 'nc', 'na', 'on_hold', 'ewb_on_hold', 'qc_failed', 'seller_initiated_delay', 'seller_not_contactable', 'pickup_not_attempted', 'pickup_on_hold'].includes(statusId);
  const lost = statusId === 'lost';
  const inTransit = ['assigned_for_pickup', 'assigned_for_seller_pickup', 'ofp', 'picked', 'recd_at_fwd_hub', 'recd_at_fwd_dc', 'received_from_client_warehouse', 'assigned_for_delivery', 'assigned_for_customer_delivery', 'ofd', 'out_for_delivery', 'dispatched', 'reopen_ndr', 'pincode_updated'].includes(statusId);
  const nextOrderStatus = terminalDelivered ? 'Delivered' : terminalCancelled ? 'Cancelled' : returned ? 'Returned' : returnInTransit ? 'Return in transit' : deliveryException ? 'Delivery exception' : lost ? 'Lost' : inTransit ? 'Dispatched' : row.status;
  const event = { eventKey, status: displayStatus, statusId, date: eventTime, location, remarks };
  const existingEvents = Array.isArray(orderData.tracking?.events) ? orderData.tracking.events : [];
  const trackingEvents = existingEvents.some(item => item?.eventKey === eventKey) ? existingEvents : [...existingEvents, event].slice(-50);
  if (nextOrderStatus !== row.status && !history.some(item => item.status === nextOrderStatus && item.date === eventTime)) {
    history.push({ status: nextOrderStatus, date: eventTime });
  }
  const tracking = {
    ...(orderData.tracking || {}), courier: 'Shadowfax', trackingId: awb, awbNumber: awb,
    status: displayStatus, statusId, lastUpdatedAt: eventTime, currentLocation: location,
    remarks, events: trackingEvents
  };
  const updatedOrder = {
    ...orderData, status: nextOrderStatus, statusHistory: history,
    ...(terminalDelivered && String(row.payment_method || '').toUpperCase() === 'COD' ? { paid: true } : {}),
    shippingMode: 'SHADOWFAX', shippingProvider: 'Shadowfax', shippingStatus: statusId, tracking
  };
  const updateValues = {
    status: nextOrderStatus, shipping_status: statusId, shipping_data: body,
    order_data: updatedOrder, updated_at: new Date().toISOString()
  };
  if (terminalDelivered && String(row.payment_method || '').toUpperCase() === 'COD') updateValues.paid = true;
  const { error: updateError } = await supabase.from('orders').update(updateValues).eq('order_id', orderId);
  if (updateError) throw httpError(500, 'Could not save the Shadowfax shipment update');
  const { error: processedError } = await supabase.from('shadowfax_webhook_events')
    .update({ processed_at: new Date().toISOString() }).eq('event_key', eventKey);
  if (processedError) throw httpError(500, 'Shipment updated, but callback receipt could not be marked processed');
  res.status(200).json({ ok: true, orderId, awb, status: displayStatus });
}));

router.use(requireAdmin);

router.get('/serviceability/:pincode', asyncRoute(async (req, res) => {
  const pin = String(req.params.pincode || '').replace(/\D/g, '');
  if (!/^[1-9]\d{5}$/.test(pin)) throw httpError(400, 'Enter a valid six-digit Indian pincode');
  const returnPin = env.shadowfaxOrderType === 'warehouse' || env.shadowfaxReturnType === 'origin' ? env.shadowfaxReturnPincode : env.shadowfaxPickupPincode;
  const result = await shadowfax.checkForwardServiceability({ pickupPincode: env.shadowfaxPickupPincode, returnPincode: returnPin, deliveryPincode: pin });
  res.set('Cache-Control', 'no-store');
  res.json(result);
}));

router.post('/rate-quote', asyncRoute(async (req, res) => {
  const destinationPincode = String(req.body?.destinationPincode || '').replace(/\D/g, '');
  const originPincode = env.shadowfaxPickupPincode;
  const weightKg = Number(req.body?.weightKg);
  const quote = await shadowfax.getForwardRate({ originPincode, destinationPincode, weightKg });
  res.set('Cache-Control', 'no-store');
  res.json(quote);
}));

router.post('/book/:orderId', asyncRoute(async (req, res) => {
  const orderId = String(req.params.orderId || '').trim();
  if (!/^[A-Za-z0-9_-]{5,100}$/.test(orderId)) throw httpError(400, 'Invalid order ID');
  const { data: row, error } = await supabase.from('orders')
    .select('order_id,status,paid,payment_method,total,order_data,shipping_awb,shipping_status')
    .eq('order_id', orderId).maybeSingle();
  if (error) throw httpError(500, 'Could not load order for Shadowfax booking');
  if (!row) throw httpError(404, 'Order not found');
  if (row.status !== 'Packed') throw httpError(409, 'Mark the order as Packed in the admin dashboard before booking Shadowfax');
  if (row.shipping_awb) throw httpError(409, `This order already has Shadowfax AWB ${row.shipping_awb}`);
  if (!row.paid && String(row.payment_method || '').toUpperCase() !== 'COD') {
    throw httpError(409, 'Prepaid order is not marked paid. Verify payment before shipping.');
  }

  const orderData = row.order_data || {};
  if (orderData.requiresCallConfirmation && orderData.callConfirmation?.status !== 'CONFIRMED') {
    throw httpError(409, 'Call the customer and confirm this order in the admin panel before booking Shadowfax.');
  }
  const booking = await shadowfax.createForwardOrder(orderData, req.body?.ewayBillNumber, req.body?.packedWeightKg);
  const bookedAt = new Date().toISOString();
  const tracking = {
    ...(orderData.tracking || {}),
    courier: 'Shadowfax',
    trackingId: booking.awbNumber,
    awbNumber: booking.awbNumber,
    bookedAt,
    status: 'New'
  };
  const updatedOrder = {
    ...orderData,
    shippingMode: 'SHADOWFAX',
    shippingProvider: 'Shadowfax',
    shippingStatus: 'New',
    tracking
  };
  const { error: updateError } = await supabase.from('orders').update({
    shipping_provider: 'Shadowfax',
    shipping_awb: booking.awbNumber,
    shipping_status: 'new',
    shipping_data: booking.providerData,
    order_data: updatedOrder,
    updated_at: bookedAt
  }).eq('order_id', orderId);
  if (updateError) throw httpError(500, 'Shadowfax accepted the shipment, but DHENORA could not save the AWB. Contact support and do not book again.');
  res.status(201).json({ ok: true, orderId, awbNumber: booking.awbNumber, tracking, message: 'Shadowfax shipment booked successfully' });
}));

router.post('/track/:orderId', asyncRoute(async (req, res) => {
  const orderId = String(req.params.orderId || '').trim();
  const { data: row, error } = await supabase.from('orders')
    .select('order_id,status,payment_method,order_data,shipping_awb,shipping_status')
    .eq('order_id', orderId).maybeSingle();
  if (error) throw httpError(500, 'Could not load order tracking record');
  if (!row) throw httpError(404, 'Order not found');
  if (!row.shipping_awb) throw httpError(409, 'This order has no Shadowfax AWB yet');
  const provider = await shadowfax.trackForwardOrder(row.shipping_awb);
  if (String(provider.message || '').toLowerCase() !== 'success' || !provider.order_details) {
    throw httpError(502, provider.message || 'Shadowfax tracking response was incomplete');
  }
  const details = provider.order_details;
  const statusId = String(details.status || details.status_id || '').toLowerCase();
  const statusDisplay = String(details.status_display || details.status || 'Tracking updated');
  const timestamp = new Date().toISOString();
  const orderData = row.order_data || {};
  const history = Array.isArray(orderData.statusHistory) ? [...orderData.statusHistory] : [];
  let orderStatus = row.status;
  if (statusId === 'delivered' || statusDisplay.toLowerCase() === 'delivered') orderStatus = 'Delivered';
  else if (['cancelled', 'canceled', 'cancelled_by_customer'].includes(statusId)) orderStatus = 'Cancelled';
  else if (['rts_d', 'rto_d'].includes(statusId)) orderStatus = 'Returned';
  else if (['rts', 'rts_in_process', 'rto', 'rto_nd', 'rts_nd'].includes(statusId)) orderStatus = 'Return in transit';
  else if (['cid', 'nc', 'na', 'on_hold', 'ewb_on_hold', 'qc_failed', 'seller_initiated_delay', 'seller_not_contactable', 'pickup_not_attempted', 'pickup_on_hold'].includes(statusId)) orderStatus = 'Delivery exception';
  else if (statusId === 'lost') orderStatus = 'Lost';
  else if (['assigned_for_pickup', 'assigned_for_seller_pickup', 'ofp', 'picked', 'recd_at_fwd_hub', 'recd_at_fwd_dc', 'received_from_client_warehouse', 'ofd', 'assigned_for_delivery', 'assigned_for_customer_delivery', 'dispatched', 'reopen_ndr', 'pincode_updated'].includes(statusId)) orderStatus = 'Dispatched';
  if (orderStatus !== row.status && !history.some(x => x.status === orderStatus)) history.push({ status: orderStatus, date: timestamp });
  const tracking = {
    ...(orderData.tracking || {}), courier: 'Shadowfax', trackingId: row.shipping_awb,
    awbNumber: row.shipping_awb, status: statusDisplay, statusId,
    lastUpdatedAt: timestamp,
    events: Array.isArray(provider.tracking_details) ? provider.tracking_details.slice(-30) : []
  };
  const updatedOrder = {
    ...orderData, status: orderStatus, statusHistory: history,
    ...(orderStatus === 'Delivered' && String(row.payment_method).toUpperCase() === 'COD' ? { paid: true } : {}),
    shippingMode: 'SHADOWFAX', shippingProvider: 'Shadowfax', shippingStatus: statusId || statusDisplay, tracking
  };
  const { error: updateError } = await supabase.from('orders').update({
    status: orderStatus,
    ...(orderStatus === 'Delivered' && String(row.payment_method).toUpperCase() === 'COD' ? { paid: true } : {}),
    shipping_status: statusId || statusDisplay,
    shipping_data: provider,
    order_data: updatedOrder,
    updated_at: timestamp
  }).eq('order_id', orderId);
  if (updateError) throw httpError(500, 'Could not save Shadowfax tracking update');
  res.set('Cache-Control', 'no-store');
  res.json({ ok: true, order: updatedOrder, provider });
}));

router.post('/cancel/:orderId', asyncRoute(async (req, res) => {
  const orderId = String(req.params.orderId || '').trim();
  const { data: row, error } = await supabase.from('orders')
    .select('order_id,status,order_data,shipping_awb')
    .eq('order_id', orderId).maybeSingle();
  if (error) throw httpError(500, 'Could not load order');
  if (!row) throw httpError(404, 'Order not found');
  if (!row.shipping_awb) throw httpError(409, 'No Shadowfax shipment exists for this order');
  if (row.status === 'Delivered' || row.status === 'Cancelled') throw httpError(409, 'Delivered or cancelled orders cannot be cancelled again');
  const provider = await shadowfax.cancelForwardOrder(row.shipping_awb, orderId, req.body?.remarks);
  const cancellationMessage = String(provider.message || provider.responseMsg || '').trim();
  if (Number(provider.responseCode || 0) >= 400 || /fail|reject|error/i.test(cancellationMessage) || (cancellationMessage && !/success|accepted|cancel/i.test(cancellationMessage))) {
    throw httpError(409, cancellationMessage || 'Shadowfax did not confirm cancellation');
  }
  const timestamp = new Date().toISOString();
  const orderData = row.order_data || {};
  const history = Array.isArray(orderData.statusHistory) ? [...orderData.statusHistory] : [];
  history.push({ status: 'Cancelled', date: timestamp });
  const updatedOrder = { ...orderData, status: 'Cancelled', statusHistory: history, shippingStatus: 'cancelled', tracking: { ...(orderData.tracking || {}), status: 'Cancelled', lastUpdatedAt: timestamp } };
  const { error: updateError } = await supabase.from('orders').update({ status: 'Cancelled', shipping_status: 'cancelled', shipping_data: provider, order_data: updatedOrder, updated_at: timestamp }).eq('order_id', orderId);
  if (updateError) throw httpError(500, 'Shadowfax cancellation returned success, but DHENORA could not save the update');
  res.json({ ok: true, message: cancellationMessage || 'Shadowfax cancellation accepted', order: updatedOrder });
}));

module.exports = router;
