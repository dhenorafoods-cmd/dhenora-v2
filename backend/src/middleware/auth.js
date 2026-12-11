const jwt = require('jsonwebtoken');
const { env, supabase } = require('../config/supabase');
const { httpError } = require('../utils/http');

// Standard Authorization header, or X-Session-Token as a fallback for proxies/edge workers that strip Authorization.
function readToken(req) {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ') && header.length > 7) return header.slice(7);
  return String(req.headers['x-session-token'] || '').trim() || null;
}

function optionalAuth(req, res, next) {
  const token = readToken(req);
  if (!token) return next();
  (async () => {
    try {
      req.auth = jwt.verify(token, env.jwtSecret);
      if (req.auth.role === 'customer' && !(await validateCustomerSession(req.auth))) {
        throw httpError(401, 'Session expired or revoked. Please sign in again.');
      }
      next();
    } catch (error) {
      next(error.status ? error : httpError(401, 'Session expired or revoked. Please sign in again.'));
    }
  })();
}

async function validateCustomerSession(auth) {
  if (!auth?.sid || !auth?.sub) return false;
  const { data, error } = await supabase.from('user_sessions').select('id,expires_at,revoked_at')
    .eq('id', auth.sid).eq('customer_id', auth.sub).maybeSingle();
  if (error || !data || data.revoked_at) return false;
  return new Date(data.expires_at).getTime() > Date.now();
}

function requireAuth(req, res, next) {
  const token = readToken(req);
  if (!token) return next(httpError(401, 'Sign in is required'));
  (async () => {
    try {
      req.auth = jwt.verify(token, env.jwtSecret);
      if (req.auth.role !== 'customer' || !(await validateCustomerSession(req.auth))) throw new Error('Invalid session');
      next();
    } catch { next(httpError(401, 'Session expired or revoked. Please sign in again.')); }
  })();
}

function requireAdmin(req, res, next) {
  const token = readToken(req);
  if (!token) return next(httpError(401, 'Admin sign-in is required'));
  try {
    req.auth = jwt.verify(token, env.jwtSecret);
    if (req.auth.role !== 'admin') throw new Error('Wrong role');
    next();
  } catch { next(httpError(401, 'Admin session expired. Please sign in again.')); }
}

module.exports = { optionalAuth, requireAuth, requireAdmin, validateCustomerSession };
