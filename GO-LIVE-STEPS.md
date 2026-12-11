# DHENORA V6.2 – Go live, start to finish

Stack: **GitHub → Vercel (site + admin) → Render (API + 2 cron jobs) → Supabase (database)**, with Cashfree (payments), Shadowfax (shipping), Resend (e-mails), Sentry (error alerts), GitHub Actions (tests + health check).
Do the steps in order. Every step has a test; do not continue until it passes.

## What this zip does and does not do
| In your diagrams | In this zip |
|---|---|
| GitHub Actions: test, deploy, smoke test | **Yes** – `.github/workflows/ci.yml`. Vercel and Render deploy from GitHub by themselves; the workflow waits for them, then smoke-tests the live site |
| …migrate | **Yes, but manual on purpose** – `migrate.yml`. A database change should never run by accident on every push |
| Health check every 15 minutes | **Yes** – `health.yml` (GitHub e-mails you when it fails) |
| Sentry alerts | **Yes** – switches on when you set `SENTRY_DSN` |
| Nightly backup 02:00 IST | **Yes** – daily, keeps 30 days, reads every row (the old export stopped at 1000 rows per table) |
| Customer alerts (e-mail) | **Yes** – customer confirmation + "new order" e-mail to you, via Resend |
| Customer alerts (WhatsApp) | **No** – needs Meta-approved message templates first |
| Auto courier booking after payment | **No, on purpose** – you press Book in admin, so a wrong address never costs a shipment |
| Realtime ping to admin | **No** – admin shows new orders on refresh; the owner e-mail covers instant alerts |

## 1. Supabase (database)
1. Supabase → SQL Editor → paste all of `backend/database/SUPABASE-COMPLETE.sql` → Run.
2. The last result table must show `true` on every row.

## 2. Admin password
Double-click `make-admin-password.html`, type a new password (12+ characters), copy the code it shows (this is `ADMIN_PASSWORD_HASH`).

## 3. GitHub
Repo `dhenorafoods-cmd/dhenora-v2` → Add file → Upload files → drag in the folders `backend`, `frontend`, `cloudflare-worker`, `docs` **and `.github`** → Commit.
If your computer hides `.github`, use Add file → Create new file, type `.github/workflows/ci.yml`, paste the file's text (repeat for `health.yml` and `migrate.yml`).
Check there is no `.env` file in the repo.

## 4. Render – API service
Settings: Root Directory `backend` · Build `npm install` · Start `npm start` · Health Check Path `/api/ready` · Instance Type **Starter** (Free sleeps).
Environment: copy every line from `RENDER-ENV.template.txt` and fill in the values (secrets only in Render, never in GitHub).
**Test:** `https://dhenora-v2.onrender.com/api/ready` shows `"ok":true`.

## 5. Render – the two cron jobs
New → Cron Job → same repo → Root Directory `backend` → Build `npm install` → Environment: only `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.
| Name | Command | Schedule (UTC) | = India time |
|---|---|---|---|
| dhenora-wallet-expiry | `npm run expire-wallet-credits` | `0 2 * * *` | 07:30 daily |
| dhenora-nightly-backup | `npm run nightly-backup` | `30 20 * * *` | **02:00 daily** |

**Test:** open each job → Trigger Run. Logs must end with `{"ok":true,...}` (wallet) and `Uploaded private backup nightly/2026-..json` (backup). Supabase → Storage → `dhenora-exports` → `nightly` shows the file.

## 6. Vercel – site and admin
Root Directory `frontend`, no build command. Settings → Domains: `dhenora.in` and `www.dhenora.in` show Valid Configuration.
**Test:** `https://dhenora.in/api/public/storefront` lists your products · the site has no red banner · `https://dhenora.in/admin` signs in with email + password.
Chrome: delete any old saved dhenora.in password first, then Ctrl+Shift+R.

## 7. Payments, shipping and e-mail (test mode first)
- **Resend:** create an account, verify the domain `dhenora.in`, create an API key → `RESEND_API_KEY` and `RESEND_FROM_EMAIL` (must use the verified domain).
- **Continue with Google:** follow `docs/GOOGLE-SIGNIN-SETUP.md` (create the Client ID in Google Cloud, set `GOOGLE_CLIENT_ID` on Render). The button appears on the login window only after that.
- **Cashfree** dashboard → Webhooks → `https://dhenora-v2.onrender.com/api/payments/webhook`; put the signing secret in `CASHFREE_WEBHOOK_SECRET`.
- **Shadowfax** webhook → `https://dhenora-v2.onrender.com/api/shipping/webhook/<SHADOWFAX_WEBHOOK_SECRET>`.
- **Test:** place one COD order and one sandbox online payment. Check: order appears in admin · stock went down · you and the customer got an e-mail · Supabase table `notification_events` has `sent` rows.

## 8. Monitoring
- **Sentry:** sentry.io → new project → Node.js / Express → copy the DSN → Render `SENTRY_DSN` → Save. Alerts then e-mail you on server errors.
- **GitHub Actions:** repo → Actions tab → enable workflows. `Health check` runs every 15 minutes; `CI and smoke test` runs on every push. Optional: Settings → Variables → `SITE_URL` if your address differs from https://dhenora.in.
- **Database updates later:** Actions → "Update database (manual)" needs the secret `SUPABASE_DB_URL` (Supabase → Connect → Session pooler URI).

## 9. Switch to real money
1. Render: `CASHFREE_ENV=production` with the production keys; `SHADOWFAX_ENV=production` with production credentials and the pickup/return address and GSTIN filled in.
2. Add real photos, prices and stock in Admin → Products.
3. Place one real ₹ order end to end, then refund it.

## 10. Optional later: Cloudflare
Follow `docs/CLOUDFLARE-AND-AUTOMATION.md`, parts 3 onward. Not needed to go live.

## Final checklist
- [ ] `/api/ready` ok · [ ] admin login works in Chrome · [ ] COD order e-mails arrive · [ ] sandbox payment completes and order appears
- [ ] both cron jobs Trigger-Run OK and a file is in `dhenora-exports/nightly` · [ ] GitHub Actions green · [ ] Sentry DSN set
- [ ] Cashfree and Shadowfax webhook URLs saved · [ ] production keys set only after tests pass

---
## V6.4 extra steps: notifications
1. **Supabase → SQL Editor:** run `backend/database/migrations/018_notifications.sql` (or the whole `SUPABASE-COMPLETE.sql` again; it is safe to re-run). The last table must show `true` on all rows.
2. **VAPID keys (for phone/desktop push):** on your computer, in `backend/`: `npm install` then `npm run vapid`. Add the two keys to Render → Environment (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`), plus `VAPID_SUBJECT=mailto:dhenorafoods@gmail.com`. Save (Render redeploys).
3. **Deploy** `backend/` to Render and `frontend/` to Vercel (same repository folders as before).
4. **Test:** (a) open dhenora.in/admin → bell appears top right → click "Turn on alerts on this device". (b) On the storefront, sign in, open the bell → "Turn on". (c) Place a test COD order: the admin bell shows "New order" within 20 seconds, and the customer gets "Order placed". (d) Admin → Growth → Notifications & Offers → send an Offer to Everyone: it shows in the customer bell and as a phone notification.
5. iPhone: push works only after "Add to Home Screen" (iOS 16.4+).
