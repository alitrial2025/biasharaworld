import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { applyIndustryCommand } from "../src/lib/backend/industry-records";
import {
  industries,
  openStatuses,
  type IndustryRecord,
} from "../src/lib/industries";

const now = new Date("2027-02-10T10:00:00Z");

function exercise(id: string) {
  const industry = industries.find((i) => i.modules.some((m) => m.id === id))!;
  const definition = industry.modules.find((m) => m.id === id)!;
  const actor = randomUUID();
  const records: IndustryRecord[] = [];
  const values: IndustryRecord["values"] = {};
  for (const f of definition.fields) {
    if (f.readOnly) continue;
    if (f.type === "reference") {
      const parent = {
        id: randomUUID(),
        module: f.module!,
        status: f.statuses![0],
        name: "Parent",
        createdBy: actor,
        createdAt: now.toISOString(),
        updatedAt: now.toISOString(),
        values: {
          amount: 5000,
          price: 2500,
          capacity: 3,
          quantity: 2,
          verifiedGood: 2,
          received: 4500,
          spent: 500,
          available: 4000,
        },
      };
      records.push(parent);
      values[f.key] = parent.id;
    } else if (f.type === "date")
      values[f.key] = f.key === "start" ? "2027-02-01" : "2027-02-09";
    else if (f.type === "datetime")
      values[f.key] =
        f.key === "start" ? "2027-02-09T08:00:00Z" : "2027-02-09T10:00:00Z";
    else if (f.type === "count") values[f.key] = 2;
    else if (f.type === "money") values[f.key] = f.key === "till" ? 1300 : 1200;
    else values[f.key] = f.key + "-01";
  }
  const create = (fields = values, previous = records) =>
    applyIndustryCommand(
      industry,
      previous,
      {
        action: "create",
        sector: industry.id,
        module: id,
        name: randomUUID(),
        values: fields,
        requestId: randomUUID(),
      },
      actor,
      industry.id === "finance" ? "Manager" : "Owner",
      now,
    );
  function change(
    previous: IndustryRecord[],
    status: string,
    reference?: string,
    role = "Owner",
    record = previous[0],
  ) {
    return applyIndustryCommand(
      industry,
      previous,
      {
        action: "transition",
        sector: industry.id,
        id: record.id,
        from: record.status,
        status,
        requestId: randomUUID(),
        reference,
      },
      actor,
      role,
      now,
    );
  }
  return { create, change, values, definition };
}

for (const industry of industries) {
  test(industry.id + " has actionable, validated queues", () => {
    const work = industry.modules.filter((m) => m.work);
    expect(work.length).toBeGreaterThan(0);
    for (const definition of work) {
      const { create, change, values } = exercise(definition.id);
      const ref = definition.fields.find((f) => f.module);
      if (ref) {
        const parent = industry.modules.find((m) => m.id === ref.module)!;
        for (const status of ref.statuses!)
          expect(Object.keys(parent.flow)).toContain(status);
        expect(() => create({ ...values, [ref.key]: randomUUID() })).toThrow(
          /Choose an existing/,
        );
      }
      let { record, records } = create();
      expect(openStatuses(definition)).toContain(record.status);
      expect(() => create({ ...values, forged: 1 })).toThrow(/unsupported/);
      for (let i = 0; i < 8; i++) {
        const status = definition.flow[record.status][0];
        if (
          !status ||
          (definition.id === "trade-orders" && status === "Cancelled")
        )
          break;
        if (definition.references?.[status])
          expect(() => change(records, status)).toThrow();
        if (definition.ownerOnly?.includes(status))
          expect(() => change(records, status, "REF-1", "Manager")).toThrow(
            /owner/,
          );
        const result = change(records, status, "REF-1");
        record = result.record;
        records = result.records;
        expect(record.history?.at(-1)?.status).toEqual(status);
      }
      if (definition.id !== "trade-orders")
        expect(openStatuses(definition)).not.toContain(record.status);
      if (definition.id === "load-outs")
        expect(records[1].status).toBe("Fulfilled");
      if (definition.id === "grant-reports")
        expect(record.values.available).toBe(4000);
    }
  });
}

test("conflicts, capacity, duplicate expenses and cross-record limits", () => {
  for (const id of [
    "table-bookings",
    "crew-shifts",
    "shelf-runs",
    "loan-checks",
    "claim-evidence",
    "exchanges",
    "visit-reviews",
    "grant-reports",
    "trip-spend",
    "assessments",
    "batch-shipments",
    "produce-orders",
    "load-outs",
  ]) {
    const { create, values } = exercise(id);
    expect(() => create(values, create().records), id).toThrow();
  }
  for (const id of ["site-hours", "time-entries"]) {
    const { create, values } = exercise(id);
    expect(create({ ...values, minutes: 75 }).record.values.total).toBe(1500);
    expect(() =>
      create({ ...values, minutes: 1440 }, create().records),
    ).toThrow(/24 hours/);
  }
  const result = exercise("assessments");
  expect(
    result.create({ ...result.values, score: 0 }).record.values.percent,
  ).toBe(0);
  expect(() => result.create({ ...result.values, score: 3 })).toThrow(
    /maximum/,
  );
  const audit = exercise("price-audits");
  expect(audit.create({ ...audit.values, till: 1200 }).record.status).toBe(
    "Matched",
  );
  expect(audit.create().record.values.gap).toBe(100);
  const visits = exercise("visit-reviews");
  expect(() =>
    visits.create({ ...visits.values, staff: "First Last" }),
  ).toThrow(/code/);
});

test("a linked parent cannot close over unfinished work", () => {
  for (const [id, next] of [
    ["guest-extras", "Checked out"],
    ["loan-checks", "Withdrawn"],
    ["repair-visits", "Resolved"],
    ["crew-shifts", "Completed"],
    ["assessments", "Withdrawn"],
    ["claim-evidence", "Withdrawn"],
    ["table-bookings", "Inactive"],
    ["load-outs", "Cancelled"],
    ["time-entries", "Cancelled"],
  ]) {
    const { create, change } = exercise(id);
    const { records } = create();
    expect(() => change(records, next, "REF", "Owner", records[1]), id).toThrow(
      /first|already|cancel|remaining|before|cannot/i,
    );
  }
});
