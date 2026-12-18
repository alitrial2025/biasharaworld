import type { IndustryRecord } from "../industries";
import type { IndustryRuleContext } from "./industry-rule-context";
import { ApiError } from "./server";

const kenyaDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Nairobi",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const referenceCode = /^[a-z0-9][a-z0-9._/-]{0,47}$/i;

export function requireCode(value: unknown, label: string) {
  if (typeof value !== "string" || !referenceCode.test(value))
    throw new ApiError(`Use a short ${label} code without names or notes.`);
}

function recordReference(
  context: IndustryRuleContext,
  field: string,
  label: string,
) {
  const { record, records, reference } = context;
  context.requireRule(reference, `Enter the ${label}.`);
  const normalized = reference.toLowerCase();
  context.requireRule(
    !records.some(
      (entry) =>
        entry.module === record.module &&
        entry.id !== record.id &&
        String(entry.values[field] ?? "").toLowerCase() === normalized,
    ),
    `This ${label} is already recorded.`,
  );
  record.values[field] = reference;
}

function validateClass(context: IndustryRuleContext) {
  const { get, record, records, nextStatus } = context;
  if (nextStatus === "Closed") {
    context.requireRule(
      !records.some(
        (entry) =>
          entry.module === "attendance" &&
          entry.values.session === record.id &&
          entry.status === "Unmarked",
      ),
      "Mark all attendance records for this class before closing it.",
    );
    return;
  }
  if (nextStatus) return;

  const course = get(record, "course");
  context.requireRule(course?.status === "Open", "Choose an open course.");
  const start = Date.parse(String(record.values.start));
  const minutes = Number(record.values.minutes);
  context.requireRule(minutes <= 12 * 60, "A class can last up to 12 hours.");
  const end = start + minutes * 60_000;
  context.requireRule(
    kenyaDay.format(start) >= String(course.values.start) &&
      kenyaDay.format(end - 1) <= String(course.values.end),
    "Schedule the class within the course dates.",
  );
  context.requireRule(
    !records.some((entry) => {
      if (
        entry.module !== "classes" ||
        entry.values.course !== course.id ||
        entry.status === "Cancelled"
      )
        return false;
      const otherStart = Date.parse(String(entry.values.start));
      const otherEnd = otherStart + Number(entry.values.minutes) * 60_000;
      return otherStart < end && start < otherEnd;
    }),
    "This course already has a class at that time.",
  );
}

function validateAttendance(context: IndustryRuleContext) {
  const { get, record, records, nextStatus } = context;
  const session = get(record, "session");
  context.requireRule(
    session?.status === "Open",
    "Open the class to mark attendance.",
  );
  if (nextStatus) return;

  const enrolment = get(record, "enrolment");
  context.requireRule(
    enrolment?.status === "Enrolled" &&
      enrolment.values.course === session.values.course,
    "Choose an active enrolment for this class’s course.",
  );
  context.requireRule(
    !records.some(
      (entry) =>
        entry.module === "attendance" &&
        entry.values.session === session.id &&
        entry.values.enrolment === enrolment.id,
    ),
    "This enrolment already has an attendance record for the class.",
  );
}

function validateHealthcare(context: IndustryRuleContext) {
  const { get, record, records, nextStatus, now, reference } = context;
  if (record.module === "appointments") {
    if (nextStatus === "No show") {
      context.requireRule(
        Date.parse(String(record.values.start)) <= now.getTime(),
        "Mark a missed appointment after its scheduled start.",
      );
    }
    if (nextStatus) return;

    requireCode(record.name, "appointment reference");
    requireCode(record.values.client, "client reference");
    requireCode(record.values.service, "service or department");
    const client = String(record.values.client).toLowerCase();
    context.requireRule(
      !records.some(
        (entry) =>
          entry.module === "appointments" &&
          ["Scheduled", "Arrived"].includes(entry.status) &&
          String(entry.values.client).toLowerCase() === client &&
          entry.values.start === record.values.start,
      ),
      "This client already has an open appointment at that time.",
    );
    return;
  }

  if (nextStatus) {
    if (record.module === "clinic-bills" && nextStatus === "Received") {
      requireCode(reference, "payment reference");
      recordReference(context, "payment", "payment reference");
    }
    return;
  }

  const appointment = get(record, "appointment");
  context.requireRule(
    appointment?.status === "Arrived" || appointment?.status === "Completed",
    "Check in the appointment before creating this administration record.",
  );
  requireCode(record.name, "record reference");
  if (record.module === "clinic-bills") {
    context.requireRule(
      Number(record.values.amount) > 0,
      "Enter a positive invoice amount.",
    );
    return;
  }

  requireCode(record.values.destination, "receiving desk");
  const destination = String(record.values.destination).toLowerCase();
  context.requireRule(
    !records.some(
      (entry) =>
        entry.module === "admin-handoffs" &&
        entry.values.appointment === appointment.id &&
        String(entry.values.destination).toLowerCase() === destination &&
        ["Pending", "Acknowledged"].includes(entry.status),
    ),
    "An open handoff already exists for this appointment and desk.",
  );
}

function fundTotals(records: IndustryRecord[], fundId: string) {
  let received = 0;
  let spent = 0;
  for (const entry of records) {
    if (entry.values.fund !== fundId) continue;
    if (entry.module === "donations" && entry.status === "Received")
      received += Number(entry.values.amount);
    if (entry.module === "fund-spend" && entry.status === "Recorded")
      spent += Number(entry.values.amount);
  }
  return { received, spent };
}

function setFundTotals(
  fund: IndustryRecord,
  now: Date,
  received: number,
  spent: number,
) {
  fund.values.received = received;
  fund.values.spent = spent;
  fund.values.available = Math.max(
    0,
    Math.min(received, Number(fund.values.budget)) - spent,
  );
  fund.updatedAt = now.toISOString();
}

function validateFundSpending(context: IndustryRuleContext) {
  const { get, record, records, nextStatus, role } = context;
  const amount = Number(record.values.amount);
  if (nextStatus === "Rejected") return;
  if (nextStatus && role !== "Owner")
    throw new ApiError(
      "Only an owner can record or reverse restricted spending.",
      403,
    );
  if (nextStatus === "Reversed") {
    const fund = get(record, "fund");
    context.requireRule(fund, "The restricted fund is unavailable.");
    const { received, spent } = fundTotals(records, fund.id);
    recordReference(context, "reversal", "reversal reference");
    setFundTotals(fund, context.now, received, spent - amount);
    return;
  }

  const fund = get(record, "fund");
  context.requireRule(
    fund?.status === "Open",
    "Choose an open restricted fund.",
  );
  const programme = get(fund, "programme");
  context.requireRule(
    programme?.status === "Active",
    "Activate the programme before tracking spending.",
  );
  const fundBudget = Number(fund.values.budget);
  context.requireRule(
    amount > 0 && amount <= fundBudget,
    "Enter a positive amount within the fund’s approved limit.",
  );
  if (!nextStatus) return;

  const programmeFunds = new Set(
    records
      .filter(
        (entry) =>
          entry.module === "funds" && entry.values.programme === programme.id,
      )
      .map((entry) => entry.id),
  );
  const { received, spent } = fundTotals(records, fund.id);
  const programmeSpent = records.reduce(
    (total, entry) =>
      entry.module === "fund-spend" &&
      entry.status === "Recorded" &&
      programmeFunds.has(String(entry.values.fund))
        ? total + Number(entry.values.amount)
        : total,
    0,
  );

  context.requireRule(
    spent + amount <= Math.min(received, fundBudget),
    "Record this spending only within the fund’s received balance and approved limit.",
  );
  context.requireRule(
    programmeSpent + amount <= Number(programme.values.budget),
    "This spending would exceed the programme budget.",
  );
  recordReference(context, "expense", "expense reference");
  setFundTotals(fund, context.now, received, spent + amount);
}

function validateNonprofit(context: IndustryRuleContext) {
  const { get, record, records, nextStatus } = context;
  if (record.module === "funds") {
    if (nextStatus === "Closed") {
      context.requireRule(
        !records.some(
          (entry) =>
            entry.values.fund === record.id &&
            ((entry.module === "fund-spend" && entry.status === "Proposed") ||
              (entry.module === "donations" && entry.status === "Pledged")),
        ),
        "Resolve this fund’s proposed spending and pledged donations before closing it.",
      );
    }
    if (nextStatus) return;

    const programme = get(record, "programme");
    context.requireRule(
      programme?.status === "Active" || programme?.status === "Planned",
      "Choose a planned or active programme.",
    );
    const budget = Number(record.values.budget);
    context.requireRule(
      budget > 0 && budget <= Number(programme.values.budget),
      "Enter a positive fund limit within the programme budget.",
    );
    setFundTotals(record, context.now, 0, 0);
    return;
  }

  if (!nextStatus || nextStatus === "Received") {
    if (!nextStatus)
      context.requireRule(
        Number(record.values.amount) > 0,
        "Enter a positive donation amount.",
      );
    if (record.values.fund) {
      const fund = get(record, "fund");
      context.requireRule(
        fund?.status === "Open" &&
          fund.values.programme === record.values.programme,
        "Choose an open restricted fund for this programme.",
      );
      if (nextStatus === "Received") {
        const { received, spent } = fundTotals(records, fund.id);
        setFundTotals(
          fund,
          context.now,
          received + Number(record.values.amount),
          spent,
        );
      }
    }
    if (nextStatus === "Received")
      recordReference(context, "receipt", "receipt reference");
  }
}

export function validatePeopleOperations(context: IndustryRuleContext) {
  switch (context.record.module) {
    case "classes":
      validateClass(context);
      break;
    case "attendance":
      validateAttendance(context);
      break;
    case "school-fees":
      if (!context.nextStatus)
        context.requireRule(
          Number(context.record.values.amount) > 0,
          "Enter a positive fee amount.",
        );
      if (context.nextStatus === "Received")
        recordReference(context, "payment", "payment reference");
      break;
    case "appointments":
    case "admin-handoffs":
    case "clinic-bills":
      validateHealthcare(context);
      break;
    case "fund-spend":
      validateFundSpending(context);
      break;
    case "funds":
    case "donations":
      validateNonprofit(context);
      break;
  }
}
