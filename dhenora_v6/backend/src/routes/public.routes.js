const express = require('express');
const { asyncRoute, httpError } = require('../utils/http');
const { getStateValue } = require('../services/state.service');
const { env } = require('../config/supabase');
const storefrontCache = require('../utils/storefront-cache');
const { normalizeCouponMap, computeDiscount } = require('../utils/coupons');

const router = express.Router();

async function buildStorefront() {
  const keys = ['products', 'coupons', 'content', 'preferences'];
  const values = await Promise.all(keys.map(getStateValue));
  const result = Object.fromEntries(keys.map((key, index) => [key, values[index]]));
  result.coupons = normalizeCouponMap(result.coupons);
  result.googleClientId = env.googleClientId || (result.preferences && typeof result.preferences.googleClientId === 'string' ? result.preferences.googleClientId.trim() : '');
  result.cashfreeMode = env.cashfreeEnv === 'production' ? 'production' : 'sandbox';
  result.deliveryConfig = {
    lat: env.storeLocationLatitude,
    lng: env.storeLocationLongitude,
    radiusKm: env.localDeliveryRadiusKm,
    localPincodes: env.localPincodes,
    localDeliveryConfigured: Number.isFinite(env.storeLocationLatitude) && Number.isFinite(env.storeLocationLongitude)
  };
  return result;
}

// Same for every visitor, so it is cached in-process (30 s) and allowed in browser/edge caches.
// Checkout re-validates price, stock and coupons on the server, so a slightly stale list is safe.
router.get('/storefront', asyncRoute(async (_req, res) => {
  const result = await storefrontCache.getOrBuild(buildStorefront);
  res.set('Cache-Control', 'public, max-age=30, s-maxage=60, stale-while-revalidate=300');
  res.json(result);
}));

/**
 * Validate a coupon against the live admin catalogue.
 * Body: { code, subtotal }
 */
router.post('/coupons/validate', asyncRoute(async (req, res) => {
  const code = String(req.body?.code || '').trim().toUpperCase();
  const subtotal = Number(req.body?.subtotal || 0);
  if (!code) throw httpError(400, 'Enter a coupon code');
  if (!Number.isFinite(subtotal) || subtotal < 0) throw httpError(400, 'Invalid cart subtotal');

  const coupons = normalizeCouponMap(await getStateValue('coupons'));
  const coupon = coupons[code];
  if (!coupon) {
    return res.json({ valid: false, message: 'Invalid coupon code' });
  }
  if (subtotal < Number(coupon.min || 0)) {
    return res.json({
      valid: false,
      message: `Minimum order ₹${Number(coupon.min || 0).toLocaleString('en-IN')} required for this coupon`,
      coupon,
      code
    });
  }
  const discount = computeDiscount(subtotal, coupon);
  res.json({
    valid: true,
    code,
    coupon,
    discount,
    subtotal,
    message: 'Coupon applied'
  });
}));

module.exports = router;
