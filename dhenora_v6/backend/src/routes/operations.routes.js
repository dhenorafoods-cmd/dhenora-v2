const express = require('express');
const { z } = require('zod');
const crypto = require('node:crypto');
const { supabase } = require('../config/supabase');
const { asyncRoute, httpError } = require('../utils/http');
const { requireAuth, requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.post('/support/tickets', requireAuth, asyncRoute(async (req, res) => {
  const schema = z.object({
    subject: z.string().trim().min(4).max(120),
    category: z.enum(['Order','Payment','Wallet','Delivery','Product','Other']).default('Other'),
    message: z.string().trim().min(10).max(3000)
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) throw httpError(400, 'Enter a subject and a message of at least 10 characters');
  const { data: customer, error: customerError } = await supabase.from('customers')
    .select('id,name,phone').eq('id', req.auth.sub).maybeSingle();
  if (customerError || !customer) throw httpError(401, 'Customer account is no longer available');
  const { data: ticket, error } = await supabase.from('support_tickets').insert({
    customer_id: customer.id, customer_name: customer.name, customer_phone: customer.phone,
    subject: parsed.data.subject, category: parsed.data.category
  }).select('*').single();
  if (error) throw httpError(500, 'Could not create support ticket');
  const { error: messageError } = await supabase.from('support_messages').insert({
    ticket_id: ticket.id, sender_role: 'customer', message: parsed.data.message
  });
  if (messageError) throw httpError(500, 'Ticket created but message could not be saved; contact support with ticket ID ' + ticket.id);
  res.status(201).json({ ticket });
}));

router.get('/support/tickets', requireAuth, asyncRoute(async (req, res) => {
  const { data, error } = await supabase.from('support_tickets').select('*')
    .eq('customer_id', req.auth.sub).order('created_at', { ascending: false }).limit(100);
  if (error) throw httpError(500, 'Could not load support tickets');
  res.json({ tickets: data || [] });
}));

router.get('/support/tickets/:id/messages', requireAuth, asyncRoute(async (req, res) => {
  const { data: ticket, error: ticketError } = await supabase.from('support_tickets')
    .select('id,customer_id').eq('id', req.params.id).maybeSingle();
  if (ticketError || !ticket || ticket.customer_id !== req.auth.sub) throw httpError(404, 'Support ticket not found');
  const { data, error } = await supabase.from('support_messages').select('id,sender_role,message,created_at')
    .eq('ticket_id', ticket.id).order('created_at');
  if (error) throw httpError(500, 'Could not load ticket messages');
  res.json({ messages: data || [] });
}));

router.post('/support/tickets/:id/messages', requireAuth, asyncRoute(async (req, res) => {
  const message = String(req.body?.message || '').trim();
  if (message.length < 2 || message.length > 3000) throw httpError(400, 'Message must contain 2–3000 characters');
  const { data: ticket, error: ticketError } = await supabase.from('support_tickets')
    .select('id,customer_id,status').eq('id', req.params.id).maybeSingle();
  if (ticketError || !ticket || ticket.customer_id !== req.auth.sub) throw httpError(404, 'Support ticket not found');
  if (ticket.status === 'Closed') throw httpError(400, 'This ticket is closed');
  const { error } = await supabase.from('support_messages').insert({
    ticket_id: ticket.id, sender_role: 'customer', message
  });
  if (error) throw httpError(500, 'Could not save your message');
  await supabase.from('support_tickets').update({
    updated_at: new Date().toISOString(),
    status: ticket.status === 'Resolved' ? 'Open' : ticket.status
  }).eq('id', ticket.id);
  res.status(201).json({ ok: true });
}));

// Scoped to /admin: a bare router.use(requireAdmin) mounted at /api turned every unknown /api path into a 401.
router.use('/admin', requireAdmin);

router.get('/admin/support/tickets', asyncRoute(async (_req, res) => {
  const { data, error } = await supabase.from('support_tickets').select('*')
    .order('updated_at', { ascending: false }).limit(300);
  if (error) throw httpError(500, 'Could not load support tickets');
  res.json({ tickets: data || [] });
}));

router.get('/admin/support/tickets/:id/messages', asyncRoute(async (req, res) => {
  const { data: ticket, error: ticketError } = await supabase.from('support_tickets')
    .select('id').eq('id', req.params.id).maybeSingle();
  if (ticketError || !ticket) throw httpError(404, 'Support ticket not found');
  const { data, error } = await supabase.from('support_messages').select('id,sender_role,message,created_at')
    .eq('ticket_id', ticket.id).order('created_at');
  if (error) throw httpError(500, 'Could not load ticket messages');
  res.json({ messages: data || [] });
}));

router.post('/admin/support/tickets/:id/messages', asyncRoute(async (req, res) => {
  const message = String(req.body?.message || '').trim();
  if (message.length < 2 || message.length > 3000) throw httpError(400, 'Message must contain 2–3000 characters');
  const { data: ticket, error: lookupError } = await supabase.from('support_tickets')
    .select('id').eq('id', req.params.id).maybeSingle();
  if (lookupError || !ticket) throw httpError(404, 'Support ticket not found');
  const { error } = await supabase.from('support_messages').insert({ ticket_id: ticket.id, sender_role: 'admin', message });
  if (error) throw httpError(500, 'Could not save support reply');
  await supabase.from('support_tickets').update({ updated_at: new Date().toISOString(), status: 'In progress' }).eq('id', ticket.id);
  res.status(201).json({ ok: true });
}));

router.patch('/admin/support/tickets/:id', asyncRoute(async (req, res) => {
  const status = String(req.body?.status || '');
  if (!['Open','In progress','Resolved','Closed'].includes(status)) throw httpError(400, 'Invalid support ticket status');
  const { data, error } = await supabase.from('support_tickets').update({ status, updated_at: new Date().toISOString() })
    .eq('id', req.params.id).select('id,status').maybeSingle();
  if (error || !data) throw httpError(404, 'Support ticket not found');
  res.json({ ticket: data });
}));

router.get('/admin/batches', asyncRoute(async (_req, res) => {
  const { data, error } = await supabase.from('product_batches').select('*')
    .order('best_before_date', { ascending: true }).limit(1000);
  if (error) throw httpError(500, 'Could not load product batches');
  res.json({ batches: data || [] });
}));

router.post('/admin/batches', asyncRoute(async (req, res) => {
  const schema = z.object({
    productId: z.string().trim().min(1).max(100),
    batchNumber: z.string().trim().min(3).max(80),
    supplier: z.string().trim().max(160).optional(),
    manufacturingDate: z.string().date().optional(),
    packedDate: z.string().date().optional(),
    bestBeforeDate: z.string().date().optional(),
    quantity: z.number().int().min(0).max(100000),
    qualityDocumentUrl: z.string().url().optional(),
    notes: z.string().max(1000).optional()
  });
  const parsed = schema.safeParse(req.body || {});
  if (!parsed.success) throw httpError(400, 'Batch details are invalid');
  const x = parsed.data;
  if (x.manufacturingDate && x.bestBeforeDate && x.bestBeforeDate < x.manufacturingDate) throw httpError(400, 'Best-before date cannot be before manufacturing date');
  const { data, error } = await supabase.from('product_batches').insert({
    product_id: x.productId, batch_number: x.batchNumber, supplier: x.supplier || null,
    manufacturing_date: x.manufacturingDate || null, packed_date: x.packedDate || null,
    best_before_date: x.bestBeforeDate || null, quantity_received: x.quantity,
    quantity_available: x.quantity, quality_document_url: x.qualityDocumentUrl || null,
    notes: x.notes || null
  }).select('*').single();
  if (error) {
    if (error.code === '23505') throw httpError(409, 'Batch number already exists');
    throw httpError(500, 'Could not create product batch');
  }
  if (x.quantity > 0) {
    const { error: movementError } = await supabase.from('inventory_movements').insert({
      product_id: x.productId, batch_id: data.id, movement_type: 'RECEIPT',
      quantity: x.quantity, reference: x.batchNumber, reason: 'Opening batch receipt'
    });
    if (movementError) throw httpError(500, 'Batch created but inventory movement could not be recorded');
  }
  res.status(201).json({ batch: data });
}));

router.post('/admin/wallet/expire-due', asyncRoute(async (_req, res) => {
  const { data, error } = await supabase.rpc('expire_dhenora_wallet_credits');
  if (error) throw httpError(500, 'Could not expire due wallet credits');
  res.json({ ok: true, expiredLots: Number(data || 0) });
}));

module.exports = router;
