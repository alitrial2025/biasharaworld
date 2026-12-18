# BiasharaOS product roadmap

BiasharaOS starts in Kenya. The first release is a shared workspace for merchants to sell, get paid, manage stock, buy from suppliers and reconcile the day. The same business records support service businesses, wholesalers and other operators. Sector-specific tools can be enabled as businesses need them. Banks and payment providers can participate as partners, as users of business operations tools, or both.

This roadmap distinguishes work implemented in the branch, work needed for a production pilot, and later development. The release checklist tracks deployment readiness. The earlier 20-feature plan records the original UI scope. [Release checklist](backend-implementation-plan.md) · [Original feature plan](feature-expansion-plan.md)

## Next release

Prepare the Kenya merchant pilot, verify a live order and settlement, then improve Shops and Android using merchant feedback. The next roadmap sequences these releases and defines the evidence required at each stage. [Phases 4–7](next-release-roadmap.md)

## Phase status

| Phase | Status | Latest result |
| --- | --- | --- |
| 1 · Kenyan merchant pilot | In progress | Owner and company activation gates and Paystack card and M-Pesa checkout are deployed on Vercel and Supabase. Provider credentials, real sandbox tests, reviewer assignment, physical-device acceptance and pilot settlement remain open. |
| 2–3 · Business operations, suppliers and Kenyan payments | In progress | Web and Android support invoice deposits, service bookings, customer service notes, opening data imports, financial reports, supplier exchange and stock receipt, and settlement statement matching. Paystack bank transfer is wired behind an enablement setting. |
| Sector workspaces | Web deployed, Android source ready | Web and Android onboarding offer 19 business types. The dashboard shows industry tools and shared essentials. Workspace search opens additional tools. Sector records share the Supabase backend. Hosted staging verified onboarding and sector records. Physical-device acceptance remains open. |

See completed local checks and the evidence required before release. [Release checklist](backend-implementation-plan.md) · [Kenya pilot runbook](kenya-pilot-runbook.md)

## Current foundation

- Web and Android share accounts, business records and staff roles. The branch includes sales, receipts, stock and transfers, expenses, customer balances, purchase orders, goods receipt, and a shop with a customer portal.
- Merchant verification gates shop publication, new customer orders and online payment setup based on legal structure. Didit checks the owner's identity and the Kenyan registry for registered entities. A separate representative review binds the two sessions. Both workflows need Didit sandbox acceptance in staging. [Merchant verification](merchant-verification.md)
- Paystack card and M-Pesa checkout is wired for **delivered shop orders**, with settlement to a verified Kenyan bank supported by Paystack. The owner submits settlement details from web or Android. The simulated provider tests exercised both methods, including repeat requests and payment verification. Live collection and settlement still need provider approval and sandbox evidence. [Kenyan payments](kenya-payments.md)
- Internal purchase orders and verified cross-business supplier exchanges are available. After confirming delivery, the buyer can map received goods into branch inventory while keeping product mappings private.

## Phase 1 · Launch a Kenyan merchant pilot

| Priority | Work | Exit criteria |
| --- | --- | --- |
| 1 | **Onboarding and trust.** Run both Didit workflows in staging. Assign representative and exception reviewers, rehearse an appeal, confirm each pilot merchant's legal structure, and plan verification for existing merchants. | An eligible individual merchant or authorized representative can complete the correct verification route. An incorporated pilot merchant passes company review before activation. Expired owner approval stops new shop orders and preserves access to past records. |
| 2 | **Kenyan payments.** Approve Paystack's merchant settlement arrangement, connect a sandbox merchant bank account, and test card and M-Pesa. Confirm fees and the intended destination in sandbox, then reconcile the first approved pilot settlement. Set up support for failed or uncertain payments, refunds, disputes and settlement changes before live collection. | A customer can pay a delivered order, the merchant sees one receipt, and a provider settlement report reconciles to the corresponding bank entry in the pilot. A retry or duplicate notification cannot create another receipt. |
| 3 | **Daily operations and device acceptance.** Verify point of sale, manual payments, returns, inventory, expenses, purchasing, and register closing across web and a physical Android device. Exercise interruption and reconnect flows. | A merchant can open, trade, restock, close and export a day’s records. Web and Android agree after a network interruption. |
| 4 | **Safe production operations.** Set up email and support, approved legal notices, a signed Android release, production monitoring, alert ownership, backups and restore testing. Rehearse migrations and rollback in staging. | A small pilot can be onboarded and supported. Staff can identify a failed payment, restore a test backup and tell a merchant how to recover access. |

## Phases 2–3 · Business operations, suppliers and Kenyan payments

| Workstream | Implemented in the branch | Work still open |
| --- | --- | --- |
| **Sales and invoices** | Quotations convert to invoices. Cashiers and managers can record invoice deposits and final payments. Deposits reserve stock, a final payment creates one receipt, and cancellation records prior deposit returns. Customers can see issued documents and outstanding amounts. | Reminders, point-of-sale payment requests, pay links, online pre-delivery checkout, recurring billing, provider refunds and linked credit notes. |
| **Supplier network and fulfilment** | Verified suppliers can opt into a directory with a catalogue, terms, coverage and lead time. Business owners and managers can send an RFQ, share and revise quotes, confirm a purchase order, record dispatch, resolve a delivery discrepancy, enter delivery proof and share an invoice. Buyers can map received goods to branch batches and record bills paid. | Carrier dispatch and rate integrations, digital proof-of-delivery attachments, multi-shipment and partial receiving, purchase matching against independently entered supplier invoices, and supplier account approval policies. |
| **Payments and settlement** | Payment activity includes confirmed collections. Import provider payout and bank or mobile-money deposit CSVs, match reference and net amount, and review exceptions. Paystack bank transfer can be enabled per environment after provider approval. | Real bank-transfer approval and sandbox acceptance, DTB coverage, direct Daraja, Stripe Connect, verified mobile-wallet destinations, provider settlement feeds, refunds and disputes. |
| **Stock and service operations** | Inventory, branch transfers, batches, variants, stocktakes and expiry alerts use shared business records. Supplier stock receipts are branch-specific. Service catalogues include prices and durations. Team bookings reject overlaps and track scheduled work through completion. | Supplier reorder suggestions, serial and lot traceability, unit conversions, public booking, reminders, and job fulfilment beyond the service schedule. |
| **Financial reporting** | The financial overview combines recorded receipts and invoice deposits, expenses, returns and provider-confirmed collections. Invoices and shared supplier bills are grouped by due-date ageing. Finance summaries and settlement matches can be exported. | Bank and mobile-money formats beyond the normalized settlement CSV, full bookkeeping integration and verified Kenya eTIMS support. |
| **Customers and staff** | Customer orders, issued documents, balances, returns and rewards are available. Owners and managers can save private service notes, and customers can manage promotional email consent in their portal. Existing role controls apply to these workflows. | Promotional delivery, location permissions, role templates, approval limits, shifts, handovers and payroll integrations. |
| **Onboarding and reliability** | Owners and managers can import products and opening stock or customers and opening balances by CSV. Validation identifies the failed row and saves valid files atomically. Existing workspace changes retain their revision checks and retry protection. | Wider Kiswahili, accessibility and physical-device checks, queued supplier changes through disconnection, opening data templates for more record types and integration monitoring. |

### Workflows on web and Android

- Open **Suppliers → Supplier network**. Publish a listing from a verified business, or find a verified supplier and request a quote. At delivery, confirm receipt and record goods against the buyer's active inventory branch. Only the buyer and supplier can view their exchange. Buyer inventory mappings stay in the buyer workspace.
- Open **Reports → Financial overview** for recorded movements and amounts due. Open **Payment activity → Reconcile settlements** to import provider payout and deposit CSVs with headings `date,reference,amount_kes`. Match normalized references and amounts in KES. An owner can discard an incorrect imported line with a recorded reason and reimport it.
- Open **Documents** to record an invoice amount already received. Open **Import business records** in web Settings or through Android Search to download a CSV template and bring in opening data.
- Open **Services and bookings** in web Settings or through Android Search to schedule a service against a customer and a team member. Use **Customer service notes** under web Customers or through Android Search for restricted follow-up notes. Customers manage promotional email preferences in their portal.
- Enable additional payment channels only after qualifying the provider's accounts, settlement route and originating-bank coverage. [Kenyan payment setup](kenya-payments.md)

## Sector workspaces

Owners select their primary business type during onboarding and can change it in the business profile. Existing business type labels such as Retail shop and Mini market map to the new workspaces. Sector records stay with the business when the owner switches type. The home screen keeps quotes and invoices, expenses and reports accessible. Other tools are accessible through search.

| Sector | Workflows available in the branch | Work still open |
| --- | --- | --- |
| Insurance | Policies, premium receipts, renewals and claims review | Insurer integrations, customer policy and claims portals, scheduled notices and payouts |
| Real estate and property management | Units, tenants, leases, rent receipts and maintenance requests | Lease signing, recurring rent collection, tenant portal and contractor dispatch |
| Concerts, cinemas and events | Events, showtimes, seats, timed reservations, shareable tickets and single-use barcode admission | Public ticket sales, online checkout, automated delivery, refunds and high-volume venue testing |
| Banks and SACCOs | Internal account requests, deposit exceptions and lending reviews submitted by a manager and decided by the owner | Core banking, collection and settlement integrations, regulated accounts, deposits, lending and transactions depend on partner arrangements and applicable approvals |
| Retail and kiosks, supermarkets, wholesale and distribution, e-commerce | Sector shortcuts for checkout, inventory, purchasing, supplier sourcing, online shops and fulfilment | Advanced stock and fulfilment integrations |
| Professional services and other businesses | Service bookings, customers, quotes, invoices, expenses and reports | Public booking and approvals |
| Restaurants and catering | Tables and kitchen queue | Menu modifiers, ingredient consumption and customer ordering |
| Hotels and guesthouses | Room inventory and reservations | Channel management and online bookings |
| Manufacturing | Production orders | Bills of materials, capacity planning and yield |
| Transport and logistics | Dispatch jobs and delivery proof references | Carrier integration, routing and digital proof attachments |
| Construction and trades | Projects and work orders | Progress billing and subcontractor management |
| Agriculture and farming | Growing cycles | Input planning, yield reporting and traceability |
| Education and training | Courses, enrolment and capacity | Learning delivery, attendance and student portals |
| Healthcare administration | Administrative appointments | Clinical information systems and provider integrations |
| Nonprofits and community groups | Programmes and donation records | Donor self-service, recurring giving and fund restrictions |

## Shops

The owner opens **Shop builder** from the dashboard, reserves a unique username, and selects Market, Studio, or Directory. The setup covers branding, product and service visibility, fulfilment, contacts and a private preview. A shop can operate as a catalogue with checkout or a contact-only business website. Verified merchants publish at `https://biasharaworld.vercel.app/<username>`. The public username stays attached to the business after the first publication.

Published shops use the dashboard’s current prices and stock from the chosen branch. Orders use the existing merchant order and customer portal flows. Unpublishing preserves orders and the draft. Android links owners to the web builder and keeps inventory and orders in the app.

### Industry workflows for six sectors

Open **Business tools → Industry workflows**, select a sector, create a work item, and open its **Records**. Owners and managers can record activity, review totals and export the records to CSV on web and Android. Corrections void the original entry and retain its history. The server checks linked entries and calculates totals in KES from the active records.

| Sector | Records available on web and Android | How to use them |
| --- | --- | --- |
| Transport and logistics | Driver and vehicle plans, delivery proof references, collections and trip costs | Capture the recipient and signed proof reference before completing a planned run. Compare collected amounts with actual trip costs. |
| Construction and trades | Job estimates, material usage, milestone bills and payments, other costs | Record quantity and unit cost for each material. Apply payments by invoice reference and review billed margin and outstanding bills. |
| Agriculture and farming | Yield by plot and harvest lot, buyer lot sales and settlements | Record harvested kilograms, allocate the lot to buyers and apply payments to sale references. The work item shows yield, sold quantities and open buyer balances. |
| Education and training | Cohort enrolments, session attendance, fee installments and payments | Enrol learners first, then log attendance and issue installments. Apply receipts by installment reference and review fee balances. |
| Healthcare administration | Supplier lead times, lot recalls and dispositions, owner-only administrative records | Record order and receipt dates, then track recall notices through quarantine, return or disposal. Keep patient information out of these records. |
| Nonprofits and community groups | Restricted funds, donations, fund expenses, volunteer shifts and grant reports | Create the fund before recording donations or expenses. Export grant outcomes and date-bounded receipts and spending, and review volunteer hours. |

Use matching references within a work item to trace related records. Use inventory, invoices, purchasing, payments and provider reconciliation for transactions that affect those ledgers. [Existing web and Android workflows](#workflows-on-web-and-android)

- **Odoo** offers Fleet, Field Service, Planning, eLearning and industry packages for construction, nonprofits and third-party logistics. Its Kenya localization includes eTIMS, a gap BiasharaOS still needs to close. Benchmark routine tasks against Odoo's sector workflows. [Odoo apps](https://www.odoo.com/page/all-apps) · [Odoo industry packages](https://www.odoo.com/industries) · [Odoo Kenya localization](https://www.odoo.com/documentation/19.0/applications/finance/fiscal_localizations/kenya.html)
- **Zoho One** combines CRM, accounting and project management, including Gantt charts and timesheets. Benchmark the time and setup needed for a small team to start and finish common work across the suite. [Zoho One](https://www.zoho.com/one/)
- **Kopo Kopo** offers Kenyan businesses Lipa na M-PESA tills, real-time transaction tracking and account statements, with access through mobile, web and USSD. Use it as a benchmark for how easily a merchant can find a payment and reconcile receipts at close. [Kopo Kopo Lipa na M-PESA](https://kopokopo.co.ke/lipa-na-m-pesa/)

Kenyan small teams have a reason to choose BiasharaOS when they can coordinate daily work, manage stock, trade with verified suppliers and close out recorded payments from the same shared Android and web workspace. Measure whether that combination saves time in real pilot use.

Use the same pilot scenarios and sample records for BiasharaOS and each relevant competitor. Measure time from sign-in to the first saved work item, time to find an overdue item and update it from the other device, and the percentage of participants who finish without help. Compare median completion times and record errors. Before claiming a workflow advantage, require a lower median completion time with accuracy at least as high, verify on a physical Android device, and confirm that one update persists across both clients after an interruption and retry. Benchmark financial workflows separately against reconciled KES amounts and confirmed provider settlements.

## Platform work across every phase

- **Accounts and organisations.** Support businesses with multiple branches, legal entities and providers. Enforce tenant isolation, least-privilege access, approval separation and audit trails for staff, partner and platform operators.
- **Reliable data and integrations.** Use consistent IDs, money precision and record states across web and Android. Version APIs, authenticate webhooks, handle duplicate and delayed events, and provide replay and reconciliation tools. Provide onboarding and sandbox documentation for developers and partners.
- **Security and privacy.** Keep provider secrets server-side, limit retention and reviewed access to sensitive data, and cover account recovery, administrator MFA, data access and deletion requests, incident response and abuse handling.
- **Operations.** Track uptime, checkout failures, reconciliation exceptions, onboarding completion, Android reliability and support response. Keep staging isolated, exercise restores and migrations, and keep support playbooks current.
- **Commercial rollout.** Measure active merchants and suppliers, time to first sale, order fulfilment, settlement accuracy and retention. Set platform pricing after the pilot validates value and reflects provider and support costs.
