import { decimal, scaled, type RecordType } from "./sector-records";

type Entry = {
  id: string;
  type: string;
  values: Record<string, string>;
  createdAt: string;
  voidedAt: string | null;
};

export function csvCell(value: string): string {
  // Prevent externally entered labels and references from running as formulae.
  const signedNumber = /^[+-]\d+(?:\.\d+)?$/.test(value);
  const safe = !signedNumber && /^[\s]*[=+\-@\t\r]/.test(value) ? "'" + value : value;
  return '"' + safe.replaceAll('"', '""') + '"';
}

function recordKey(value: string) {
  return value.toLowerCase();
}

function relatedTotals(entry: Entry, active: Entry[]): [string, string][] {
  const values = entry.values;
  const related = (type: string, field: string, reference: string) => active.filter((row) =>
    row.type === type && recordKey(row.values[field]) === recordKey(reference),
  );
  const sum = (rows: Entry[], field: string, precision: number) => rows.reduce(
    (total, row) => total + scaled(row.values[field], precision), BigInt(0),
  );
  if (entry.type === "harvest_lot") {
    const sales = related("lot_sale", "lot", values.lot);
    return [["Sold from this lot (kg)", decimal(sum(sales, "kilograms", 3), 3)]];
  }
  if (entry.type === "lot_sale" || entry.type === "milestone_bill" || entry.type === "fee_installment") {
    const [type, link] = entry.type === "lot_sale" ? ["buyer_payment", "sale"]
      : entry.type === "milestone_bill" ? ["milestone_payment", "invoice"]
        : ["fee_payment", "installment"];
    const paid = sum(related(type, link, values.reference), "amount", 2);
    return [["Received (KES)", decimal(paid, 2)], ["Balance due (KES)", decimal(scaled(values.amount, 2) - paid, 2)]];
  }
  if (entry.type === "lot_recall") {
    const handled = sum(related("recall_disposition", "recall", values.reference), "quantity", 3);
    return [["Units still to handle", decimal(scaled(values.affected, 3) - handled, 3)]];
  }
  if (entry.type === "cohort_enrolment") {
    const matches = (row: Entry) => recordKey(row.values.cohort) === recordKey(values.cohort)
      && recordKey(row.values.learner) === recordKey(values.learner);
    const attended = active.filter((row) => row.type === "attendance_present" && matches(row)).length;
    const missed = active.filter((row) => row.type === "attendance_absent" && matches(row)).length;
    return [["Sessions attended", String(attended)], ["Sessions missed", String(missed)]];
  }
  return [];
}

export function sectorRecordsCsv(records: Entry[], types: RecordType[]): string {
  const definitions = new Map(types.map((type) => [type.id, type]));
  const lines = [["Record ID", "Record type", "Created (UTC)", "Voided (UTC)", "Field", "Value"]];
  const active = records.filter((entry) => !entry.voidedAt);
  const activeFundTransactions = active.filter((entry) =>
    entry.type === "donation" || entry.type === "fund_expense",
  );
  for (const entry of records) {
    const definition = definitions.get(entry.type);
    if (!definition) continue;
    for (const { key, label } of definition.fields) {
      const value = entry.values[key];
      if (value === undefined) continue;
      lines.push([entry.id, definition.label, entry.createdAt, entry.voidedAt ?? "", label, value]);
    }
    if (entry.type === "material_use" && entry.values.total_cost) {
      lines.push([entry.id, definition.label, entry.createdAt, entry.voidedAt ?? "", "Extended material cost (KES)", entry.values.total_cost]);
    }
    if (entry.type === "supplier_delivery" && entry.values.lead_days) {
      lines.push([entry.id, definition.label, entry.createdAt, entry.voidedAt ?? "", "Supplier lead time (days)", entry.values.lead_days]);
    }
    if (entry.voidedAt) continue;
    for (const [label, value] of relatedTotals(entry, active)) {
      lines.push([entry.id, definition.label, entry.createdAt, "", label, value]);
    }
    if (!["restricted_fund", "grant_report"].includes(entry.type)) continue;

    const fund = entry.values.fund.toLowerCase();
    const { from, through } = entry.values;
    let receipts = BigInt(0);
    let expenditures = BigInt(0);
    for (const transaction of activeFundTransactions) {
      if (transaction.values.fund.toLowerCase() !== fund) continue;
      const day = transaction.values.received ?? transaction.values.spent;
      if (from && through && (day < from || day > through)) continue;
      const amount = scaled(transaction.values.amount, 2);
      if (transaction.type === "donation") receipts += amount;
      else expenditures += amount;
    }
    const totals = [
      ["Donations received (KES)", receipts],
      ["Fund expenditures (KES)", expenditures],
      [from ? "Net movement for the period (KES)" : "Fund balance (KES)", receipts - expenditures],
    ] as const;
    for (const [label, amount] of totals) {
      lines.push([entry.id, definition.label, entry.createdAt, "", label, decimal(amount, 2)]);
    }
  }
  return "\uFEFF" + lines.map((line) => line.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
