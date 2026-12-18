import { z } from "zod";
import { randomBytes } from "node:crypto";
import { industries } from "@/lib/industries";
import {
  admin,
  ApiError,
  verifiedSession,
  fail,
  json,
} from "@/lib/backend/server";
import { digest, checked, mutation } from "@/lib/backend/platform";
const industry = z.string().refine((id) => industries.some((i) => i.id === id)),
  note = z.string().trim().min(4).max(600),
  id = z.uuid(),
  days = z.number().int().min(1).max(365);
const commands = z.discriminatedUnion("action", [
  z.strictObject({
    action: z.enum(["suspend", "hold"]),
    id,
    blocked: z.boolean(),
    note,
  }),
  z.strictObject({
    action: z.literal("reply"),
    id,
    note,
    state: z.enum(["Reviewing", "Resolved"]),
  }),
  z.strictObject({
    action: z.literal("review"),
    id,
    attempt: id,
    kind: z.enum(["Identity", "Company"]),
    retry: z.boolean(),
    note,
  }),
  z.strictObject({
    action: z.literal("extend"),
    id,
    days: days.max(60),
    previous: z.iso.datetime({ offset: true }).nullable(),
    note,
  }),
  z.strictObject({
    action: z.literal("reward"),
    id,
    approve: z.boolean(),
    note,
  }),
  z.strictObject({
    action: z.literal("notice"),
    industry: industry.nullable(),
    days,
    note,
  }),
  z.strictObject({ action: z.enum(["withdraw", "handled"]), id }),
  z.strictObject({
    action: z.literal("rule"),
    industry,
    feature: z.enum(["industry", "exports", "builder"]),
    disabled: z.boolean(),
  }),
  z.strictObject({
    action: z.literal("campaign"),
    sponsor: z.string().trim().min(2).max(100),
    slug: z.string().regex(/^[a-z0-9][a-z0-9-]{2,49}$/),
    days,
    capacity: z.number().int().min(1).max(10000),
  }),
  z.strictObject({
    action: z.literal("issue"),
    id,
    uses: z.number().int().min(1).max(10000),
  }),
  z.strictObject({ action: z.literal("pause"), id, paused: z.boolean() }),
  z.strictObject({
    action: z.literal("cost"),
    category: z.enum([
      "Vercel",
      "Supabase",
      "Verification",
      "Messaging",
      "Other",
    ]),
    month: z.string().regex(/^20\d\d-(0[1-9]|1[012])$/),
    kes: z.number().nonnegative().max(1e9),
  }),
]);
async function guard(request: Request) {
  const { actor, sid, operator, verified } = await verifiedSession(request);
  if (!operator || !verified)
    throw new ApiError("Verified platform administrator required.", 403);
  return { actor, sid };
}
export async function GET(request: Request) {
  try {
    const args = await guard(request);
    const term = (new URL(request.url).searchParams.get("q") ?? "")
      .trim()
      .slice(0, 150);
    return json(
      checked(await admin().rpc("platform_overview", { ...args, term })),
    );
  } catch (e) {
    return fail(e);
  }
}
export async function POST(request: Request) {
  try {
    const args = await guard(request),
      input = commands.parse(await request.json());
    const code =
      input.action === "issue"
        ? randomBytes(12).toString("hex").toUpperCase()
        : undefined;
    await mutation("platform_admin_action", {
      ...args,
      cmd: code ? { ...input, digest: digest(code) } : input,
    });
    return json({ ok: true, code });
  } catch (e) {
    return fail(e);
  }
}
