// Single definition of how coupons are read and priced. The storefront, the coupon validator,
// checkout and order placement must all agree, otherwise a coupon the shopper sees as valid
// is priced differently (or rejected) when the order is placed.
function normalizeCouponMap(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out = {};
  for (const [key, value] of Object.entries(raw)) {
    const code = String(key || '').trim().toUpperCase();
    if (!code || !value || typeof value !== 'object') continue;
    const type = String(value.type || '').toLowerCase() === 'pct' ? 'pct' : 'flat';
    const couponValue = Number(value.value);
    if (!Number.isFinite(couponValue) || couponValue <= 0) continue;
    out[code] = {
      type,
      value: couponValue,
      min: Math.max(0, Number(value.min || 0) || 0),
      label: String(value.label || (type === 'pct' ? `${couponValue}% off` : `₹${couponValue} off`))
    };
  }
  return out;
}

function computeDiscount(subtotal, coupon) {
  if (!coupon) return 0;
  const raw = coupon.type === 'pct'
    ? Math.round(subtotal * Number(coupon.value || 0) / 100)
    : Number(coupon.value || 0);
  return Math.min(subtotal, Math.max(0, raw));
}

module.exports = { normalizeCouponMap, computeDiscount };
