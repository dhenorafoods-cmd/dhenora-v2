# DHENORA V4.5 — Luxury Checkout · Vercel · Render · Supabase

**Start here:** [SETUP.md](SETUP.md). Deployment architecture: **Vercel** (one project: customer site `dhenora.in` + admin `dhenora.in/admin`) → **Render** (backend API, payments, business logic) → **Supabase** (database, orders, inventory). Details in [docs/ARCHITECTURE-AND-DEPLOYMENT.md](docs/ARCHITECTURE-AND-DEPLOYMENT.md).

```
frontend/   Vercel (one project)  index.html, admin.html (served at /admin), /api rewrite to Render
backend/    Render API         src/, database/ALL-IN-ONE.sql, render.yaml
```



## V4.5 checkout update

* Checkout payment choices now use a grouped, mobile-friendly layout aligned with DHENORA's green-and-gold storefront: UPI apps/QR, credit/debit cards, netbanking/wallets, and pay on delivery.
* UPI apps such as Google Pay and PhonePe are shown as examples only. The customer completes the actual method selection on Cashfree's secure checkout page; availability depends on Cashfree, the bank, and device.
* The existing server-authoritative payment flow is unchanged: Render creates the Cashfree session; Cashfree handles payment; the backend verifies the payment or validates the signed webhook; Supabase stores the confirmed order. The browser never marks an online order paid.
* Far-delivery restrictions remain enforced: online methods and wallet use are hidden/disabled for out-of-zone orders, which remain pay-on-delivery and require the confirmation call.
* The 15-second guest login prompt from the previous V4.5 update is retained.

## Deployment architecture and current integration guide



## Deploy in this order

### 1. Supabase (database)
1. Create a project → **SQL Editor** → paste and run `backend/database/ALL-IN-ONE.sql` (safe to re-run).
2. Optional: run `backend/database/seed-sample-products.sql` for 12 placeholder products. Replace prices, photos and descriptions in Admin → Products before launch. Real lab-test values and batch numbers must be added by you.
3. Copy **Project URL** and the **service_role** key (Settings → API). The service key is for Render only — never put it in the frontend.

### 2. Render (API)
1. New **Web Service** from the `backend/` folder (or use `render.yaml`). Build `npm install`, start `npm start`, health check `/api/ready`.
2. Set environment variables (see `backend/.env.example`):

| Variable | Value |
|---|---|
| `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` | from Supabase |
| `JWT_SECRET` | long random string (Render can generate it). Changing it later signs everyone out and breaks admin MFA / saved reset links |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH` | run `npm run hash-password` locally to create the hash |
| `FRONTEND_ORIGINS` | `https://www.dhenora.in,https://dhenora.in` (exact origins) |
| `FRONTEND_BASE_URL` | `https://www.dhenora.in` |
| `CASHFREE_ENV`, `CASHFREE_CLIENT_ID`, `CASHFREE_CLIENT_SECRET`, `CASHFREE_WEBHOOK_SECRET` | from Cashfree (start with `sandbox`) |
| `CASHFREE_RETURN_URL` | `https://www.dhenora.in/` |
| `GOOGLE_CLIENT_ID` | optional; enables “Continue with Google” (the server verifies every Google token) |
| `STORE_LOCATION_LAT/LNG`, `LOCAL_DELIVERY_RADIUS_KM` | enables free local delivery by distance |
| `SHADOWFAX_*`, `RESEND_*` | optional courier / email |

3. In Cashfree set the webhook URL to `https://<your-render-url>/api/payments/webhook`.

### 3. Vercel (frontend)
1. Import the repo, **Root Directory = `frontend`**, framework “Other”, no build command.
2. Edit `frontend/vercel.json`: replace `https://dhenora-v2.onrender.com` with your actual Render service URL, if it differs.
3. Add the domain `www.dhenora.in`.

### 4. First admin login
Open `/admin.html`, enter the admin email and password. On first login the page shows a key: add it to Google Authenticator, type the 6-digit code into the “Authenticator code” box and press **Unlock** again. Later logins need the password plus the current code.

## What changed in V4
* **Storefront and admin now use your attached designs** (green luxury header with your logo, footer with © Dhenora 2026, same admin panel) but run on the real backend. The attached files kept customers, passwords, orders and payments in the browser.
* Create account: no username; Indian mobile (10 digits, starts 6–9) and standard email validation, on both browser and server; Terms/Privacy consent.
* **Security fixes**: Google sign-in used to trust whatever email the browser sent (anyone could log in as any customer) — the server now verifies the Google token; orders accept only whitelisted fields; the admin panel can no longer overwrite payment status with a stale copy; rate limits use the real client IP behind Vercel; unguessable order IDs.
* **Payments**: a paid online checkout now creates its order on the server (verify call or Cashfree webhook), so money can no longer be taken without an order.
* Admin fixes: dashboard crash (`fmtINR` undefined) fixed; Google Authenticator code is entered on the page instead of pop-ups.
* Dhenora Plus is granted by you (admin → customer), not self-served in the browser; the “Join Plus” button opens WhatsApp.

## V4.2 additions
* **Orders beyond 15 km of Mangaluru are never sent to the courier automatically.** The server decides local vs far (map location when shared, otherwise the pincode list in `LOCAL_PINCODES`, default 575001-575030; unknown places count as far). A far order is saved as **Awaiting Confirmation**, is **cash on delivery only** (no online payment, no wallet), and cannot be packed or booked until you open it in Admin → Orders (tab **Needs Call**), call the customer, and press **Customer confirmed** (or **Reject**, which returns the stock). The server also refuses to book Shadowfax for an unconfirmed order. The order screen shows a *Shipping confirmation* line (waiting for call / booked with AWB and courier status / not booked).
* Store location comes from `STORE_LOCATION_LAT/LNG` (default: the Mangaluru store coordinates from your design); radius `LOCAL_DELIVERY_RADIUS_KM` (default 15).
* Sign-in / Sign-up wording is now plain (“Login”, “Sign Up”), the mobile number box checks Indian numbers as you type (accepts +91 / 0 prefixes, must be 10 digits starting 6–9), and the Google button is the official Google button (shown only when `GOOGLE_CLIENT_ID` is set).
* New SQL: `migrations/015_far_delivery_call_confirmation.sql` (already included in `ALL-IN-ONE.sql`; re-run it in Supabase).

## V4.1 additions
* Admin refunds now call the real refund endpoint (they previously called a route that does not exist and always failed). Refund amount is checked against the amount actually paid; double clicks cannot refund twice.
* Withdrawals: “Mark Transferred” now waits for the server before showing success (it used to show success even if the server refused), and a **Reject** button was added. The “Manual Transfer” button was removed because it only changed numbers in the browser, never the real wallet.
* Admin crash fixes: missing helpers for dates and product-photo upload (`fmtDate`, `fmtDateTime`, `compressImage`, `readFileAsDataURL`), and the Our Story / Why Trust Us editors no longer crash on a brand-new database.
* Docs merged from V3 into `docs/` (deploy guide, Cashfree guide); obsolete status files were dropped.

## Tests
`cd backend && npm install && npm test` — 35 tests (checkout totals, field whitelisting, Google token checks, admin merge, server-side order creation, spoof-proof rate-limit IP, log redaction, storefront cache). `cd cloudflare-worker && npm test` — 8 tests.
Browser tests (need `pip install playwright && playwright install chromium`): `python3 tests/browser/test_store.py frontend`, `test_admin_full.py frontend`, `test_info.py`.
`API_URL=https://your-site npm run smoke` against a deployed site (see `scripts/smoke.cjs`).

## Known limits / your decisions
* Run a full test-mode payment (Cashfree sandbox) and a COD order end-to-end after deploying; the offline checks here use stand-ins for Supabase/Cashfree.
* Product photos uploaded in Admin are stored inside the catalogue; prefer hosted image URLs for many/large photos.
* The “Save 5% on every order” Plus banner text is from your design, but the API only gives Plus members free shipping. Change the wording or add the discount.
* No Content-Security-Policy header yet (the pages use inline scripts and several CDNs).


## Integration Control Center (V4.3 additions)
The owner-only Admin → Integrations → Integration Control Center reads provider readiness from Render environment variables and stores enable/disable preferences in the Supabase `store_state` row `integration_settings`. Secret values are never returned to the browser. Add optional credentials from `backend/.env.example` to Render, redeploy/restart the API, then refresh the control center.

**Important scope note:** Cashfree, Shadowfax, Resend, the existing campaign/referral, inventory and wallet/Plus features are already represented in the current application. The control center also provides secure readiness/toggle management for WhatsApp Cloud API, GA4/Meta Pixel, AI support and GST setup. Those new provider credentials alone do not complete customer-facing message automation, AI chat, event tracking or legally compliant GST invoice generation; those workflows require separate implementation, provider approval/templates, consent and tax configuration before being switched on in production.


