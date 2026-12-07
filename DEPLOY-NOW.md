# DHENORA — Deploy now (Supabase + Render + Vercel)

## Architecture

| Layer | Platform | Folder |
|-------|----------|--------|
| Database | Supabase PostgreSQL | `backend/database/migrations/` |
| API | Render Web Service | `backend/` |
| Frontend | Vercel | `frontend/` |

Deploy each piece separately. Do not deploy the parent folder as one app.

---

## 1. Supabase

1. Create a **new** project (staging first).
2. Settings → API: copy **Project URL** and **service_role** key (server only).
3. SQL Editor: run migrations **in order** `001` → `013`.
4. Confirm tables: `customers`, `user_sessions`, `store_state`, `orders`, `admin_security`.

---

## 2. Render (API)

1. New Web Service → root directory **`backend`**.
2. Build: `npm install` · Start: `npm start` · Health: `/api/ready`.
3. Locally: `cd backend && npm install && npm run hash-password -- 'YourStrongAdminPassword12!'`
4. Set env (minimum):

```
NODE_ENV=production
PORT=10000
SUPABASE_URL=
SUPABASE_SERVICE_ROLE_KEY=
JWT_SECRET=   # long random string
JWT_EXPIRES_IN=7d
ADMIN_EMAIL=dhenorafoods@gmail.com
ADMIN_PASSWORD_HASH=   # from hash-password script
FRONTEND_BASE_URL=https://www.dhenora.in
FRONTEND_ORIGINS=https://www.dhenora.in,https://dhenora.in,https://YOUR-VERCEL.vercel.app
```

Optional later: Cashfree, Shadowfax, Resend (see `backend/.env.example`).

5. Note the Render URL, e.g. `https://dhenora-api.onrender.com`.

---

## 3. Vercel (frontend)

1. Import repo · Root Directory: **`frontend`**.
2. Framework: Other · Build: empty · Output: empty.
3. Edit `frontend/vercel.json` rewrite destination to **your** Render URL:

```json
"destination": "https://YOUR-RENDER-SERVICE.onrender.com/api/$1"
```

4. Deploy. Open the Vercel URL; admin at `/admin.html`.

5. Optional: set `GOOGLE_CLIENT_ID` in `js/config.js` after Google Cloud OAuth Web client is created (authorised JS origins = your domain).

---

## 4. Post-deploy smoke test

1. `GET https://YOUR-API.onrender.com/api/health` → `{ ok: true }`
2. `GET https://YOUR-API.onrender.com/api/ready` → DB reachable
3. Open storefront → catalogue loads (or empty until Admin adds products)
4. Admin login → Preferences / Products / Orders
5. Customer register with Indian mobile + email + strong password
6. Add to cart → checkout (Cashfree only after sandbox keys)

---

## What this package includes (this build)

- Header logo image (your wordmark), wishlist/cart removed from header
- Signup without username; Indian phone + email validation
- Google Sign-In UI + `POST /api/auth/google` (client-decoded email flow; production should verify ID token server-side with Google certs)
- Minimal storefront modules: products, cart, checkout, orders, boot
- `track.html`, `reset-password.html`, `vercel.json`
- Auth, wallet, orders, payments, shipping, admin routes on API

## Known limits (honest)

- Storefront modules are a **minimal operational layer**, not the full original product UI polish
- Google ID token is not cryptographically verified on the server yet (add `google-auth-library` for production)
- Cashfree / Shadowfax need live credentials and webhook URLs
- Admin is not a full Shopify theme editor (content/preferences only)
- Some admin advanced actions still depend on env + provider setup

