# DHENORA cart wallet redemption update

## Customer experience
- The cart now shows a dedicated **Use / Redeem Wallet** section.
- Signed-in customers see their available balance and can apply it with a checkbox.
- The cart recalculates the wallet amount applied, remaining wallet balance, and payable total immediately.
- Guests see a sign-in prompt; wallet funds cannot be selected without a customer session.
- If the account has no available balance, the cart explains that referral rewards can be used on future orders.
- The balance is refreshed from `GET /api/wallet/me` at storefront startup and after sign-in.

## Checkout integrity fixes
- Cashfree payment-session creation now receives the cart item IDs/quantities, coupon code, wallet amount and delivery address. These are required by the backend to recalculate the amount and bind the payment session to the exact checkout fingerprint.
- A wallet-only order (`WALLET`) is accepted by the backend only when a signed-in customer has a positive wallet debit and the verified payable total is zero.
- A zero-total order with no wallet debit uses `FREE`; it cannot be used to bypass payment for a non-zero order.
- Backend checkout calculations reserve pending withdrawal requests when determining wallet funds available for redemption.
- The Supabase `create_dhenora_order` RPC continues to debit wallet value atomically with stock reservation and order creation.

## Files changed
Frontend:
- `js/storefront/cart.js`
- `js/storefront/checkout.js`
- `js/storefront/auth.js`
- `js/storefront/boot.js`
- `css/storefront.css`

Backend:
- `src/utils/checkout.js`
- `src/routes/orders.routes.js`
- `test/wallet-checkout.test.cjs`

## Verification
- JavaScript syntax checks passed for all frontend and backend source files.
- Cart UI smoke test passed: balance visible, redemption toggle updates applied amount and total.
- Wallet checkout unit tests passed (3/3): pending withdrawals reserved, wallet capped at merchandise amount, full wallet redemption with free shipping yields zero payable.
- Existing referral tests passed (4/4).
- Live Supabase/Render/Cashfree integration was not run from this environment.
