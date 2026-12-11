# DHENORA V4.5 — setup (Vercel → Render → Supabase)

```text
Vercel (one project, frontend/)
  ├─ Customer website   https://dhenora.in
  ├─ Admin dashboard    https://dhenora.in/admin
  └─ /api/*  ──rewrite──▶  Render (backend/, Express API, payments, business logic)
                              └──▶  Supabase (database, authentication data, orders, inventory)
```

The full explanation, routing table, payment flow and launch checklist are in [`docs/ARCHITECTURE-AND-DEPLOYMENT.md`](docs/ARCHITECTURE-AND-DEPLOYMENT.md). This file is the short deploy sequence.

## 1. Supabase
1. New project in the same region as Render (Singapore).
2. SQL Editor → run `backend/database/ALL-IN-ONE.sql`, then `backend/database/VERIFY-DEPLOY.sql`.
3. Optional test catalogue: `backend/database/seed-sample-products.sql`.
4. Settings → API: copy the Project URL and the **service_role** key (Render only).

## 2. Render (API)
Root directory `backend`, or apply `backend/render.yaml` as a Blueprint. Build `npm install`, start `npm start`, health check `/api/ready`.

Set at least: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH` (`npm run hash-password -- 'YourStrongPassword12!'`), `FRONTEND_BASE_URL=https://dhenora.in`, `FRONTEND_ORIGINS=https://dhenora.in,https://www.dhenora.in`, `TRUST_VERCEL_CLIENT_IP=true`, the `CASHFREE_*` values (sandbox first, `CASHFREE_RETURN_URL=https://dhenora.in/`) and `CLOUDINARY_*`. Everything else is in `backend/.env.example`.

Webhooks go **directly to Render**:
- Cashfree: `https://YOUR-SERVICE.onrender.com/api/payments/webhook`
- Shadowfax: `https://YOUR-SERVICE.onrender.com/api/shipping/webhook/<SHADOWFAX_WEBHOOK_SECRET>`

The blueprint also creates two cron jobs: wallet expiry (daily) and weekly export (Mondays).

## 3. Vercel (one project)
1. Import the repo. **Root Directory `frontend`**, framework preset Other, no build command.
2. In `frontend/vercel.json` replace `dhenora-v2.onrender.com` with your Render hostname.
3. Add domains `dhenora.in` (primary) and `www.dhenora.in` (redirects to the apex).
4. Keep `API_BASE` as `/api` in `frontend/js/config.js`.
5. Use Vercel **Pro**: Hobby is non-commercial only.

## 4. UptimeRobot (optional)
HTTP(s) monitor on `https://YOUR-SERVICE.onrender.com/api/ping` every 5 minutes to reduce free-tier sleep.

## 5. First login and test order
1. Open `https://dhenora.in/admin`. Sign in; on first login add the shown key to Google Authenticator and enter the 6-digit code.
2. Admin → Products: upload a photo (stored on Cloudinary when configured).
3. Create a customer account, place a COD order, then a Cashfree sandbox payment. Confirm exactly one paid order.
4. Far pincodes (outside 575001–575030 or beyond 15 km) are cash on delivery and wait for the confirmation call before shipping.

## 6. Checks before shipping a change
```bash
cd backend && npm install && npm test && npm run check
API_URL=https://dhenora.in npm run smoke   # after the site is live
```
