/* Cart + floating badge */
(function (global) {
  function addToCart(productId, qty) {
    const p = findProduct(productId);
    if (!p) return showToast(typeof t==='function'?t('product_missing'):'Product not found', true);
    const id = String(p.id || p.sku);
    const cart = state.cart || [];
    const existing = cart.find((i) => String(i.id) === id);
    if (existing) existing.qty = (existing.qty || 1) + (qty || 1);
    else cart.push({
      id,
      name: (typeof productName === 'function' ? productName(p) : p.name),
      price: Number(p.price || p.salePrice || 0),
      image: p.image || p.imageUrl || '',
      qty: qty || 1
    });
    state.cart = cart;
    saveState();
    updateHeaderBadges();
    showToast(typeof t==='function'?t('toast_added'):'Added to cart');
  }

  function setCartQty(productId, qty) {
    qty = Math.max(0, Number(qty) || 0);
    state.cart = (state.cart || []).map((i) => String(i.id) === String(productId) ? { ...i, qty } : i).filter((i) => i.qty > 0);
    saveState();
    updateHeaderBadges();
    renderCart();
  }

  function removeFromCart(productId) {
    state.cart = (state.cart || []).filter((i) => String(i.id) !== String(productId));
    saveState();
    updateHeaderBadges();
    renderCart();
  }

  function cartSubtotal() {
    return (state.cart || []).reduce((s, i) => s + Number(i.price || 0) * (i.qty || 1), 0);
  }

  function renderCart() {
    const el = document.getElementById('cart-content');
    if (!el) return;
    const cart = state.cart || [];
    if (!cart.length) {
      el.innerHTML = '<p class="empty-state">' + (typeof t==='function'?t('cart_empty'):'Your cart is empty.') + ' <a href="#shop" onclick="showPage(\'shop\');return false;">' + (typeof t==='function'?t('shop_ghee'):'Shop ghee') + '</a></p>';
      return;
    }
    const rows = cart.map((i) => `
      <div class="cart-item">
        <img src="${esc(i.image || '/assets/logo.png')}" alt="" width="64" height="64">
        <div class="cart-item-body">
          <strong>${esc(i.name)}</strong>
          <div>${formatINR(i.price)} × 
            <button type="button" onclick="setCartQty('${esc(i.id)}', ${(i.qty || 1) - 1})">−</button>
            ${i.qty || 1}
            <button type="button" onclick="setCartQty('${esc(i.id)}', ${(i.qty || 1) + 1})">+</button>
          </div>
        </div>
        <div>
          <div>${formatINR(Number(i.price) * (i.qty || 1))}</div>
          <button type="button" class="linkish" onclick="removeFromCart('${esc(i.id)}')">${typeof t==='function'?t('remove'):'Remove'}</button>
        </div>
      </div>`).join('');
    el.innerHTML = rows + `
      <div class="cart-summary">
        <div class="cart-row"><span>${typeof t==='function'?t('subtotal'):'Subtotal'}</span><strong>${formatINR(cartSubtotal())}</strong></div>
        <button class="btn-primary" style="width:100%;margin-top:12px;" onclick="openCheckout()">${typeof t==='function'?t('proceed_checkout'):'Proceed to Checkout'}</button>
      </div>`;
  }

  function renderWishlist() {
    const el = document.getElementById('wishlist-content');
    if (!el) return;
    el.innerHTML = '<p class="empty-state">' + (typeof t==='function'?t('wishlist_disabled'):'Wishlist disabled.') + '</p>';
  }

  global.addToCart = addToCart;
  global.setCartQty = setCartQty;
  global.removeFromCart = removeFromCart;
  global.cartSubtotal = cartSubtotal;
  global.renderCart = renderCart;
  global.renderWishlist = renderWishlist;
})(window);
