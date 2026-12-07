const express = require('express');
const { supabase } = require('../config/supabase');
const { asyncRoute, httpError } = require('../utils/http');
const { optionalAuth, requireAuth } = require('../middleware/auth');
const { placeOrder } = require('../services/order.service');

const router = express.Router();

router.post('/create', optionalAuth, asyncRoute(async (req, res) => {
  const order = await placeOrder({ body: req.body, auth: req.auth });
  res.status(201).json({ ok: true, order });
}));

router.get('/mine', requireAuth, asyncRoute(async (req, res) => {
  const { data, error } = await supabase.from('orders').select('order_data').eq('customer_id', req.auth.sub).order('created_at', { ascending: false }).limit(100);
  if (error) throw httpError(500, 'Could not load your orders');
  res.json({ orders: (data || []).map(x => x.order_data) });
}));

router.get('/track', asyncRoute(async (req, res) => {
  const orderId = String(req.query.orderId || '').trim();
  const phone = String(req.query.phone || '').replace(/\D/g, '').slice(-10);
  if (!orderId || !/^[6-9]\d{9}$/.test(phone)) throw httpError(400, 'Enter order ID and registered mobile number');
  const { data, error } = await supabase.from('orders').select('order_data,customer_phone').eq('order_id', orderId).maybeSingle();
  if (error) throw httpError(500, 'Could not track order');
  if (!data || data.customer_phone !== phone) throw httpError(404, 'Order not found. Check the order ID and phone number.');
  const order = data.order_data;
  res.set('Cache-Control', 'no-store');
  res.json({ order: { id: order.id, date: order.date, status: order.status, statusHistory: order.statusHistory || [], shippingMode: order.shippingMode, shippingProvider: order.shippingProvider, shippingStatus: order.shippingStatus, tracking: order.tracking || null, total: order.total } });
}));

module.exports = router;
