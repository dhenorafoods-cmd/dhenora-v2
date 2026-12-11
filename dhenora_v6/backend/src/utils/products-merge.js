// Admin saves the whole catalogue from what it loaded earlier, so its `stock` numbers can be stale
// (orders decrement stock in the database meanwhile). The admin panel therefore omits `stock` for
// products whose stock was not edited, and the server keeps the database value for those.
function mergeProductsKeepStock(incoming, current) {
  const byId = new Map((Array.isArray(current) ? current : []).map((p) => [String(p && p.id), p]));
  return (Array.isArray(incoming) ? incoming : []).map((raw) => {
    const { _stockEdited, ...product } = raw || {};
    if (product.stock === undefined || product.stock === null) {
      const existing = byId.get(String(product.id));
      product.stock = existing ? Math.max(0, Number(existing.stock ?? 0)) : 0;
    }
    return product;
  });
}
module.exports = { mergeProductsKeepStock };
