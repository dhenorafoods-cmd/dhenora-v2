# Dhenora backend — Render + Supabase

Standalone Node.js/Express API for the Dhenora storefront and admin dashboard. Requires Node.js 20 or newer.

## 1. Create Supabase project and database

1. Create a Supabase project.
2. Open **SQL Editor**.
3. Run migrations `001_initial_schema.sql` through `010_referral_monthly_cap_20000.sql` in numeric order.
4. Run `database/seed.sql` after all migrations.
5. In **Project Settings → API**, copy the Project URL and the `service_role` key. Store the service-role key only in Render environment variables. Never put it in Vercel or browser JavaScript.

The migration creates the tables, indexes, row-level security configuration and database functions used by the API. Access is made through the Render API using the service-role key; do not add public RLS policies to expose customer or order data.

The seed inserts a sample catalogue and sample coupons only when those state keys do not already exist. Review every product, price, image, stock count, coupon and claim before taking orders. Replace sample catalogue data with your actual approved products.

## 2. Prepare admin credentials

In a local terminal, from this backend folder:

```bash
npm install
npm run hash-password -- 'Choose-a-unique-password-with-12-or-more-characters'
```

Copy the bcrypt hash printed by the command into Render's `ADMIN_PASSWORD_HASH`. Set `ADMIN_EMAIL` to the admin login email you will use. The old browser-side `1234` PIN is not used.

Generate a strong random value for `JWT_SECRET` (at least 32 random bytes). Do not reuse passwords or expose these values in GitHub.

## 3. Configure Render environment variables

Copy `.env.example` as a reference. Add the variables in **Render → your Web Service → Environment**. Minimum required values:

- `NODE_ENV=production`
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `JWT_SECRET`
- `ADMIN_EMAIL`
- `ADMIN_PASSWORD_HASH`
- `FRONTEND_ORIGINS` (comma-separated exact origins, e.g. `https://www.dhenora.in,https://dhenora.in,https://your-project.vercel.app`)

For Cashfree payments, configure `CASHFREE_ENV=sandbox`, `CASHFREE_CLIENT_ID`, `CASHFREE_CLIENT_SECRET`, `CASHFREE_API_VERSION` and `CASHFREE_RETURN_URL`. Start in sandbox. Use production credentials only after Cashfree has approved and enabled your production account and you have tested the full payment flow.


For Shadowfax Forward Logistics, configure the `SHADOWFAX_*` variables in `.env.example`. Obtain account-specific staging credentials and confirm whether your account is `marketplace` or `warehouse`, and `regular` or `surface`. The adapter supports serviceability checks, prepaid rate quotes, booking, tracking, cancellation and an authenticated callback endpoint. Add the actual packed parcel weight during booking. Do not enable production until Shadowfax confirms the account settings and staging booking/callback tests pass.

## 4. Deploy on Render

1. Create a GitHub repository such as `dhenora-backend`.
2. Extract this ZIP and push the **contents of this folder** to the repository root.
3. In Render, create a **Web Service** connected to that repository.
4. Configure:
   - Runtime: `Node`
   - Root directory: `.`
   - Build command: `npm install`
   - Start command: `npm start`
   - Health check path: `/api/ready` (checks Supabase connectivity; `/api/health` is liveness only)
5. Add the environment variables above, then deploy.
6. Confirm `https://api.dhenora.in/api/health` returns JSON with `ok: true` after you point the API domain to the Render service. You can also test the Render-provided hostname directly.

This ZIP is already the backend project root, so do not set Render's root directory to `backend`.

## 5. Connect Vercel to Render

The included frontend `vercel.json` already rewrites `/api/*` to `https://api.dhenora.in/api/*`. Confirm that `api.dhenora.in` is attached to the Render web service and resolves correctly before deploying. If you use a different API hostname, update `frontend/vercel.json` to that exact hostname. Set `FRONTEND_ORIGINS` in Render to every exact browser origin used in production, including `https://www.dhenora.in` and `https://dhenora.in`; add Vercel preview origins only if you intend to use them.

## API routes included

- `GET /api/health`, `GET /api/ready`
- `GET /api/public/storefront`
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/password/forgot`, `POST /api/auth/password/reset`, `GET /api/auth/me`, `POST /api/auth/logout`
- `POST /api/payments/create-order`, `POST /api/payments/verify`
- `POST /api/orders/create`, `GET /api/orders/mine`, `GET /api/orders/track`
- `GET /api/wallet/me`, `POST /api/wallet/withdraw`
- `GET /api/shipping/serviceability/:pincode`, `POST /api/shipping/rate-quote`, `POST /api/shipping/book/:orderId`, `POST /api/shipping/track/:orderId`, `POST /api/shipping/cancel/:orderId`, and `POST /api/shipping/webhook/:secret` (Shadowfax Forward Logistics; admin-protected except the private callback endpoint)
- `POST /api/admin/login`, `GET /api/admin/state`, `PUT /api/admin/state/:key`, `GET /api/admin/orders`, `PUT /api/admin/orders`, `DELETE /api/admin/orders/:id` (draft orders only), `PATCH /api/admin/withdrawals/:id`, `GET /api/admin/customers`

## Security and data behaviour

- Customer passwords are bcrypt-hashed in the `customers` table. Customer/admin sessions are signed by Render using `JWT_SECRET`.
- The Supabase service-role key exists only in the backend environment.
- Orders are priced again on the server using the current database catalogue and coupon definitions. Stock and wallet deductions are performed inside a database transaction.
- Cashfree payment state is fetched from Cashfree by the backend. An order using a non-COD payment method is not marked paid unless that payment session verifies as `PAID` and its amount matches the order.
- A referral reward is 5% of the referred order total, rounded to the nearest rupee, with no per-order cap. The database calculates it server-side. After delivery, a database trigger credits the reward subject to a maximum of ₹20,000 in referral wallet credits per referrer per Indian calendar month (Asia/Kolkata). The monthly limit is shared across that referrer’s referred orders. If the monthly limit is reached, any excess on a delivered order is not carried forward. Existing orders and already-issued wallet credits are preserved; migration 010 changes the credit rule for future deliveries.
- Pending withdrawal requests reserve spendable wallet funds. The wallet is debited only when an admin records the real UPI/bank transfer as `Transferred`. This API does not itself move money.
- Admin payout completion expects the real transfer to have been made outside this system; enter its UTR when recording completion.
- Customer personal data and payout details are sensitive. Restrict Supabase project access, rotate exposed credentials, configure backups, define retention practices and have the privacy policy reviewed before public launch.

## Deliberate limitations in this bundle

- Shadowfax adapter code is included, but cannot be activated or verified without your SFX 360 account credentials, account type, service tier, registered pickup/return addresses and staging test. Callback field mapping must be confirmed by your Shadowfax integration contact.
- Dhenora Plus subscription purchase is disabled.
- Google OAuth sign-in is disabled; customer authentication uses username, mobile number or email plus password. WhatsApp OTP and email OTP customer authentication are removed.
- Image uploads are currently stored in admin JSON state as compressed data URLs, not uploaded to Supabase Storage.
- Gift-card and campaign sections remain primarily admin-side state/UI; a complete fulfilment, sending, redemption and reporting workflow is not implemented.
- Payment refunds are not automated. Cancel/refund prepaid orders through the payment provider's approved process and keep the records reconciled.
- This code has been syntax-checked locally but cannot be connected to your Supabase, Render, Cashfree or Meta accounts until you add your own credentials and deploy it. Complete sandbox and end-to-end testing before accepting live payments.


## Admin password + Google Authenticator (TOTP)

This backend now requires the configured admin email, password, and a current 6-digit TOTP code for `/api/admin/login`. The first admin visit uses the password to create an authenticator enrollment QR code; confirm the first code to activate MFA. TOTP secrets are encrypted with AES-256-GCM before storage in Supabase.

1. Apply `database/migrations/002_admin_mfa.sql` in the Supabase SQL editor.
2. Add `ADMIN_MFA_ENCRYPTION_KEY` to Render as a persistent 64-character hex string. Generate one with `node -e \"console.log(require('crypto').randomBytes(32).toString('hex'))\"`. Do not rotate it unless you intentionally reset MFA enrollment.
3. Ensure `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH`, and `JWT_SECRET` are configured in Render. The admin password hash is generated with `npm run hash-password -- 'your-long-password'`.
4. Deploy the backend so the `qrcode` dependency is installed from `package.json`.
5. Deploy the updated `admin.html` to Vercel. It connects to `https://api.dhenora.in/api` by default; set `window.DHENORA_API_URL` before the admin script if your API host differs.
6. Open the admin page, enter the admin email and password, scan the QR code in Google Authenticator, and confirm the six-digit code. Future sign-ins require password + code.

The admin dashboard's existing browser-side data stores and dashboard features are preserved. This login adds server-verified access and the backend's `/api/admin/*` routes enforce the signed admin JWT. Do not treat browser localStorage as a secure data store; sensitive admin data/actions should use the protected backend API.


## Customer username and password reset update

Before deploying the updated customer authentication routes, run `database/migrations/003_customer_username_password_reset.sql` and `database/migrations/004_password_reset_whatsapp_admin_queue.sql` in the Supabase SQL Editor. This adds unique usernames, records Terms & Conditions/Privacy Policy consent, and creates the one-time password-reset token table. Existing customers receive a generated username in the form `user_<id-fragment>` and can view/use it after signing in; they can also continue using their phone number or email.

Password reset requests are queued in the admin dashboard. The admin opens a prefilled WhatsApp message to the customer's registered mobile number and sends the secure one-time link manually. No Resend email delivery is used for this flow. Configure `FRONTEND_BASE_URL=https://www.dhenora.in`; deploy `reset-password.html` with the frontend. Links expire after 30 minutes and can be used once. The raw reset URL is encrypted at rest and returned only by admin-authenticated endpoints.

New registrations require a unique username and explicit acceptance of the Terms & Conditions and Privacy Policy. Customer registration and login use password authentication only; no WhatsApp or email OTP is used. Existing customers without an email address on their account cannot use the email-based reset request until their account email is updated by DHENORA support.

## Additional deployment notes

See `../LAUNCH-CONNECTION-CHECKLIST.md` for the full migration order, Render variable inventory, Shadowfax onboarding details and production acceptance test list. Do not put provider secrets in GitHub, browser code, or this README.


## Referral dashboard

`GET /api/wallet/referrals` returns safe referral-order summaries and current India-calendar-month credits. It does not expose referred customers' phone numbers, names or addresses. The 5% reward is calculated in PostgreSQL and credited on delivery, subject to the ₹20,000 per-referrer monthly cap.


## Administrator authentication update

This package uses password-only admin authentication at `POST /api/admin/login`; TOTP/MFA setup and verification routes are removed. Set `ADMIN_EMAIL=dhenorafoods@gmail.com` and a bcrypt `ADMIN_PASSWORD_HASH` in Render. The frontend does not contain the password.


## DHENORA V2 additive migration
Apply `database/migrations/012_customer_sessions.sql` after migrations 001–011. This migration enables server-side customer session revocation. Do not rerun historical migrations against a live database.


## V2 integration pass
See `V2-INTEGRATION-STATUS.md` before deploying. Migration `013_v2_operations.sql` is additive and MUST first be applied to a separate staging database after confirming 001-012 are applied. Configure the wallet expiry Render Cron Job separately; it is not automatically provisioned by this repository.


### Admin System Configuration panel
The staging admin panel exposes `/api/admin/system-config/status` and `/api/admin/system-config/test/:provider`. These routes require the existing admin JWT and an exact match to `ADMIN_EMAIL` (owner-only). Status responses expose presence/configuration flags only. Connection checks are read-only: Supabase select, Cashfree lookup of a synthetic non-existent order, and Shadowfax serviceability lookup using the configured pickup pincode. They do not create payments or shipments. Secrets remain in Render environment variables. The current backend has no team-member login or granular staff roles.
