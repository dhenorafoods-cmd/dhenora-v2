# Dhenora V6 – fixes and connection checklist

## What was fixed in this zip
1. **Admin page could not talk to the API after login** – `frontend/js/utils.js` only sent the admin token on `/admin.html`, but the live page is `/admin`. Fixed.
2. **Admin login**: the Google Authenticator step is now OFF by default (email + password only). Set `ADMIN_MFA_REQUIRED=true` on Render to turn it back on. The password is still checked on the server; admin routes still reject requests without a token.
3. **Database permission error** (`permission denied for table store_state`) – `backend/database/SUPABASE-COMPLETE.sql` now grants the API role access to every table and locks the public key out.
4. **CORS**: `https://dhenora-v2-frontend.vercel.app` added to `FRONTEND_ORIGINS` (render.yaml, .env.example) so admin login works on that URL too.
5. **Clear errors**: a sleeping/starting Render server now shows "The server is starting up…" instead of a confusing message.

## Connect the three services (in this order)
**1. Supabase** – SQL Editor → paste all of `backend/database/SUPABASE-COMPLETE.sql` → Run. The last result table must show `true` on every row.

**2. Render** (Web Service, root directory `backend`, build `npm install`, start `npm start`) – Environment:
| Variable | Value |
|---|---|
| SUPABASE_URL | https://irgophwfvlmmmidyqyjc.supabase.co |
| SUPABASE_SERVICE_ROLE_KEY | service_role key from Supabase → Project Settings → API Keys |
| JWT_SECRET | long random text |
| ADMIN_EMAIL | your admin email |
| ADMIN_PASSWORD_HASH | run `npm run hash-password` in `backend/` and paste the result |
| ADMIN_MFA_REQUIRED | false |
| FRONTEND_ORIGINS | https://dhenora.in,https://www.dhenora.in,https://dhenora-v2-frontend.vercel.app |
| FRONTEND_BASE_URL | https://dhenora.in |
| TRUST_VERCEL_CLIENT_IP | true |
Test: open `https://dhenora-v2.onrender.com/api/ready` → must show `"ok":true`.

**3. Vercel** – Root Directory `frontend`, no build command. `frontend/vercel.json` forwards `/api/*` to Render. Settings → Domains: `dhenora.in` and `www.dhenora.in` must show Valid Configuration.
Test: open `https://dhenora.in/api/public/storefront` → shows your products. Then open `https://dhenora.in/admin` and sign in.

---
## V6.1 (11 Dec 2026)
- Admin login: failed-only rate limit (10/15 min), JSON 429 message, readable errors in Chrome (empty `statusText`), real `<form>` for the Chrome password manager, no double submit, readable email/password fields.
- JS/CSS no longer cached for 30 min (`vercel.json`), plus `?v=20261211` on all local scripts/styles.
- `render.yaml`: added `rootDir: backend` for the web service and both cron jobs.
- New `cloudflare-worker/` (Worker + 9 tests) and `docs/CLOUDFLARE-AND-AUTOMATION.md` (cron proof steps, Chrome checklist, Cloudflare setup).

## V6.2
- Nightly backup at 02:00 IST (was weekly), paginated (the old export silently stopped at 1000 rows per table), 30-day retention, run fails if any table cannot be read.
- Order e-mail alerts (customer + owner) through Resend, logged in `notification_events`; Sentry error alerts (when `SENTRY_DSN` is set).
- `.github/workflows`: CI + live smoke test, 15-minute health check, manual database update.
- `RENDER-ENV.template.txt` and a rewritten `GO-LIVE-STEPS.md`. Backend tests: 41/41.

## V6.3
- Continue with Google: button label now always "Continue with Google"; waits for Google's script instead of staying hidden if it loads late.
- Fixed admin Settings -> Google Sign-In: the Client ID check had a regex typo (`\\.`) and rejected every valid ID, so the Save button never worked. Messages updated (no redeploy needed after saving).
- New `docs/GOOGLE-SIGNIN-SETUP.md`: Google Cloud Console steps, origins to enter, publishing, troubleshooting.

## V6.4 – Notifications, wallet withdrawal history, sign-in hardening
**Notifications (customers and admin)**
- New tables `notifications`, `campaigns`, `push_subscriptions` + database triggers (`backend/database/migrations/018_notifications.sql`, also inside `SUPABASE-COMPLETE.sql`). Every event creates a notification automatically, whichever code path caused it.
- **Admin gets:** new order, payment received, order cancelled/delivered/awaiting confirmation, referral/wallet withdrawal request, new support token, customer reply on a token, new customer, refund started/failed. Bell + live feed in the admin top bar (checked every 20 s), sound, desktop alert, and phone/desktop push even when the tab is closed.
- **Customers get:** order placed / payment / every status change, withdrawal requested / transferred (with UTR) / rejected, wallet credits (referral rewards, refunds, adjustments) and expiries, support replies and ticket status, refund result, plus **campaign and offer** messages. Bell + list in the storefront header, "Turn on notifications" button, browser push.
- **Admin → Growth → Notifications & Offers:** send an Offer / Campaign / Announcement to Everyone, Plus members, Past buyers or New customers; history with delete.
- Push needs VAPID keys: run `npm run vapid` in `backend/`, put `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` on Render. Without them everything still works in-app.
- `frontend/sw.js` is a notification-only service worker (no caching).
**Wallet withdrawal history:** new `GET /api/wallet/withdrawals` and a "Withdrawal history" card under the wallet (amount, method, masked payout details, requested/updated dates, UTR, status, totals).
**Sign-in hardening (Chrome):** token kept in memory if Chrome blocks storage; old token no longer sent to sign-in calls; second header `X-Session-Token` (the edge Worker strips only `x-dhenora-*`); social icons centred; bottom navigation always visible on phones and the installed app.
