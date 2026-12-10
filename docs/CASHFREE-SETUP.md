# Cashfree payments (DHENORA V4)

## How a card/UPI order works
1. Customer taps **Place Order** → browser sends the cart to `POST /api/payments/create-order`.
2. The API re-prices the cart, creates the Cashfree order, and **saves the cart with the payment session** (`payment_sessions.checkout_payload`).
3. Cashfree checkout opens. After payment the browser calls `POST /api/payments/verify`.
4. `verify` asks Cashfree for the real status. If PAID, the **server creates the order** from the saved cart and returns it.
5. Independently, Cashfree calls `POST /api/payments/webhook` (HMAC-verified). If the customer closed the tab, the webhook creates the same order. Whichever runs first wins; the other finds the order already there.
COD, wallet-only and free orders skip Cashfree and use `POST /api/orders/create`.

## Render environment
```
CASHFREE_ENV=sandbox            # production when live
CASHFREE_CLIENT_ID=...
CASHFREE_CLIENT_SECRET=...
CASHFREE_WEBHOOK_SECRET=...     # Cashfree dashboard → Developers → Webhooks
CASHFREE_API_VERSION=2025-01-01
CASHFREE_RETURN_URL=https://www.dhenora.in/
```
Webhook URL in Cashfree: `https://YOUR-API.onrender.com/api/payments/webhook`

Nothing secret goes on Vercel; the site only loads Cashfree's public script.

## Sandbox test
1. Create sandbox keys at merchant.cashfree.com.
2. Add a product with price and stock in Admin.
3. Sign in on the site, add to cart, choose UPI/Card, pay with a Cashfree test instrument.
4. The order appears under My Orders and in Admin → Orders as paid.
5. Repeat and close the browser tab right after paying; the order must still appear (webhook).
6. In Admin → Orders → open a paid order → **Refund** and confirm the refund appears in Cashfree.
