# BiasharaOS workflow audit

Local review of the web, Android and shared business workflows on 13 December 2026. The starting point was `main` with the interface update `a51d701` on top of `23bf8a3`. These findings describe the checked-out code and local services. The deployed environment was outside this review.

## Connected workflows

| Area | What changed | How to verify |
| --- | --- | --- |
| Industry home | When a role has no daily actions, both clients fall back to allowed industry shortcuts. Management and owner links are filtered in workspace search. | Open Education as a viewer. Customers should be reachable and restricted attendance actions should be absent. |
| Search | Android opens inventory or customers with the selected search result already filtered. Both clients match product codes. Web customer search includes phone and email. | Search for a SKU or EAN-13 code. Open the result and check the inventory filter. |
| Merchant tools | The shared directory includes subscriptions and industry workflows. Android links to imports, sector work and the purchase order list. Web settings includes links to the team and industry workflows. | Open Settings with an owner account. Compare actions with a viewer account. |
| Pricing and onboarding | A selected plan carries into signup or login. New owners see the business name they entered. The plan is offered for review in billing. | Choose Growth, finish setup, and review the proposed plan. The preference persists only after an owner saves it. This does not start billing. |
| Scanner | Android uses the installed ZXing integration. The browser loads the decoder on demand. Manual entry and keyboard scanners remain available. Both paths look up real inventory. | Open the scanner, scan a label or enter a SKU, and add the item. Try a missing code and an out-of-stock product. |
| Checkout | Both clients support splitting a recorded sale across cash, M-Pesa, card and bank transfer. The checkout rejects mismatched portions before submission. Customer balances and repayments on the web accept cents. | Add two items at KES 125.50. Record KES 150 by M-Pesa, KES 100.75 cash and KES 0.25 bank transfer. Confirm one receipt and two units deducted. |
| Interrupted writes | Web surfaces a saved request after a reload and preserves its original request ID for retry. Late refreshes cannot overwrite a more recent confirmed save. | Interrupt the response after a basket write reaches the server. Reload and retry. The basket quantity should change once. |
| Local Android | The opt-in debug build has a separate app ID and allows HTTP only on device loopback for development. Standard builds still require HTTPS. | Follow the [local Android setup](../README.md#android-against-the-local-web-preview) on a host with ADB and the local services. |

## Evidence and limits

| Check | Result |
| --- | --- |
| Web production build, TypeScript and ESLint | Passed |
| Playwright | 61 passed |
| Android standard debug and isolated local builds | Both assembled |
| Android unit and Robolectric tests | 38 passed |
| Android lint | No errors, nine warnings concerning preference writes, Kotlin helpers and collection state |
| Shared backend | 39 live-backend checks passed. The business expansion, industry, storefront, subscription, provider configuration and webhook suites also passed. |

- Browser checks covered 21 public pages, 28 section links and 47 signed-in destinations with an owner fixture at 360 pixels. The role test covers the 19 industry presets across Owner, Manager, Cashier and Viewer. It checks the shortcut logic. It does not exercise every possible action for every role.
- The browser scanner test streams the bars from the actual shelf label through a canvas video stream to the real decoder. It also tests the interrupted save, retry, inventory lookup and split sale.
- Android validation uses JVM and Robolectric tests, compilation and APK manifest checks. A physical device and camera were unavailable in this environment. Confirm camera permission denial, low-light scanning, account links, process restarts and network interruptions on a device.
- The local API suites use disposable Supabase fixtures. They cover shared records, imports, sector operations, storefronts, plan entitlements, provider configuration and webhook handling. Provider fixtures do not establish that real money settled or identity decisions reached production.

## Remaining release work

| Priority | Gap | Acceptance criterion |
| --- | --- | --- |
| Before accepting real payments | Local readiness checks found no configured public HTTPS app origin, Paystack environment or Didit owner and company workflows. | Use isolated staging to verify identity outcomes, callback URLs, signed webhook delivery, duplicate events and reconciliation to the intended settlement account. Follow the [Kenya pilot runbook](kenya-pilot-runbook.md). |
| Before distributing Android | The local APK needs developer port forwarding. A public signed build and release URL are separate. | Verify the release build against the approved HTTPS backend on a physical phone. Set `ANDROID_RELEASE_DOWNLOAD_URL` to the approved artifact and test the website download. |
| Before promising automated messages | The team flow records invitations. Contact messages are stored. These actions do not guarantee email or push delivery. | Configure mail delivery for account confirmation and recovery. Add and test delivery for invitations, support and order notifications where required. |
| Before selling paid plans | Saving a preference and enforcing an activated entitlement are implemented. Recurring collection and automatic renewal require a billing integration. | Prove charge confirmation, failed renewals, cancellation and expiry before advertising automated billing. |
| Product decisions | Financing is a preview. The assistant uses business records and predefined logic. Purchase receiving is for whole orders. | Define lending partners and approval rules, the desired assistant scope and partial delivery rules before extending those workflows. |
