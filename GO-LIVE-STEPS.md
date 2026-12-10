# Go live in 6 steps

1. **Supabase** – already done (all checks were true). If you ever recreate the project, run `backend/database/SUPABASE-COMPLETE.sql` in the SQL Editor.
2. **Admin password** – double-click `make-admin-password.html`, type a new password (12+ characters), copy the code it shows.
3. **Render** – Environment: enter every line from the separate `RENDER-ENV.txt` file (paste the new Supabase key and the password code). Save. Render redeploys (2-3 min).
   Test: `https://dhenora-v2.onrender.com/api/ready` shows `"ok":true`.
4. **GitHub** – open your repo `dhenorafoods-cmd/dhenora-v2` → Add file → Upload files → drag the `backend` and `frontend` folders from this zip → Commit. Render and Vercel redeploy by themselves.
   Render → Settings → Root Directory must be `backend`; Vercel → Settings → Root Directory must be `frontend`.
5. **Vercel** – Settings → Domains: `dhenora.in` and `www.dhenora.in` show "Valid Configuration".
6. **Test** – `https://dhenora.in/api/public/storefront` lists 4 products; the site has no red banner; `https://dhenora.in/admin` signs in with email + password. In Admin → Products add real photos and stock.
