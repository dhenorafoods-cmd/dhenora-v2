# DHENORA Frontend Static Audit Report

Audit basis: the user's uploaded `dhenora-frontend.zip`, compared with the prior DHENORA frontend package where a missing Story/Trust page, footer, reset page and password-only admin auth helper were available. The uploaded storefront structure and styles were kept as the base.

## Changes made
- Added the missing storefront footer, including `© 2026 DHENORA. All rights reserved.`
- Restored `page-about` and `page-trust` because the desktop navigation already linked to those missing page IDs.
- Restored the missing address, Dhenora Plus, wallet withdrawal and policy modal markup required by existing storefront functions.
- Kept `index.html` and `admin.html` in the same deploy root.
- Corrected the search button alignment to the right end of the search bar.
- Constrained the Shop Now hero CTA to its content width and centered it.
- Converted Care & Support into a small circular fixed launcher on the bottom-right; the existing scripted support chat panel remains functional. It is not an AI/live-agent chat.
- Added the missing `js/admin/auth.js` password-only login helper and prefilled the admin email field. The password is not embedded in browser files.
- Removed the WhatsApp OTP customer sign-in flow and replaced it with the backend's password-based register/login endpoints.
- Loaded the Supabase browser SDK before `config.js` so a configured public Supabase URL/key can initialize the storefront client.
- Aligned admin core state synchronization and persistence with the backend's supported `/api/admin/state` and `/api/admin/state/:key` routes.
- Aligned Shadowfax serviceability and booking calls to `/api/shipping/serviceability/:pincode` and `/api/shipping/book/:orderId`, and updated AWB response parsing.
- Removed stale direct API calls for products, coupons and order-status changes where the backend persists these through admin state.
- Prevented payment and Shadowfax credentials from being saved in browser localStorage; those secrets must be configured in Render.
- Added the one-time reset page and missing web manifest referenced by the storefront.
- Updated Vercel `/api/*` rewrite to the known Render host `https://dhenora-api.onrender.com`.
- Excluded `.git` history from the deployment ZIP.

## Static checks performed
- Node syntax check on every JavaScript file: passed.
- HTML parser on `index.html`, `admin.html`, `contact.html`, `track.html`, and `reset-password.html`: passed.
- Local `src`/`href` reference check for those HTML pages: no missing local references.
- `vercel.json` and `manifest.json` JSON parsing: passed.
- OTP flow scan across storefront/admin scripts and HTML: no active OTP send/verify flow remains.

## Important blockers before calling the whole store production-ready
1. Core admin data (store/orders, products, content, coupons, collections, gift cards and preferences) now loads and saves through the supported `/api/admin/state` API.
2. The remaining admin actions that still need backend work are Cashfree refund processing, manually creating a payout record, and PDF shipping-label generation. The current Render package does not expose those routes.
3. Admin customer listing should be wired to `/api/admin/customers`; the backend route exists, but this frontend build does not yet refresh the customer list from it.
4. The storefront Supabase URL and public anon/publishable key are blank in `js/config.js`. Direct browser Supabase product loading will not connect until configured; do not put a service-role key in this file.
5. The backend hash-password helper requires a password of at least 12 characters. The requested temporary password `32445` is only five digits and is weak; do not deploy it as the admin password. Choose a strong password and generate its bcrypt hash on the backend environment.
6. The reset request route queues reset requests for admin handling; it does not automatically email a reset link in this backend configuration.
7. Cashfree defaults to sandbox unless production credentials and `CASHFREE_ENV=production` are configured in Render. Shadowfax requires valid provider credentials, pickup/return addresses and webhook setup.
8. Live Render/Supabase/payment/shipping behavior has not been tested from this static build environment. A successful static check is not proof of live service connectivity.
9. The uploaded `index.html` contained a comment indicating checkout and other modal content was being carried forward from a previous version. The missing address, Plus, withdrawal and policy modals were restored, but checkout still needs full browser QA (including address summary, shipping quote, COD/prepaid flow and Cashfree return) before taking real orders.

## Deployment layout
If the GitHub repository contains a `dhenora-frontend/` subfolder, Vercel Root Directory must be `dhenora-frontend`. If the contents of this ZIP are committed directly at repository root, set Root Directory to `./`. Both `index.html` and `admin.html` are in the same folder and therefore deploy together.


## Wallet redemption follow-up (2026-12-05)

Added cart-level Use / Redeem Wallet UI, authenticated balance refresh, checkout payload binding for Cashfree, zero-total WALLET/FREE order handling, and backend validation against pending withdrawal reservations. Automated wallet tests: 3/3 passed. Existing referral tests: 4/4 passed. Live provider/database integration remains unverified.
