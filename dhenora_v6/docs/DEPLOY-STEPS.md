> **Legacy deployment notes:** This file records a previous V4.3 deployment and may contain old plan/domain assumptions. Use [`ARCHITECTURE-AND-DEPLOYMENT.md`](ARCHITECTURE-AND-DEPLOYMENT.md) for the current V4.4 setup. Confirm every Render hostname and plan in your own account before deploying.

# DHENORA deploy, step by step (written for your current setup)

## What exists today (read from your Render account)
- Live API: Render service **dhenora** -> https://dhenora-v2.onrender.com, Singapore, **Free plan**, repo
  `dhenorafoods-cmd/dhenora-v2`, root directory `DHENORA-V4.1/backend` (older code, no health check).
- Two other Render services (`dhenora-api`, `dhenora-backend`) are suspended. The old `vercel.json` pointed at the suspended `dhenora-api`.
- Missing on the live service: all CASHFREE_*, GOOGLE_CLIENT_ID, SHADOWFAX_*, EDGE_SHARED_SECRET (online payments cannot work yet).
- Your V4 Supabase project is the one in your screenshots (`irgophwfvlmmmidyqyjc`).

## Phase 1 - go live on the stack you already have (about 45 minutes)

### 1. Supabase (database)
1. Supabase -> **SQL Editor** -> New query -> paste all of `backend/database/ALL-IN-ONE.sql` -> Run.
   It is safe to re-run; it also contains migration 016 (locks wallet functions).
2. New query -> paste `backend/database/VERIFY-DEPLOY.sql` -> Run. Sections 1-4 must return **no rows**.
3. **Project Settings -> API Keys**: copy the **Secret key** (`sb_secret_...`). Do NOT use the publishable key on the server. Never paste it in chat or commit it.
4. Note the project **Region** (Project Settings -> General). Ideal: Southeast Asia (Singapore), same as Render.

### 2. GitHub (code)
1. Open repo `dhenorafoods-cmd/dhenora-v2` -> Add file -> Upload files.
2. Upload the whole `DHENORA-V4.3-reviewed` folder next to `DHENORA-V4.1` (keep V4.1 so you can roll back). Commit.
3. Check the repo has no `.env` file (the included `.gitignore` prevents it).

### 3. Render (API)
Service **dhenora** -> Settings:
- Root Directory: `DHENORA-V4.3-reviewed/backend`
- Build Command: `npm install`   Start Command: `npm start`
- Health Check Path: `/api/ready`
- Instance Type: **Starter** (Free sleeps after 15 minutes = 30-60 s first load)

Environment (keep existing values for the first group):
- Already set, keep: SUPABASE_URL (must equal `https://irgophwfvlmmmidyqyjc.supabase.co`), SUPABASE_SERVICE_ROLE_KEY (replace with the Secret key from step 1.3), JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD_HASH, FRONTEND_ORIGINS, FRONTEND_BASE_URL, JWT_EXPIRES_IN, NODE_ENV=production, PORT
- Add now: `TRUST_VERCEL_CLIENT_IP=true` (temporary, until Phase 2), `GOOGLE_CLIENT_ID`
- Add for online payments: `CASHFREE_CLIENT_ID`, `CASHFREE_CLIENT_SECRET`, `CASHFREE_ENV` (`sandbox` first, then `production`), `CASHFREE_WEBHOOK_SECRET`, `CASHFREE_RETURN_URL`
- Optional: SHADOWFAX_* (shipping), RESEND_API_KEY / RESEND_FROM_EMAIL (email)
Save -> Render redeploys. Watch Logs for "listening", not "Missing required environment variable".

### 4. Check the API
```
curl https://dhenora-v2.onrender.com/api/health
curl https://dhenora-v2.onrender.com/api/ready          # must say database ok
curl -i https://dhenora-v2.onrender.com/api/public/storefront   # 200 JSON
curl -i https://dhenora-v2.onrender.com/api/nope        # must be 404, not 401
API_URL=https://dhenora-v2.onrender.com node backend/scripts/smoke.cjs
```

### 5. Vercel (storefront)
`frontend/vercel.json` already proxies `/api` to `dhenora-v2.onrender.com`. Deploy the `frontend` folder (Root Directory `DHENORA-V4.3-reviewed/frontend`).
Vercel Hobby is non-commercial only; use Pro, or host the same folder on Cloudflare Pages.
Open the site: products load, register/login works, admin.html login works (then enrol MFA).

### 6. Payments and webhooks
- Cashfree dashboard -> Webhooks -> `https://dhenora-v2.onrender.com/api/payments/webhook`
- Make one sandbox online payment and one COD order end to end, then switch `CASHFREE_ENV=production`.
- Shadowfax webhook (if used): `/api/shipping/webhook/<SHADOWFAX_WEBHOOK_SECRET>` - use a NEW secret (the old one was logged).

### 7. Add products
The catalogue is currently empty (`products = []`). Add products in admin. Keep photos small for now (they live inside the catalogue JSON).

## Phase 2 - speed (after Phase 1 works)
Follow `docs/CLOUDFLARE-STAGED-MIGRATION.md` section 8: Worker on `api.dhenora.in`, set `EDGE_SHARED_SECRET` on both sides, change `API_BASE`,
remove the Vercel rewrite, set `TRUST_VERCEL_CLIENT_IP=false`. Then move product photos to Supabase Storage / R2.

## Cleanup
Delete the suspended Render services (`dhenora-api`, `dhenora-backend`) once V4.3 is stable. If the old Supabase project "dhenora DB" (Seoul) is unused, pause or delete it.
