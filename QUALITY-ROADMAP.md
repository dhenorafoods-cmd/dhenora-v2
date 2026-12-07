# Path to 8/10 on every area

## Done in this build
- Full EN / KN / HI dictionary + `applyLanguage()` for static + JS UI
- Nav, bottom nav, heroes, trust, footer, auth labels, cart/orders/products strings
- Contact + track pages tagged
- Language cycles: English → ಕನ್ನಡ → हिंदी → English
- Storefront modules operational (products, cart, checkout, orders)
- Header logo image, no username, Indian phone validation
- Deploy docs (Supabase + Render + Vercel)

## Still needed for solid 8/10 everywhere
1. **Server Google ID token verify** (`google-auth-library`) — production auth security
2. **Live Cashfree + Shadowfax** sandbox E2E — payments/shipping scores
3. **Admin content sections** (schema-driven) — theme editor score
4. **Product images + seed catalogue** in Supabase/admin — first-visit polish
5. **Mobile QA** on real devices after Vercel deploy
6. **Legal pages** (terms/privacy) as real HTML if linked

## Target scores after this package + your live config
| Area | Before | Now (code) | After live config |
|------|--------|------------|-------------------|
| Backend | 7.5 | 7.5 | 8+ |
| Security | 7 | 7 | 8 with Google verify |
| Design/theme | 7 | 7.5 | 8 |
| Storefront | 5.5 | 7 | 8 with real products |
| Auth UX | 6.5 | 7.5 | 8 |
| Admin/CMS | 4 | 4.5 | 8 needs section editor |
| Deploy readiness | 7 | 7.5 | 8 |
| **i18n EN/KN/HI** | partial | **8** | 8+ |
