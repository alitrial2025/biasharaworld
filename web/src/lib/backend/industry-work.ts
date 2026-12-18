import { requireCode } from "./industry-people";
import type { IndustryRuleContext } from "./industry-rule-context";

const day = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Nairobi",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const normalized = (v: string | number) => String(v).trim().toLowerCase();
const omitted = [
  "Cancelled",
  "Voided",
  "Rejected",
  "Declined",
  "Withdrawn",
  "Lost",
];

export function validateWork(context: IndustryRuleContext) {
  const { record, records, now, role, get, nextStatus: next } = context;
  const check: IndustryRuleContext["requireRule"] = context.requireRule;
  const { module, values: v } = record;
  if (module === "visit-reviews") {
    requireCode(record.name, "follow-up reference");
    requireCode(v.staff, "staff reference");
    if (next === "Closed") requireCode(context.reference, "administrative outcome");
  }
  const linked = (child: string, field: string, statuses: string[]) =>
    records.some(
      (r) =>
        r.module === child &&
        r.values[field] === record.id &&
        statuses.includes(r.status),
    );
  // Unfinished child records must stay actionable when a parent changes state.
  if (next) {
    if (
      module === "claims" &&
      ["Approved", "Declined", "Withdrawn", "Closed"].includes(next)
    )
      check(
        !linked("claim-evidence", "claim", ["Requested", "Received"]),
        "Check or waive outstanding claim evidence first.",
      );
    if (module === "maintenance" && next === "Resolved")
      check(
        !linked("repair-visits", "repair", ["Scheduled", "Authorised"]),
        "Complete or cancel outstanding repair visits first.",
      );
    if (
      module === "loan-reviews" &&
      ["Approved", "Declined", "Withdrawn"].includes(next)
    )
      check(
        !linked("loan-checks", "loan", ["Requested", "Submitted"]),
        "Resolve outstanding loan file checks first.",
      );
    if (module === "events" && ["Completed", "Cancelled"].includes(next))
      check(
        !linked("crew-shifts", "event", ["Planned", "Checked in"]),
        "Close or cancel the remaining crew shifts first.",
      );
    if (module === "tables" && next === "Inactive")
      check(
        !linked("table-bookings", "table", ["Booked", "Confirmed"]),
        "Resolve this table’s reservations first.",
      );
    if (module === "stays" && next === "Checked out")
      check(
        !linked("guest-extras", "stay", ["Pending", "Posted"]),
        "Settle or void all guest extras before checkout.",
      );
    if (module === "enrolments" && next === "Withdrawn")
      check(
        !linked("assessments", "enrolment", ["Draft", "Moderated"]),
        "Publish or void outstanding assessments first.",
      );
    if (module === "trade-orders" && next === "Cancelled")
      check(
        !records.some(
          (r) =>
            r.module === "load-outs" &&
            r.values.order === record.id &&
            r.status !== "Cancelled",
        ),
        "An order with allocated or shipped packs cannot be cancelled.",
      );
    if (module === "engagements" && next === "Cancelled")
      check(
        !records.some(
          (r) =>
            r.module === "time-entries" &&
            r.values.job === record.id &&
            r.status !== "Voided",
        ),
        "Resolve logged time before cancelling the job.",
      );
    if (module === "grant-reports" && next === "Submitted") {
      check(
        String(v.end) <= day.format(now),
        "The reporting period has not ended.",
      );
      const fund = get(record, "fund")!;
      for (const field of ["received", "spent", "available"])
        v[field] = fund.values[field] ?? 0;
    }
    if (module === "load-outs" && next === "Delivered") {
      const order = get(record, "order")!;
      const other = records.filter(
        (r) =>
          r.module === module &&
          r.id !== record.id &&
          r.values.order === order.id &&
          r.status === "Delivered",
      );
      if (
        other.reduce(
          (sum, r) => sum + Number(r.values.quantity),
          Number(v.quantity),
        ) === order.values.quantity
      ) {
        const at = now.toISOString();
        order.status = "Fulfilled";
        order.updatedAt = at;
        order.history = [
          ...(order.history ?? []),
          { at, role, status: order.status, note: "Final load delivered" },
        ];
      }
    }
    return;
  }
  const others = records.filter(
    (r) => r.module === module && !omitted.includes(r.status),
  );
  function allocate(parent: string, limit: string, key = "quantity") {
    const available = Number(get(record, parent)?.values[limit]);
    const used = others
      .filter((r) => r.values[parent] === v[parent])
      .reduce((sum, r) => sum + Number(r.values[key]), 0);
    check(
      Number.isSafeInteger(available) && used + Number(v[key]) <= available,
      "This allocation exceeds the remaining balance on the linked record.",
    );
  }
  function unique(keys: string[], reason: string) {
    check(
      !others.some((r) =>
        keys.every((k) => normalized(r.values[k]) === normalized(v[k])),
      ),
      reason,
    );
  }
  switch (module) {
    case "customer-holds":
    case "supplier-returns":
    case "guest-extras":
    case "trade-orders":
    case "produce-orders":
    case "load-outs": {
      if (module === "load-outs") allocate("order", "quantity");
      if (module === "produce-orders") allocate("lot", "quantity");
      const price =
        module === "load-outs" ? get(record, "order")!.values.price : v.price;
      const total = Number(v.quantity) * Number(price);
      check(
        Number.isSafeInteger(total) && total > 0,
        "Check the unit price and quantity.",
      );
      v.total = total;
      break;
    }
    case "batch-shipments":
      allocate("batch", "verifiedGood");
      break;
    case "milestones":
      check(Number(v.amount) > 0, "Enter a positive milestone value.");
      allocate("deal", "amount", "amount");
      break;
    case "opportunities":
    case "engagements":
    case "repair-visits":
    case "trip-spend":
      check(Number(v.amount) > 0, "Enter a positive amount.");
      if (module === "trip-spend")
        unique(["receipt"], "This expense receipt is already claimed.");
      break;
    case "time-entries":
    case "site-hours": {
      check(
        String(v.worked) <= day.format(now),
        "Time cannot be logged for a future day.",
      );
      const minutes = others
        .filter(
          (r) =>
            normalized(r.values.staff) === normalized(v.staff) &&
            r.values.worked === v.worked,
        )
        .reduce((sum, r) => sum + Number(r.values.minutes), Number(v.minutes));
      check(
        minutes <= 1440,
        "This worker’s entries exceed 24 hours on that date.",
      );
      v.total = Math.round((Number(v.price) * Number(v.minutes)) / 60);
      check(v.total > 0, "Check the rate and time worked.");
      break;
    }
    case "shelf-runs":
      check(
        !others.some(
          (r) =>
            r.status !== "Checked" &&
            normalized(r.values.item) === normalized(v.item) &&
            normalized(r.values.aisle) === normalized(v.aisle),
        ),
        "This shelf already has an open refill for this item.",
      );
      break;
    case "price-audits":
      v.gap = Math.abs(Number(v.till) - Number(v.shelf));
      if (!v.gap) record.status = "Matched";
      break;
    case "exchanges":
      check(
        !others.some(
          (r) =>
            r.status !== "Resolved" &&
            r.values.parcel === v.parcel &&
            normalized(r.values.item) === normalized(v.item),
        ),
        "This item already has an open return for this parcel.",
      );
      break;
    case "claim-evidence":
      unique(
        ["claim", "document"],
        "This evidence is already tracked for this claim.",
      );
      break;
    case "loan-checks":
      unique(
        ["loan", "document"],
        "This document is already tracked for this loan.",
      );
      break;
    case "table-bookings":
    case "crew-shifts": {
      if (module === "table-bookings")
        check(
          Number(v.party) <= Number(get(record, "table")!.values.capacity),
          "Choose a table with enough seats.",
        );
      const key = module === "crew-shifts" ? "staff" : "table";
      check(
        !others.some(
          (r) =>
            normalized(r.values[key]) === normalized(v[key]) &&
            r.values.start < v.end &&
            v.start < r.values.end,
        ),
        "This time overlaps an existing booking or shift.",
      );
      break;
    }
    case "assessments":
      check(v.score <= v.maximum, "Marks earned cannot exceed the maximum.");
      unique(
        ["enrolment", "exam"],
        "This learner already has a result for the assessment.",
      );
      v.percent =
        Math.round((Number(v.score) * 10000) / Number(v.maximum)) / 100;
      break;
    case "visit-reviews":
      check(
        !others.some(
          (r) => r.values.visit === v.visit && r.status !== "Closed",
        ),
        "There is already an open callback for this visit.",
      );
      break;
    case "grant-reports":
      check(
        v.end <= v.due,
        "The deadline cannot precede the end of the reporting period.",
      );
      unique(
        ["fund", "start", "end"],
        "This fund already has a report for the period.",
      );
      break;
  }
}
