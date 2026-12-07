(function (global) {
  async function validateCoupon(code, subtotal) {
    return apiFetch('/public/coupons/validate', { method: 'POST', body: { code, subtotal } });
  }
  global.validateCoupon = validateCoupon;
})(window);
