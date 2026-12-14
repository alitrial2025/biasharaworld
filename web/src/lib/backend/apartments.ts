import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { IndustryRecord as RecordRow } from "../industries";
import { csvCells } from "../business-import";
import { csvCell } from "../sector-records-csv";
import { kesMinor } from "../settlements";
import { ApiError } from "./server";

export const headers =
  "building,address,unit,landlord,agent,tenant,tenant_ref,lease_ref,start,end,rent_kes";
const short = z.string().trim().min(1).max(100);
const money = z.number().int().positive().max(1e12);
export const apartmentCommand = z
  .object({
    action: z.literal("apartments"),
    sector: z.literal("real-estate"),
    requestId: z.uuid(),
    revision: z.number().int().nonnegative(),
    preview: z.boolean(),
    task: z.discriminatedUnion("kind", [
      z
        .object({ kind: z.literal("import"), csv: z.string().max(90000) })
        .strict(),
      z
        .object({
          kind: z.literal("bill"),
          due: z.iso.date(),
          building: z.string().max(240),
        })
        .strict(),
      z
        .object({ kind: z.literal("assign"), property: z.uuid(), agent: short })
        .strict(),
      z
        .object({
          kind: z.literal("payment"),
          rent: z.uuid(),
          amount: money,
          reference: short,
        })
        .strict(),
    ]),
  })
  .strict();
type Task = z.infer<typeof apartmentCommand>["task"];
const norm = (value: unknown) =>
  String(value ?? "")
    .trim()
    .toLowerCase();
const buildingOf = (r: RecordRow) =>
  String(r.values.building || r.values.address);
const kenyaDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Nairobi",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const occupied = (l: RecordRow, day: string) =>
  l.status === "Active" && l.values.start <= day && day < l.values.end;
const paid = (r: RecordRow) =>
  Number(r.status === "Received" ? r.values.amount : (r.values.paid ?? 0));
function ensure(valid: unknown, message: string): asserts valid {
  if (!valid) throw new ApiError(message, 409);
}

export function rentRoll(
  records: RecordRow[],
  revision: number,
  now = new Date(),
) {
  const today = kenyaDay.format(now);
  const soon = new Date(Date.parse(today) + 30 * 86400000)
    .toISOString()
    .slice(0, 10);
  const index = new Map(records.map((r) => [r.id, r]));
  const bills = new Map<
    string,
    Array<{
      id: string;
      name: string;
      due: string;
      tenant: string;
      amount: number;
      paid: number;
      balance: number;
      reference: string;
      instalments: NonNullable<RecordRow["instalments"]>;
    }>
  >();
  const leases = new Map<string, RecordRow>();
  const repairs = new Map<string, number>();
  for (const r of records) {
    const key = String(r.values.property);
    if (r.module === "leases" && occupied(r, today)) leases.set(key, r);
    if (r.module === "maintenance" && r.status !== "Resolved")
      repairs.set(key, (repairs.get(key) ?? 0) + 1);
    if (r.module !== "rent" || r.status === "Voided") continue;
    const lease = index.get(String(r.values.lease));
    if (!lease) continue;
    const property = String(lease.values.property);
    const items = bills.get(property) ?? [];
    items.push({
      id: r.id,
      name: r.name,
      due: String(r.values.due),
      tenant: index.get(String(lease.values.tenant))?.name ?? "",
      amount: Number(r.values.amount),
      paid: paid(r),
      balance: Number(r.values.amount) - paid(r),
      reference: String(r.values.payment ?? ""),
      instalments: r.instalments ?? [],
    });
    bills.set(property, items);
  }
  const rows = records
    .filter((r) => r.module === "properties")
    .map((r) => {
      const lease = leases.get(r.id);
      const items = (bills.get(r.id) ?? []).sort((a, b) =>
        a.due.localeCompare(b.due),
      );
      const tenant = lease && index.get(String(lease.values.tenant));
      return {
        id: r.id,
        building: buildingOf(r),
        unit: String(r.values.unit),
        address: String(r.values.address),
        name: r.name,
        agent: String(r.values.agent ?? ""),
        landlord: String(r.values.landlord ?? ""),
        occupancy: lease
          ? "Occupied"
          : r.status === "Available"
            ? "Vacant"
            : "Inactive",
        tenant: tenant?.name ?? "",
        lease: lease?.name ?? "",
        end: String(lease?.values.end ?? ""),
        expiring: !!lease && lease.values.end <= soon,
        monthly: Number(lease?.values.amount ?? 0),
        repairs: repairs.get(r.id) ?? 0,
        bills: items,
        balance: items.reduce((a, b) => a + b.balance, 0),
        arrears: items.reduce((a, b) => a + (b.due < today ? b.balance : 0), 0),
      };
    })
    .sort(
      (a, b) =>
        a.building.localeCompare(b.building) ||
        a.unit.localeCompare(b.unit, "en", { numeric: true }),
    );
  return { today, rows, revision, headers };
}
export type RentRoll = ReturnType<typeof rentRoll>;
export function rollCsv(roll: RentRoll) {
  const kes = (n: number) => (n / 100).toFixed(2);
  return [
    "building,unit,address,landlord,agent,status,tenant,lease,lease_end,monthly_kes,outstanding_kes,overdue_kes,open_repairs,as_at",
    ...roll.rows.map((r) =>
      [
        r.building,
        r.unit,
        r.address,
        r.landlord,
        r.agent,
        r.occupancy,
        r.tenant,
        r.lease,
        r.end,
        kes(r.monthly),
        kes(r.balance),
        kes(r.arrears),
        String(r.repairs),
        roll.today,
      ]
        .map(csvCell)
        .join(","),
    ),
  ].join("\r\n");
}
export function checkRentReference(
  records: RecordRow[],
  reference: string,
  id: string,
) {
  ensure(
    !records.some(
      (r) =>
        r.module === "rent" &&
        ((r.id !== id &&
          r.status === "Received" &&
          norm(r.values.payment) === norm(reference)) ||
          r.instalments?.some((p) => norm(p.reference) === norm(reference))),
    ),
    "This payment reference has already been recorded.",
  );
}
export function updatePortfolio(
  previous: RecordRow[],
  task: Task,
  actor: string,
  role: string,
  now: Date,
) {
  const records = structuredClone(previous);
  const at = now.toISOString();
  const changes: RecordRow[] = [];
  const lines: string[] = [];
  let total = 0;
  function add(
    module: string,
    name: string,
    values: RecordRow["values"],
    status: string,
  ) {
    ensure(
      name.length <= 240 &&
        (module === "tenants" ||
          !records.some(
            (r) => r.module === module && norm(r.name) === norm(name),
          )),
      "This record name or reference is already in use.",
    );
    const row = {
      id: randomUUID(),
      module,
      name,
      values,
      status,
      createdBy: actor,
      createdAt: at,
      updatedAt: at,
      history: [{ at, role, status }],
    };
    records.unshift(row);
    changes.push(row);
    return row;
  }
  function update(row: RecordRow, note: string) {
    row.updatedAt = at;
    row.history = [
      ...(row.history ?? []),
      { at, role, status: row.status, note },
    ];
    changes.push(row);
  }
  if (task.kind === "import") {
    const [head, ...all] = task.csv
      .replace(/^\uFEFF/, "")

      .split(/\r?\n/);
    const cells = head.includes("\t")
      ? (line: string) => line.split("\t").map((c) => c.trim())
      : csvCells;
    ensure(
      cells(head).join(",").toLowerCase() === headers,
      "Use the apartment template headings in order.",
    );
    ensure(
      all.filter((s) => s.trim()).length <= 100,
      "Import up to 100 units at a time.",
    );
    const seen = new Set<string>();
    for (const [n, line] of all.entries()) {
      if (!line.trim()) continue;
      try {
        const parts = cells(line);
        ensure(
          parts.length === 11 &&
            parts.every((v) => v.length <= 100 && !/[\u0000-\u001f]/.test(v)),
          "Use all 11 columns with up to 100 characters per cell.",
        );
        const [
          building,
          address,
          unit,
          landlord,
          agent,
          tenant,
          ref,
          lease,
          start,
          end,
          rent,
        ] = parts;
        ensure(
          building && address && unit,
          "Enter the building, address and unit.",
        );
        const key = JSON.stringify([norm(address), norm(unit)]);
        ensure(!seen.has(key), "Repeated unit at the same address.");
        seen.add(key);
        let property = records.find(
          (r) =>
            r.module === "properties" &&
            norm(r.values.address) === norm(address) &&
            norm(r.values.unit) === norm(unit),
        );
        const label = building + " · " + unit;
        if (!property)
          property = add(
            "properties",
            label,
            { building, address, unit, landlord, agent },
            "Available",
          );
        else {
          ensure(
            property.status === "Available" && parts.slice(5).some(Boolean),
            "Unit already exists or is inactive.",
          );
          for (const [key, value] of Object.entries({
            building,
            agent,
            landlord,
          })) {
            const current = property.values[key];
            ensure(
              !current || !value || norm(current) === norm(value),
              "Unit details conflict with the saved property.",
            );
            if (!current && value) property.values[key] = value;
          }
        }
        if (!parts.slice(5).some(Boolean)) {
          lines.push(label + " · Vacant");
          continue;
        }
        ensure(
          tenant && ref && lease && start && end && rent,
          "Complete the tenant, lease and rent columns or leave all six blank.",
        );
        ensure(
          z.iso.date().safeParse(start).success &&
            z.iso.date().safeParse(end).success &&
            end > start,
          "Use YYYY-MM-DD and an end date after the start.",
        );
        const amount = kesMinor(rent);
        ensure(
          money.safeParse(amount).success,
          "Enter a positive monthly rent within the allowed range.",
        );
        ensure(
          !records.some(
            (r) =>
              r.module === "leases" &&
              r.status === "Active" &&
              r.values.property === property.id &&
              start < r.values.end &&
              end > r.values.start,
          ),
          "Overlapping lease for this unit.",
        );
        let person = records.find(
          (r) =>
            r.module === "tenants" && norm(r.values.reference) === norm(ref),
        );
        if (person)
          ensure(
            person.status === "Current" && norm(person.name) === norm(tenant),
            "Tenant reference belongs to another name or an archived tenant.",
          );
        else person = add("tenants", tenant, { reference: ref }, "Current");
        add(
          "leases",
          lease,
          { property: property.id, tenant: person.id, start, end, amount },
          "Active",
        );
        total += amount;
        lines.push(
          label +
            " · " +
            tenant +
            " · " +
            lease +
            " · KES " +
            (amount / 100).toFixed(2),
        );
      } catch (error) {
        throw new ApiError(
          "Row " +
            (n + 2) +
            ". " +
            (error instanceof Error ? error.message : "Check row values."),
        );
      }
    }
  } else if (task.kind === "bill") {
    for (const lease of previous.filter(
      (r) => r.module === "leases" && occupied(r, task.due),
    )) {
      const unit = previous.find(
        (r) =>
          r.module === "properties" &&
          r.id === lease.values.property &&
          r.status === "Available",
      );
      if (!unit || (task.building && buildingOf(unit) !== task.building))
        continue;
      if (
        previous.some(
          (r) =>
            r.module === "rent" &&
            r.values.lease === lease.id &&
            r.status !== "Voided" &&
            String(r.values.due).slice(0, 7) === task.due.slice(0, 7),
        )
      )
        continue;
      const amount = money.parse(lease.values.amount);
      const month = task.due.slice(0, 7);
      const number =
        previous.filter(
          (r) =>
            r.module === "rent" &&
            r.values.lease === lease.id &&
            String(r.values.due).startsWith(month),
        ).length + 1;
      add(
        "rent",
        month +
          " · " +
          lease.name.slice(0, 190) +
          " · " +
          lease.id.slice(0, 8) +
          (number > 1 ? "-" + number : ""),
        { lease: lease.id, due: task.due, amount },
        "Due",
      );
      total += amount;
      lines.push(
        unit.name + " · " + lease.name + " · KES " + (amount / 100).toFixed(2),
      );
    }
  } else if (task.kind === "assign") {
    const property = records.find(
      (r) => r.module === "properties" && r.id === task.property,
    );
    ensure(property, "Choose a unit in this portfolio.");
    property.values.agent = task.agent;
    update(property, "Assigned to " + task.agent);
    lines.push(property.name + " · " + task.agent);
  } else {
    const rent = records.find(
      (r) => r.id === task.rent && r.module === "rent" && r.status === "Due",
    );
    ensure(rent, "Select unpaid rent for this business.");
    checkRentReference(records, task.reference, rent.id);
    const received = paid(rent) + task.amount;
    ensure(
      received <= Number(rent.values.amount),
      "Payment exceeds the remaining rent.",
    );
    rent.instalments = [
      ...(rent.instalments ?? []),
      { amount: task.amount, reference: task.reference, at },
    ];
    rent.values.paid = received;
    rent.values.outstanding = Number(rent.values.amount) - received;
    if (!rent.values.outstanding) {
      rent.status = "Received";
      rent.values.payment = task.reference;
    }
    update(
      rent,
      "KES " + (task.amount / 100).toFixed(2) + " · " + task.reference,
    );
    lines.push(rent.name + " · " + task.reference);
    total = task.amount;
  }
  ensure(
    changes.length,
    task.kind === "bill"
      ? "No unbilled leases cover this date. Check the building and rent month."
      : "Add at least one unit.",
  );
  return {
    records,
    record: changes[0],
    created: changes.length,
    preview: { lines, total },
  };
}
