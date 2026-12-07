# DHENORA V2 — Complete Integrated Staging Package

This package contains the integrated customer frontend and backend in separate deploy roots:
- `frontend/` — Vercel frontend
- `backend/` — Render Node/Express API and Supabase migrations

## Important status
This is a staging development package, not a production-certified release. It was assembled from the supplied DHENORA V2 baseline ZIPs and the later Google Sign-In / System Configuration staging updates. No live Vercel deployment, Render deployment, production API call, or production Supabase migration was performed.

## Included integration areas
- Customer session validation and admin TOTP MFA groundwork
- Wallet credit lots and 12-month expiry worker
- Customer support ticket APIs and support page/admin panel
- Product batch and inventory groundwork
- Cashfree refund groundwork
- Invoice numbering/table groundwork
- Operational notification/audit tables
- Admin System Configuration status page and owner-only connection tests
- Google Sign-In setup guidance (public OAuth Client ID only)

## Deployment roots
Deploy `frontend/` as the Vercel project root. Deploy `backend/` as the Render service root. Do not deploy this parent folder as one application.

## Database
The SQL migration files are in `backend/database/migrations/`. The additive migration `013_v2_operations.sql` includes the `admin_security` table required by admin TOTP routes. Apply migrations only to a separate staging Supabase project, after confirming migrations 001–012 are applied there. Review migration SQL and wallet backfill results before enabling the expiry worker. Never run against production as a first test.

## Secrets
Keep service-role keys, Cashfree secrets, Shadowfax tokens, JWT secret, and email API keys in Render environment variables. Never paste them into frontend files, `config.js`, browser storage, GitHub, or chat. The admin System Configuration page reports configuration status without displaying secret values. Its current permission model is one owner account (`ADMIN_EMAIL`); team member accounts and granular staff roles are not implemented.

## Google OAuth
The current Google Identity Services button flow uses a public OAuth Web Client ID. Configure authorised JavaScript origins for the staging/production origins actually used. The current flow does not need an OAuth Client Secret in the browser and does not use an authorised redirect URI. Do not expose a Client Secret in frontend code.

## Not production-complete yet
- Team accounts and granular role management
- Admin MFA recovery/disable and session revocation
- FEFO batch allocation and stock reservation/restoration
- Full GST invoice generation/PDF and credit notes
- Automated WhatsApp/email lifecycle delivery and retry workers
- Complete COD refund flow and comprehensive refund reconciliation tests
- Provider sandbox end-to-end tests, browser/device tests, concurrency and migration rollback tests

See `INTEGRATION-STATUS.md` for the detailed implementation and verification record.
