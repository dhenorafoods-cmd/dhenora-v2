# DHENORA V2 — Quick deployment checklist

Full step-by-step instructions: **[DEPLOY.md](./DEPLOY.md)**

1. **Supabase** — new staging project → run migrations `001` … `013` in order → copy Project URL + **service_role** key.
2. **Render** — Web Service, root `backend/` → set env vars from `backend/.env.example` (required: Supabase, JWT, admin hash, `FRONTEND_ORIGINS`).
3. Hash admin password locally: `cd backend && npm i && npm run hash-password -- 'YourStrongPassword12!'`
4. Verify `https://YOUR-RENDER/api/health` and `/api/ready`.
5. **Vercel** — project root `frontend/` → edit `frontend/vercel.json` rewrite destination to your Render URL → deploy.
6. Add the Vercel origin to Render `FRONTEND_ORIGINS` and set `FRONTEND_BASE_URL`.
7. Admin: open `/admin.html` → enroll TOTP on first login.
8. Customer: register/login on storefront; confirm wallet/orders endpoints.
9. Only after reviewing migration 013 wallet lots: add Render Cron `npm run expire-wallet-credits` (`0 2 * * *`).
10. Cashfree/Shadowfax: keep sandbox until full webhook + booking tests pass.

Never put `SUPABASE_SERVICE_ROLE_KEY` or payment secrets in the frontend or Vercel client env.
