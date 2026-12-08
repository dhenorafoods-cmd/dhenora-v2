# DHENORA — staged Cloudflare API edge deployment

## What this package does

This package adds a Cloudflare Worker reverse-proxy in front of the **existing Express API**.
It preserves API paths, query strings, HTTP methods, request bodies and headers while forwarding
requests to the configured origin. This lets you test Cloudflare in front of the existing
Render service without changing the Express application or database.

**This is not a full Express-to-Workers port.** The application routes, authentication,
admin permissions, rate limiting, Supabase access, Cashfree integration and Shadowfax
integration still execute on the existing Render backend. Do not shut down Render.

`GET /api/health` is answered by the Cloudflare edge. `GET /api/ready` and all other API
routes are forwarded to Render; `/api/ready` therefore continues to check Supabase.

The Worker does not parse or rebuild webhook bodies. It forwards the original request body
stream and signature headers to the origin, where the existing Cashfree verification runs.
Verify this behavior with Cashfree sandbox webhooks before production cutover.

## 1. Requirements

- A Cloudflare account with permission to create Workers.
- Node.js 20 or newer and npm.
- The existing Render API must remain online.
- Your existing secrets from Render. Do not paste secrets into source files or commit them.

## 2. Deploy the Worker to a test URL

Open a terminal in `cloudflare-worker`:

```powershell
npm install
npx wrangler login
npx wrangler secret put ORIGIN_API_URL
```

When prompted for `ORIGIN_API_URL`, enter the **origin root**, for example:

```text
https://YOUR-EXISTING-RENDER-SERVICE.onrender.com
```

Do not add `/api`, and do not use a trailing route. Then run:

```powershell
npm test
npx wrangler deploy
```

Wrangler prints a Worker URL similar to `https://dhenora-api-edge.<account>.workers.dev`.
Save that exact URL for the Vercel rewrite test.

## 3. Test the Worker before routing the website through it

Replace `<WORKER-URL>` with the URL printed by Wrangler:

```powershell
Invoke-RestMethod "<WORKER-URL>/api/health"
Invoke-RestMethod "<WORKER-URL>/api/ready"
```

Expected:
- `/api/health`: `service` is `dhenora-cloudflare-edge`.
- `/api/ready`: response comes from the existing API and reports the Supabase dependency.
- Test login, admin login/MFA, product/catalogue reads, order creation/tracking, wallet,
  shipping quote/booking, and Cashfree sandbox create/verify/webhook flows using the same
  safe test data you use against Render.

Do not test payment or shipping actions with live credentials until sandbox checks pass.
Confirm webhook delivery and signature verification in the existing backend logs.

## 4. Update Vercel only after Worker tests pass

In `frontend/vercel.json`, change the API rewrite destination from the Render URL to the
exact Worker URL. Keep the `/api/$1` suffix:

```json
{
  "version": 2,
  "rewrites": [
    {
      "source": "/api/(.*)",
      "destination": "https://YOUR-WORKER-URL/api/$1"
    }
  ],
  "headers": [
    {
      "source": "/(.*)",
      "headers": [
        { "key": "X-Content-Type-Options", "value": "nosniff" },
        { "key": "Referrer-Policy", "value": "strict-origin-when-cross-origin" },
        { "key": "X-Frame-Options", "value": "SAMEORIGIN" },
        { "key": "Permissions-Policy", "value": "camera=(), microphone=(), geolocation=(self)" }
      ]
    }
  ]
}
```

Deploy the Vercel frontend and repeat the same API smoke tests through your public website.
Keep the old Render rewrite value in a safe note so rollback is immediate.

## 5. Secrets and environment variables

`ORIGIN_API_URL` is a Cloudflare Worker secret and should contain the current Render origin URL.
The Worker does not need Supabase, JWT, Cashfree or Shadowfax secrets: those remain on Render
because the business logic still runs there.

Keep the existing Render environment variables unchanged, including:
`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET`, `ADMIN_EMAIL`,
`ADMIN_PASSWORD_HASH`, `FRONTEND_ORIGINS`, Cashfree credentials and Shadowfax credentials.

Ensure `FRONTEND_ORIGINS` on Render contains the exact browser origins you use, such as
`https://www.dhenora.in` and `https://dhenora.in`, if both are served. The Vercel rewrite is
server-to-server; the browser's origin remains your storefront domain.

## 6. Rollback

If any test fails, restore the previous Render destination in `frontend/vercel.json`:

```json
"destination": "https://YOUR-EXISTING-RENDER-SERVICE.onrender.com/api/$1"
```

Redeploy Vercel. Leave Render running throughout the migration.

## 7. Scope and next stage

This staged gateway proves the Cloudflare edge-to-origin path; it does not prove the whole
backend runs natively on Workers. A true migration requires porting each Express route and
middleware to a Worker-compatible router/runtime, replacing Node-only assumptions and
validating all integrations, scheduled jobs and tests. No Supabase schema or migration files
are changed by this package.


## 8. Recommended topology (V4.3 review): Worker on its own domain, no Vercel proxy hop

The rewrite in section 4 makes every API call travel Browser -> Vercel -> Worker -> Render. Vercel's
rewrite is itself a proxy, so it adds latency and hides the visitor's IP from the Worker. Prefer:

```
Browser -> Cloudflare (api.dhenora.in, Worker) -> Render (Singapore) -> Supabase (Singapore)
Browser -> static host (Vercel Pro or Cloudflare Pages) for HTML/CSS/JS
```

1. Add a Custom Domain `api.dhenora.in` to the Worker (Cloudflare dashboard -> Workers -> dhenora-api-edge -> Settings -> Domains).
2. Generate a secret and set it in BOTH places (same value):
   `npx wrangler secret put EDGE_SHARED_SECRET` and Render env `EDGE_SHARED_SECRET`.
3. Render env `FRONTEND_ORIGINS` must list the storefront origins (already required). Auth uses the
   `Authorization` header, not cookies, so no extra CORS credentials setup is needed.
4. In `frontend/js/config.js` set `API_BASE: "https://api.dhenora.in/api"` (or define
   `window.DHENORA_CONFIG = { API_BASE: "https://api.dhenora.in/api" }` before it) and remove the `/api` rewrite from `vercel.json`.
5. Keep Cashfree/Shadowfax webhook URLs pointed at the Worker or Render URL; either works.
6. Verify: `API_URL=https://api.dhenora.in node backend/scripts/smoke.cjs`, then
   `curl -I https://api.dhenora.in/api/public/storefront` twice: the second response should carry `x-dhenora-cache: HIT`.

Until step 4 is done and you still proxy through Vercel, set `TRUST_VERCEL_CLIENT_IP=true` on Render so
shoppers are not all counted as one visitor by the rate limiter (this legacy mode is spoofable on direct hits).
