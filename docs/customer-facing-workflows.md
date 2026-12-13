# Customer appointments, rent receipts and event tickets

**27 November 2026 · Kenya first**

The customer-facing batch adds three workflows to the existing merchant records. In the relevant business workspace, owners and managers can open **Customer access** from web or Android. Customer links work in a mobile browser.

| Workflow | Merchant | Customer |
| --- | --- | --- |
| Appointments | Choose an active service, team member and time in Kenya time. Share the appointment page or close unclaimed times. | Sign in with a confirmed email and claim an open time. The confirmed appointment appears in the merchant’s existing schedule and in the customer’s appointment history. |
| Rent | Prepare a reminder from a rent record or create a private receipt link after recording the payment reference. Replace or revoke a link when needed. | Sign in with the matching confirmed email to view and print the receipt. A link expires after 30 days. |
| Event tickets | Publish a showtime with available numbered seats and a price. For a paid hold, record the received payment reference in Tickets and open admission using the existing staff workflow. | Sign in to claim a free ticket immediately or hold a paid seat for 15 minutes and pay at the venue. Issued tickets are available as downloadable barcodes for single-use check-in. |

New appointment times, event offers and receipt links require merchant verification. Only published appointment times and showtimes appear to customers. Claimed times and ticket records are scoped to the customer account. A changed service price, duration or ticket price prompts the customer to refresh. The database confirms a claim with the corresponding appointment or ticket and rejects conflicting writes.

Rent reminders are prepared for the merchant to share from their mail app or Android share sheet. Receipts reflect payments already recorded by the property manager. Paid ticket holds use payment at the venue. Automated reminder delivery, ticket checkout, cancellation refunds and recurring appointment availability remain separate work in the pilot roadmap.

## Public business websites and shops

Owners can publish one public address per business at `/<username>`. The shared industry catalogue sets the starting format on web and Android. Existing drafts and live pages retain their format. Choose **Public page type** at the address step on web or in the Android profile editor to change it. Saving updates the owner’s workspace shortcuts and leaves the current page live. Publishing a different format asks for confirmation and replaces the page at the same address. Existing orders remain available.

Use **Restore last published** to replace a draft with the most recently published version. This discards unsaved edits and keeps hidden pages hidden. If another device has saved a newer draft, reload it before restoring.

| Default | Industries | Customer experience |
| --- | --- | --- |
| Shop builder · `/dashboard/online-shop` | Retail, supermarkets, wholesale, e-commerce, restaurants and catering | Find a verified shop in `/shops`, share a product link, or place an order for listed products. Saved shops are local to the browser or Android app. |
| Website builder · `/dashboard/website` | All other industries | Visit a branded page with optional services, location, hours, contact links and a custom HTTPS button. Websites stay out of the shopping directory and have no checkout. |

With no custom button, professional services sites link to available public appointments and event sites link to published shows with seats. Otherwise the button leads to contact details. Private receipts and individual customer records remain separate.

Apply `20261213090000_shop_directory.sql` before serving the new directory. Both formats require verified merchants for publication. Unpublishing or losing verification removes public access.

## Owner onboarding

Select **My industry** in the homepage walkthrough (`/#tour`) to preview a business type before signing up. After creating a workspace, open **View setup** on Overview in the web or Android app. On the web, owners can also go straight to `/dashboard?setup=1`. **Take the tour** explains each step and links to its screen. **Finish later** saves the current step on that browser or device for this business and industry.

The checklist reads saved business activity when the owner returns to Overview or selects **Refresh progress**. Following the tour alone does not complete tasks. The first task depends on the industry. Appointments, rent receipts and ticket reservations are optional and appear only in their respective industries. The public page follows the saved website or shop choice. Delivery payments are optional for websites.

Choose the legal structure before starting identity verification. Registered entities also need an organisation check and approval of the owner's authority to represent the business. Owners can work on their public page while waiting for review. Saved direct payment methods take priority over online checkout, which requires a verified settlement account. Confirm direct transfers in the receiving account before marking an order paid.

## Release acceptance

Apply the customer access migration to staging with the web and Android changes. Test customer email confirmation, the first booking under concurrent requests, a receipt shared to a different account, and both free and paid ticket flows on a phone. For paid tickets, verify the payment reference at the desk before issuing the barcode. Check access when merchant verification expires and confirm that previously issued records remain readable by the entitled account.

[Next release roadmap](next-release-roadmap.md)
