# Kenyan payments and settlement

## Direct merchant payments

The owner can save an M-Pesa Till, M-Pesa PayBill, or bank transfer destination under **Online payments** on web or Android. Use an account controlled by the business. Once merchant verification is complete, the signed-in buyer can see the business’s selected destinations in **My orders** for a delivered, unpaid order.

The buyer transfers the exact amount using their M-Pesa or banking app. The merchant checks the incoming payment in the receiving account and records the method and transaction reference under **Customer deliveries**. The receipt records the transfer without adding it to the cash register. Orders can be paid once. A pending provider checkout keeps its payment path until reconciled. Direct destinations apply to new order payments.

## BiasharaOS software plans

The business owner opens **Plan and subscription** in Android More or **Plan & billing** in web Settings. Saving a preference always leaves access unchanged. Pilot access continues until activation. Starter is free. The optional Paystack checkout buys one calendar month of Growth (KES 990) or Business (KES 2,490). An early renewal extends the same plan from its existing end date in Kenya time. After expiry, Starter limits apply. There is no recurring debit, automatic plan switch or proration. Shop settlement and KYC govern customer payments independently of software billing.

1. Apply `20261214090000_subscription_checkout.sql` after the business subscriptions migration. Configure the same Paystack webhook as order payments. Leave `PAYSTACK_SUBSCRIPTIONS=false` while configuring. Set it to `true` in the isolated test environment to exercise the flow. Confirm pricing, refund procedures and the distribution channel's billing requirements before enabling live collection.
2. Test the platform checkout without a merchant subaccount. Only the server can set the amount or extend access. Confirm the webhook and **Check payment status** both reconcile the same reference once. Verify repeated notifications, cancelled checkouts and expiry. A return URL alone cannot activate a plan.
3. If checkout is pending, check its status before resuming the original session. For a payment stuck in preparation or a mismatched transaction, an authorised operator should match the `plan-` reference in `subscription_checkouts` to the correct Paystack account, mode, amount and KES transaction. Never release a reservation until the provider confirms the original request cannot settle. Escalate disputes and refunds for manual reconciliation.
4. From `web`, run `npm run providers:check -- --probe` against the configured environment. For local regression testing use a local build and local Supabase variables with `node tests/provider-flows.mjs`. The test launches its own loopback server with simulated providers and disposable accounts.

## Paystack checkout and settlement

When Paystack is enabled, the shop owner completes merchant verification, chooses a Kenyan settlement bank, and enters their account number in **Settings → Online payments** on web or **More → Online payments** on Android. The bank list comes from Paystack. Paystack receives the account number and verifies the destination. BiasharaOS keeps a masked account label and the provider recipient reference. Paystack settles directly into the merchant’s verified bank account on its payout schedule. BiasharaOS keeps the order and receipt records. [Paystack bank directory API](https://paystack.com/docs/api/miscellaneous/#bank) · [Settlement subaccounts](https://paystack.com/docs/api/subaccount/)

Customers open **My orders** after the merchant delivers their order and pay by card or M-Pesa through Paystack Checkout. The server reads the order total from its own records, locks the payment reference to that order and settlement subaccount, and verifies the result with Paystack before recording a receipt. A verified payment records the provider payment method and does not increase cash in the register. [Kenyan payment channels](https://paystack.com/docs/payments/payment-channels/) · [Split settlement](https://paystack.com/docs/payments/split-payments/)

| Rail | Status |
| --- | --- |
| Cards and M-Pesa | Paystack-hosted checkout and merchant bank settlement are wired in the branch. |
| Kenyan settlement banks | Selection uses Paystack's current list. An account must be active, verified and denominated in KES before checkout can start. |
| Customer bank transfer via PesaLink | Wired as an opt-in Paystack channel. Enable `PAYSTACK_BANK_TRANSFERS=true` after Paystack confirms availability and a test verifies the settlement destination. Paystack currently excludes DTB customers from this collection channel. |
| Direct Daraja | Requires approved Safaricom merchant shortcodes, production credentials and reconciliation for each merchant. |
| Direct Stripe | Requires supported merchant accounts and an approved Stripe Connect settlement model. The current Kenyan card channel runs through Paystack. |

The product roadmap prioritises this pilot before additional Kenyan payment rails and settlement destinations. [Payment roadmap](product-roadmap.md)

## Test and activate

1. Register the platform and settlement arrangement with Paystack Kenya. Confirm permission to onboard businesses as subaccounts, settlement schedules, fees, chargeback ownership, provider account verification and sandbox support before enabling live keys. Choose test and production environments with different keys and separate databases.
2. Apply the payment and merchant activation migrations. Set `PAYSTACK_SECRET_KEY` in the server environment. The callback uses the HTTPS app origin. Set `PAYSTACK_CALLBACK_ORIGIN` only to override that origin. Set the Paystack webhook URL to `/api/payments/webhook` on the same origin, then redeploy Vercel after saving the settings. [Paystack webhook signatures](https://paystack.com/docs/payments/webhooks/)
3. Verify a sandbox merchant's KYC and settlement status. Use a delivered test order and try card and M-Pesa checkout. Confirm the receipt is recorded exactly once, payment appears for the right order and bank destination, and the amount reconciles after provider fees. Confirm a returned browser URL alone cannot mark the order paid. [Paystack transaction verification](https://paystack.com/docs/api/transaction/#verify)
4. Before enabling live collection, agree on the support procedures for payment cancellation, refunds, disputes and settlement account changes. Use Paystack's dashboard for unresolved provider cases and refund review. This branch does not automate refunds, chargebacks, pre-delivery collection, or a platform-held wallet.

The settlement screen accepts normalized statement credits with headings `date,reference,amount_kes`. Import the provider net payout and the corresponding bank or mobile-money credit separately. Matching uses the payout reference and exact net amount. A missing statement, mismatched amount, or duplicate deposit appears as an exception for review. [Paystack settlement reports](https://paystack.com/docs/api/settlement/)

A payment preparation request may reach Paystack even if the response is interrupted. Keep the reserved reference while support checks the provider record. Once a checkout is reserved, the application blocks a separate cash receipt for the same order. If a settlement connection is interrupted, search the Paystack dashboard for the merchant reference and reconcile the recipient before retrying. Keep full account numbers out of logs, support messages and source control.
