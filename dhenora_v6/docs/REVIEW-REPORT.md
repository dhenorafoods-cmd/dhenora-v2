# DHENORA V4.3 — code review, fixes and deployment path

Reviewed: all 96 files of `DHENORA-V4_3-CLOUDFLARE-STAGED.zip` (backend, frontend, Cloudflare Worker, SQL, tests).

## How this was verified (and what was not)

| Check | Result |
|---|---|
| `node --check` on every backend + frontend JS file | Pass, 0 syntax errors |
| Original backend tests (`node --test`) | 22/22 pass (README said 17) |
| Original Worker tests | 3/3 pass |
| After fixes: backend / Worker tests | **29/29** and **8/8** pass |
| CodeRabbit CLI review / CodeRabbit autofix | **Not run.** CLI not installed in the sandbox and not signed in; autofix needs a GitHub PR plus `gh`; the project is not a git repo. Findings below are a manual review. |
| `npm install`, running the real Express app, real Supabase / Cashfree / Shadowfax | **Not possible** here (no network). Findings marked *(code-read)* are confirmed by reading code, not by executing the server. SQL was not run against Postgres. |

To get the real CodeRabbit pass: push this folder to GitHub, open a PR (CodeRabbit reviews it),
then run the autofix skill locally, or run `coderabbit auth login` then `coderabbit review --agent`.

## Findings

Severity labels follow CodeRabbit's scale. **Fixed** = changed in this copy; **Open** = needs your decision.

| # | Sev | Where | Issue | Status |
|---|---|---|---|---|
| 1 | Critical | `database/ALL-IN-ONE.sql`, `migrations/013` | `credit_dhenora_refund_wallet`, `expire_dhenora_wallet_credits`, `next_dhenora_invoice_number` are `SECURITY DEFINER` with **no REVOKE**. Supabase exposes public functions at `/rest/v1/rpc/*`, executable by default to the public anon key, so anyone with that key could credit any wallet with any amount, then withdraw it. All real callers use the service-role key, so revoking is safe. *(code-read)* | **Fixed** — migration `016` (also appended to ALL-IN-ONE). Run it, then the verification query in the file. |
| 2 | Major | `src/app.js` `clientIp()` | Rate-limit key came from the first value of `X-Forwarded-For` / `X-Vercel-Forwarded-For`, which the caller controls. Calling the Render URL directly with a rotating header bypasses **every** limit, including admin login and password guessing. *(code-read)* | **Fixed** — `utils/client-ip.js`: headers trusted only with the Worker's shared secret (or an explicit legacy opt-in). Unit-tested. |
| 3 | Major | `routes/public.routes.js`, admin `compressImage` | `/api/public/storefront` made 4 Supabase queries per page view with `no-store`, and product photos/videos are stored as base64 **inside** the catalogue JSON, so every visit downloads and re-reads all of it. This is the main speed problem. | **Partly fixed** — 30 s in-process cache + edge cache + `Cache-Control`. **Open:** move images to Supabase Storage / R2 and store URLs. |
| 4 | Major | `routes/admin.routes.js` refunds | If Cashfree accepted a refund but a later save failed, the row was marked `FAILED`; FAILED rows are excluded from "already refunded", so the same order could be refunded twice. | **Fixed** — row becomes `PENDING` with a "use Sync, do not refund again" error. |
| 5 | Major | `frontend/js/admin/boot.js` → `PUT /admin/state/products` | Admin saves the **whole** products array, including `stock`, from what it loaded at start. Any price edit while shoppers order restores old stock numbers, enabling overselling. *(code-read)* | **Fixed** — admin sends `stock` only for products whose stock it edited; the server keeps live stock for the rest (`utils/products-merge.js`, tested). A millisecond-wide race remains. |
| 6 | Minor | `src/app.js` logger | Shadowfax webhook secret is in the URL path and the logger printed `req.path`, writing it to Render logs. | **Fixed** — path redacted. Also rotate `SHADOWFAX_WEBHOOK_SECRET` since it may already be in logs. |
| 7 | Minor | `routes/operations.routes.js` | Bare `router.use(requireAdmin)` mounted at `/api` turns every unknown `/api/*` path into 401 instead of 404 (the project's own smoke test expects 404). *(code-read)* | **Fixed** — scoped to `/admin`. |
| 8 | Minor | `services/cashfree.service.js` | No timeout on Cashfree calls; a slow provider hangs requests. | **Fixed** — 15 s timeout, 504. |
| 9 | Minor | `routes/wallet.routes.js` | `withdrawSchema.parse` throws a ZodError → HTTP 500 for bad input. | **Fixed** — `safeParse`, 400. |
| 10 | Minor | `src/services/order.service.js` + SQL | Far-delivery orders are inserted as `Confirmed` by the RPC, then flipped to `Awaiting Confirmation` by a second, non-atomic update that only logs on failure. | **Open** — let `create_dhenora_order` take the status from `p_order_data`. Not changed because SQL could not be tested here. |
| 11 | Minor | `routes/auth.routes.js` | Login returns early when the account does not exist (no bcrypt work), so response time reveals whether an email/phone is registered. | Open (low). |
| 12 | Info | `bcryptjs` cost 12 | Pure-JS bcrypt at cost 12 is slow on Render Starter (0.5 CPU) and blocks the CPU under login bursts. | Open — use native `bcrypt`. |
| 13 | Info | `middleware/auth.js` | Every authenticated request does a Supabase round-trip to validate the session. | Open — optional 30 s per-session cache. |
| 14 | Info | Admin auth | Admin JWT (8 h) cannot be revoked; a TOTP code can be replayed inside its 90 s window. | Open (low). |
| 15 | Info | Frontend | No Content-Security-Policy; CDN scripts without SRI (already noted in README). Output escaping (`esc()`) is applied consistently; no XSS found in the files sampled. | Open. |
| 16 | Info | `wallet.routes.js` | Bank account numbers stored in plain `payout_details`. RLS protects them from the anon key, but consider encrypting at rest. | Open. |
| 17 | Info | `shipping.routes.js` `/book` | Check-then-act: a double click can book two Shadowfax shipments before the AWB is saved. | Open (low). |

Things that are done well: Cashfree webhook signature over raw bytes, amount re-verification with Cashfree, idempotent
paid-order creation, server-side price/stock/wallet recalculation, hashed + single-use reset tokens, RLS enabled on all 19 tables,
revocable customer sessions, Google token verification on the server.

## Deployment path (for speed)

**Recommendation: keep Render + Supabase, add Cloudflare as the API front door on its own domain, and fix the three real bottlenecks.
Do not chain Vercel → Cloudflare → Render.**

Why, with facts checked on 8 Dec 2026:
- Render has **no India region** (Oregon, Ohio, Virginia, Frankfurt, Singapore); Singapore is the nearest. A service's region cannot be changed after creation.
- Render **Free** instances spin down after 15 minutes (cold starts); your `render.yaml` correctly uses **Starter**. Keep it.
- Vercel **Hobby is non-commercial only**; a shop needs **Pro** (or host the static files on Cloudflare Pages instead, whose terms you should confirm).
- A checkout makes roughly 6–10 sequential Supabase calls. If Supabase is in a different region from Render, each call costs ~50–70 ms; in the same region ~2 ms.

| Option | Speed | Effort | Verdict |
|---|---|---|---|
| A. Vercel + Render + Supabase as shipped (Vercel `/api` rewrite) | Slowest: extra proxy hop, no caching, can't see real IPs | none | No |
| B. A + Cloudflare **behind** the Vercel rewrite (this zip's staged plan) | Adds a hop; only the health check is faster | low | Test step only |
| **C. Cloudflare Worker at `api.dhenora.in` → Render (Singapore) → Supabase (Singapore), static on Vercel Pro or Cloudflare Pages** | Fastest realistic: catalogue served from edge cache, no extra hop, real client IP | low–medium | **Choose this** |
| D. Port the whole API to Workers | Potentially fastest, but a rewrite of every route and integration | high | Later, not now |

### Do in this order
1. Apply migration `016` in Supabase and run its verification query (security first, 5 minutes).
2. Confirm your Supabase project region. If it is not Singapore (`ap-southeast-1`), plan a move so it matches Render; this is the biggest latency win after caching.
3. Deploy the backend from this folder; set `EDGE_SHARED_SECRET` (and `TRUST_VERCEL_CLIENT_IP=true` only until step 5 is finished).
4. Deploy the Worker, set `ORIGIN_API_URL` and the same `EDGE_SHARED_SECRET`, attach `api.dhenora.in`.
5. Point `API_BASE` at `https://api.dhenora.in/api`, remove the Vercel rewrite, set `TRUST_VERCEL_CLIENT_IP=false`. See `docs/CLOUDFLARE-STAGED-MIGRATION.md` §8.
6. Move product photos/video out of the catalogue JSON into Supabase Storage or R2 (finding 3). Until then the first visit still downloads every photo.
7. Rotate `SHADOWFAX_WEBHOOK_SECRET` (finding 6), then run `scripts/smoke.cjs` and a Cashfree sandbox payment + COD order end to end.

Cache side effect to know about: the catalogue can be up to ~60 s stale for shoppers after an admin edit (edge) and the stock shown on product
cards can lag by the same amount; checkout always re-validates price, stock and coupons on the server.


## Added after the first review
- `.gitignore`, `frontend/robots.txt`, `frontend/sitemap.xml` (were missing); `vercel.json` rewrite target fixed (pointed at a suspended Render service).
- `backend/database/VERIFY-DEPLOY.sql` and `docs/DEPLOY-STEPS.md`.
- Still missing and needs your machine: `package-lock.json` (run `npm install` once in `backend/` and `cloudflare-worker/` and commit the lock files, then use `npm ci` on Render).


---

# V4.4 verification pass (second review of the same code)

## What was run in this pass
| Check | Result |
|---|---|
| `node --check` on all 51 backend, frontend and Worker JS files | Pass, 0 errors |
| Backend tests (`node --test`) | 29/29 pass |
| Worker tests (`node --test`) | 8/8 pass |
| `npm run check` (new, `backend/scripts/check-integration.cjs`) | Pass. 42 of 43 frontend API calls match one of 61 backend routes (the 43rd is dead code, see below); all 8 RPC functions and 17 tables the backend uses exist in `ALL-IN-ONE.sql`; all 11 value-returning `SECURITY DEFINER` functions are revoked from `anon`; all 61 environment variables the backend reads are in `render.yaml` and `.env.example` |
| Negative test of that checker | Deliberately broke a route, a `REVOKE` and an env var in a throw-away copy; the checker reported all three and exited 1 |
| Every local `src`/`href` in the HTML files points to a file that exists | Pass |

## What was NOT run (be aware)
- **CodeRabbit CLI review and autofix.** The CLI is not installed here and needs a login and network; autofix needs `gh` and an open GitHub PR. Nothing from CodeRabbit is claimed. To run them: push the folder to GitHub, open a PR (CodeRabbit reviews it), then run the autofix skill, or run `coderabbit auth login` and `coderabbit review --agent` on your machine.
- `npm install`, the real Express server, Supabase SQL, Cashfree, Shadowfax, Google sign-in, and the browser tests in `tests/browser/` (they need Playwright and a running site). The unit tests use in-memory stand-ins for the database.

## Changed in V4.4
1. `backend/render.yaml` listed only 24 of the 61 environment variables the code reads. Added the other 37 (Shadowfax pickup/return address and HSN/GSTIN, WhatsApp, GA4, Meta pixel, GST invoice prefix, Cashfree API version, storefront cache TTL) so a Blueprint deploy shows every setting. Optional ones can stay blank. Shipments cannot be booked until the Shadowfax pickup/return fields are filled.
2. New `npm run check` (run it in `backend/`) so you can re-verify the wiring after any future edit.

## New observation
- `frontend/js/admin/customers.js` `submitPayoutTransfer()` posts to `/admin/payouts`, which the backend does not have, and nothing in the page opens the "Transfer Referral Payout" modal. It is unreachable dead code, so no customer is affected. Real withdrawals go through `PATCH /admin/withdrawals/:id`. Safe to delete later.
- `dhenora_wallet_transaction_to_lot` is `SECURITY DEFINER` without a `REVOKE`, but it returns `trigger`, which cannot be called through `/rest/v1/rpc`. No action needed.

## Before you deploy (values only you have)
- Run migration `016` in Supabase and its verification query.
- `frontend/vercel.json` forwards `/api/*` to `https://dhenora-v2.onrender.com`. It must be the URL of your real Render service.
- Run `npm install` once in `backend/` and `cloudflare-worker/` and commit the two `package-lock.json` files (not possible without network here).
- Keep `CASHFREE_ENV` and `SHADOWFAX_ENV` on `sandbox` until a test payment and a test shipment work, then switch to `production`.
- The V4.3 "Open" findings (10 to 17, e.g. moving product images out of the catalogue JSON) are unchanged.
