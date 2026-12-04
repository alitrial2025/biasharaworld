import { z } from "zod";
import { ApiError } from "@/lib/backend/server";

export type Sector = "transport" | "construction" | "agriculture" | "education" | "healthcare" | "nonprofit";
type Kind = "text" | "date" | "money" | "quantity";
type Field = { key: string; label: string; kind: Kind; required: boolean };
export type RecordType = { id: string; label: string; fields: Field[]; ownerOnly?: boolean };
export type RecordAggregate = { type: string; count: number; totals: Record<string, string> };

const field = (key: string, label: string, kind: Kind = "text", required = true): Field => ({ key, label, kind, required });
const money = (key = "amount", label = "Amount (KES)") => field(key, label, "money");
const quantity = (key: string, label: string) => field(key, label, "quantity");
const date = (key: string, label: string) => field(key, label, "date");
const reference = (label = "Reference") => field("reference", label, "text", false);
const type = (id: string, label: string, fields: Field[], ownerOnly = false): RecordType =>
  ({ id, label, fields, ...(ownerOnly && { ownerOnly }) });

export const sectorRecordTypes: Record<Sector, RecordType[]> = {
  transport: [
    type("run_plan", "Driver and vehicle plan", [
      field("driver", "Driver"), field("vehicle", "Vehicle registration"), date("departure", "Departure date"),
      field("origin", "Origin"), field("destination", "Destination"),
    ]),
    type("delivery_proof", "Delivery proof", [
      field("recipient", "Received by"), date("delivered", "Delivery date"),
      field("reference", "Signed receipt or proof reference"), field("location", "Delivery location"),
    ]),
    type("collection", "Delivery collection", [field("reference", "Payment receipt reference"), date("received", "Received date"), money()]),
    type("trip_cost", "Trip cost", [field("description", "Description"), money(), reference()]),
  ],
  construction: [
    type("job_estimate", "Job estimate", [field("reference", "Quote or estimate reference"), money(), date("approved", "Approval date")]),
    type("material_use", "Materials used", [
      field("material", "Material"), field("unit", "Unit"), quantity("quantity", "Quantity"),
      money("unit_cost", "Unit cost (KES)"), reference("Stock movement reference"),
    ]),
    type("milestone_bill", "Milestone bill", [field("milestone", "Milestone"), field("reference", "Invoice reference"), money(), date("due", "Due date")]),
    type("milestone_payment", "Milestone payment", [field("invoice", "Invoice reference"), field("reference", "Payment receipt reference"), money()]),
    type("job_cost", "Other job cost", [field("description", "Description"), money(), reference()]),
  ],
  agriculture: [
    type("harvest_lot", "Harvest lot and yield", [
      field("lot", "Harvest lot"), field("plot", "Plot"), field("crop", "Crop"),
      date("harvested", "Harvest date"), quantity("kilograms", "Yield (kg)"),
    ]),
    type("lot_sale", "Buyer lot sale", [
      field("lot", "Harvest lot"), field("buyer", "Buyer"), field("reference", "Sale reference"),
      quantity("kilograms", "Quantity sold (kg)"), money(),
    ]),
    type("buyer_payment", "Buyer settlement", [
      field("sale", "Sale reference"), field("reference", "Payment receipt reference"), date("received", "Received date"), money(),
    ]),
  ],
  education: [
    type("cohort_enrolment", "Cohort enrolment", [field("cohort", "Cohort"), field("learner", "Learner reference"), date("enrolled", "Enrolment date")]),
    type("attendance_present", "Session attended", [
      field("cohort", "Cohort"), field("learner", "Learner reference"), field("session", "Session"), date("session_date", "Session date"),
    ]),
    type("attendance_absent", "Session missed", [
      field("cohort", "Cohort"), field("learner", "Learner reference"), field("session", "Session"), date("session_date", "Session date"),
    ]),
    type("fee_installment", "Fee installment", [
      field("cohort", "Cohort"), field("learner", "Learner reference"), field("reference", "Installment reference"), date("due", "Due date"), money(),
    ]),
    type("fee_payment", "Fee payment", [field("installment", "Installment reference"), field("reference", "Payment receipt reference"), money()]),
  ],
  healthcare: [
    type("supplier_delivery", "Supplier lead time", [
      field("supplier", "Supplier"), field("reference", "Purchase order reference"), date("ordered", "Order date"), date("received", "Received date"),
    ]),
    type("lot_recall", "Supply lot recall", [
      field("product", "Product"), field("lot", "Batch or lot number"), field("reference", "Recall notice reference"),
      date("issued", "Notice date"), field("reason", "Recall reason"), quantity("affected", "Units to quarantine"),
    ]),
    type("recall_disposition", "Recall disposition", [
      field("recall", "Recall notice reference"), field("action", "Quarantine, return or disposal action"),
      date("completed", "Action date"), quantity("quantity", "Units handled"), reference("Movement reference"),
    ]),
    type("admin_record", "Restricted administrative record", [
      field("topic", "Administrative subject"), date("recorded", "Record date"), field("details", "Details without patient information"),
    ], true),
  ],
  nonprofit: [
    type("restricted_fund", "Restricted fund", [field("fund", "Fund reference"), field("purpose", "Restricted purpose"), date("opened", "Start date")]),
    type("donation", "Donation received", [
      field("fund", "Fund reference"), field("donor", "Donor reference"), field("reference", "Receipt reference"), date("received", "Received date"), money(),
    ]),
    type("fund_expense", "Fund expenditure", [
      field("fund", "Fund reference"), field("reference", "Expense reference"), field("purpose", "Purpose"), date("spent", "Spent date"), money(),
    ]),
    type("volunteer_shift", "Volunteer participation", [
      field("volunteer", "Volunteer reference"), date("shift", "Shift date"), field("activity", "Activity"), quantity("hours", "Hours"),
    ]),
    type("grant_report", "Grant report", [
      field("fund", "Fund reference"), date("from", "Period start"), date("through", "Period end"),
      field("outcomes", "Outcomes"), reference("Report reference"),
    ]),
  ],
};

const isoDate = z.iso.date();
const dayMillis = 86_400_000;

function dateDays(start: string, end: string) {
  return (Date.parse(end) - Date.parse(start)) / dayMillis;
}

export function normalizeSectorRecord(definition: RecordType, values: Record<string, string>): Record<string, string> {
  const normalized: Record<string, string> = {};
  const known = new Set(definition.fields.map(({ key }) => key));
  if (Object.keys(values).some((key) => !known.has(key))) throw new ApiError("Unknown record field.", 400);

  for (const { key, label, kind, required } of definition.fields) {
    const value = values[key]?.trim();
    if (!value) {
      if (required) throw new ApiError(`${label} is required.`, 400);
      continue;
    }
    if (kind === "text") {
      if (value.length > 200 || /[\u0000-\u001f\u007f]/.test(value)) throw new ApiError(`${label} must be a single line up to 200 characters.`, 400);
      normalized[key] = value;
      continue;
    }
    if (kind === "date") {
      if (value < "0001-01-01" || !isoDate.safeParse(value).success) throw new ApiError(`${label} must be a valid date.`, 400);
      normalized[key] = value;
      continue;
    }
    const precision = kind === "money" ? 2 : 3;
    if (!new RegExp(`^\\d{1,9}(?:\\.\\d{1,${precision}})?$`).test(value)) {
      throw new ApiError(`${label} must be a non-negative number with up to ${precision} decimal places.`, 400);
    }
    normalized[key] = Number(value).toFixed(precision);
  }

  if (definition.id === "supplier_delivery") {
    const days = dateDays(normalized.ordered, normalized.received);
    if (days < 0) throw new ApiError("Received date must be on or after order date.", 400);
    normalized.lead_days = String(days);
  }
  if (definition.id === "grant_report" && normalized.through < normalized.from) {
    throw new ApiError("Period end must be on or after period start.", 400);
  }
  if (definition.id === "material_use") {
    const milliUnits = scaled(normalized.quantity, 3);
    const unitCost = scaled(normalized.unit_cost, 2);
    normalized.total_cost = decimal((milliUnits * unitCost + BigInt(500)) / BigInt(1000), 2);
  }
  if (definition.id === "volunteer_shift" && scaled(normalized.hours, 3) > BigInt(24_000)) {
    throw new ApiError("Volunteer hours cannot exceed 24 for one shift.", 400);
  }
  return normalized;
}

export function scaled(value: string, precision: number): bigint {
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole + fraction.padEnd(precision, "0").slice(0, precision));
}

export function decimal(value: bigint, precision: number): string {
  const absolute = (value < BigInt(0) ? -value : value).toString().padStart(precision + 1, "0");
  return `${value < BigInt(0) ? "-" : ""}${absolute.slice(0, -precision)}.${absolute.slice(-precision)}`;
}

export function summarizeSectorRecords(sector: Sector, aggregates: RecordAggregate[]) {
  const byType = new Map(aggregates.map((row) => [row.type, row]));
  const count = (id: string) => byType.get(id)?.count ?? 0;
  const sum = (id: string, key = "amount", precision = 2) => scaled(byType.get(id)?.totals[key] ?? "0", precision);
  const amount = (label: string, value: bigint) => ({ label, value: `KES ${decimal(value, 2)}` });
  const metric = (label: string, value: string | number) => ({ label, value: String(value) });

  switch (sector) {
    case "transport":
      return [
        metric("Delivery proofs", count("delivery_proof")), amount("Collections", sum("collection")),
        amount("Trip costs", sum("trip_cost")), amount("Net collections", sum("collection") - sum("trip_cost")),
      ];
    case "construction": {
      const costs = sum("material_use", "total_cost") + sum("job_cost");
      return [
        amount("Estimated revenue", sum("job_estimate")), amount("Materials and other costs", costs),
        amount("Milestone bills", sum("milestone_bill")), amount("Milestone payments", sum("milestone_payment")),
        amount("Outstanding milestone bills", sum("milestone_bill") - sum("milestone_payment")),
        amount("Billed margin", sum("milestone_bill") - costs),
      ];
    }
    case "agriculture":
      return [
        metric("Harvest lots", count("harvest_lot")), metric("Yield (kg)", decimal(sum("harvest_lot", "kilograms", 3), 3)),
        metric("Sold (kg)", decimal(sum("lot_sale", "kilograms", 3), 3)), amount("Buyer sales", sum("lot_sale")),
        amount("Buyer settlements", sum("buyer_payment")), amount("Buyer balances", sum("lot_sale") - sum("buyer_payment")),
      ];
    case "education":
      return [
        metric("Enrolments", count("cohort_enrolment")), metric("Sessions attended", count("attendance_present")),
        metric("Sessions missed", count("attendance_absent")), amount("Fee installments", sum("fee_installment")),
        amount("Fees received", sum("fee_payment")), amount("Fee balances", sum("fee_installment") - sum("fee_payment")),
      ];
    case "healthcare": {
      const deliveries = count("supplier_delivery");
      const days = deliveries ? (Number(sum("supplier_delivery", "lead_days", 2)) / deliveries / 100).toFixed(1) : "—";
      return [
        metric("Average supplier lead time (days)", days), metric("Supply lot recalls", count("lot_recall")),
        metric("Recall units pending", decimal(sum("lot_recall", "affected", 3) - sum("recall_disposition", "quantity", 3), 3)),
      ];
    }
    case "nonprofit":
      return [
        metric("Restricted funds", count("restricted_fund")), amount("Donations received", sum("donation")),
        amount("Fund expenditure", sum("fund_expense")), amount("Fund balance", sum("donation") - sum("fund_expense")),
        metric("Volunteer hours", decimal(sum("volunteer_shift", "hours", 3), 3)), metric("Grant reports", count("grant_report")),
      ];
  }
}
