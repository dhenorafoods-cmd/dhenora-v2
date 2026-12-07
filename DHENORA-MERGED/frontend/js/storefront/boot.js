/* Boot storefront after DOM ready */
(function () {
  async function boot() {
    updateHeaderBadges();
    if (typeof applyLanguage === 'function') applyLanguage(state.lang || 'en');
    if (typeof toggleLanguage === 'function' && state.lang && state.lang !== 'en') {
      const cur = state.lang;
      state.lang = 'en';
      toggleLanguage();
      while (state.lang !== cur) toggleLanguage();
    }
    try {
      await loadStorefront();
      renderShop();
      if (document.getElementById('page-home')?.classList.contains('active')) {
        /* home products strip if present */
        const homeGrid = document.getElementById('home-products') || document.querySelector('#page-home .products-grid');
        if (homeGrid && storefrontData.products?.length) {
          homeGrid.innerHTML = storefrontData.products.slice(0, 8).map(productCard).join('');
        }
      }
    } catch (e) {
      console.warn(e);
    }
    // restore session profile
    if (localStorage.getItem('dhenora_auth_token')) {
      try {
        const me = await apiFetch('/auth/me');
        if (me.user) {
          state.user = Object.assign({}, state.user || {}, me.user);
          saveState();
          if (typeof renderAccount === 'function') renderAccount();
        }
      } catch {
        /* token expired */
      }
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
