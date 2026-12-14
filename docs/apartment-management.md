# Apartment rent roll

Owners and managers of a real estate business can open **Apartment rent roll** from the home screen or workspace search on web and connected Android. The roll reads the same units, tenants, leases, rent records and maintenance requests used by the other property tools.

## Bring in a spreadsheet

1. Open **Import units** or **Import apartments**. Use the [Excel workbook](../web/public/BiasharaOS-apartments.xlsx) or download the CSV headings. The workbook has blank input rows, examples and instructions.
2. Use one row per unit. Include the building, address and unit reference. Landlord and agent are optional. Leave the last six cells blank for a vacant unit. Otherwise enter a tenant name, tenant reference, unique lease reference, start date, end date and monthly rent in KES.
3. Enter dates as YYYY-MM-DD. The end date is the first day outside the lease. Keep unit and reference codes as text to preserve leading zeros. Use an amount such as 32500.50 without a currency prefix or thousands separators.
4. Paste the headings and filled rows from the Units sheet, including blank columns, or choose a CSV file. Use up to 100 units and 90 KB per file. No spreadsheet formulas are evaluated. Keep tenant data in secure storage.
5. Review the proposed units, lease references and total contract rent. A row error stops the whole batch. Check the named row, correct it and review again. Confirm once. If another manager saves changes first, refresh the roll and review the new state.

The address and unit reference identify an existing unit. A new lease can reuse an existing unit when the terms do not overlap. An existing tenant reference must match the same current tenant. This import creates active lease records. The occupancy figures use the dates covering today in Kenya. Importing a portfolio leaves historical balances and charges untouched.

## Manage the portfolio

- Search by landlord, agent, unit or tenant. Choose a building or filter by vacancy, overdue rent, leases ending within 30 days or open maintenance. Balances include unpaid bills from previous tenants. Expand a unit to check which lease and tenant each charge belongs to.
- **Assign agent** sets the contact responsible for a unit. Grant workspace access separately under Team. A manager can see the business's entire portfolio. Agent names are labels and do not restrict access to particular units.
- **Prepare rent** proposes one full monthly amount per active lease covering the chosen date in the selected building or all buildings. The due date determines the billing month. Existing non-voided rent for that lease and month is skipped. For a prorated period, enter the agreed amount in Rent before running the batch. Review the scope even if you previously searched by agent.
- **Record payment** applies money already received to one bill. Use the actual reference and amount. The balance stays due until paid in full. An instalment with a reused reference or a payment above the remaining amount is rejected. Review the receipt and account carefully before confirming. Posted instalments have no self-service reversal. Refer discrepancies to an authorised operator.
- **Reminders and receipts** uses the remaining amount for reminder drafts. A fully received bill can use the existing private tenant receipt flow. Preparing rent does not debit tenants or send messages.
- **Export all units** creates a current portfolio CSV, subject to the workspace's export entitlement. It includes every unit, regardless of the on-screen filter. Use the blank import template for new units and keep separate backups of payment history.

The offline demo does not access the business backend. No additional migration is needed on a database that already has the industry workspace and review migrations.
