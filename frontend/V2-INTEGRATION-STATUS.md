# DHENORA V2 integration pass — staging build

## Source baseline
This development build was created from the exact supplied archives:
- `DHENORA-V2-FRONTEND.zip`
- `DHENORA-V2-BACKEND.zip`

No Vercel deployment, Render deployment, production API call, or live Supabase migration was performed.

## Implemented in this pass

### Security
- Customer optional-auth middleware now validates the server-side session record. A revoked or expired token is rejected rather than treated as an authenticated customer.
- Admin Google Authenticator-compatible TOTP enrollment and verification added using Node's built-in crypto (RFC 6238 / SHA-1 / 6 digits / 30-second period).
- First admin login requires enrollment; subsequent logins require the current TOTP code.
- Admin setup secret is encrypted at rest using a key derived from `JWT_SECRET`.
- Existing admin UI now prompts for the authenticator code and supports first-time manual secret enrollment.

### Wallet expiry
- Additive migration `013_v2_operations.sql` creates 12-month credit lots.
- Historical wallet credits are backfilled from `wallet_transactions`; historical debits consume lots FIFO.
- New credit/debit ledger rows update credit lots; debit transactions fail if eligible, unexpired lots cannot cover the debit.
- Wallet API returns credit-lot expiry dates.
- Added `scripts/expire-wallet-credits.cjs` and a Render Cron Job setup note. The cron job is NOT created automatically by this ZIP; configure it in Render after staging verification.
- Expired credits reduce customer wallet balance and create a debit ledger entry. Refund credits receive a fresh 12-month expiry.

### Customer support
- Customer ticket creation and ticket listing APIs.
- Customer ticket message-history endpoint.
- Admin ticket list, message history, reply and status APIs.
- Added a customer `support.html` page and admin support-ticket panel, preserving existing CSS/theme.

### Product batch groundwork
- Batch records include supplier, manufacturing/packed/best-before dates, quality document URL and quantities.
- Admin batch list/create APIs and opening inventory movement entry.
- This is not yet connected to FEFO order allocation or automatic order stock decrement by batch.

### Refund groundwork
- Cashfree refund create/status calls added server-side.
- Admin refund endpoint requires an idempotency key.
- Refund value is split between original Cashfree payment and wallet-funded value.
- Wallet-funded portion is credited only after provider success and uses a unique refund ID to prevent duplicate wallet credits.
- Orders without a customer account cannot receive a wallet refund automatically.

### Invoice groundwork
- Added invoice and financial-year sequence tables and an atomic invoice-number SQL function.
- GST rate/classification, invoice data capture, printable/PDF invoice generation and credit-note workflows are NOT yet connected.

### Operational records
- Added support, batch, inventory movement, refund, invoice, notification-event and audit-log tables.
- Notification event storage exists, but automatic WhatsApp/email lifecycle delivery and retry workers are NOT implemented.

## Verification performed
- ZIP extraction and integrity: passed.
- JavaScript syntax: 51 files checked, 0 failures.
- Backend automated tests: 7 passed, 0 failed.
- Local HTML/CSS/JS asset references: 0 missing.
- Live Supabase, Cashfree, Shadowfax, WhatsApp, email provider and real browser/device execution: not tested.
- SQL migrations were statically reviewed but not executed against PostgreSQL/Supabase.

## Important staging steps
1. Create a separate Supabase staging project/database.
2. Confirm migrations 001–012 are applied there before applying 013.
3. Review the historical wallet-credit backfill results before enabling the expiry worker. Old credits older than 12 months will be eligible for expiry.
4. Deploy the backend to a separate Render staging service with its own secrets and staging Supabase credentials.
5. Configure a Render Cron Job with schedule `0 2 * * *`, command `npm run expire-wallet-credits`, and the staging `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`.
6. Deploy frontend to a separate Vercel preview/staging project and point its API config to the staging backend.
7. Complete provider sandbox tests and browser tests before considering production.

## Remaining work before production
- Full admin MFA recovery/disable flow and admin session revocation.
- Complete invoice issuing/HTML/PDF download, GST validation and credit notes (accountant must confirm GST treatment and HSN).
- FEFO batch allocation, order stock reservation/release, cancellation/return stock restoration and movement reconciliation.
- Full customer/admin support conversation UI, attachments and support notifications.
- Automatic email/WhatsApp notifications, delivery receipts, retry queue and opt-in/template compliance.
- Refund webhooks/reconciliation tests, COD refunds and robust partial refund policy tests.
- Cashfree and Shadowfax sandbox integration tests.
- PWA service worker/offline behavior and iOS Safari/Android/desktop device tests.
- Integration tests for duplicate orders/payments, concurrency, race conditions, migration rollback and wallet expiry.

This is an improved staging development build, not a production-certified release.


## System Configuration panel update (staging)
- Added System Configuration navigation and dashboard section.
- Shows safe backend configuration status and buttons for backend connection checks.
- Secret values are not shown or entered in the browser. Update secrets through Render environment settings.
- Owner-only with the current single-admin backend. Team/staff accounts and granular role assignment are not yet implemented.
- Frontend syntax checks passed. Live deployment and browser/device verification not performed.
