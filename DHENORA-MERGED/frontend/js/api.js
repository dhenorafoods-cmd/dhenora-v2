/**
 * LEGACY / UNUSED on the main storefront and admin.
 *
 * The live API client is `apiFetch()` in `/js/utils.js`.
 * It uses:
 *   - window.DHENORA_CONFIG.API_BASE  (default "/api")
 *   - localStorage  "dhenora_auth_token"   for customers
 *   - sessionStorage "dhenora_admin_token" for admin
 *
 * Vercel rewrites /api/* → your Render backend (see frontend/vercel.json).
 * Do not load this file from index.html or admin.html.
 *
 * Kept only so older bookmarks/docs that mention api.js do not 404.
 */
(function () {
  if (typeof window === 'undefined') return;
  if (typeof window.apiFetch === 'function') {
    window.api = window.apiFetch;
    return;
  }
  console.warn(
    '[DHENORA] /js/api.js is legacy. Use apiFetch from /js/utils.js. ' +
      'This stub will not attach Supabase Auth tokens.'
  );
})();
