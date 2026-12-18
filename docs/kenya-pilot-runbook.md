# Kenya merchant pilot runbook

Use the local stack for disposable account and payment fixtures. Use a separate HTTPS staging environment for real provider sandboxes and a physical Android device. Prepare the first live merchant rollout after staging passes and the business has approved the provider agreements and operating policies. [Product roadmap](product-roadmap.md) · [Release checklist](backend-implementation-plan.md)

## Release gates

| Check | Evidence needed before marking it complete |
| --- | --- |
| Owner and company verification | Exercise Didit sandbox approval, decline, review, expiry and appeal on the intended staging revision. Complete the separate company registry and representative review. Confirm the migration and webhook are loaded. [Merchant verification](merchant-verification.md) |
| Payments and settlement | Put the approved Kenyan Paystack subaccount arrangement in place. Use the provider sandbox to verify card and M-Pesa. Once approved for a live pilot, reconcile the first authorised collection to the provider settlement report and merchant bank entry. Rehearse a failed payment, refund, dispute and settlement change with the responsible operator. [Kenyan payments](kenya-payments.md) |
| Email and device acceptance | Confirm real signup confirmation and password reset emails in staging. Verify the callback and sign-out on a physical Android device. Open a register, sell and refund an item, transfer and receive stock, record and export an expense, and verify the records on web. Interrupt and retry a save during the test. |
| Release and recovery | Assign owners for alerts and support. Approve privacy and terms, sign the Android build, and rehearse a staging database restore and deployment rollback. Verify the deployed website and download version using the intended release revision. |

## Payment support and reconciliation

1. On web or Android, open **Reports → Payment activity** and filter by order number or payment status. Only business owners and managers can access their own business’s records. Export each page you need for a reconciliation. The export includes order and receipt numbers, provider reference, payment method, gross KES amount, and UTC timestamps.
2. For a pending payment, choose **Check provider**. This verifies the existing Paystack reference. It can record a provider-confirmed payment if the webhook is delayed. While a checkout remains reserved, keep the original reference so support can look it up without issuing a second request or recording cash for the same order.
3. Match the gross amount to the Paystack transaction by reference, then match the net amount and fees in the settlement report to the bank statement. An online receipt confirms payment. Settlement takes a separate provider and bank check.
4. If the amount, destination, or status differs, record the order and provider reference and escalate to the authorised payment operator. Use Paystack to review refunds and disputes. Reconcile the financial adjustment before closing the case. The workspace leaves online refunds and settlement account changes to the authorised operator. Keep account numbers and payment credentials out of support messages.

## Provider activation

1. Add these five server environment variables to Vercel **Preview** for staging. Use two Didit sandbox workflows and the `sk_test_` Paystack key. Add the corresponding live credentials in **Production** after the pilot gates pass. [Vercel environment settings](https://vercel.com/biasharaworld/biasharaworld/settings/environment-variables)

   | Variable | Value |
   | --- | --- |
   | `DIDIT_API_KEY` | Didit application key with session creation and decision read access |
   | `DIDIT_WEBHOOK_SECRET` | Signing secret for this app’s Didit webhook destination |
   | `DIDIT_WORKFLOW_ID` | Published Didit User Verification workflow ID |
   | `DIDIT_COMPANY_WORKFLOW_ID` | Published Didit Business Verification workflow ID with Kenya registry checks |
   | `PAYSTACK_SECRET_KEY` | Paystack integration secret for the same environment |

2. Point Didit’s v3 `status.updated` destination to `/api/identity-verification/webhook` and Paystack’s webhook to `/api/payments/webhook` on the origin for that environment. Both aliases expose these signed endpoints. [Merchant verification setup](merchant-verification.md#provider-and-release-setup) · [Payment setup](kenya-payments.md#test-and-activate)

   | Environment | Callback origin | Supabase project |
   | --- | --- | --- |
   | Preview / staging | `https://biasharaworld-staging.vercel.app` | BiasharaOS Staging, `umwgenrzuignqmxauyzn` |
   | Production | `https://biasharaworld.vercel.app` | BiasharaOS, `rhgoiebknrpxtouswaar` |

3. Commit the website and shared source you want to release, then run `bash tools/deploy-provider-staging.sh` from the repository root after saving Preview variables. The script builds the committed source and checks the candidate’s homepage and workspace API before updating the staging alias. For Production, redeploy the production revision after saving its variables.
4. Run `npm run providers:check` from `web` with that environment’s values available to Node. Add `-- --probe` to check the Supabase activation migration, Paystack bank API, Didit workflows and signed webhook responses. The Didit workflow and destination reads need management read permissions. The probe sends synthetic notifications that leave business records untouched. Confirm real provider delivery with a sandbox session and payment before going live.

## Environment checks

- Apply the owner and company verification, merchant activation and customer order payment migrations to the isolated staging database before testing. Coordinate the production migration and release because merchant verification controls shop availability.
- Preview and Production use different Supabase URLs and keys. Keep `BIASHARA_PRODUCTION_SUPABASE_URL` set in Preview to block provider activation if its database URL points back to production.
- Use a mail provider and allow the intended web and Android authentication callbacks. The local Supabase setup uses Mailpit and has signup email confirmation disabled. Its recovery test verifies the local PKCE flow. Staging confirmation and real delivery are separate release checks.
- Rehearse a backup into an isolated database. Compare representative business, payment, verification and migration records, permission grants, and row-level security. Record the actual recovery time, then test the application against the restored environment. Keep backup files in protected storage and define retention for the pilot.

## Account centre and platform operations

Open [Account centre](https://biasharaworld.vercel.app/dashboard/centre) on the web or choose **Settings → Account centre** in the Android preview. The business setup tour includes an optional authenticator step.

- Store the authenticator backup securely. Signing out other devices invalidates their workspace sessions. Use the public contact form if the authenticator is lost. A staff member must independently verify ownership before any recovery action.
- Stock and overdue invoice reminders use the selected branch. Rent reminders use the property portfolio. The plan reminder appears within 14 days of expiry. These updates appear inside the product.
- Open the workspace before going offline. Enter cash expenses in Account centre. They sync under Other when connectivity returns. Browser storage is local to the current profile. Android uses encrypted app storage. Keep pending entries on the same device and avoid clearing storage before sync. Confirm the queue is empty before switching devices. Other unconfirmed workspace writes still use Retry saved request.

### First administrator

1. Open [Platform administration](https://biasharaworld.vercel.app/admin) with the designated confirmed account. Set up an authenticator if prompted, then enter its current six-digit code. Never send the setup key or the code to another person.
2. Check **Overview**. Revenue counts gross confirmed live subscription payments. Provider invoices are entered manually in **Costs**. Storage and database sizes are measured in MiB. The console does not import provider invoices.
3. Use **Support** for private signed-in requests. Replies appear inside Account centre. Use **Public enquiries** for contact form messages. Follow up separately before marking those handled. A public email address alone is insufficient evidence of identity.
4. For confirmed deletion requests, check for cancellation immediately before erasure. Review business ownership, team continuity, exports and retention obligations. An authorised person performs erasure through the provider. Resolving a case never deletes data.
5. In **Businesses**, send specific correction instructions on declined checks. Enable another attempt only after review. This does not grant an approval or override the separate company representative review.
6. Use **Accounts** for an individual suspension or **Businesses** for a workspace pause. A pause hides public shops and sites and limits member access. Use **Features** to pause industry module changes, industry CSV exports or public page edits. Review **Audit** after changes.

### Founding Merchants

1. Agree sponsor terms before creating a programme. Under **Sponsors**, enter a sponsor name, unique public slug, capacity and redemption window. Defaults are 30 places and 90 days.
2. Share the public onboarding page separately from private codes. Issue a single-use invitation or a limited multi-use promo. Copy the code when shown. Only its hash is stored. Pausing the programme blocks further claims and leaves existing grants intact.
3. Owners redeem in Account centre. Each eligible business and owner can claim six calendar months of Growth once. No card is required. Review active paid terms before issuing invitations.
4. New business owners may enter a referral code within 30 days. Check both businesses and ownership before awarding the referring business 14 extra days. A separate manual extension is limited to 60 days per audited action.
5. Share only the aggregate sponsor CSV. Activation means a business record has been updated at least once. The count is withheld below five redemptions. Do not send dashboard screenshots or private support data.

### Local verification

With the disposable local Supabase stack, its local environment variables and a matching production build running on port 3002, run `node tests/platform.mjs` and `node tests/centre-browser.mjs` from `web`. Both use local Docker and throwaway accounts. The second test exercises a phone-sized browser, authenticator enrolment and offline replay. Neither script provisions a production administrator.
