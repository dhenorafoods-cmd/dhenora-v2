# Cashfree payment setup (DHENORA)

## Flow

1. Customer taps **Pay securely** at checkout.
2. Frontend `POST /api/payments/create-order` with cart, address, amount.
3. Backend recalculates total, creates a Cashfree PG order, stores `payment_sessions`.
4. Browser opens Cashfree Checkout (UPI / card / netbanking).
5. Cashfree redirects to `CASHFREE_RETURN_URL?order_id={order_id}&cf=1`.
6. Frontend `POST /api/payments/verify` → then `POST /api/orders/create` with `payment: PREPAID`.
7. Server only marks prepaid orders paid if `payment_sessions.status === 'PAID'`.
8. Cashfree **webhook** `POST /api/payments/webhook` also verifies HMAC and updates the same session (handles closed browsers).

## Render env

```
CASHFREE_ENV=sandbox
CASHFREE_CLIENT_ID=...
CASHFREE_CLIENT_SECRET=...
CASHFREE_WEBHOOK_SECRET=...          # from Cashfree dashboard
CASHFREE_API_VERSION=2025-01-01
CASHFREE_RETURN_URL=https://www.dhenora.in/
```

Webhook URL in Cashfree dashboard:

```
https://YOUR-RENDER-API.onrender.com/api/payments/webhook
```

## Vercel

No Cashfree secrets on Vercel. Frontend only loads the public SDK:

```html
<script src="https://sdk.cashfree.com/js/v3/cashfree.js"></script>
```

## Sandbox test

1. Create sandbox keys at https://merchant.cashfree.com/
2. Add products with stock + price in Admin.
3. Register, add to cart, checkout → Pay securely.
4. Use Cashfree sandbox payment instruments.
5. Confirm return lands on storefront and order appears under My Orders.

## COD

Select COD on the payment step — no Cashfree call; order is created unpaid/COD via `/orders/create`.
