import {checkFeature} from "@/lib/backend/platform";
import {
  apartmentCommand,
  rentRoll,
  rollCsv,
  updatePortfolio,
} from "@/lib/backend/apartments";
import { requireSubscriptionFeature } from "@/lib/backend/subscriptions";
import { createHash } from "node:crypto";
import { dailyActions, type DailyAction } from "@/lib/workspace-activity";
import {
  industryFor,
  openStatuses,
  type IndustryRecord,
} from "@/lib/industries";
import {
  applyIndustryCommand,
  industryCommand,
} from "@/lib/backend/industry-records";
import { defaultBankReviewDue } from "@/lib/backend/industry-venue-finance";
import {
  admin,
  ApiError,
  fail,
  identity,
  json,
  businessMembership,
} from "@/lib/backend/server";

async function verifyBankReview(request: Request) {
  // Identity has already verified this same access token for the current user.
  const token = request.headers.get("authorization")?.slice(7);
  const { data, error } = await admin().auth.getClaims(token);
  const now = Math.floor(Date.now() / 1000);
  const methods = data?.claims.amr;
  const recentCode =
    Array.isArray(methods) &&
    methods.some(
      (method) =>
        typeof method === "object" &&
        method !== null &&
        method.method === "totp" &&
        typeof method.timestamp === "number" &&
        method.timestamp >= now - 300 &&
        method.timestamp <= now + 30,
    );
  if (error || data?.claims.aal !== "aal2" || !recentCode) {
    throw new ApiError(
      "Verify a current code from your authenticator app to record this banking decision.",
      403,
    );
  }
}

async function access(request: Request) {
  const user = await identity(request);
  const membership = await businessMembership(user);
  if (!membership) throw new ApiError("Create your business first.", 403);
  const { data, error } = await admin()
    .from("business_records")
    .select("business_type:state->profile->>type")
    .eq("business_id", membership.business_id)
    .single();
  if (error) throw new ApiError("Could not load your business type.", 503);
  const businessType = data.business_type ?? "";
  const industry = industryFor(businessType);
  const role = membership.role;
  const manage = ["Owner", "Manager"].includes(role);
  const scan =
    industry.id === "entertainment" && (manage || role === "Cashier");
  return {
    user,
    businessId: membership.business_id,
    businessType,
    role,
    industry,
    manage,
    scan,
  };
}

type IndustryRead =
  | { revision: number; records: IndustryRecord[] }
  | { counts: Record<string, number> }
  | { previous: { actor: string | null; command_hash: string } };

async function readWorkspace(
  context: Awaited<ReturnType<typeof access>>,
  options: {
    queues?: NonNullable<DailyAction["queue"]>[];
    requestId?: string;
  } = {},
): Promise<IndustryRead> {
  const result = await admin().rpc("read_industry_workspace", {
    target_business: context.businessId,
    acting_user: context.user.id,
    expected_type: context.businessType,
    expected_role: context.role,
    target_sector: context.industry.id,
    target_queues: options.queues ?? null,
    command_request_id: options.requestId ?? null,
  });
  if (result.error?.code === "42501")
    throw new ApiError("Your role cannot view industry records.", 403);
  if (result.error?.code === "PT409")
    throw new ApiError(
      "Your business type changed. Refresh the workspace.",
      409,
    );
  const data: unknown = result.data;
  if (result.error || !data || typeof data !== "object" || Array.isArray(data))
    throw new ApiError("Could not load your industry records.", 503);
  return data as IndustryRead;
}

const maxCommandBytes = 120_000;

async function readCommand(request: Request): Promise<unknown> {
  if (Number(request.headers.get("content-length")) > maxCommandBytes)
    throw new ApiError("The record is too large.", 413);
  const reader = request.body?.getReader();
  if (!reader) throw new ApiError("Send a valid industry record.");
  const bytes = new Uint8Array(maxCommandBytes);
  let size = 0;
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      if (size + chunk.value.byteLength > bytes.byteLength) {
        void reader.cancel().catch(() => undefined);
        throw new ApiError("The record is too large.", 413);
      }
      bytes.set(chunk.value, size);
      size += chunk.value.byteLength;
    }
    return JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size)),
    );
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError("Send a valid industry record.");
  } finally {
    reader.releaseLock();
  }
}

export async function GET(request: Request) {
  try {
    const context = await access(request);
    const { user, industry, role, manage, scan } = context;
    if (!manage && !scan)
      throw new ApiError("Your role cannot view industry records.", 403);
    const view = new URL(request.url).searchParams.get("view");
    if (view === "apartments" || view === "rent-roll") {
      if (!manage || industry.id !== "real-estate")
        throw new ApiError(
          "Apartment management requires a property workspace and manager access.",
          403,
        );
      if (view === "rent-roll")
        await requireSubscriptionFeature(context.businessId, "csvExports");
      const data = await readWorkspace(context);
      if (!("records" in data))
        throw new ApiError("Could not load apartments.", 503);
      const roll = rentRoll(data.records, data.revision);
      return json(view === "rent-roll" ? { csv: rollCsv(roll) } : roll);
    }
    if (view === "summary") {
      if (!manage)
        throw new ApiError("Your role cannot view industry records.", 403);
      const queues = (dailyActions(industry.id, role) ?? []).flatMap(
        (action) => (action.queue ? [action.queue] : []),
      );
      for (const definition of industry.modules) {
        if (definition.work)
          queues.push({
            module: definition.id,
            statuses: openStatuses(definition),
          });
      }
      // The database caps each count query at three queues.
      const groups = [];
      for (let i = 0; i < queues.length; i += 3)
        groups.push(readWorkspace(context, { queues: queues.slice(i, i + 3) }));
      const counts: Record<string, number> = {};
      for (const summary of await Promise.all(groups)) {
        if (!("counts" in summary))
          throw new ApiError("Could not load your industry summary.", 503);
        Object.assign(counts, summary.counts);
      }
      return json({ sector: industry.id, counts });
    }
    const data = manage ? await readWorkspace(context) : { records: [] };
    if (!("records" in data))
      throw new ApiError("Could not load your industry records.", 503);
    const records = data.records.map(({ createdBy, reviewerId, ...record }) => {
      const submittedAt =
        industry.id === "finance" && record.module !== "loan-checks"
          ? Date.parse(record.createdAt)
          : NaN;
      const values =
        record.values.reviewDue === undefined && Number.isFinite(submittedAt)
          ? {
              ...record.values,
              reviewDue: defaultBankReviewDue(new Date(submittedAt)),
            }
          : record.values;
      return {
        ...record,
        values,
        own: createdBy === user.id,
        ...(reviewerId ? { assignedToMe: reviewerId === user.id } : {}),
      };
    });
    return json({ records, manage, scan, sector: industry.id });
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  try {
    const context = await access(request);
    const { user, businessId, businessType, role, industry, manage, scan } =
      context;
    await checkFeature(industry.id,"industry");
    const raw = await readCommand(request);
    const input =
      typeof raw === "object" &&
      raw &&
      "action" in raw &&
      raw.action === "apartments"
        ? apartmentCommand.parse(raw)
        : industryCommand.parse(raw);
    if (
      input.action !== "apartments" &&
      Buffer.byteLength(JSON.stringify(raw)) > 12_000
    )
      throw new ApiError("The record is too large.", 413);
    if (input.sector !== industry.id)
      throw new ApiError(
        "Your business type changed. Refresh the workspace.",
        409,
      );
    if (input.action === "admit" ? !scan : !manage)
      throw new ApiError("Your role cannot make this change.", 403);
    if (
      industry.id === "finance" &&
      input.action === "transition" &&
      ["Approved", "Declined"].includes(input.status)
    ) {
      if (role !== "Owner")
        throw new ApiError("An owner must decide this case.", 403);
      await verifyBankReview(request);
    }
    const db = admin();
    const hash = createHash("sha256")
      .update(JSON.stringify(input))
      .digest("hex");
    const current = await readWorkspace(context, {
      requestId: input.requestId,
    });
    if ("previous" in current) {
      if (
        current.previous.actor !== user.id ||
        current.previous.command_hash !== hash
      )
        throw new ApiError("This request ID has already been used.", 409);
      return json({
        saved: true,
        duplicate: true,
        created: input.action === "createSeats" ? input.count : undefined,
      });
    }
    if (!("records" in current))
      throw new ApiError("Could not load your industry records.", 503);
    let reviewerId: string | undefined;
    if (
      industry.id === "finance" &&
      input.action === "transition" &&
      input.status === "In review"
    ) {
      const owner = await db
        .from("businesses")
        .select("owner_id")
        .eq("id", businessId)
        .single();
      if (owner.error || !owner.data?.owner_id)
        throw new ApiError(
          "Could not identify the owner to review this case.",
          503,
        );
      reviewerId = owner.data.owner_id;
    }
    if (input.action === "apartments" && input.revision !== current.revision)
      throw new ApiError(
        "The portfolio changed. Refresh and review again.",
        409,
      );
    const result =
      input.action === "apartments"
        ? updatePortfolio(
            current.records,
            input.task,
            user.id,
            role,
            new Date(),
          )
        : applyIndustryCommand(
            industry,
            current.records,
            input,
            user.id,
            role,
            new Date(),
            reviewerId,
          );
    if (input.action === "apartments" && input.preview && "preview" in result)
      return json(result.preview);
    const { records, record, created } = result;
    const saved = await db.rpc("save_industry_workspace", {
      target_business: businessId,
      acting_user: user.id,
      expected_type: businessType,
      target_sector: industry.id,
      expected_revision: current.revision,
      command_id: input.requestId,
      payload_hash: hash,
      target_record: record.id,
      command_action:
        input.action === "apartments"
          ? ["assign", "payment"].includes(input.task.kind)
            ? "transition"
            : "create"
          : input.action === "createSeats"
            ? "create"
            : input.action,
      next_records: records,
    });
    if (saved.error?.code === "42501")
      throw new ApiError("Your role cannot make this change.", 403);
    if (saved.error?.code === "23505" || saved.data === false)
      throw new ApiError(
        "Another change was saved. Refresh and try again.",
        409,
      );
    if (saved.error || !saved.data)
      throw new ApiError(
        "Could not save the record. Retry the same request.",
        503,
      );
    return json({ saved: true, status: record.status, created });
  } catch (error) {
    return fail(error);
  }
}
