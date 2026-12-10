# DHENORA backend — Render + Supabase

This folder is the Node.js 20+ Express API. It is the only runtime that handles customer authentication, admin authorization, order validation, payment verification, and Supabase access in this package. Vercel serves the frontend and forwards `/api/*` to this service; Supabase is the database.

For end-to-end topology and provider setup, follow [`../docs/ARCHITECTURE-AND-DEPLOYMENT.md`](../docs/ARCHITECTURE-AND-DEPLOYMENT.md).

## Supabase setup

1. Create the Supabase project in a region close to the Render API where possible.
2. Run `database/ALL-IN-ONE.sql` in the Supabase SQL Editor. It contains the consolidated migrations through migration `016`.
3. Run `database/VERIFY-DEPLOY.sql` and review the output.
4. Optionally run `database/seed-sample-products.sql` for test data only. Replace sample products and verify every product claim before launch.
5. Copy the Supabase Project URL and service-role key. Put both in Render only. Never expose the service-role key to the storefront, Vercel, or GitHub.

## Admin credentials

From this folder, install dependencies and generate a password hash:

```bash
npm install
npm run hash-password -- 'Use-a-unique-strong-password'
```

Set `ADMIN_EMAIL` and the resulting `ADMIN_PASSWORD_HASH` in Render. Generate a unique, high-entropy `JWT_SECRET` and keep it stable: changing it invalidates existing customer/admin sessions and encrypted MFA/reset material.

The first admin login starts Google Authenticator TOTP enrollment. Scan the QR/secret and confirm the current six-digit code. Later owner logins require the password and current TOTP code. The current admin is owner-only; team accounts and granular staff roles are not enabled.

## Render setup

When deploying this repository as a monorepo, set:

- Root directory: `backend`
- Build command: `npm install`
- Start command: `npm start`
- Health check path: `/api/ready`

The included `render.yaml` is the Blueprint template. Set all required values from `.env.example`; it is the complete variable reference. `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET`, Cashfree secrets, Shadowfax credentials, and `EDGE_SHARED_SECRET` must remain server-side.

The `/api/health` route is liveness only. `/api/ready` checks the Supabase dependency and is the preferred deployment health check.

## Frontend connection

**Vercel (one project, root directory `frontend/`):** the customer site is `dhenora.in` and the admin dashboard is `dhenora.in/admin`. `frontend/vercel.json` rewrites `/api/*` to `https://dhenora-v2.onrender.com/api/*`. Set `TRUST_VERCEL_CLIENT_IP=true` on Render. Replace the hostname if your Render service URL is different. Keep `API_BASE` as `/api` in `frontend/js/config.js`.


Set `FRONTEND_ORIGINS` on Render to the exact public storefront origins, comma-separated. See the deployment guide for the full sequence and smoke-test commands.

## Google sign-in

The storefront uses Google Identity Services and sends an ID token to `POST /api/auth/google`. The backend verifies the token and audience. Set the public Web Client ID in `frontend/js/config.js` and the matching `GOOGLE_CLIENT_ID` in Render. This implementation does not use a Google OAuth client secret or callback URL; do not add a client secret to browser code.

## Main API groups

- Health: `GET /api/health`, `GET /api/ready`
- Storefront: `GET /api/public/storefront`
- Customer auth: register, login, Google sign-in, logout, current session, password reset
- Orders: create COD/free orders, list customer orders, track order
- Payments: Cashfree session creation, server verification, signed webhook
- Wallet/referrals: balances, referral summaries, withdrawals
- Shipping: serviceability, rate quote, booking, tracking, cancellation, callback
- Admin: owner login/MFA, system configuration status/tests, catalogue/orders/customers/withdrawals/support and operational routes

## Important behavior and limits

- The browser does not choose the paid state or authoritative order total. The backend recalculates totals and checks Cashfree payment status/amount.
- Cashfree webhook verification uses the raw request body and signature headers. Test this through the deployed route before switching to production credentials.
- Customer sessions can be revoked server-side. Password reset uses hashed single-use tokens and revokes active sessions after a successful reset.
- Far-delivery orders may be held for manual customer confirmation and are not automatically sent to the courier.
- Dhenora Plus subscription purchase is disabled; Plus status is granted by the owner/admin.
- Shadowfax requires active account credentials, confirmed pickup/return data and staging tests.
- Product photos uploaded in Admin go to Cloudinary when `CLOUDINARY_*` is set on Render. Otherwise the compressed image stays in the catalogue.
- Weekly export: `npm run weekly-export` uploads a private JSON file to the `dhenora-exports` bucket. The Render blueprint schedules it. Download one file and confirm you can read it before relying on it.
- The admin configuration panel reports provider readiness and performs limited read-only checks; secrets remain in Render environment variables and are not editable from the customer-facing browser.

## Local verification

```bash
npm test
npm run check
```

The tests are local unit/integration checks using test doubles where appropriate. They do not prove that your Supabase project, DNS, Cashfree account, Google app, Shadowfax account, or production webhooks are configured correctly. Complete the launch checklist in the deployment guide before taking live payments.
