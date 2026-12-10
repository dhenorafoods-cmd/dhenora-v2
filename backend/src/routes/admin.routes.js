const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('node:crypto');
const { z } = require('zod');
const { env, supabase } = require('../config/supabase');
const { asyncRoute, httpError } = require('../utils/http');
const { requireAdmin } = require('../middleware/auth');
const shadowfax = require('../services/shadowfax.service');
const { getAdminState, saveAdminState, getOrdersForAdmin, saveOrdersFromAdmin } = require('../services/state.service');
const { createCashfreeRefund, getCashfreeRefund } = require('../services/cashfree.service');
const { uploadDataUrl, cloudinaryConfigured } = require('../services/cloudinary.service');

const router = express.Router();
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
// Reject malformed ids up front so the database does not answer with a 500 for a bad uuid.
const uuidParam = (name) => (req, _res, next) => (UUID_RE.test(String(req.params[name] || '')) ? next() : next(httpError(400, 'Invalid identifier')));
async function validateAdminPassword(body) {
  const email = String(body?.email || '').trim().toLowerCase();
  const password = String(body?.password || '');
  if (email !== env.adminEmail || !(await bcrypt.compare(password, env.adminPasswordHash))) throw httpError(401, 'Invalid admin email or password');
  return email;
}


function base32Encode(buffer) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0, value = 0, output = '';
  for (const byte of buffer) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { output += alphabet[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits) output += alphabet[(value << (5 - bits)) & 31];
  return output;
}
function base32Decode(input) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = 0, value = 0; const out = [];
  for (const char of String(input).replace(/=+$/,'').toUpperCase()) {
    const n = alphabet.indexOf(char);
    if (n < 0) throw httpError(400, 'Invalid authenticator secret');
    value = (value << 5) | n; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}
function verifyTotp(secret, token) {
  if (!/^\d{6}$/.test(String(token || ''))) return false;
  const counter = Math.floor(Date.now() / 30000);
  const key = base32Decode(secret);
  for (let offset = -1; offset <= 1; offset++) {
    const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(counter + offset));
    const hmac = crypto.createHmac('sha1', key).update(msg).digest();
    const index = hmac[hmac.length - 1] & 0x0f;
    const code = ((hmac[index] & 0x7f) << 24) | ((hmac[index+1] & 0xff) << 16) |
      ((hmac[index+2] & 0xff) << 8) | (hmac[index+3] & 0xff);
    if (String(code % 1000000).padStart(6, '0') === String(token)) return true;
  }
  return false;
}
function adminSecretKey() {
  return crypto.createHash('sha256').update(env.jwtSecret + ':dhenora-admin-totp').digest();
}
function encryptSecret(secret) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', adminSecretKey(), iv);
  const body = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  return [iv.toString('base64'), cipher.getAuthTag().toString('base64'), body.toString('base64')].join('.');
}
function decryptSecret(value) {
  const [iv, tag, body] = String(value).split('.');
  const decipher = crypto.createDecipheriv('aes-256-gcm', adminSecretKey(), Buffer.from(iv,'base64'));
  decipher.setAuthTag(Buffer.from(tag,'base64'));
  return Buffer.concat([decipher.update(Buffer.from(body,'base64')),decipher.final()]).toString('utf8');
}
function adminToken(email) {
  return jwt.sign({ sub: 'dhenora-admin', role: 'admin', email }, env.jwtSecret, { expiresIn: '8h' });
}

// First login requires enrollment; subsequent logins require a valid 6-digit TOTP.
router.post('/login', asyncRoute(async (req, res) => {
  const email = await validateAdminPassword(req.body);
  // Authenticator step is optional: skipped unless ADMIN_MFA_REQUIRED=true on the API. The password is always checked above.
  if (!env.adminMfaRequired) {
    res.set('Cache-Control','no-store');
    return res.json({ token:adminToken(email), admin:{ email, role:'admin' }, expiresIn:'8h', mfaEnabled:false });
  }
  const { data: security, error } = await supabase.from('admin_security')
    .select('totp_secret_enc,enabled_at').eq('id','primary').maybeSingle();
  if (error) throw httpError(500, 'Could not load admin MFA settings');
  if (!security?.enabled_at || !security?.totp_secret_enc) {
    const setupToken = jwt.sign({ sub:'dhenora-admin-setup', role:'admin_setup', email }, env.jwtSecret, { expiresIn:'10m' });
    res.set('Cache-Control','no-store');
    return res.json({ setupRequired:true, setupToken, admin:{ email, role:'admin' } });
  }
  if (!verifyTotp(decryptSecret(security.totp_secret_enc), req.body?.totpCode)) {
    return res.status(401).json({ error:'Enter the current 6-digit Google Authenticator code.', mfaRequired:true });
  }
  res.set('Cache-Control','no-store');
  res.json({ token:adminToken(email), admin:{ email, role:'admin' }, expiresIn:'8h' });
}));

router.post('/mfa/setup', asyncRoute(async (req,res) => {
  const token = String(req.get('authorization') || '').replace(/^Bearer\s+/i,'');
  let claims;
  try { claims = jwt.verify(token,env.jwtSecret); } catch { throw httpError(401,'Admin setup session expired. Sign in again.'); }
  if (claims.role !== 'admin_setup') throw httpError(403,'Admin MFA setup is not available for this session');
  const { data: security, error } = await supabase.from('admin_security').select('enabled_at').eq('id','primary').maybeSingle();
  if (error) throw httpError(500,'Could not load MFA settings');
  if (security?.enabled_at) throw httpError(409,'Admin MFA is already enabled');
  const secret = base32Encode(crypto.randomBytes(20));
  const encrypted = encryptSecret(secret);
  const { error: saveError } = await supabase.from('admin_security').upsert({
    id:'primary', pending_secret_enc:encrypted, pending_email:claims.email, updated_at:new Date().toISOString()
  },{onConflict:'id'});
  if (saveError) throw httpError(500,'Could not save MFA setup');
  const issuer = 'DHENORA';
  const label = encodeURIComponent(`${issuer}:${claims.email}`);
  const uri = `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
  res.set('Cache-Control','no-store');
  res.json({ secret, provisioningUri:uri, message:'Add this account manually in Google Authenticator, then verify the 6-digit code.' });
}));

router.post('/mfa/verify-setup', asyncRoute(async (req,res) => {
  const token = String(req.get('authorization') || '').replace(/^Bearer\s+/i,'');
  let claims;
  try { claims = jwt.verify(token,env.jwtSecret); } catch { throw httpError(401,'Admin setup session expired. Sign in again.'); }
  if (claims.role !== 'admin_setup') throw httpError(403,'Admin MFA setup is not available');
  const { data: security, error } = await supabase.from('admin_security').select('pending_secret_enc,pending_email').eq('id','primary').maybeSingle();
  if (error || !security?.pending_secret_enc || security.pending_email !== claims.email) throw httpError(409,'Start MFA setup again');
  const secret = decryptSecret(security.pending_secret_enc);
  if (!verifyTotp(secret,req.body?.totpCode)) throw httpError(400,'Authenticator code is incorrect. Check your device time and try again.');
  const { error: updateError } = await supabase.from('admin_security').update({
    totp_secret_enc:security.pending_secret_enc,pending_secret_enc:null,pending_email:null,
    enabled_at:new Date().toISOString(),updated_at:new Date().toISOString()
  }).eq('id','primary');
  if (updateError) throw httpError(500,'Could not enable admin MFA');
  res.set('Cache-Control','no-store');
  res.json({ token:adminToken(claims.email),admin:{email:claims.email,role:'admin'},expiresIn:'8h',mfaEnabled:true });
}));

router.use(requireAdmin);

router.post('/media/cloudinary', asyncRoute(async (req, res) => {
  const uploaded = await uploadDataUrl(env, req.body?.dataUrl, 'dhenora/products');
  res.set('Cache-Control', 'no-store');
  res.json(uploaded);
}));

// System configuration is owner-only. The current deployment has one ADMIN_EMAIL owner;
// team/staff accounts are not enabled in this build. Secrets are never returned or stored here.
function requireSystemOwner(req, _res, next) {
  if (String(req.auth?.email || '').toLowerCase() !== env.adminEmail) return next(httpError(403, 'Only the DHENORA account owner can access system configuration.'));
  next();
}
router.get('/system-config/status', requireSystemOwner, asyncRoute(async (_req, res) => {
  const { error: dbError } = await supabase.from('store_state').select('key').limit(1);
  res.set('Cache-Control', 'no-store');
  res.json({
    access: { role: 'owner', teamAccountsEnabled: false },
    runtime: { environment: env.nodeEnv, frontendUrl: env.frontendBaseUrl },
    services: {
      database: { configured: Boolean(env.supabaseUrl && env.supabaseServiceRoleKey), connected: !dbError },
      cashfree: { configured: Boolean(env.cashfreeClientId && env.cashfreeClientSecret), webhookConfigured: Boolean(env.cashfreeWebhookSecret), environment: env.cashfreeEnv },
      shadowfax: { ...shadowfax.configStatus() },
      email: { configured: Boolean(env.resendApiKey), senderConfigured: Boolean(env.resendFromEmail) },
      google: { setupLocation: 'Frontend js/config.js; public Client ID only' },
      cloudinary: { configured: cloudinaryConfigured(env), cloudNameSet: Boolean(env.cloudinaryCloudName) }
    },
    secretPolicy: 'Credential values are held in Render environment variables and are never returned by this endpoint.'
  });
}));
router.post('/system-config/test/:provider', requireSystemOwner, asyncRoute(async (req, res) => {
  const provider = String(req.params.provider || '').toLowerCase();
  let result;
  if (provider === 'database') {
    const { error } = await supabase.from('store_state').select('key').limit(1);
    if (error) throw httpError(502, 'Supabase connection failed. Check backend logs and Render environment configuration.');
    result = { ok: true, message: 'Supabase query succeeded.' };
  } else if (provider === 'cashfree') {
    if (!env.cashfreeClientId || !env.cashfreeClientSecret) throw httpError(503, 'Cashfree credentials are missing in Render.');
    const host = env.cashfreeEnv === 'production' ? 'https://api.cashfree.com/pg' : 'https://sandbox.cashfree.com/pg';
    const response = await fetch(`${host}/orders/DHENORA-CONNECTION-CHECK`, { method: 'GET', headers: { 'x-client-id': env.cashfreeClientId, 'x-client-secret': env.cashfreeClientSecret, 'x-api-version': env.cashfreeApiVersion, Accept: 'application/json' }, signal: AbortSignal.timeout(15000) });
    if ([401, 403].includes(response.status)) throw httpError(502, 'Cashfree rejected the configured credentials. Verify the environment and keys in Render.');
    if (![200, 404].includes(response.status)) throw httpError(502, `Cashfree connection check returned HTTP ${response.status}.`);
    result = { ok: true, message: 'Cashfree accepted the credentials. The check used a read-only lookup for a non-existent test order; no payment was created.', environment: env.cashfreeEnv };
  } else if (provider === 'cloudinary') {
    if (!cloudinaryConfigured(env)) throw httpError(503, 'Cloudinary credentials are missing in Render.');
    const auth = Buffer.from(`${env.cloudinaryApiKey}:${env.cloudinaryApiSecret}`).toString('base64');
    const response = await fetch(`https://api.cloudinary.com/v1_1/${encodeURIComponent(env.cloudinaryCloudName)}/resources/image?max_results=1`, {
      headers: { Authorization: `Basic ${auth}` },
      signal: AbortSignal.timeout(15000)
    });
    if ([401, 403].includes(response.status)) throw httpError(502, 'Cloudinary rejected the configured API key or secret.');
    if (!response.ok) throw httpError(502, `Cloudinary connection check returned HTTP ${response.status}.`);
    result = { ok: true, message: 'Cloudinary accepted the credentials. No image was uploaded.' };
  } else if (provider === 'shadowfax') {
    result = await shadowfax.testConnection();
  } else {
    throw httpError(400, 'Unsupported connection test.');
  }
  await supabase.from('audit_logs').insert({ actor_role: 'owner', actor_id: req.auth.email, action: 'system_config.connection_test', entity_type: 'integration', entity_id: provider, details: { ok: true } });
  res.set('Cache-Control', 'no-store');
  res.json(result);
}));
// Central integration registry. Provider secrets stay in Render environment variables;
// only owner-controlled enable flags and non-secret status are stored in Supabase.
const INTEGRATION_KEYS = ['cashfree','shadowfax','email','whatsapp','analytics','aiSupport','gst','marketing','inventory','loyalty'];
const INTEGRATION_DEFAULTS = Object.fromEntries(INTEGRATION_KEYS.map(key => [key, ['marketing','inventory','loyalty'].includes(key)]));
function integrationAvailability() {
  return {
    cashfree: Boolean(env.cashfreeClientId && env.cashfreeClientSecret),
    shadowfax: Boolean(shadowfax.configStatus().configured),
    email: Boolean(env.resendApiKey && env.resendFromEmail),
    whatsapp: Boolean(env.whatsappPhoneNumberId && env.whatsappAccessToken),
    analytics: Boolean(env.ga4MeasurementId || env.metaPixelId),
    aiSupport: Boolean(env.openaiApiKey),
    gst: Boolean(env.gstin),
    marketing: true,
    inventory: true,
    loyalty: true
  };
}
router.get('/integrations/manage', requireSystemOwner, asyncRoute(async (_req, res) => {
  const { data, error } = await supabase.from('store_state').select('value').eq('key','integration_settings').maybeSingle();
  if (error) throw httpError(500, 'Could not load integration controls');
  const enabled = { ...INTEGRATION_DEFAULTS, ...(data?.value || {}) };
  const available = integrationAvailability();
  res.set('Cache-Control','no-store');
  res.json({ enabled, available, providers: {
    cashfree: { label:'Cashfree Payments', environment:env.cashfreeEnv, webhook: Boolean(env.cashfreeWebhookSecret) },
    shadowfax: { label:'Shadowfax Shipping', environment:env.shadowfaxEnv, webhook: Boolean(env.shadowfaxWebhookSecret) },
    email: { label:'Resend Email', sender: Boolean(env.resendFromEmail) },
    whatsapp: { label:'WhatsApp Business Cloud API', configured:available.whatsapp },
    analytics: { label:'Google Analytics 4 / Meta Pixel', ga4: Boolean(env.ga4MeasurementId), meta: Boolean(env.metaPixelId) },
    aiSupport: { label:'AI Customer Support', configured:available.aiSupport },
    gst: { label:'GST Invoicing', gstinConfigured:available.gst, invoicePrefix:env.gstInvoicePrefix },
    marketing: { label:'Campaigns & Referrals', native:true },
    inventory: { label:'Inventory Management', native:true },
    loyalty: { label:'DHENORA Plus & Wallet', native:true }
  }});
}));
router.put('/integrations/manage', requireSystemOwner, asyncRoute(async (req, res) => {
  const input = req.body?.enabled;
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw httpError(400, 'Provide an enabled object');
  const available = integrationAvailability();
  const next = {};
  for (const key of INTEGRATION_KEYS) {
    const value = input[key];
    if (typeof value !== 'boolean') throw httpError(400, `Invalid enabled value for ${key}`);
    if (value && !available[key]) throw httpError(409, `${key} is not configured. Add its credentials/settings in Render before enabling it.`);
    next[key] = value;
  }
  const { error } = await supabase.from('store_state').upsert({ key:'integration_settings', value:next, updated_at:new Date().toISOString() }, { onConflict:'key' });
  if (error) throw httpError(500, 'Could not save integration controls');
  await supabase.from('audit_logs').insert({ actor_role:'owner', actor_id:req.auth.email, action:'integrations.settings_updated', entity_type:'integration', entity_id:'registry', details:{ enabled:next } });
  res.set('Cache-Control','no-store');
  res.json({ ok:true, enabled:next });
}));

router.get('/integrations/status', asyncRoute(async (_req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({
    payments: { provider: 'Cashfree', configured: Boolean(env.cashfreeClientId && env.cashfreeClientSecret), webhookConfigured: Boolean(env.cashfreeWebhookSecret), environment: env.cashfreeEnv },
    shipping: { provider: 'Shadowfax', ...shadowfax.configStatus(), webhookConfigured: Boolean(env.shadowfaxWebhookSecret) },
    localDelivery: { latitude: env.storeLocationLatitude, longitude: env.storeLocationLongitude, radiusKm: env.localDeliveryRadiusKm },
    passwordReset: { frontendConfigured: Boolean(env.frontendBaseUrl), queueEnabled: true }
  });
}));
router.get('/state', asyncRoute(async (_req, res) => res.json(await getAdminState())));
router.put('/state/:key', asyncRoute(async (req, res) => {
  const key = String(req.params.key);
  if (!['store', 'products', 'admin', 'content', 'coupons', 'collections', 'giftcards', 'preferences'].includes(key)) {
    throw httpError(400, 'Unknown admin state section');
  }
  await saveAdminState(key, req.body?.value);
  res.json({ ok: true, key });
}));
router.get('/orders', asyncRoute(async (_req, res) => res.json({ orders: await getOrdersForAdmin() })));
router.put('/orders', asyncRoute(async (req, res) => {
  await saveOrdersFromAdmin(req.body?.orders);
  res.json({ ok: true });
}));
router.delete('/orders/:id', asyncRoute(async (req, res) => {
  const orderId = String(req.params.id || '').trim();
  if (!/^DRAFT-[A-Za-z0-9_-]{3,40}$/i.test(orderId)) throw httpError(400, 'Only draft orders can be deleted here');
  const { data, error } = await supabase.from('orders').delete().eq('order_id', orderId).eq('status', 'Draft').select('order_id').maybeSingle();
  if (error) throw httpError(500, 'Could not delete draft order');
  if (!data) throw httpError(404, 'Draft order was not found or is no longer a draft');
  res.json({ ok: true, orderId });
}));
router.post('/orders/:orderId/call-confirmation', asyncRoute(async (req, res) => {
  const orderId = String(req.params.orderId || '').trim();
  if (!/^[A-Za-z0-9_-]{5,100}$/.test(orderId)) throw httpError(400, 'Invalid order ID');
  const decision = String(req.body?.decision || '').toUpperCase();
  if (!['CONFIRM', 'REJECT'].includes(decision)) throw httpError(400, 'Decision must be CONFIRM or REJECT');
  const note = String(req.body?.note || '').trim().slice(0, 500);
  const { data, error } = await supabase.rpc('resolve_dhenora_call_confirmation', {
    p_order_id: orderId, p_decision: decision, p_note: note, p_actor: req.auth?.email || 'admin'
  });
  if (error) {
    const msg = error.message || '';
    if (msg.includes('not found')) throw httpError(404, 'Order not found');
    if (msg.includes('not pending')) throw httpError(409, 'This order is not waiting for a confirmation call');
    throw httpError(500, 'Could not save the confirmation');
  }
  res.json({ ok: true, order: data });
}));
router.patch('/withdrawals/:id', uuidParam('id'), asyncRoute(async (req, res) => {
  const status = String(req.body?.status || 'Transferred');
  const utr = String(req.body?.utr || '').trim().slice(0, 100);
  if (!['Transferred', 'Rejected'].includes(status)) throw httpError(400, 'Unsupported withdrawal status');
  const { data, error } = await supabase.rpc('complete_dhenora_withdrawal', {
    p_withdrawal_id: req.params.id,
    p_status: status,
    p_utr: utr
  });
  if (error) {
    if ((error.message || '').includes('not pending')) throw httpError(409, 'This withdrawal is no longer pending');
    if ((error.message || '').includes('wallet balance')) throw httpError(409, 'Customer wallet balance is insufficient for this payout');
    throw httpError(500, 'Could not complete the withdrawal update');
  }
  const withdrawal = Array.isArray(data) ? data[0] : data;
  res.json({ ok: true, withdrawal });
}));


router.get('/password-resets', asyncRoute(async (_req, res) => {
  res.set('Cache-Control', 'no-store');
  const { data: resets, error } = await supabase.from('password_reset_tokens')
    .select('id,customer_id,expires_at,used_at,invalidated_at,created_at,whatsapp_opened_at,whatsapp_sent_at,reset_url_encrypted')
    .order('created_at', { ascending: false }).limit(100);
  if (error) throw httpError(500, 'Could not load password reset requests');
  const customerIds = [...new Set((resets || []).map(x => x.customer_id).filter(Boolean))];
  let customers = [];
  if (customerIds.length) {
    const result = await supabase.from('customers').select('id,name,phone,email').in('id', customerIds);
    if (result.error) throw httpError(500, 'Could not load reset request customer details');
    customers = result.data || [];
  }
  const byId = new Map(customers.map(c => [c.id, c]));
  const now = Date.now();
  const rows = (resets || []).map(row => {
    const customer = byId.get(row.customer_id) || {};
    let resetUrl = null;
    const expired = new Date(row.expires_at).getTime() <= now;
    if (!row.used_at && !row.invalidated_at && !expired && row.reset_url_encrypted) {
      try {
        const [ivB64, tagB64, dataB64] = row.reset_url_encrypted.split('.');
        const key = require('node:crypto').createHash('sha256').update(env.jwtSecret + ':dhenora-reset-link').digest();
        const decipher = require('node:crypto').createDecipheriv('aes-256-gcm', key, Buffer.from(ivB64, 'base64'));
        decipher.setAuthTag(Buffer.from(tagB64, 'base64'));
        resetUrl = Buffer.concat([decipher.update(Buffer.from(dataB64, 'base64')), decipher.final()]).toString('utf8');
      } catch { resetUrl = null; }
    }
    const status = row.used_at ? 'Completed' : row.invalidated_at ? 'Superseded' : expired ? 'Expired' : row.whatsapp_sent_at ? 'WhatsApp sent' : row.whatsapp_opened_at ? 'WhatsApp opened' : 'Pending';
    return { id: row.id, name: customer.name || 'Customer', phone: customer.phone || '', email: customer.email || '', createdAt: row.created_at, expiresAt: row.expires_at, openedAt: row.whatsapp_opened_at, sentAt: row.whatsapp_sent_at, completedAt: row.used_at, invalidatedAt: row.invalidated_at, status, resetUrl };
  });
  res.json({ requests: rows });
}));

router.post('/password-resets/:id/opened', uuidParam('id'), asyncRoute(async (req, res) => {
  const { data, error } = await supabase.from('password_reset_tokens').update({ whatsapp_opened_at: new Date().toISOString() })
    .eq('id', req.params.id).is('used_at', null).is('invalidated_at', null).select('id').maybeSingle();
  if (error) throw httpError(500, 'Could not update WhatsApp status');
  if (!data) throw httpError(404, 'Reset request not found or already completed');
  res.json({ ok: true });
}));

router.post('/password-resets/:id/sent', uuidParam('id'), asyncRoute(async (req, res) => {
  const { data, error } = await supabase.from('password_reset_tokens').update({ whatsapp_sent_at: new Date().toISOString() })
    .eq('id', req.params.id).is('used_at', null).is('invalidated_at', null).select('id').maybeSingle();
  if (error) throw httpError(500, 'Could not mark the WhatsApp message as sent');
  if (!data) throw httpError(404, 'Reset request not found or already completed');
  res.json({ ok: true });
}));

router.post('/wallet/adjust', asyncRoute(async (req, res) => {
  const customerId = String(req.body?.customerId || '').trim();
  const type = String(req.body?.type || '').trim().toLowerCase();
  const amount = Number(req.body?.amount);
  const reason = String(req.body?.reason || '').trim().slice(0, 250);
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(customerId)) throw httpError(400, 'Select a valid customer');
  if (!['credit', 'debit'].includes(type)) throw httpError(400, 'Select credit or debit');
  if (!Number.isFinite(amount) || amount <= 0 || amount > 100000) throw httpError(400, 'Enter an amount greater than zero and no more than ₹1,00,000');
  if (reason.length < 3) throw httpError(400, 'Enter a reason of at least three characters');
  const { data, error } = await supabase.rpc('admin_adjust_customer_wallet', {
    p_customer_id: customerId, p_type: type, p_amount: amount, p_reason: reason
  });
  if (error) {
    if ((error.message || '').includes('reserved or insufficient')) throw httpError(409, 'This adjustment would use wallet funds reserved for a pending withdrawal or exceed the balance');
    if ((error.message || '').includes('customer not found')) throw httpError(404, 'Customer not found');
    throw httpError(500, 'Could not update the customer wallet');
  }
  res.json({ ok: true, result: Array.isArray(data) ? data[0] : data });
}));

router.get('/wallet/transactions', asyncRoute(async (req, res) => {
  const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 200));
  const customerId = String(req.query.customerId || '').trim();
  const type = String(req.query.type || '').toLowerCase();
  let query = supabase.from('wallet_transactions')
    .select('id,customer_id,type,amount,reason,order_id,created_at,customers(name,phone)')
    .order('created_at', { ascending: false })
    .limit(limit);
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(customerId)) {
    query = query.eq('customer_id', customerId);
  }
  if (type === 'credit' || type === 'debit') query = query.eq('type', type);
  const { data, error } = await query;
  if (error) throw httpError(500, 'Could not load wallet transactions');
  res.json({
    transactions: (data || []).map((row) => ({
      id: row.id,
      customerId: row.customer_id,
      customerName: row.customers?.name || 'Customer',
      phone: row.customers?.phone || '',
      type: row.type,
      amount: Number(row.amount || 0),
      reason: row.reason,
      orderId: row.order_id || '',
      date: row.created_at,
      createdAt: row.created_at
    })),
    count: (data || []).length
  });
}));

router.get('/customers', asyncRoute(async (_req, res) => {
  const { data, error } = await supabase.from('customers').select('id,name,username,phone,email,referral_code,referred_by,wallet_balance,created_at').order('created_at', { ascending: false }).limit(2000);
  if (error) throw httpError(500, 'Could not load customers');
  res.json({ customers: data || [] });
}));

async function reconcileRefund(refundRow, providerOverride = null) {
  let provider = providerOverride || {};
  if (!providerOverride && Number(refundRow.cashfree_refund_amount) > 0) {
    provider = await getCashfreeRefund(refundRow.order_id, refundRow.provider_refund_id);
  } else if (!providerOverride) {
    provider = { refund_status: 'SUCCESS', refund_id: refundRow.provider_refund_id || refundRow.id, note: 'Wallet-only refund' };
  }
  const providerStatus = String(provider.refund_status || provider.status || '').toUpperCase();
  const status = ['SUCCESS','COMPLETED'].includes(providerStatus) ? 'SUCCESS'
    : ['FAILED','CANCELLED'].includes(providerStatus) ? 'FAILED' : 'PENDING';
  const { error } = await supabase.from('refunds').update({
    status, provider_data: provider, updated_at: new Date().toISOString()
  }).eq('id', refundRow.id);
  if (error) throw httpError(500, 'Could not save refund provider status');
  if (status === 'SUCCESS' && Number(refundRow.wallet_credit_amount) > 0 && !refundRow.wallet_credited_at) {
    const { data: order, error: orderError } = await supabase.from('orders')
      .select('customer_id').eq('order_id', refundRow.order_id).maybeSingle();
    if (orderError || !order?.customer_id) throw httpError(409, 'Refund succeeded, but the customer wallet could not be identified. Reconcile manually.');
    const { error: creditError } = await supabase.rpc('credit_dhenora_refund_wallet', {
      p_customer_id: order.customer_id, p_amount: refundRow.wallet_credit_amount,
      p_refund_id: refundRow.id, p_order_id: refundRow.order_id
    });
    if (creditError) throw httpError(500, 'Refund succeeded, but wallet credit needs reconciliation');
    const { error: markError } = await supabase.from('refunds').update({ wallet_credited_at: new Date().toISOString() }).eq('id', refundRow.id);
    if (markError) throw httpError(500, 'Wallet was credited, but refund record could not be marked reconciled');
  }
  return status;
}

router.post('/orders/:orderId/refunds', asyncRoute(async (req, res) => {
  const orderId = String(req.params.orderId || '').trim();
  const amount = Number(req.body?.amount);
  const reason = String(req.body?.reason || 'Customer refund').trim().slice(0, 200);
  const idempotencyKey = String(req.get('Idempotency-Key') || req.body?.idempotencyKey || '').trim();
  if (!/^[A-Za-z0-9_-]{5,100}$/.test(orderId)) throw httpError(400, 'Invalid order ID');
  if (!Number.isFinite(amount) || amount <= 0) throw httpError(400, 'Enter a valid refund amount');
  if (!/^[A-Za-z0-9_-]{12,100}$/.test(idempotencyKey)) throw httpError(400, 'A unique Idempotency-Key of 12–100 characters is required');

  const { data: existing, error: existingError } = await supabase.from('refunds').select('*').eq('idempotency_key', idempotencyKey).maybeSingle();
  if (existingError) throw httpError(500, 'Could not check refund idempotency');
  if (existing) return res.json({ refund: existing, duplicate: true });

  const { data: order, error: orderError } = await supabase.from('orders')
    .select('order_id,customer_id,payment_method,paid,total,order_data').eq('order_id', orderId).maybeSingle();
  if (orderError || !order) throw httpError(404, 'Order not found');
  if (!order.paid) throw httpError(409, 'Only paid orders can be refunded through this workflow');
  const orderData = order.order_data || {};
  const walletUsed = Math.max(0, Number(orderData.walletUsed || 0));
  const { data: payment, error: paymentError } = await supabase.from('payment_sessions')
    .select('amount,status').eq('order_id', orderId).maybeSingle();
  if (paymentError) throw httpError(500, 'Could not load original payment');
  const cashPaid = payment?.status === 'PAID' ? Number(payment.amount || 0) : 0;
  const totalRefundable = cashPaid + walletUsed;
  const { data: prior, error: priorError } = await supabase.from('refunds')
    .select('amount,cashfree_refund_amount,wallet_credit_amount,status').eq('order_id', orderId).neq('status','FAILED');
  if (priorError) throw httpError(500, 'Could not calculate previous refunds');
  const alreadyRefunded = (prior || []).reduce((sum, row) => sum + Number(row.amount || 0), 0);
  if (amount > totalRefundable - alreadyRefunded + 0.001) throw httpError(409, 'Refund amount exceeds the remaining refundable order value');
  const cashAvailable = Math.max(0, cashPaid - (prior || []).reduce((sum,row)=>sum+Number(row.cashfree_refund_amount||0),0));
  const cashPart = Math.min(amount, cashAvailable);
  const walletPart = Number((amount - cashPart).toFixed(2));
  if (walletPart > 0 && !order.customer_id) throw httpError(409, 'Guest orders cannot receive wallet refunds; handle the wallet portion manually');
  const refundId = `DHN-${crypto.randomUUID().replace(/-/g,'').slice(0,24)}`;
  const { data: refund, error: insertError } = await supabase.from('refunds').insert({
    order_id: orderId, provider:'cashfree', provider_refund_id:refundId,
    idempotency_key:idempotencyKey, amount, cashfree_refund_amount:cashPart,
    wallet_credit_amount:walletPart, status:'REQUESTED', reason
  }).select('*').single();
  if (insertError) {
    if (insertError.code === '23505') throw httpError(409, 'This refund request was already submitted');
    throw httpError(500, 'Could not create refund record');
  }
  let providerAccepted = false;
  try {
    let provider = {};
    if (cashPart > 0) {
      provider = await createCashfreeRefund({ orderId, refundId, amount:cashPart, reason });
      providerAccepted = true;
      const providerStatus = String(provider.refund_status || provider.status || '').toUpperCase();
      const status = ['SUCCESS','COMPLETED'].includes(providerStatus) ? 'SUCCESS'
        : ['FAILED','CANCELLED'].includes(providerStatus) ? 'FAILED' : 'PENDING';
      const { error: updateError } = await supabase.from('refunds').update({ status, provider_data:provider, updated_at:new Date().toISOString() }).eq('id',refund.id);
      if (updateError) throw httpError(500, 'Cashfree accepted refund but DHENORA could not save provider response');
    } else {
      provider = { refund_status:'SUCCESS', note:'Wallet-only refund' };
      await supabase.from('refunds').update({ status:'SUCCESS', provider_data:provider, updated_at:new Date().toISOString() }).eq('id',refund.id);
    }
    const { data: fresh, error: freshError } = await supabase.from('refunds').select('*').eq('id',refund.id).single();
    if (freshError) throw httpError(500, 'Could not reload refund record');
    const finalStatus = await reconcileRefund(fresh, provider);
    const { data: latest } = await supabase.from('refunds').select('*').eq('id',refund.id).single();
    return res.status(201).json({ refund:latest, status:finalStatus });
  } catch (error) {
    // Once Cashfree has accepted the refund, money may already be moving: never mark it FAILED
    // (FAILED rows are excluded from "already refunded", which would allow refunding it twice).
    if (providerAccepted) {
      await supabase.from('refunds').update({ status:'PENDING', provider_data:{ error:error.message, providerAccepted:true }, updated_at:new Date().toISOString() }).eq('id',refund.id);
      throw httpError(502, 'Cashfree accepted this refund but DHENORA could not finish recording it. Use Sync on this refund. Do NOT refund the order again.');
    }
    await supabase.from('refunds').update({ status:'FAILED', provider_data:{ error:error.message }, updated_at:new Date().toISOString() }).eq('id',refund.id);
    throw error;
  }
}));

router.post('/refunds/:refundId/sync', uuidParam('refundId'), asyncRoute(async (req,res) => {
  const { data: refund, error } = await supabase.from('refunds').select('*').eq('id',req.params.refundId).maybeSingle();
  if (error || !refund) throw httpError(404,'Refund not found');
  const status = await reconcileRefund(refund);
  const { data: updated } = await supabase.from('refunds').select('*').eq('id',refund.id).single();
  res.json({ refund:updated, status });
}));

router.get('/orders/:orderId/refunds', asyncRoute(async (req,res) => {
  const { data, error } = await supabase.from('refunds').select('*').eq('order_id',req.params.orderId).order('created_at',{ascending:false});
  if (error) throw httpError(500,'Could not load refunds');
  res.json({ refunds:data || [] });
}));

module.exports = router;
