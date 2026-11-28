import type { IndustryRecord } from "../industries";
import type { IndustryRuleContext } from "./industry-rule-context";

const kenyaCalendar = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Nairobi",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const bankCases = new Set([
  "account-requests",
  "deposit-requests",
  "loan-reviews",
]);

export function defaultBankReviewDue(submitted: Date) {
  const day = new Date(`${kenyaCalendar.format(submitted)}T00:00:00Z`);
  let workingDays = 0;
  while (workingDays < 2) {
    day.setUTCDate(day.getUTCDate() + 1);
    const weekday = day.getUTCDay();
    if (weekday !== 0 && weekday !== 6) workingDays++;
  }
  return day.toISOString().slice(0, 10);
}

function reviewBankCase({
  record,
  now,
  actor,
  role,
  nextStatus,
  reviewerId,
  requireRule: rule,
}: IndustryRuleContext) {
  const requireRule: IndustryRuleContext["requireRule"] = rule;
  if (!nextStatus) {
    record.values.reviewDue ??= defaultBankReviewDue(now);
    return;
  }
  if (nextStatus === "In review") {
    requireRule(
      reviewerId && reviewerId !== record.createdBy,
      "An independent business owner must be available to take this review.",
    );
    record.reviewerId = reviewerId;
    record.values.reviewDue ??= defaultBankReviewDue(
      new Date(record.createdAt),
    );
  }
  if (nextStatus === "Approved" || nextStatus === "Declined") {
    requireRule(
      role === "Owner" &&
        actor !== record.createdBy &&
        (!record.reviewerId || record.reviewerId === actor),
      "The assigned owner must record this decision.",
    );
  }
}

function paidTicket(ticket: IndustryRecord) {
  return Number(ticket.values.amount) > 0 && !!ticket.values.payment;
}

function cancelAdmission({
  record,
  records,
  now,
  role,
  reference,
  requireRule: rule,
}: IndustryRuleContext) {
  const requireRule: IndustryRuleContext["requireRule"] = rule;
  requireRule(reference, "Enter the cancellation reason.");
  const changedAt = now.toISOString();
  const refundDue = kenyaCalendar.format(now);

  const cancel = (linked: IndustryRecord) => {
    linked.status = "Cancelled";
    linked.updatedAt = changedAt;
    linked.history = [
      ...(linked.history ?? []),
      { status: "Cancelled", at: changedAt, role, note: reference },
    ];
  };

  if (record.module === "tickets") {
    if (paidTicket(record)) record.values.refundDue = refundDue;
    return;
  }

  const cancelledShows = new Set<string>();
  if (record.module === "showtimes") cancelledShows.add(record.id);
  if (record.module === "events") {
    for (const show of records) {
      if (
        show.module === "showtimes" &&
        show.values.event === record.id &&
        ["Scheduled", "Admission open"].includes(show.status)
      ) {
        cancelledShows.add(show.id);
        cancel(show);
      }
    }
  }
  const cancelledSeats = new Set(
    records
      .filter(
        (seat) =>
          seat.module === "seats" &&
          cancelledShows.has(String(seat.values.show)),
      )
      .map((seat) => seat.id),
  );
  for (const ticket of records) {
    if (
      ticket.module === "tickets" &&
      cancelledSeats.has(String(ticket.values.seat)) &&
      ["Reserved", "Issued"].includes(ticket.status)
    ) {
      if (paidTicket(ticket)) ticket.values.refundDue = refundDue;
      cancel(ticket);
    }
  }
}

export function validateVenueFinance(context: IndustryRuleContext) {
  const { record, records, now, role, nextStatus, reference } = context;
  const requireRule: IndustryRuleContext["requireRule"] = context.requireRule;
  if (bankCases.has(record.module)) return reviewBankCase(context);

  if (record.module === "events" && nextStatus === "Completed") {
    requireRule(
      !records.some(
        (show) =>
          show.module === "showtimes" &&
          show.values.event === record.id &&
          ["Scheduled", "Admission open"].includes(show.status),
      ),
      "Finish or cancel this event’s active showtimes first.",
    );
  }
  if (
    record.module === "showtimes" &&
    record.status === "Scheduled" &&
    nextStatus === "Finished"
  ) {
    requireRule(
      Date.parse(String(record.values.end)) <= now.getTime(),
      "A showtime can be marked finished after its end time.",
    );
  }
  if (record.module === "seats" && nextStatus === "Blocked") {
    const nowAt = now.toISOString();
    requireRule(
      !records.some(
        (ticket) =>
          ticket.module === "tickets" &&
          ticket.values.seat === record.id &&
          (["Issued", "Checked in"].includes(ticket.status) ||
            (ticket.status === "Reserved" && (ticket.expiresAt ?? "") > nowAt)),
      ),
      "An active reservation or ticket still uses this seat.",
    );
  }
  if (
    nextStatus === "Cancelled" &&
    ["events", "showtimes", "tickets"].includes(record.module)
  ) {
    cancelAdmission(context);
  }
  if (record.module === "tickets" && nextStatus === "Refund recorded") {
    requireRule(role === "Owner", "An owner must record the external refund.");
    requireRule(
      record.status === "Cancelled" && paidTicket(record),
      "Only a cancelled paid ticket can have a refund recorded.",
    );
    requireRule(reference, "Enter the external refund reference.");
    record.values.refundReference = reference;
  }
}
