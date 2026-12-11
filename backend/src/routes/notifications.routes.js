const express = require('express');
const { z } = require('zod');
const { env } = require('../config/supabase');
const { asyncRoute, httpError } = require('../utils/http');
const { optionalAuth, requireAuth, requireAdmin } = require('../middleware/auth');
const svc = require('../services/notification.service');

// ---- Customer / visitor: /api/notifications ------------------------------
const customer = express.Router();
const customerId = (req) => (req.auth && req.auth.role === 'customer' ? req.auth.sub : null);

customer.get('/config', (_req, res) => {
  res.set('Cache-Control', 'public, max-age=300');
  res.json({ pushEnabled: svc.pushReady(), vapidPublicKey: env.vapidPublicKey || '' });
});
customer.get('/', optionalAuth, asyncRoute(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(await svc.listForCustomer(customerId(req)));
}));
customer.post('/read', requireAuth, asyncRoute(async (req, res) => {
  res.json(await svc.markRead({ audience: 'customer', customerId: req.auth.sub, ids: req.body?.ids, all: Boolean(req.body?.all) }));
}));
customer.post('/push/subscribe', optionalAuth, asyncRoute(async (req, res) => {
  if (!svc.pushReady()) throw httpError(503, 'Push notifications are not enabled on the server yet');
  res.json(await svc.saveSubscription({ audience: 'customer', customerId: customerId(req), subscription: req.body?.subscription, userAgent: req.get('user-agent') }));
}));
customer.post('/push/unsubscribe', asyncRoute(async (req, res) => {
  res.json(await svc.removeSubscription(req.body?.endpoint));
}));

// ---- Admin: /api/admin/notifications -------------------------------------
const admin = express.Router();
admin.use(requireAdmin);
admin.get('/', asyncRoute(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(await svc.listAdmin({ limit: Number(req.query.limit) || 50 }));
}));
admin.post('/read', asyncRoute(async (req, res) => {
  res.json(await svc.markRead({ audience: 'admin', ids: req.body?.ids, all: Boolean(req.body?.all) }));
}));
admin.post('/push/subscribe', asyncRoute(async (req, res) => {
  if (!svc.pushReady()) throw httpError(503, 'Push notifications are not enabled on the server yet (set VAPID keys on Render)');
  res.json(await svc.saveSubscription({ audience: 'admin', subscription: req.body?.subscription, userAgent: req.get('user-agent') }));
}));
admin.post('/push/unsubscribe', asyncRoute(async (req, res) => { res.json(await svc.removeSubscription(req.body?.endpoint)); }));

const campaignSchema = z.object({
  kind: z.enum(['campaign', 'offer', 'announcement']).default('campaign'),
  title: z.string().trim().min(3).max(100),
  body: z.string().trim().min(3).max(300),
  link: z.string().trim().max(300).optional().default(''),
  audience: z.enum(['all', 'members', 'buyers', 'new']).default('all')
});
admin.get('/campaigns', asyncRoute(async (_req, res) => { res.json({ campaigns: await svc.listCampaigns() }); }));
admin.post('/campaigns', asyncRoute(async (req, res) => {
  const parsed = campaignSchema.safeParse(req.body || {});
  if (!parsed.success) throw httpError(400, 'Enter a title (3+ characters) and a message (3-300 characters)');
  res.status(201).json({ ok: true, campaign: await svc.sendCampaign(parsed.data) });
}));
admin.delete('/campaigns/:id', asyncRoute(async (req, res) => {
  if (!/^[0-9a-f-]{36}$/i.test(req.params.id)) throw httpError(400, 'Invalid campaign id');
  res.json(await svc.deleteCampaign(req.params.id));
}));

module.exports = { customer, admin };
