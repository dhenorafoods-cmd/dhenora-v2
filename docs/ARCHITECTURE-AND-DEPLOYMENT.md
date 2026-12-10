# DHENORA V4.5 — deployment architecture

This is the deployment architecture for DHENORA V4.5 – Luxury Ready: **Vercel → Render → Supabase**.

```text
┌──────────────────────────────────────────────────────────┐
│ Vercel — one project (root directory: frontend/)         │
│   Customer website   https://dhenora.in                  │
│   Admin dashboard    https://dhenora.in/admin            │
│   /api/*  ── rewrite ─────────────────────────┐          │
└───────────────────────────────────────────────┼──────────┘
                                                ▼
┌──────────────────────────────────────────────────────────┐
│ Render — backend/  (Node.js / Express)                   │
│   Backend API · Payment processing · Business logic      │
└───────────────────────────────┬──────────────────────────┘
                                ▼
┌──────────────────────────────────────────────────────────┐
│ Supabase — PostgreSQL                                    │
│   Database · Authentication · Orders · Inventory         │
└──────────────────────────────────────────────────────────┘
```

## How the pieces connect

| Layer | Hosts | Responsibility |
|---|---|---|
| **Vercel** (one project) | `frontend/` | Static customer site at `dhenora.in`, admin dashboard at `dhenora.in/admin` (`/admin` is rewritten to `admin.html`), and the `/api/*` rewrite to Render. |
| **Render** | `backend/` | Express API: customer and admin authentication, checkout validation, Cashfree payment sessions and verification, wallet/referral rules, shipping, refunds. |
| **Supabase** | PostgreSQL | Customers and sessions, orders, inventory (product stock), wallet ledger, support tickets, audit logs. |

The browser only ever talks to `https://dhenora.in/api/...`. Vercel forwards those requests to Render (`frontend/vercel.json`), so the frontend needs no API URL, no CORS setup in normal use, and no secrets. Only Render holds the Supabase service-role key, `JWT_SECRET`, Cashfree and Shadowfax credentials. The browser never connects to Supabase with the service-role key.

Supporting services used by Render: Cashfree (payments), Shadowfax (shipping), Cloudinary (product images), Resend/WhatsApp (optional). UptimeRobot can ping `https://YOUR-SERVICE.onrender.com/api/ping` every 5 minutes to reduce free-tier sleep.

## Domains and routing (`frontend/vercel.json`)

| Request | Result |
|---|---|
| `dhenora.in/` and other pages | Static files from `frontend/` |
| `dhenora.in/admin` | Rewritten to `admin.html` (sent `noindex`, `no-store`) |
| `dhenora.in/admin.html` | 301 redirect to `/admin` |
| `dhenora.in/api/*` | Rewritten to `https://dhenora-v2.onrender.com/api/*` — **replace the hostname with your Render service URL** |
| `www.dhenora.in/*` | 301 redirect to `https://dhenora.in/*` |

## Payment flow

1. The storefront sends the cart and delivery details to `POST /api/payments/create-order`; the server recalculates price, stock, coupon, wallet and delivery rules and creates a Cashfree session.
2. The customer pays on Cashfree's hosted checkout.
3. The browser return path calls `POST /api/payments/verify`, and Cashfree calls `POST /api/payments/webhook`. The API asks Cashfree for the real order state; a browser-only "paid" value is never trusted. The webhook signature is checked over the raw request body.
4. The order is created idempotently in Supabase (one paid order even if verify and webhook both arrive).
5. The order appears in Admin; fulfil it with local delivery or Shadowfax.

**Point provider webhooks straight at Render, not at the Vercel domain**, so signatures are verified over the exact bytes sent:

- Cashfree: `https://YOUR-SERVICE.onrender.com/api/payments/webhook`
- Shadowfax: `https://YOUR-SERVICE.onrender.com/api/shipping/webhook/<SHADOWFAX_WEBHOOK_SECRET>`

## Deploy order

### 1. Supabase

1. Create the project in the region nearest Render (Singapore, `ap-southeast-1`).
2. SQL Editor → run `backend/database/ALL-IN-ONE.sql`, then `backend/database/VERIFY-DEPLOY.sql` and check every result.
3. Optional test data: `backend/database/seed-sample-products.sql` (replace before launch).
4. Settings → API: copy the Project URL and the **service_role** key. The service-role key goes to Render only.

### 2. Render

Create a Web Service with root directory `backend` (or apply `backend/render.yaml` as a Blueprint, which also creates the two cron jobs). Build `npm install`, start `npm start`, health check `/api/ready`, Node 20+.

Required variables (full list in `backend/.env.example`):

| Variable | Value |
|---|---|
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | from Supabase |
| `JWT_SECRET` | long random string; changing it later signs everyone out |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH` | owner login; generate the hash with `npm run hash-password` in `backend/` |
| `FRONTEND_BASE_URL` | `https://dhenora.in` |
| `FRONTEND_ORIGINS` | `https://dhenora.in,https://www.dhenora.in` |
| `TRUST_VERCEL_CLIENT_IP` | `true` (rate limits use the visitor address Vercel forwards) |
| `CASHFREE_*` | sandbox first; `CASHFREE_RETURN_URL=https://dhenora.in/` |
| `CLOUDINARY_*`, `SHADOWFAX_*`, `GOOGLE_CLIENT_ID` | as you enable each feature |

Render's free instance sleeps, and a sleeping instance can miss the first Cashfree webhook. Use a paid instance if checkout must stay instant.

### 3. Vercel (one project)

1. Import the repository. **Root Directory: `frontend`**. Framework preset: Other. No build command, no output directory.
2. Edit `frontend/vercel.json` and replace `dhenora-v2.onrender.com` with your Render hostname.
3. Add domains `dhenora.in` (primary) and `www.dhenora.in` (redirects to the apex).
4. Keep `API_BASE` as `/api` in `frontend/js/config.js`.
5. Vercel **Hobby is non-commercial only**; a shop should use **Pro**.
6. Google sign-in (optional): authorise `https://dhenora.in` as a JavaScript origin and set the public Client ID in `config.js` and `GOOGLE_CLIENT_ID` on Render.

## Where each secret lives

| Provider | Store here | Never store here |
|---|---|---|
| Vercel / frontend | Static files; public Google Client ID in `config.js` | Supabase service key, JWT secret, Cashfree/Shadowfax secrets |
| Render | Supabase service key, JWT secret, admin hash, Cashfree/Shadowfax/Cloudinary secrets, allowed origins | — |
| Supabase | Data and SQL migrations | Frontend/API source |

## Launch checklist

- [ ] `https://dhenora.in/api/health` and `/api/ready` respond through Vercel (ready confirms Supabase).
- [ ] `https://dhenora.in/admin` loads; first login completes authenticator enrolment.
- [ ] `https://www.dhenora.in` redirects to `https://dhenora.in`; `/admin.html` redirects to `/admin`.
- [ ] Registration, login, logout, password reset and Google sign-in work on the production domain.
- [ ] One Cashfree sandbox payment completes, the webhook arrives, and exactly one paid order appears in Admin.
- [ ] One COD order completes; a far-delivery order follows the "Awaiting Confirmation" call workflow.
- [ ] Rate limiting sees different visitors (check Render logs; if every visitor is one address, `TRUST_VERCEL_CLIENT_IP` is not `true`).
- [ ] Shadowfax test booking and callback work before enabling production credentials.
- [ ] Weekly export file appears in the private `dhenora-exports` bucket.

Live provider checks (Cashfree webhook, Shadowfax, DNS, Render cold starts) need your accounts and cannot be proven by the local tests.

## Known trade-off

`TRUST_VERCEL_CLIENT_IP=true` trusts the `X-Vercel-Forwarded-For` header. Someone who calls the Render URL directly (bypassing Vercel) can forge that header and dodge per-IP rate limits. Per-account login limits still apply. If this matters, put a trusted proxy that sends a shared secret in front of Render (`EDGE_SHARED_SECRET` is still supported by the API for that purpose).
