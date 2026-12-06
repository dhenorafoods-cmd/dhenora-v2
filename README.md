<<<<<<< HEAD
# DHENORA V2 — Integrated staging package (deploy-ready)

Customer storefront + Express API + Supabase migrations for DHENORA.

## Deploy targets

| Layer    | Platform | Folder |
|----------|----------|--------|
| Database | Supabase | `backend/database/migrations/` |
| API      | Render   | `backend/` |
| Frontend | Vercel   | `frontend/` |

**Start here:** [DEPLOY.md](./DEPLOY.md)

Also see:

- [DEPLOYMENT-CHECKLIST.md](./DEPLOYMENT-CHECKLIST.md) — short checklist  
- [INTEGRATION-STATUS.md](./INTEGRATION-STATUS.md) — what is implemented vs still staging  
- [README-STAGING.md](./README-STAGING.md) — original staging notes  

## Fixes in this package vs original ZIP

- Replaced misleading `frontend/js/api.js` (it used Supabase Auth tokens; live code uses custom JWT via `apiFetch` in `utils.js`).
- Clarified `frontend/js/config.js` for Vercel `/api` → Render proxy.
- Clearer CORS errors and safer local-dev behavior when `FRONTEND_ORIGINS` is empty.
- Expanded `backend/render.yaml` env documentation.
- Added this deploy guide.

## Tests

```bash
cd backend && npm install && npm test
```

Seven pure unit tests (referral + wallet checkout) should pass without external services.
=======
# dhenora-v2
>>>>>>> a2e253e58af0e97274294144f5ff63f500fb5c0f
