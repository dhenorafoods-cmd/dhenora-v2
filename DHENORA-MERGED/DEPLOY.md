# DHENORA V2 — Deploy guide (Supabase + Render + Vercel)

This package is a **staging-ready** full-stack store for DHENORA.
Deploy the three pieces **separately**:

| Piece     | Platform  | Root folder   |
|-----------|-----------|---------------|
| Database  | Supabase  | SQL in `backend/database/migrations/` |
| API       | Render    | `backend/`    |
| Frontend  | Vercel    | `frontend/`   |

Do **not** deploy the parent folder as one app.

---

## 0. Prerequisites

- Node.js 20+ (for local password hashing)
- Accounts: [Supabase](https://supabase.com), [Render](https://render.com), [Vercel](https://vercel.com)
- Optional later: Cashfree sandbox, Shadowfax SFX 360, Resend

---

## 1. Supabase (database)

1. Create a **new** project (use a separate staging project; do not use production for first deploy).
2. Open **Project Settings → API** and copy:
   - **Project URL** → `SUPABASE_URL`
   - **service_role** key → `SUPABASE_SERVICE_ROLE_KEY`  
     (server only — never put this in the frontend or Vercel)
3. Open **SQL Editor** and run migrations **in order**:

```text
backend/database/migrations/001_initial_schema.sql
002_admin_mfa.sql
003_customer_username_password_reset.sql
004_password_reset_whatsapp_admin_queue.sql
005_shadowfax_shipping.sql
006_atomic_password_reset.sql
007_shadowfax_webhook_events.sql
008_admin_wallet_adjustment.sql
009_remove_customer_otp_and_referral_5_percent.sql
010_referral_monthly_cap_20000.sql
011_referral_reporting.sql
012_customer_sessions.sql
013_v2_operations.sql
```

4. Optional: run `backend/database/seed.sql` only if you understand what it inserts.
5. After `013`, review wallet credit lots in the Table Editor before enabling the expiry cron.
6. Confirm tables such as `customers`, `user_sessions`, `store_state`, `admin_security` exist.

---

## 2. Backend on Render

### 2.1 Create Web Service

1. New → **Web Service** → connect the Git repo that contains this project  
   **or** upload/deploy from the `backend/` folder.
2. Settings:
   - **Root Directory:** `backend` (if the repo root is the parent package)
   - **Runtime:** Node
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/api/ready`

### 2.2 Generate admin password hash (local)

```bash
cd backend
npm install
npm run hash-password -- 'YourStrongAdminPassword12!'
```

Copy the bcrypt hash into `ADMIN_PASSWORD_HASH`.

### 2.3 Environment variables (required)

Set these in Render → Environment:

| Variable | Example / notes |
|----------|-----------------|
| `NODE_ENV` | `production` |
| `PORT` | `10000` (Render sets this; keep in sync) |
| `SUPABASE_URL` | from Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | from Supabase (service_role) |
| `JWT_SECRET` | long random string (32+ chars) |
| `JWT_EXPIRES_IN` | `7d` |
| `ADMIN_EMAIL` | your owner login email |
| `ADMIN_PASSWORD_HASH` | bcrypt hash from step 2.2 |
| `FRONTEND_BASE_URL` | `https://your-app.vercel.app` (or custom domain) |
| `FRONTEND_ORIGINS` | comma-separated exact origins, e.g. `https://your-app.vercel.app,https://www.dhenora.in` |

Optional (add when ready):

- Cashfree: `CASHFREE_*` (start with `CASHFREE_ENV=sandbox`)
- Shadowfax: `SHADOWFAX_*` (start with `SHADOWFAX_ENV=sandbox`)
- Resend: `RESEND_API_KEY`, `RESEND_FROM_EMAIL`
- Store location: `STORE_LOCATION_LAT`, `STORE_LOCATION_LNG`, `LOCAL_DELIVERY_RADIUS_KM`

Full list and comments: `backend/.env.example`.

### 2.4 Deploy and verify

1. Deploy the service. Note the public URL, e.g. `https://dhenora-api.onrender.com`.
2. Open:
   - `https://YOUR-RENDER-URL/api/health` → `{ "ok": true, ... }`
   - `https://YOUR-RENDER-URL/api/ready` → `{ "ok": true, ... }` (needs Supabase working)

### 2.5 Wallet expiry Cron Job (after migration 013 review)

- New → **Cron Job**
- Schedule: `0 2 * * *` (02:00 UTC daily)
- Build: `npm install`
- Start: `npm run expire-wallet-credits`
- Same `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` as the API
- Root directory: `backend`

---

## 3. Frontend on Vercel

### 3.1 Point API rewrite at your Render service

Edit `frontend/vercel.json` and set the rewrite destination to **your** Render URL:

```json
{
  "rewrites": [
    {
      "source": "/api/:path*",
      "destination": "https://YOUR-RENDER-SERVICE.onrender.com/api/:path*"
    }
  ]
}
```

The storefront calls `/api/...` (see `js/utils.js` → `apiFetch`). Vercel proxies those requests to Render, so the browser stays same-origin.

### 3.2 Deploy

1. New Vercel project → import the repo.
2. **Root Directory:** `frontend`
3. Framework preset: **Other** (static HTML)
4. Build command: leave empty (or `echo "static"`)
5. Output directory: `.` or leave default for static
6. Deploy

### 3.3 After you have the Vercel URL

1. Add the exact Vercel origin(s) to Render `FRONTEND_ORIGINS`  
   (e.g. `https://dhenora-xxx.vercel.app,https://www.dhenora.in`).
2. Set Render `FRONTEND_BASE_URL` to the primary public site URL.
3. Redeploy Render if you changed env vars (or restart the service).

### 3.4 Optional browser Supabase client

Only if a page still needs the Supabase JS client: set `supabaseUrl` / `supabaseAnonKey` in `frontend/js/config.js` to the **anon** key (never service_role). Customer auth itself uses the custom JWT API, not Supabase Auth sessions.

---

## 4. First login checklist

### Admin

1. Open `https://YOUR-VERCEL-URL/admin.html`
2. Sign in with `ADMIN_EMAIL` + password you hashed
3. On first login, enroll Google Authenticator (TOTP) when prompted
4. Confirm System Configuration / health reads look sane

### Customer (storefront)

1. Open the site root
2. Create account (username, Indian mobile, email, password)
3. Confirm session persists and Account / Wallet load
4. Place a test cart only after Cashfree sandbox is configured

---

## 5. Cashfree & Shadowfax (when ready)

1. Keep `CASHFREE_ENV=sandbox` and `SHADOWFAX_ENV=sandbox` until end-to-end tests pass.
2. Set webhook URLs in provider dashboards to your **Render** public URL paths (see backend routes for exact paths).
3. Put return/success URLs on the **Vercel** (or custom) domain.
4. Never switch to production credentials until sandbox checkout, webhooks, and shipping booking succeed.

---

## 6. Local development (optional)

```bash
# Backend
cd backend
cp .env.example .env   # fill real staging values
npm install
npm start              # default port 10000

# Frontend: serve static files and either
#  - set window.DHENORA_CONFIG.API_BASE = "http://localhost:10000/api" before config.js, or
#  - use a local reverse proxy that maps /api → localhost:10000
```

Unit tests (no external services):

```bash
cd backend
npm test
```

---

## 7. Security reminders

- **Never** put `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET`, Cashfree secrets, or Shadowfax tokens in frontend files, Vercel client env, GitHub, or chat.
- Use separate Supabase + Render + Vercel projects for staging vs production.
- Rotate any secret that was pasted into an insecure channel.
- `FRONTEND_ORIGINS` must list exact browser origins (scheme + host + port if any).

---

## 8. What is still staging-level

See `INTEGRATION-STATUS.md` and `README-STAGING.md`. Notable gaps before production:

- FEFO inventory / batch allocation on orders  
- Full GST invoice PDF + credit notes  
- Automated email/WhatsApp lifecycle workers  
- Team roles and MFA recovery flows  
- Full refund reconciliation and COD edge cases  

This guide gets a **working staging stack** online so you can test those remaining items against real services.
