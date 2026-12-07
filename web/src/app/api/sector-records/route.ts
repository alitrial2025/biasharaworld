import { z } from "zod";
import { admin, ApiError, fail, identity, json, businessMembership } from "@/lib/backend/server";
import { normalizeSectorRecord, sectorRecordTypes, summarizeSectorRecords } from "@/lib/sector-records";
import { sectorRecordsCsv } from "@/lib/sector-records-csv";
import { requireSubscriptionFeature } from "@/lib/backend/subscriptions";

const id = z.uuid();
const recordCommands = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("record"),
    workId: id,
    id,
    type: z.string().min(1).max(64),
    values: z.record(z.string(), z.string()),
  }).strict(),
  z.object({ action: z.literal("void"), workId: id, id }).strict(),
]);
const pageSize = 50;
const lastPage = 9999;
const exportLimit = 1000;
const fields = "id,record_type,record_values,created_at,voided_at";
const derivedFields: Record<string, string> = { material_use: "total_cost", supplier_delivery: "lead_days" };

type Sector = keyof typeof sectorRecordTypes;
type RecordRow = {
  id: string;
  record_type: string;
  record_values: Record<string, string>;
  created_at: string;
  voided_at: string | null;
};

function recordEntry(row: RecordRow) {
  return {
    id: row.id,
    type: row.record_type,
    values: row.record_values,
    createdAt: row.created_at,
    voidedAt: row.voided_at,
  };
}

async function access(request: Request) {
  const user = await identity(request);
  const db = admin();
  const membership = await businessMembership(user, db);
  if (!membership || !["Owner", "Manager"].includes(membership.role)) {
    throw new ApiError("Only owners and managers can access work records.", 403);
  }
  return { db, actor: user.id, business: membership.business_id, isOwner: membership.role === "Owner" };
}

async function workSector(scope: Awaited<ReturnType<typeof access>>, workId: string) {
  const { data, error } = await scope.db.from("sector_work_items")
    .select("sector")
    .eq("business_id", scope.business)
    .eq("id", workId)
    .maybeSingle();
  if (error) throw new ApiError("Could not find the work item.", 503);
  if (!data || !Object.hasOwn(sectorRecordTypes, data.sector)) throw new ApiError("That work item was not found.", 404);
  return data.sector as Sector;
}

export async function GET(request: Request) {
  try {
    const scope = await access(request);
    const query = new URL(request.url).searchParams;
    const workId = id.parse(query.get("workId"));
    const page = z.coerce.number().int().min(0).max(lastPage).parse(query.get("page") ?? 0);
    const format = z.enum(["csv"]).optional().parse(query.get("format") ?? undefined);
    const sector = await workSector(scope, workId);
    const types = sectorRecordTypes[sector].filter(type => scope.isOwner || !type.ownerOnly);
    if (!types.length) return json({ types, records: [], nextPage: null, summary: [] });

    let records = scope.db.from("sector_work_records").select(fields, format === "csv" ? { count: "exact" } : undefined)
      .eq("business_id", scope.business)
      .eq("work_id", workId)
      .in("record_type", types.map(type => type.id));
    if (!scope.isOwner) records = records.eq("owner_only", false);
    const ordered = records.order("created_at", { ascending: false }).order("id", { ascending: false });
    if (format === "csv") {
      await requireSubscriptionFeature(scope.business, "csvExports");
      const result = await ordered.limit(exportLimit);
      if (result.error || result.count === null) throw new ApiError("Could not export work records.", 503);
      if (result.count > result.data.length) {
        throw new ApiError(`CSV export is limited to ${exportLimit} records per work item.`, 413);
      }
      return new Response(sectorRecordsCsv(result.data.map(recordEntry), types), {
        headers: {
          "Cache-Control": "no-store",
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": 'attachment; filename="sector-records.csv"',
        },
      });
    }

    const numericFields = Object.fromEntries(types.map(type => {
      const keys = type.fields.filter(field => field.kind === "money" || field.kind === "quantity").map(field => field.key);
      if (derivedFields[type.id]) keys.push(derivedFields[type.id]);
      return [type.id, keys];
    }));
    const offset = page * pageSize;
    const [result, totals] = await Promise.all([
      ordered.range(offset, offset + pageSize),
      scope.db.rpc("summarize_sector_work_records", {
        target_business: scope.business, target_work: workId, actor: scope.actor, numeric_fields: numericFields,
      }),
    ]);
    if (result.error || totals.error) throw new ApiError("Could not load work records.", 503);
    return json({
      types,
      records: result.data.slice(0, pageSize).map(recordEntry),
      nextPage: result.data.length > pageSize && page < lastPage ? page + 1 : null,
      summary: summarizeSectorRecords(sector, totals.data),
    });
  } catch (error) { return fail(error); }
}

export async function POST(request: Request) {
  try {
    const scope = await access(request);
    const raw = await request.text();
    if (raw.length > 4000) throw new ApiError("The work record is too large.", 413);
    const input = recordCommands.parse(JSON.parse(raw));
    const sector = await workSector(scope, input.workId);
    let entryType: string | null = null;
    let values: Record<string, string> | null = null;
    let restricted = false;
    if (input.action === "record") {
      const type = sectorRecordTypes[sector].find(type => type.id === input.type);
      if (!type) throw new ApiError("This record type does not apply to the work item.");
      if (type.ownerOnly && !scope.isOwner) throw new ApiError("Only owners can use this record type.", 403);
      entryType = type.id;
      values = normalizeSectorRecord(type, input.values);
      restricted = Boolean(type.ownerOnly);
    }
    const { data, error } = await scope.db.rpc("save_sector_work_record", {
      target_business: scope.business,
      target_work: input.workId,
      actor: scope.actor,
      record_id: input.id,
      entry_type: entryType,
      entry_values: values,
      restricted_record: restricted,
    });
    if (error?.code === "42501") throw new ApiError("You cannot change this work record.", 403);
    if (error?.code === "23505") throw new ApiError("This request ID was used for another work record.", 409);
    if (error?.code === "P0001") throw new ApiError(error.message, 409);
    if (error) throw new ApiError("Could not save the work record.", 503);
    if (!data?.id) throw new ApiError("That work record was not found.", 404);
    return json({ record: recordEntry(data) });
  } catch (error) { return fail(error); }
}
