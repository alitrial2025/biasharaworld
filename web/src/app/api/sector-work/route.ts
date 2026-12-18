import { z } from "zod";
import { admin, ApiError, fail, identity, json, businessMembership } from "@/lib/backend/server";

const sector = z.enum(["transport", "construction", "agriculture", "education", "healthcare", "nonprofit"]);
const status = z.enum(["planned", "in_progress", "completed"]);
const pageSize = 50;
const lastPage = 9999;
const commands = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("create"),
    id: z.uuid(),
    sector,
    title: z.string().trim().min(1).max(160),
    dueDate: z.iso.date().refine((value) => value >= "0001-01-01").nullable(),
  }).strict(),
  z.object({ action: z.literal("set-status"), id: z.uuid(), status }).strict(),
]);

type WorkRow = {
  id: string;
  sector: z.infer<typeof sector>;
  title: string;
  due_date: string | null;
  status: z.infer<typeof status>;
  created_at: string;
  updated_at: string;
};

function workItem(row: WorkRow) {
  return {
    id: row.id,
    sector: row.sector,
    title: row.title,
    dueDate: row.due_date,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function access(request: Request) {
  const user = await identity(request);
  const db = admin();
  const membership = await businessMembership(user, db);
  if (!membership || !["Owner", "Manager"].includes(membership.role)) {
    throw new ApiError("Only owners and managers can access sector work.", 403);
  }
  return { db, actor: user.id, business: membership.business_id };
}

export async function GET(request: Request) {
  try {
    const { db, business } = await access(request);
    const query = new URL(request.url).searchParams;
    const page = z.coerce.number().int().min(0).max(lastPage).parse(query.get("page") ?? 0);
    const filter = sector.optional().parse(query.get("sector") ?? undefined);
    let rows = db.from("sector_work_items")
      .select("id,sector,title,due_date,status,created_at,updated_at")
      .eq("business_id", business);
    if (filter) rows = rows.eq("sector", filter);
    const offset = page * pageSize;
    const { data, error } = await rows.order("created_at", { ascending: false })
      .order("id", { ascending: false }).range(offset, offset + pageSize);
    if (error) throw new ApiError("Could not load sector work.", 503);
    return json({
      items: data.slice(0, pageSize).map(workItem),
      nextPage: data.length > pageSize && page < lastPage ? page + 1 : null,
    });
  } catch (error) { return fail(error); }
}

export async function POST(request: Request) {
  try {
    const { db, actor, business } = await access(request);
    const raw = await request.text();
    if (raw.length > 4000) throw new ApiError("The work item is too large.", 413);
    const input = commands.parse(JSON.parse(raw));
    const create = input.action === "create";
    const { data, error } = await db.rpc("save_sector_work_item", {
      target_business: business,
      actor,
      item_id: input.id,
      item_sector: create ? input.sector : null,
      item_title: create ? input.title : null,
      item_due_date: create ? input.dueDate : null,
      item_status: create ? null : input.status,
    });
    if (error?.code === "42501") throw new ApiError("Only owners and managers can update sector work.", 403);
    if (error?.code === "23505") throw new ApiError("This request ID was used for another work item.", 409);
    if (error?.code === "P0001") throw new ApiError(error.message, 409);
    if (error) throw new ApiError("Could not save the work item.", 503);
    if (!data?.id) throw new ApiError("That work item was not found.", 404);
    return json({ item: workItem(data) });
  } catch (error) { return fail(error); }
}
