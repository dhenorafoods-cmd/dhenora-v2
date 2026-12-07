const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const { supabase, env } = require('../config/supabase');
const { asyncRoute, httpError } = require('../utils/http');
const { normalizeIndianPhone } = require('../utils/phone');
const { makeReferralCode } = require('../utils/referral');
const { requireAuth } = require('../middleware/auth');
const crypto = require('node:crypto');

const router = express.Router();

// The raw reset URL is encrypted at rest so only an authenticated admin can
// retrieve it to send it to the customer through WhatsApp.
function resetLinkCipherKey() {
  return crypto.createHash('sha256').update(env.jwtSecret + ':dhenora-reset-link').digest();
}
function encryptResetUrl(value) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', resetLinkCipherKey(), iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return [iv.toString('base64'), cipher.getAuthTag().toString('base64'), encrypted.toString('base64')].join('.');
}
const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  acceptedTerms: z.literal(true),
  phone: z.string().min(10).max(15),
  email: z.string().email().max(200),
  password: z.string().min(8).max(128).regex(/[A-Z]/, 'Password needs an uppercase letter').regex(/[a-z]/, 'Password needs a lowercase letter').regex(/\d/, 'Password needs a number').regex(/[^A-Za-z0-9]/, 'Password needs a symbol'),
  referralCode: z.string().trim().max(30).optional().nullable()
});

function publicCustomer(row) {
  return {
    id: row.id,
    name: row.name,
    username: row.username || null,
    phone: row.phone,
    email: row.email,
    referralCode: row.referral_code,
    referredBy: row.referred_by || null,
    isPlus: Boolean(row.is_plus)
  };
}
async function issueCustomerToken(row) {
  const sessionId = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const { error } = await supabase.from('user_sessions').insert({ id: sessionId, customer_id: row.id, expires_at: expiresAt });
  if (error) throw httpError(500, 'Could not create a secure sign-in session');
  return jwt.sign({ sub: row.id, role: 'customer', phone: row.phone, sid: sessionId }, env.jwtSecret, { expiresIn: env.jwtExpiresIn });
}
async function uniqueReferralCode(name) {
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = makeReferralCode(name);
    const { data } = await supabase.from('customers').select('id').eq('referral_code', code).maybeSingle();
    if (!data) return code;
  }
  throw httpError(500, 'Could not create a unique referral code');
}
async function resolveReferrer(code) {
  if (!code) return null;
  const normalized = String(code).trim().toUpperCase();
  const { data, error } = await supabase.from('customers').select('id,referral_code').eq('referral_code', normalized).maybeSingle();
  if (error) throw httpError(500, 'Could not validate referral code');
  if (!data) throw httpError(400, 'Referral code is invalid');
  return normalized;
}

router.post('/register', asyncRoute(async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) throw httpError(400, 'Please check your name, phone, email, password and Terms & Privacy consent.');
  const { name, email, password } = parsed.data;
  const phone = normalizeIndianPhone(parsed.data.phone);
  if (!phone) throw httpError(400, 'Enter a valid Indian mobile number (10 digits starting with 6–9)');
  const referral = await resolveReferrer(parsed.data.referralCode);
  const passwordHash = await bcrypt.hash(password, 12);
  const referralCode = await uniqueReferralCode(name);
  // Username is no longer collected from customers; generate a unique internal handle from phone.
  const username = 'u' + phone;
  const { data, error } = await supabase.from('customers').insert({
    name, username, phone, email: email.toLowerCase(), password_hash: passwordHash,
    accepted_terms: true, accepted_terms_at: new Date().toISOString(),
    referral_code: referralCode, referred_by: referral
  }).select('*').single();
  if (error) {
    if (error.code === '23505') throw httpError(409, 'This phone number or email is already registered. Please sign in.');
    throw httpError(500, 'Could not create your account');
  }
  res.status(201).json({ token: await issueCustomerToken(data), user: publicCustomer(data) });
}));

router.post('/login', asyncRoute(async (req, res) => {
  const identifier = String(req.body?.identifier || '').trim();
  const password = String(req.body?.password || '');
  if (!identifier || !password) throw httpError(400, 'Enter your phone/email and password');
  let query = supabase.from('customers').select('*');
  if (identifier.includes('@')) query = query.eq('email', identifier.toLowerCase());
  else {
    const phone = normalizeIndianPhone(identifier);
    if (phone) query = query.eq('phone', phone);
    else throw httpError(400, 'Use your registered mobile number or email address');
  }
  const { data, error } = await query.maybeSingle();
  if (error) throw httpError(500, 'Could not check your account');
  if (!data || !data.password_hash || !(await bcrypt.compare(password, data.password_hash))) {
    throw httpError(401, 'Incorrect phone/email or password');
  }
  res.json({ token: await issueCustomerToken(data), user: publicCustomer(data) });
}));

// Customer requests a one-time password reset link. The request is placed
// in the admin queue; the admin opens WhatsApp and sends the link manually.
router.post('/password/forgot', asyncRoute(async (req, res) => {
  const email = String(req.body?.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw httpError(400, 'Enter a valid email address');
  const generic = 'If an account matches that email, a reset request has been sent to DHENORA support. The reset link will be shared on WhatsApp.';
  const { data: customer, error } = await supabase.from('customers').select('id').eq('email', email).maybeSingle();
  if (error) throw httpError(500, 'Could not process the password reset request');
  if (customer) {
    const rawToken = crypto.randomBytes(32).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
    const { error: invalidateError } = await supabase.from('password_reset_tokens').update({ invalidated_at: new Date().toISOString() }).eq('customer_id', customer.id).is('used_at', null).is('invalidated_at', null);
    if (invalidateError) throw httpError(500, 'Could not invalidate earlier reset requests. Please retry.');
    const resetUrl = `${env.frontendBaseUrl.replace(/\/$/, '')}/reset-password.html?token=${rawToken}`;
    const { error: insertError } = await supabase.from('password_reset_tokens').insert({
      customer_id: customer.id,
      token_hash: tokenHash,
      expires_at: expiresAt,
      reset_url_encrypted: encryptResetUrl(resetUrl)
    });
    if (insertError) throw httpError(500, 'Could not create a password reset request');
  }
  res.json({ ok: true, message: generic });
}));

router.post('/password/reset', asyncRoute(async (req, res) => {
  const token = String(req.body?.token || '');
  const password = String(req.body?.password || '');
  if (!/^[a-f0-9]{64}$/i.test(token)) throw httpError(400, 'This password reset link is invalid or expired');
  if (password.length < 8 || password.length > 128 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
    throw httpError(400, 'Password must have 8+ characters, uppercase, lowercase, a number and a symbol');
  }
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const passwordHash = await bcrypt.hash(password, 12);
  const { error: resetError } = await supabase.rpc('complete_dhenora_password_reset', {
    p_token_hash: tokenHash,
    p_password_hash: passwordHash
  });
  if (resetError) {
    if ((resetError.message || '').includes('invalid or expired') || (resetError.message || '').includes('already used')) {
      throw httpError(400, 'This password reset link is invalid, expired or already used');
    }
    throw httpError(500, 'Could not update your password. Request a new reset link.');
  }
  const { data: resetRow } = await supabase.from('password_reset_tokens').select('customer_id').eq('token_hash', tokenHash).maybeSingle();
  if (resetRow?.customer_id) {
    const { error: revokeError } = await supabase.from('user_sessions').update({ revoked_at: new Date().toISOString() }).eq('customer_id', resetRow.customer_id).is('revoked_at', null);
    if (revokeError) throw httpError(500, 'Password updated, but active sessions could not be revoked. Contact DHENORA support.');
  }
  res.json({ ok: true, message: 'Your password has been updated. You can now sign in.' });
}));


router.post('/google', asyncRoute(async (req, res) => {
  // Accepts GIS credential payload fields already decoded on the client,
  // or a raw ID token string in body.credential for future server verify.
  const email = String(req.body?.email || '').trim().toLowerCase();
  const name = String(req.body?.name || '').trim() || (email ? email.split('@')[0] : 'Dhenora Customer');
  const picture = String(req.body?.picture || '').trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw httpError(400, 'Google account email is required');
  }
  let { data: existing, error } = await supabase.from('customers').select('*').eq('email', email).maybeSingle();
  if (error) throw httpError(500, 'Could not look up Google account');
  if (!existing) {
    // New Google user: phone is optional until first checkout address is saved.
    const phonePlaceholder = null;
    const username = 'g' + crypto.createHash('sha256').update(email).digest('hex').slice(0, 12);
    const referralCode = await uniqueReferralCode(name);
    const insertRow = {
      name,
      username,
      email,
      phone: phonePlaceholder || ('9' + String(Math.floor(Math.random() * 1e9)).padStart(9, '0')),
      password_hash: null,
      accepted_terms: true,
      accepted_terms_at: new Date().toISOString(),
      referral_code: referralCode,
      referred_by: null
    };
    // Prefer nullable phone if schema allows; fallback random unique phone for NOT NULL schemas.
    const ins = await supabase.from('customers').insert(insertRow).select('*').single();
    if (ins.error) {
      if (ins.error.code === '23505') throw httpError(409, 'Account already exists. Sign in with email instead.');
      throw httpError(500, 'Could not create Google account: ' + (ins.error.message || ''));
    }
    existing = ins.data;
  }
  res.json({ token: await issueCustomerToken(existing), user: publicCustomer(existing), picture });
}));

router.get('/me', requireAuth, asyncRoute(async (req, res) => {
  const { data, error } = await supabase.from('customers').select('*').eq('id', req.auth.sub).single();
  if (error || !data) throw httpError(401, 'Customer account not found');
  res.json({ user: publicCustomer(data) });
}));

router.post('/logout', requireAuth, asyncRoute(async (req, res) => {
  const { error } = await supabase.from('user_sessions').update({ revoked_at: new Date().toISOString() }).eq('id', req.auth.sid).is('revoked_at', null);
  if (error) throw httpError(500, 'Could not revoke this session');
  res.json({ ok: true, message: 'This session has been signed out.' });
}));

router.post('/logout-all', requireAuth, asyncRoute(async (req, res) => {
  const { error } = await supabase.from('user_sessions').update({ revoked_at: new Date().toISOString() }).eq('customer_id', req.auth.sub).is('revoked_at', null);
  if (error) throw httpError(500, 'Could not sign out all devices');
  res.json({ ok: true, message: 'All DHENORA sessions have been signed out. Sign in again on this device.' });
}));

module.exports = router;
module.exports.publicCustomer = publicCustomer;
module.exports.issueCustomerToken = issueCustomerToken;
module.exports.uniqueReferralCode = uniqueReferralCode;
module.exports.resolveReferrer = resolveReferrer;
