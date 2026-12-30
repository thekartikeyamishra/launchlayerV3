# Payments

India pays in rupees through **Razorpay**. Everyone else pays in dollars through **PayPal**. Each option appears in Billing only when its three keys are set. The code follows both providers' published formats and is tested against simulated answers. **It has not been run against a real Razorpay or PayPal account.** Do the test-mode run below before taking money.

## What is sold
| Product | India | Elsewhere | Type |
|---|---|---|---|
| Maker Pro, monthly | ₹499 | $9 | Renews |
| Maker Pro, yearly | ₹4,990 | $90 | Renews |
| Sponsored placement, 30 days | ₹2,999 | $49 | Once |
| **Plus, one year** | ₹299 | $12 | Once. Never renews |

These are starting prices to test, not market research. They live in `src/lib/billing/plans.ts`. After changing a price, make new plans (step 2): providers do not let you edit a plan's price.

Plus needs no plan at either provider: it is a normal one-off payment. The site promises a **full refund within 7 days**. If you do not want that, change it in `src/app/pricing/page.tsx`, `src/app/legal/refund/page.tsx`, `src/components/BillingPanel.tsx` and `src/lib/help-data.ts` before you open payments.

## 1. Razorpay, in test mode
1. Dashboard → Account & Settings → API keys → generate **test** keys. Set `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`.
2. Ask Razorpay to turn on **Subscriptions** if you do not see it.
3. Payments must be **captured automatically**. Check the capture setting in the dashboard. An authorised payment that is never captured is returned to the customer.
4. Webhooks → add `https://www.launchlayer.me/api/webhooks/razorpay`. Make up a long random secret and set it as `RAZORPAY_WEBHOOK_SECRET`. Choose the events: `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`, `refund.failed`, `payment.dispute.created`, and every `subscription.*` event.

## 2. PayPal, in the sandbox
1. developer.paypal.com → Apps & Credentials → **Sandbox** → create an app. Set `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_ENV=sandbox`.
2. In the app, add the webhook `https://www.launchlayer.me/api/webhooks/paypal` for `PAYMENT.CAPTURE.*`, `PAYMENT.SALE.*`, `CHECKOUT.ORDER.APPROVED` and `BILLING.SUBSCRIPTION.*`. Copy the webhook ID to `PAYPAL_WEBHOOK_ID`.
3. A PayPal account in India can receive money from abroad only, not from Indian customers. That is why India uses Razorpay.

## 3. Create the plans
```powershell
$env:RAZORPAY_KEY_ID="rzp_test_..."; $env:RAZORPAY_KEY_SECRET="..."
$env:PAYPAL_CLIENT_ID="..."; $env:PAYPAL_CLIENT_SECRET="..."; $env:PAYPAL_ENV="sandbox"
npm run billing:setup
```
Paste the four lines it prints into Vercel and redeploy. Then open **Operations → Developer**. All four plans must say "Price matches". Checkout refuses to start if they do not.

## 4. Test-mode run (nobody has done this yet)
| Do this | Expect |
|---|---|
| Subscribe with a provider test card | Billing says "Payment confirmed" and shows the renewal date |
| Close the payment window halfway | "You closed the payment window". Nothing active |
| Use a test card that fails | A failed payment in Billing. No access |
| Operations → Developer → Payment messages | Each event listed as `done` |
| Resend the same event from the provider | No second payment or receipt |
| Refund part, then the rest, in Operations → Payments | The provider's dashboard shows the same amounts |
| Cancel in Billing | The provider shows it ending at the period end |
| Operations → Payments → Check all with providers | "0 corrected, 0 failed" |

Then swap in live keys, live webhook secrets and live plans (`npm run billing:setup -- --live`). Buy one plan yourself and refund it.

## How it stays correct
- The browser and the webhook only say "look again". Access is granted only after our server asks the provider and gets a paid answer for the right amount and currency.
- Each click has one ID, so a double click cannot create two orders. Each provider message is handled once.
- A refund is recorded as pending before it is sent. If the answer is lost, the button changes to "Check with provider" instead of allowing a second refund.
- A daily job compares open orders and active plans with the provider and corrects ours.
- Access continues 3 days past a missed renewal while the provider retries.
- Refunds and team changes need a sign-in from the last 12 hours.

## Tax and legal: ask an accountant first
- Receipts show GST only if `BILLING_GSTIN` is set. They are **payment receipts, not tax invoices**. If you are registered, issue proper invoices from accounting software.
- Ask about GST registration, invoices for foreign customers, export paperwork, and who needs an auto-debit notice before each renewal.
- Vercel's Hobby plan is for non-commercial use. Move to a paid plan before selling.

## When something goes wrong
| Problem | Do this |
|---|---|
| Paid, but no access | Operations → Payments → Orders → find the email → **Check** |
| "Does not match the order" | Do not activate by hand. Compare the amount at the provider, then refund there |
| Provider is down | Operations → Developer → turn off `payments`. Existing plans keep working |
| Webhook secret leaked | Make a new one at the provider, change it in Vercel, redeploy |
