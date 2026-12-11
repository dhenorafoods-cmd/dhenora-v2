# Dhenora V6.1 – Automation check, Chrome login fix, Cloudflare setup

## 1. Automation (the two Render cron jobs)

| Job | Command | Schedule (UTC) | India time | What it does |
|---|---|---|---|---|
| `dhenora-wallet-expiry` | `npm run expire-wallet-credits` | `0 2 * * *` | every day 07:30 | Expires old wallet credit lots (SQL function `expire_dhenora_wallet_credits`) |
| `dhenora-nightly-backup` | `npm run nightly-backup` | `30 20 * * *` | **every night 02:00** | Saves all 17 tables as one private JSON file in Supabase Storage → bucket `dhenora-exports` → `nightly/YYYY-MM-DD.json`; deletes files older than 30 days |

**Checked from the code (passed):** both scripts parse; both stop with a clear message if `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` is missing; `SUPABASE-COMPLETE.sql` contains all 17 exported tables, the `expire_dhenora_wallet_credits()` function (granted only to `service_role`) and the private `dhenora-exports` bucket; backend tests 35/35 pass.

**Fixed:** `render.yaml` had no `rootDir`, so a Blueprint deploy would have run `npm install` at the repo root and failed. Added `rootDir: backend` to all three services. Render only reads `render.yaml` from the repo **root**, so either copy it there, or create the jobs by hand (below).

**Create each cron job by hand in Render:** New → Cron Job → same GitHub repo → Root Directory `backend` → Build `npm install` → Command and Schedule from the table → Environment: `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` only → Create.

**Prove it works (5 minutes, do this once):**
1. Render → the cron job → **Trigger Run**.
2. Logs must end with `{"ok":true,"expiredLots":0,...}` (wallet job) or `Uploaded private backup nightly/2026-..json ... bytes` (export job). `Missing SUPABASE_...` = env not set. `permission denied` = run `SUPABASE-COMPLETE.sql` again. `Bucket not found` = same SQL (it creates the bucket).
3. Supabase → Storage → `dhenora-exports` → `nightly/` shows today's file.

I could not run the live Render/Supabase jobs from here (no access to those servers), so step 1–3 is the real proof.

## 2. Chrome admin login error

I could not open your live site, so I fixed the causes the code actually has. In order of likelihood:

1. **"Request failed" after a few tries.** Admin login allowed 6 requests per 15 minutes and counted successful ones too. The 7th request got a plain-text 429, and Chrome (HTTP/2 has an empty status text) turned it into "Request failed". Now: only *wrong* passwords count (10 per 15 min), the answer is a readable message, and the page shows it.
2. **Chrome kept the old JavaScript for 30 minutes** (`vercel.json` cache header). So Chrome ran the old `utils.js` that did not send the admin token on `/admin`, while a new browser worked. JS/CSS now revalidate on every load, and every script/CSS link carries `?v=20261211`.
3. **The login box was not a real `<form>`.** Chrome's password manager could not save or fill it correctly, and Enter could fire sign-in twice. It is now a proper form, with one submit.
4. The email/password boxes inherited the big spaced "code" style (letters 12 px apart). Fixed.

**After you upload and Vercel redeploys, do this once in Chrome:**
- Open `chrome://password-manager/passwords`, delete the old saved `dhenora.in` password (a stale saved password is the most common cause of "Invalid admin email or password").
- Open dhenora.in/admin → press `Ctrl+Shift+R`.
- If it still says "too many attempts": wait 15 minutes, or Render → Manual Deploy → restart (the counter lives in memory).
- If you still see an error, send me the exact words on the red line, plus the status in Chrome → F12 → Network → `login`.

## 3. Cloudflare setup (staged – the site keeps working at every step)

Result: `https://api.dhenora.in` → Cloudflare Worker → Render → Supabase. The Worker gives the API the real visitor IP (so rate limits are per person), answers CORS preflights itself, and caches the product list for 60 s. Everything private (admin, login, wallet, payments) is never cached.

The Worker code is in `cloudflare-worker/` (it was missing from this zip; it has 9 passing tests).

**Step A – put dhenora.in on Cloudflare (free plan).**
1. dash.cloudflare.com → Add a domain → `dhenora.in` → Free.
2. Check that every existing DNS record was copied (the Vercel records for `dhenora.in` and `www`). Set those to **DNS only (grey cloud)** so Vercel keeps its own SSL. Also keep your email (MX/TXT) records.
3. At your domain registrar, change the nameservers to the two Cloudflare gives you. Wait until Cloudflare says **Active** (minutes to a few hours). The site stays up during this.

**Step B – make a secret.** Any random text of 40+ characters (for example `openssl rand -hex 32`). Use the same value in steps C and D. Never paste it in chat or commit it.

**Step C – Render:** Environment → add `EDGE_SHARED_SECRET` = your secret → Save (redeploys). Keep `TRUST_VERCEL_CLIENT_IP=true` for now.

**Step D – deploy the Worker** (on a computer with Node 20+):
```
cd cloudflare-worker
npm install
npx wrangler login
npx wrangler secret put EDGE_SHARED_SECRET     # paste the secret
npx wrangler deploy
```
`wrangler.toml` already attaches `api.dhenora.in` and points to `https://dhenora-v2.onrender.com`. No Node? Cloudflare → Workers & Pages → Create → Hello World → Edit code → paste `src/index.js` → Settings → Variables: add `ORIGIN_API_URL`, `ALLOWED_ORIGINS` (from `wrangler.toml`) and the secret `EDGE_SHARED_SECRET` → Settings → Domains & Routes → add custom domain `api.dhenora.in`.

**Step E – test (nothing user-facing has changed yet):**
```
curl https://api.dhenora.in/api/edge-health          # secretConfigured: true
curl https://api.dhenora.in/api/ready                # "ok":true
curl -sI https://api.dhenora.in/api/public/storefront | grep -i x-dhenora-edge   # MISS, then HIT on the 2nd run
```

**Step F – switch the website to it.** In `frontend/js/config.js` change both `"/api"` defaults (`apiBaseUrl` and `API_BASE`) to `"https://api.dhenora.in/api"`. Upload, wait for Vercel, test: storefront loads, customer login works, admin login works, one COD order. Then on Render set `TRUST_VERCEL_CLIENT_IP=false`.

**Rollback:** put `"/api"` back in `config.js` (the Vercel rewrite is still in `vercel.json`) and set `TRUST_VERCEL_CLIENT_IP=true`.

Leave the Cashfree and Shadowfax webhook URLs on the Render address until everything above is stable; the Worker passes the raw request body through unchanged, so you can move them to `api.dhenora.in` later.

Known trade-off: after you edit a product, shoppers can see the old catalogue for up to about a minute. Checkout still re-checks price and stock on the server.
