// js/config.js
// Browser-safe config only. Never put SUPABASE_SERVICE_ROLE_KEY, JWT_SECRET,
// Cashfree secrets, or Shadowfax tokens here.
(() => {
  const existing = window.DHENORA_CONFIG || {};

  // Deployment: one Vercel project serves the storefront (dhenora.in) and the admin dashboard (dhenora.in/admin).
  // Keep API_BASE as "/api": frontend/vercel.json rewrites /api/* to the Render API. Do not put secrets here.
  // Local frontend + local backend: set API_BASE to "http://localhost:10000/api".
  // You may set window.DHENORA_CONFIG before this script to override these defaults.
  window.DHENORA_CONFIG = {
    appName: existing.appName || "Dhenora",
    currency: existing.currency || "INR",
    locale: existing.locale || "en-IN",

    // Optional: only if a page still uses the Supabase JS client in the browser.
    // Prefer the custom JWT API for auth. Leave blank if unused.
    supabaseUrl: existing.supabaseUrl || "",
    supabaseAnonKey: existing.supabaseAnonKey || "",

    // Relative path is intentional: Vercel rewrites /api/* to Render.
    apiBaseUrl: existing.apiBaseUrl || "/api",
    API_BASE: existing.API_BASE || existing.apiBaseUrl || "/api",

    // Google Identity Services Web Client ID (public). Optional.
    GOOGLE_CLIENT_ID: existing.GOOGLE_CLIENT_ID || "",

    CASHFREE_MODE: existing.CASHFREE_MODE || "sandbox",
    STORE_LOCATION: existing.STORE_LOCATION || { lat: 12.8171, lng: 74.8606 },
    DELIVERY_RADIUS_KM: existing.DELIVERY_RADIUS_KM || 15,
    SUPPORT_WA: existing.SUPPORT_WA || "https://wa.me/message/2B2AH7JDPJPPF1",
    SUPPORT_PHONE: existing.SUPPORT_PHONE || "+917676744265",
    SUPPORT_EMAIL: existing.SUPPORT_EMAIL || "dhenorafoods@gmail.com",
    routes: {
      home: "/index.html",
      admin: "/admin",
      track: "/track.html",
      contact: "/contact.html",
      support: "/support.html",
      ...existing.routes,
    },
  };

  if (
    window.supabase &&
    typeof window.supabase.createClient === "function" &&
    window.DHENORA_CONFIG.supabaseUrl &&
    window.DHENORA_CONFIG.supabaseAnonKey &&
    !window.sb
  ) {
    window.sb = window.supabase.createClient(
      window.DHENORA_CONFIG.supabaseUrl,
      window.DHENORA_CONFIG.supabaseAnonKey
    );
  }
})();
