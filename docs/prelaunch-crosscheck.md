# BiasharaWorld pre-launch cross-check

18 December 2026 · **Hold public launch and phase 4.** Retail is the only candidate for a controlled pilot. No real merchant has demonstrated an independent shift. No invitations were sent.

Works covers a specific check. Fix means a confirmed mismatch. Add means a missing capability. Untested means further evidence is needed. Out of scope means deliberately deferred.

## Release and recovery

| Item | Status | Value | Interpretation |
| --- | --- | --- | --- |
| Tested code | Local main | f22ee6de8c7655a298eec4e46bdcee4e33e6c00f | Working release candidate only. No push or deployment. Documentation is a separate commit. |
| Baseline | Preserved | b69111bc29a34386da8b7f4559f3711729eb2a66 | Archived before editing. The difference from the deployed commit was tests and documentation. |
| Production | Unchanged | ce4855b20ca249b3903e0389afba1b8945b62e29 | Release records and Vercel inspection agree. Remote main was behind this workspace. Do not roll back to it by assumption. |
| Vercel | Production | dpl_kqxP9y6o9YEDsgR6ZTaidZ3jPR3H | https://biasharaworld-7fqfeptnt-biasharaworld.vercel.app |
| Public alias | Unchanged | https://biasharaworld.vercel.app | No live payment, production write or real merchant outreach in this audit. |
| Staging | Mail only | https://biasharaworld-staging.vercel.app | Older web deployment. Admin, centre API and shops returned 404. External signup and reset delivery verified separately. |
| Hosted migrations | 45 applied | 36 exact file matches, 9 historical entries absent locally, 0 pending. | Read-only comparison. Latest shared migration is 20261218110000_launch_services.sql. No new migration applied to production. |
| Rehearsal | 36 replayed | 47 public tables after replay. All repository SQL in timestamp order. | Local auth and storage schema prerequisites plus pgcrypto. This did not execute the nine unavailable legacy scripts. |
| Data recovery | Hash matched | 8ea421c3e5baabd485f5565e833f5bb64ea3345dfaa731060cae61a68b76b6a1 | Synthetic state before dump, after fresh restore and after transaction rollback. Three units and two receipts. No hosted disaster recovery test. |
| Web | Local build | Next production build, type-check and ESLint passed. | Playwright 100 passed locally and one fixture-only skip. Separate fixture build passed 6 of 6, including the skipped scenario. Focused setup tests rerun after final copy edits. |
| Android | Local debug | com.biashara.app.local · 0.1.0-local · code 1 | 52 JVM tests and Android lint passed. v2 debug signature verified. No device, emulator or USB access for installation. |
| APK SHA-256 | Verified | 51d1aaefed3561e6495093d279c644d733334bf29b38ea68493f2c4be76c02a7 | BiasharaOS-Kiosk-LOCAL-test.apk |
| Device setup | Blocked | adb reverse tcp:3000 tcp:3000 and adb reverse tcp:54321 tcp:54321 | Use a connected test device with the isolated web and Supabase stack on the adb host. The APK points to loopback. Do not use an older production preview. |
| Live services | Hold | Didit sandbox, Paystack test mode and Play Console still require independent evidence. | Never use live credentials for test runs. Keep real merchant invitations, payments and phase 4 on hold. |

## Kiosk reconciliation in KSh

| Step | Role | Action | Units | Receipts | Cash sales | M-Pesa | Drawer | Observed |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 01 | Owner | Create workspace and item | 5 | 0 | 0 | 0 | 0 | One retail location. Unit selling price KSh 100 and unit cost KSh 60. |
| 02 | Cashier | Open drawer | 5 | 0 | 0 | 0 | 200 | KSh 200 opening float is excluded from sales. |
| 03 | Cashier | Sell one for cash | 4 | 1 | 100 | 0 | 300 | Lost response simulated. Replaying the same request after reopening returned duplicate confirmation. |
| 04 | Buyer | Submit a second transaction | 4 | 1 | 100 | 0 | 300 | Order awaiting payment. One reserved. Repeated placement returns the same order. Another business sees none. |
| 05 | Owner | Confirm M-Pesa | 4 | 2 | 100 | 100 | 300 | Wrong amount refused. Merchant checks the transaction in its own records. One linked receipt. Duplicate and premature return refused. |
| 06 | Owner | Pack, dispatch and deliver | 3 | 2 | 100 | 100 | 300 | Dispatch deducted exactly once. Paid cancellation blocked. Second merchant cannot confirm this order. |
| 07 | Cashier | Close register | 3 | 2 | 100 | 100 | 300 | Count equals expected. Difference zero. Late replay returns only the cashier receipt with no product cost. |
| 08 | Owner | Review sales | 3 | 2 | 100 | 100 | 300 | Sales 200, goods cost 120, gross profit 80. Android reads the sanitized fixture with the same totals. |
| 09 | Owner | Simulate subscription | 3 | 2 | 100 | 100 | 300 | Failed provider result gives no access. Verified 500 Growth charge and later renewal extend coverage. Merchant state is unchanged. |
| 10 | Owner | Reference reuse test | 3 | 2 | 100 | 100 | 300 | A separate unpaid test order rejects a case variant of the used reference. Cancelling releases the reservation. |

The native replay uses a captured set of synthetic kiosk records from the web flow. Contact and user IDs were removed. The report date is normalized in the Android test. The replay does not simulate process death or verify native transport.

## Release checks

| ID | Check | Result | Scope | Evidence | Next action |
| --- | --- | --- | --- | --- | --- |
| 01 | Public release | Fix | All | Hold. Zero industries have independent merchant proof. Retail is a candidate for a controlled exercise only. | Finish the blocking checks below before any invitation or paid launch. |
| 02 | Subscription money | Untested | Billing | K + P · Local provider simulator rejected a failure and a mismatched amount. A verified KSh 500 payment and renewal changed the plan only. No Paystack test account checkout occurred. | Use approved Paystack test credentials and webhooks. Check failure recovery with a fresh reference, reversal, refund and receipt. Confirm Phantoms Graphics DD Solutions as the settlement beneficiary before any separately approved live payment. |
| 03 | Retail money | Works | Online | K · Signed-in buyer sees the saved Till or PayBill with account. Merchant verifies the exact amount and reference. Only the matching order and retail ledger change. Duplicate references refused. | Keep shop Paystack checkout off. Verify staff training against the merchant statement. Define unclaimed reservations, pending mismatches, returns and refund evidence before going online. |
| 04 | Direct destinations | Fix | Online | Server checks verification and holds before showing buyer instructions. Stored order destinations must still match enabled destinations. Bank drafts remain inactive. Staff manually check the merchant statement. Changing the Till and PayBill account hid both old instructions. | Prove location-specific routing. Document how to handle money already sent to a retired account. |
| 05 | Account recovery | Untested | All | E · Owner confirmed both external staging messages. Local 360px browser opened the recovery email, changed the password and authenticated again. | Complete external link redemption in staging with a fresh test user on both clients. Check expiry and session invalidation. Never request passwords, codes or PINs. |
| 06 | Individual KYC | Untested | Online | K + L + P · Unverified workspace trades. Publish denied before and during review. Approved simulation opens publishing. Expiry blocks new orders and preserves history. | Didit sandbox credentials unavailable here. Test decline instructions, retry, duplicate session prevention, interrupted callbacks and expiry on both clients. |
| 07 | Company KYB | Untested | Online | L + P · Separate individual, registry and representative approval gates. Clients cannot approve themselves. Local signed callbacks only. | Use provider sandbox for company and sole-trader paths. Name a restricted reviewer and an appeal route. Never take identity documents through support. |
| 08 | Sponsor and referral | Untested | Campaign | H · Local invitation, owner redemption, capacity and expiry checked. Same business access returned by subscription and centre. Android CentreScreen.kt is uninstalled. | Test Android entry and retry on the same business. Approve funding, durations and terms first. Existing backend has six-month grants and 14-day bonuses. No real invitations. |
| 09 | Admin access | Works | Admin | H · Signed-out 401, ordinary user 403, MFA challenge and revoked session checked. Restricted phone layout and audit controls tested. | Rehearse lost authenticator recovery with another authorized reviewer. Verify production access separately before launch. |
| 10 | Privacy and deletion | Untested | All | H + W · Public privacy queue links and account deletion request, confirmation, ownership and cancellation passed locally. No actual erasure performed. | Verify Android request, public /contact?topic=privacy intake, identity check, retention, completion and notice using disposable records. Review terms, privacy and Play disclosure. |
| 11 | Plans and billing layout | Works | Web | W + P · Narrow phone pending checkout and preference stay separate. Starter free 1 branch and 1 seat. Growth KSh 500 with 3 and 5. Business KSh 1,500 with 10 and 20. Trial 30 days. | Both paid plans list advanced reports and exports. Test actual paid and expired permissions after policy approval. No automatic M-Pesa renewal claim. |
| 12 | Downgrade and cancellation | Untested | Billing | Plans expose expiry and Starter limits. Access to records, exports, branch selection and paused actions after a downgrade is undecided. | Approve a preservation and access policy before testing it. Keep history intact. No destructive fallback or automatic debit. |
| 13 | Android distribution | Untested | Android | A · Debug-signed local package. The app displays current access and has no direct plan checkout or purchase link in its subscription screen. No attached device or emulator. | Install against test data with adb reverse. Test a connection drop and app restart during sale. Review exact Play build and distribution eligibility in Play Console. |
| 14 | Branch isolation | Fix | Multi-site | X · Unassigned cashier could select Branch 2, see stock from both locations and add an item there. Owner receipt count stayed hidden. Transfer 4/0 to 3/0 to 3/1 retained one receipt. | Add explicit branch membership and enforce it for reads, commands, reports, register sessions and replay. Include managers, reassignment and branch closure. |
| 15 | Business type changes | Fix | Switching | X · Retail to logistics to retail to logistics accepted all three. Counts remained 3 and 1 with one receipt. The owner check exists, the lifetime guard does not. | Preview open work and history. Atomically count only successful changes. Test no-op, non-owner, race, third refusal and historical export. |
| 16 | Business at a glance | Add | Reports | K · Cash plus M-Pesa agrees. No complete branch/date owner summary. Credit collections and expense attribution are incomplete. | Build a dated collection record and branch expense attribution first. Then prove 1,000 sold, 400 received and 600 owing with a separate expense. Hide totals from unauthorized roles. |
| 17 | Find a Shop | Fix | Discovery | K + S · One 360px signed-out shopper reached the identical public URL directly and by product. Service site has no checkout. Buyer signs in to order. | Verify area filtering, precise verification badge, completed-order rating count and a truthful new-shop label. Never invent reviews. |
| 18 | Biashara AI | Add | Guide | W + N · Dedicated assistant remains. Home prompt removed. Role-specific queues exist. The proposed step-by-step introduction and completion measurement are incomplete. | Exercise kiosk owner, service owner and cashier. Link each short answer to an allowed action or support. Check English and supported Kiswahili flows. |
| 19 | Tax and receipts | Untested | Public claims | Subscription and shop ledgers remain separate. The exercise provides no KRA invoice evidence. | Agree eTIMS treatment separately for platform invoices and merchant sales. Label ordinary receipts accurately. |
| 20 | Support coverage | Add | Pilot | The public contact form and Account centre exist. Nobody has been designated to answer pilot issues or manage a missing sale or outage. | Name the first responder and backup, contact hours and escalation route. The staging test inbox has no public support role. |
| 21 | Recovery | Works | Local only | R · Restored the synthetic business_records snapshot into a fresh database. A transaction clearing the restored row rolled back. All three hashes matched. | Before release rehearse hosted recovery with approved backups and a deployment rollback. Document recovery time. The historical migration gap still matters. |
| 22 | Later services | Out of scope | No | No Daraja integration, hosted shop subaccounts, route optimisation, lending activation, real funds, Play publication or production rollout in this exercise. | Treat each as a separate decision. |

## Industry decisions

| Industry | Decision | Web | Android | Roles to verify | Blocks public launch | Web evidence | Android modules or evidence | Next action |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Retail and kiosks | Pilot | Fix | Untested | Owner + cashier | Yes | K, L, B · Five units, two receipts, three left. Goods received and a return pass in separate fixtures. | A · Kiosk state replay passed in JVM. N · customer-holds, supplier-returns | Prove an interrupted Android sale on a device. Reconcile the same register after a partial return. Limit any eventual first trial to single-site cash and M-Pesa. |
| Supermarkets | Not ready | Fix | Untested | Manager + cashier | Yes | W, L · Barcode scan, mixed tenders, stocktake and batches work in separate cases. | N · shelf-runs, price-audits | Test two lanes and supervisor approvals for expiry, write-offs and discrepancies. Block unassigned branch access. |
| Wholesale and distribution | Not ready | Untested | Untested | Manager + picker | Yes | I, B · Trade-order and load-out rules exist. Invoices reserve stock and accept deposits. | N · trade-orders, load-outs | Quote mixed cases at two tiers. Part-dispatch, backorder, enforce the credit limit and issue a statement after a return. |
| E-commerce | Not ready | Fix | Untested | Owner + buyer | Yes | K, S · The browser finds a verified shop. Direct payments reserve goods. Duplicate confirmations fail. | N · parcels, exchanges | Run a paid cancellation, stale reservation release, delivery fee and refund reconciliation. Document who returns funds. |
| Professional services | Not ready | Untested | Untested | Owner + scheduler | Yes | B, S · Conflict checks, reschedule, fixed-price completion and public service site pass. | N · engagements, time-entries | Assign two staff, record a no-show, carry a deposit through an invoice and recover an unpaid balance. |
| Insurance | Not ready | Untested | Untested | Policy administrator | Yes | I · Policy, premium, renewal, claim and evidence records have linked controls. | N · policies, premiums, renewals, claims, claim-evidence | Prove installment arrears, evidence access and customer updates. Underwriting, issuance and payouts are outside scope. |
| Real estate and property management | Not ready | Untested | Untested | Agent + owner | Yes | I, W · Lease, rent and repair workflows exist. Browser checks cover tenant receipt access. | N · properties, tenants, leases, rent, maintenance, repair-visits | Carry opening arrears through a partial payment and deposit, assign maintenance and close a lease with an auditable balance. |
| Concerts, cinemas and events | Not ready | Untested | Untested | Organiser + gate staff | Yes | I, W · Capacity and seat rules run. A ticket downloads with a barcode. | N · events, showtimes, seats, tickets, crew-shifts | Race two holds, expire one, scan a ticket twice and reconcile a cancellation and refund. |
| Banks and SACCOs | Not ready | Untested | Untested | Reviewer + approver | Yes | I, W · MFA and review rules are exercised for requests and decisions. | N · account-requests, deposit-requests, loan-reviews, loan-checks | Test evidence visibility and independent approval history. Keep deposits, loan issuance and core banking outside scope. |
| Restaurants and catering | Not ready | Untested | Untested | Server + cashier | Yes | I · Table, seating, kitchen and reservation rules run. | N · tables, kitchen, seatings, table-bookings | Reconcile a changed kitchen ticket, approved void, split bill and drawer. Run a catering deposit through final settlement. |
| Hotels and guesthouses | Not ready | Untested | Untested | Reception + housekeeper | Yes | I · Rooms, stays and guest extras have linked checks. | N · rooms, stays, guest-extras | Test overlapping stays, room changes, a no-show, housekeeper release and final folio refund. |
| Manufacturing | Not ready | Untested | Untested | Operator + quality lead | Yes | I, W · Production rules and mobile material-lot allocation pass. | N · batches, material-lots, batch-inputs, batch-yields, batch-shipments | Trace one finished unit to all inputs. Reconcile waste, rework and quality release to the bill of materials. |
| Transport and logistics | Not ready | Add | Add | Dispatcher + driver | Yes | I, B · Driver assignment, proof reference, collections and trip costs pass. Parcel custody is missing. | N · dispatch, drivers, dispatch-assignments, trip-spend | Build a parcel identity and custody history around dispatch. See the parcel assessment before offering courier service. |
| Construction and trades | Not ready | Untested | Untested | Site lead + owner | Yes | I, B · Estimates, work orders, budget approvals, milestone caps and margin tested. | N · projects, jobs, change-orders, progress-claims, site-hours | Issue a progress invoice after a variation. Compare actual cost and collect arrears including retention if applicable. |
| Agriculture and farming | Not ready | Untested | Untested | Farm manager | Yes | I, B · Yield, lot splits, traceability and buyer balances tested. | N · growing, farm-inputs, harvest-lots, produce-orders | Trace inputs, grades, storage loss, sale and net margin for a single growing cycle. |
| Education and training | Not ready | Untested | Untested | Registrar + bursar | Yes | I, B · Enrollment, exclusive attendance and installment balances tested. | N · courses, enrolments, classes, attendance, school-fees, assessments | Test timetable collisions and corrections. Verify paid receipts and staff isolation on the same learner. |
| Healthcare administration | Not ready | Untested | Untested | Reception + billing | Yes | I, B · Admin handoff modules exist. Clinic record and export restrictions tested. | N · appointments, admin-handoffs, clinic-bills, visit-reviews | Check in, reassign and reconcile a visit with restricted roles. Exclude clinical records and prescribing. |
| Nonprofits and community groups | Not ready | Untested | Untested | Fund lead + approver | Yes | I, B · Donation, restricted spending and dated grant export controls tested. | N · programmes, donations, funds, fund-spend, grant-reports | Attempt cross-fund spending. Verify a second approver and a redacted donor-facing reconciliation. |
| Other businesses | Not ready | Untested | Untested | Owner + assistant | Yes | I, L · Generic milestones exist. Shared expenses, sales and invoice paths run independently. | N · opportunities, milestones | Complete one generic sale or booking with a customer, expense, invoice, receipt and export. Avoid specialist claims. |

## Retail details

| Area | Check | Role | Web | Android | Blocks | Evidence | Next verification |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Setup | Create shop and main location | Owner | Works | Untested | Device | K + L · New workspace starts empty. Main included in capacity. Android BusinessSetupGuide.kt. | Repeat from a clean install on a small phone without help. |
| Setup | Invite and restrict cashier | Owner / cashier | Fix | Fix | Yes | K · Verified email joins, cannot access billing, direct settings or financial overview. Retry hides costs. X · Branch switch accepted. | Restrict branch reads, writes and offline replay. Retest a role change mid-session. |
| Setup | Price, cost, SKU, opening stock | Owner | Works | Untested | Device | K · NUT100 costs KSh 60, sells for 100, opens with five. A · Native model reads the stock. | Create and scan it using a phone. |
| Setup | Paper opening balances and barcodes | Owner | Works | Untested | If used | B + W · Atomic imports, opening quantities, balances and shelf-label scan. LiveBusinessImportScreen.kt exists. | Check paper totals, bad row recovery and duplicate codes on Android. |
| Setup | Loose units and pack conversions | Owner / cashier | Untested | Untested | If used | L · Variants and bundles survive reads. A · Variant command tested. Neither proves conversion. | Sell a split case and a loose unit. Compare quantity and cost. |
| Receiving | Supplier delivery and cost | Owner / manager | Untested | Untested | Yes | B + L · Buyer branch receives once and batch is recorded. Cost basis across differing purchase prices remains unproven. | Receive a second lot at a new price and reconcile unit cost and supplier balance. |
| Receiving | Count, damage, expiry and approvals | Manager | Untested | Untested | Yes | L · Stocktake writes an audited movement. Cashier inventory edit denied. N · NativeCommands.kt. | Verify reasons, sign-off, expired lot handling and reversal. |
| Receiving | Low-stock visibility | Owner | Untested | Untested | Yes | K · Final stock equals reorder threshold of three. No independent alert assertion. | Open the next shift as owner and verify threshold and branch. |
| Sale | Float, cash sale and receipt | Cashier | Works | Untested | Device | K · Float 200, cash 100, one receipt and one deduction after replay. A · Native report reads the receipt. | Repeat using change, confirm print or share and verify offline status. |
| Sale | Scan, quantities, discount and split | Cashier | Works | Untested | If used | W + L · Label scan and split tender passed. Discounted refund retains price. A · Split command covered. | Verify discount authorization, change and physical scan speed with pilot goods. |
| Sale | Manual shop M-Pesa confirmation | Owner / buyer | Works | Untested | Online | K · Till and PayBill account shown. Wrong amount, duplicate and reused code rejected. A · Native command encodes amount and code. | Verify one staff confirmation with authorized test evidence and exercise merchant refund handling. |
| Correction | Void unpaid basket | Cashier | Untested | Untested | Yes | L · Held basket persists without changing stock. Clear and discard commands exist in operations.ts. | Discard an unpaid hold, then prove zero stock and drawer movement. |
| Correction | Original receipt return | Owner | Works | Untested | Device | L · Discounted net and returned stock tested. K · Early restock blocked. This records a refund only. | Test partial return, damaged stock and a second refund attempt on device. |
| Credit | Sale on account and repayment | Owner / cashier | Add | Add | Credit | commands.ts payBalance reduces debt. A dated collection is missing. operations.ts has no credit tender. | Require 1,000 sales, 400 received and 600 due after a repayment. Keep this outside a cash-only pilot. |
| Close | Drawer and non-cash separation | Cashier / owner | Works | Untested | Device | K · Expected 300 equals counted 300. A · Native report reads two receipts and KSh 80 gross profit. | Repeat with cash-in, cash-out, variance note, expenses and a return on the same shift. |
| Close | Owner report and export by date and branch | Owner | Fix | Fix | Yes | K · Inflows agree. reports.ts and LiveReports.kt lack reliable per-branch expense attribution. No owner glance section. | Reconcile sales, collections and expenses separately and verify CSV and role restrictions. |
| Recovery | Dropped response, restart and sync | Cashier | Works | Untested | Yes | K + W · Exact saved sale replayed once and browser retry passed. A · Native snapshot only. | Interrupt Android while saving, force stop, reconnect, then verify saved or syncing state and a single receipt. |
| Recovery | Second merchant and owner access | Owner / outsider | Untested | Untested | Yes | K + L · Foreign order blocked and separate ledger empty. E · External mail arrived. Local password reset succeeded. | Complete external link redemption and old session checks on both clients. |
| Optional | Loyalty, promotions and transfers | Owner | Out of scope | Out of scope | No | L + X · Transfer ledger and split-tender reward calculations covered separately. | Revisit only if needed for a specifically approved pilot. |

## Parcel delivery

| Stage | Status | Evidence | Next action |
| --- | --- | --- | --- |
| Booking and price | Add | Dispatch has jobs, drivers and assignments. The online retail parcels queue is a different workflow. | Store sender, recipient, size or weight and agreed fee under one private parcel ID. |
| Tracking and label | Add | No linked end-to-end parcel label and tracking sequence proven. | Generate a unique label and test reprint and duplicate scans. |
| Pickup and custody | Add | An assignment does not record custody at each handoff. | Capture actor, timestamp, location and prior handoff. Test lost connectivity. |
| Driver assignment | Works | I · Field workflows confirm driver assignment and proof handoff. | Attach that existing job to the parcel. Prevent conflicting assignments. |
| Recipient tracking | Add | No customer-private parcel status route proven. | Use revocable recipient access. Verify another recipient cannot see the shipment. |
| Proof of delivery | Works | I + B · Dispatch proof reference and run proof exist. | Connect the proof to the parcel and test recipient access and disputes. |
| Failed attempts | Add | No complete missed-delivery, reattempt and return chain proven. | Record reason and custody through a repeat attempt and return to sender. |
| Cash on delivery | Untested | B · Trip collections and costs are recorded. Merchant remittance per parcel remains unproven. | Exclude unless offered. If offered, reconcile collected, handed over and received per parcel. |
| Maps and route optimization | Out of scope | Outside this release. | Revisit only after custody and exceptions work. |

## Evidence index

| ID | Status | Surface | Actor or context | Sources | Observed |
| --- | --- | --- | --- | --- | --- |
| K | Works | Web UI + API | Owner, cashier, buyer, outsider | web/tests/prelaunch-kiosk.mjs | Local Supabase and Chromium. A single business, signed-out shop discovery at 360px and a signed-in buyer. Never reuse the generated test link. Identity and payment providers simulated. |
| A | Works | Android JVM | Cashier snapshot and owner report | app/src/test/java/com/biashara/app/data/KioskReplayTest.kt and app/src/test/resources/kiosk-replay.json | 52 Android tests passed and lint succeeded. Replayed the sanitized kiosk data in native code. Three units, two receipts, KSh 200 sales, 80 gross profit and a 300 drawer. No installation. |
| N | Untested | Android source | Roles vary by sector | app/build.gradle.kts and app/src/main/java/com/biashara/app/ui/IndustryCatalog.kt, IndustryRecordsScreen.kt, SectorWorkScreen.kt and IndustryScreens.kt | The app consumes the shared catalog. The industry sheet lists native module IDs to exercise. A module is evidence of code only. Each full device workflow remains open. |
| L | Works | Local API | Owner, staff and buyer | web/tests/live-backend.mjs | 41 checks passed. RLS, retry and concurrent writes, tender splits, returns, register, revoked publishing, customer privacy and role boundaries. |
| B | Works | Local API | Owner and manager | web/tests/business-expansion.mjs | 15 checks passed. Imports and opening balances, supplier receiving, deposits, schedules, transport, projects, farm lots, attendance, clinic permissions, restricted funds and exports. |
| I | Works | Local API and rules | Sector owner, manager, reviewer | web/tests/industry-workspaces.mjs and web/e2e/industry-work.spec.ts | Includes field, hospitality, people and production workflows. Shared catalog in web/src/lib/industry-catalog/workspaces.json. Refer to backend/industry-*.ts for linked rules. Test presets do not prove the full daily workflow. |
| W | Works | Browser and rules | Public user, merchant and staff | web/e2e/*.spec.ts | Local Playwright run plus separate isolated fixture build for session-scoped borrowing and billing. Includes mobile billing status, role navigation and recovery screens. See release record for counts. |
| S | Works | Browser + API | Merchant and signed-out visitor | web/tests/storefronts.mjs and web/e2e/storefronts.spec.ts | Username race, verified publication, discovery, direct link, pickup, retry, service site and unpublishing. Retail requires a configured Till or PayBill. |
| P | Works | Simulated providers | Owner and reviewer | web/tests/provider-flows.mjs, local-providers.mjs and subscriptions.mjs | Signed Didit callbacks and KYB gate, simulated Paystack validation, stale callbacks, duplicate events, first payment and renewal. Legacy shop settlement restricted to an explicit local test fixture. |
| H | Works | Browser + API | MFA operator and two owners | web/tests/platform.mjs and centre-browser.mjs | Blocked unauthorized users, paused sponsor, redeemed once, repeat and capacity blocked. Account centre and subscription agree. Advancing both deadlines produced expired access and zero checkout rows. Deletion request and cancellation tested. |
| E | Works | Staging inbox + local browser | Authorized inbox and test user | Staging Supabase Auth and web/tests/local-recovery.mjs | Two external test messages received. A separate local Mailpit link completed a 360px recovery round trip and authenticated the same user with the new password. No user links or credentials recorded. |
| X | Fix | Local API | Two-branch owner and cashier | web/src/lib/backend/commands.ts, web/src/lib/operations.ts and /api/workspace | Open five, sell one at main and transfer one. Cashier selected Branch 2 and added a basket line without assignment. Third switch succeeded. Growth rejected branch 4 and Business rejected 11. Starter rejected 2 in subscriptions.mjs. |
| R | Works | Isolated PostgreSQL | Local operator | pg_dump, pg_restore, psql and supabase/migrations | Replayed 36 migrations on an empty database with local auth and storage schemas and pgcrypto. Restored a synthetic records row separately. No production data copied or modified. |

## Reproduction

Use an isolated local Supabase stack and a production-mode Next build on 127.0.0.1. Never substitute a production project. From the web directory, run the following checks with local publishable and server credentials. The recovery test requires local Mailpit. The kiosk script starts its own loopback server on port 3097 and intercepts provider calls.

~~~sh
npm run lint
npx tsc --noEmit
npm run build
# Keep the local app running on port 3000 for the next checks.
TEST_BASE_URL=http://127.0.0.1:3000 node tests/platform.mjs
node tests/local-recovery.mjs
node tests/prelaunch-kiosk.mjs
TEST_BASE_URL=http://127.0.0.1:3002 npm run test:e2e
~~~

Run the fixture-only billing check on its own isolated build with the fixture Supabase origin described in web/e2e/launch.spec.ts. From the repository root, tools/android-local.sh builds the separate APK. With local Supabase variables set, run the following commands. The final three require a connected device on the same host as the test services.

~~~sh
./gradlew --offline -PbiasharaLocal=true :app:testDebugUnitTest :app:lintDebug
adb reverse tcp:3000 tcp:3000
adb reverse tcp:54321 tcp:54321
adb install -r app/build/outputs/apk/debug/app-debug.apk
~~~

## Pilot gate

Assign a person to answer missing-sale reports and outages, a backup and a customer-facing route. Do not treat the email test account as a support address. Keep the first three merchant slots empty until approval. Track independent first sale, week-two use without reminders, support minutes and referred businesses that complete a sale. Do not promise rewards.

## Historical migration entries without matching files

- 20261024010000_private_product_images.sql
- 20261024020000_owner_verification_readiness.sql
- 20261024021000_verification_api_writes.sql
- 20261024030000_funding_requests.sql
- 20261024040000_business_access_gate.sql
- 20261024050000_industry_operations.sql
- 20261024060000_readiness_validation_parity.sql
- 20261024070000_readiness_codepoint_lengths.sql
- 20261025010000_metered_business_ai.sql
