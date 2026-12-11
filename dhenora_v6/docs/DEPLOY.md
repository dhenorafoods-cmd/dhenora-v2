> **Current guide:** see [`ARCHITECTURE-AND-DEPLOYMENT.md`](ARCHITECTURE-AND-DEPLOYMENT.md) (Vercel → Render → Supabase).

# DHENORA — deploy on Supabase + Render + Vercel (step by step)

Deploy the three parts separately, in this order. Never deploy the parent folder as one app.

| Part | Platform | Folder |
|---|---|---|
| Database | Supabase (Postgres) | `backend/database/` |
| API | Render Web Service | `backend/` |
| Website + admin | Vercel | `frontend/` |

## 1. Supabase
> Repo layout tip: Render **Root Directory** is the path to the `backend` folder and Vercel **Root Directory** is the path to the `frontend` folder, e.g. `DHENORA-V4.2/backend` and `DHENORA-V4.2/frontend` if you pushed the outer folder.

1. supabase.com → **New project** (choose the region closest to your Render region, e.g. Singapore). Save the database password.
2. **SQL Editor → New query** → paste all of `backend/database/ALL-IN-ONE.sql` → **Run**. It is safe to run again.
3. Optional: run `backend/database/seed-sample-products.sql` for 12 placeholder products (replace prices/photos in Admin → Products).
4. **Project Settings → API**: copy the **Project URL** and the **service_role** key. The service key goes to Render only, never to Vercel or the browser.
5. Check **Table Editor**: `customers`, `orders`, `store_state`, `payment_sessions`, `admin_security`… should exist.

## 2. Render (API)
1. Make a Git repo containing the `DHENORA-V4` folder (GitHub). Render → **New → Web Service**, root directory `backend`, runtime Node, build `npm install`, start `npm start`, health check path `/api/ready`. (Or use `backend/render.yaml` as a Blueprint.) Use a paid instance for real shops: free instances sleep and can miss payment webhooks.
2. Create your admin password hash on your computer: `cd backend && npm install && npm run hash-password -- 'YourStrongPassword12!'` (12+ characters). Copy the printed `$2b$…` value.
3. Add environment variables (full list in `backend/.env.example`):
   `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET` (long random), `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH`, `FRONTEND_BASE_URL=https://www.dhenora.in`, `FRONTEND_ORIGINS=https://www.dhenora.in,https://dhenora.in` (add your `*.vercel.app` URL while testing), Cashfree keys (see `CASHFREE-SETUP.md`), `GOOGLE_CLIENT_ID` (optional).
   In Render's environment editor the admin hash contains `$` characters: paste it as-is.
4. Deploy. Open `https://YOUR-API.onrender.com/api/health` → `{"ok":true}` and `/api/ready` → ok (means Supabase is reachable).
5. Later, once wallet credits are in use: add a Render **Cron Job** running `npm run expire-wallet-credits` daily (`0 2 * * *`), root `backend`.

## 3. Vercel (website)
1. Vercel → **Add New → Project** → import the repo → **Root Directory `frontend`**, Framework “Other”, no build command, no output directory.
2. In `frontend/vercel.json` replace `https://dhenora-v2.onrender.com` with your actual Render service URL if it differs (the `/api/*` rewrite). Commit and redeploy.
3. Add your domain (`www.dhenora.in`) in Project → Domains and follow the DNS instructions.
4. Put the final site URL in Render's `FRONTEND_ORIGINS` and `FRONTEND_BASE_URL`, then redeploy Render.

## 3b. Orders beyond 15 km
Set `STORE_LOCATION_LAT`, `STORE_LOCATION_LNG` (your real pickup point; right-click it in Google Maps to copy), `LOCAL_DELIVERY_RADIUS_KM=15` and `LOCAL_PINCODES` on Render. Test: place an order with a pincode outside the list (e.g. 560001): it must show cash-on-delivery only, end as **Awaiting Confirmation**, appear under Admin → Orders → **Needs Call**, and Shadowfax booking must stay unavailable until you press **Customer confirmed**.

## 4. First checks (10 minutes)
1. `https://YOUR-SITE/` loads, products appear (or run the sample seed).
2. Create an account with a test mobile number (starts 6–9) and email; sign out; sign in.
3. `/admin.html` → email + password. First time: add the shown key to Google Authenticator, type the 6-digit code in the code box and press **Unlock** again.
4. Admin → Products: add a real product with price and stock; it appears on the site after refresh.
5. Place a **COD** order; see it in Admin → Orders and in the customer's My Orders.
6. Switch `CASHFREE_ENV=sandbox`, place an online order with a Cashfree test instrument; the order appears paid. Close the tab right after paying once to prove the webhook creates the order.
7. Run `API_URL=https://YOUR-SITE node backend/scripts/smoke.cjs`.
8. Only when all pass: set `CASHFREE_ENV=production` with live keys and the live webhook URL.

## Troubleshooting
| Symptom | Cause / fix |
|---|---|
| Site shows “offline catalogue” toast | `/api` rewrite in `vercel.json` points to the wrong Render URL, or Render is asleep/crashed. Open `/api/health` directly |
| Browser console CORS error | Your site's exact origin is missing from Render `FRONTEND_ORIGINS` |
| Admin login says “Invalid credentials” | Wrong `ADMIN_EMAIL`/hash; re-run `hash-password` and update Render |
| Admin save fails with 413 | Too many/large product photos; use image URLs |
| Payment paid but no order | Webhook URL or `CASHFREE_WEBHOOK_SECRET` wrong in Cashfree/Render; the customer's browser return also confirms it |
| Everyone locked out of login for 15 minutes | Rate limit keyed on the wrong IP; confirm the site is served through the Vercel `/api` rewrite |
| Changed `JWT_SECRET` | All sessions, admin MFA enrolment and saved reset links stop working (re-enrol MFA) |
