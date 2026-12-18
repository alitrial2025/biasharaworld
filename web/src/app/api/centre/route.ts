import { z } from "zod";
import {
  admin,
  verifiedSession,
  businessMembership,
  loadBusiness,
  fail,
  json,
} from "@/lib/backend/server";
import { checked, digest, mutation } from "@/lib/backend/platform";
import { businessSubscription } from "@/lib/backend/subscriptions";
import { industryFor, type IndustryRecord } from "@/lib/industries";
import { productsAtReorderLevel } from "@/lib/workspace-activity";
import { invoiceBalance } from "@/lib/operations";
const actions = z.union([
  z.strictObject({ action: z.enum(["seen", "invite", "deletion"]) }),
  z.strictObject({
    action: z.literal("ticket"),
    topic: z.enum(["Support", "Billing", "Identity", "Company", "Recovery"]),
    message: z.string().trim().min(6).max(1500),
  }),
  z.strictObject({
    action: z.literal("confirm"),
    id: z.uuid(),
    confirmation: z.literal("DELETE"),
  }),
  z.strictObject({ action: z.literal("cancel"), id: z.uuid() }),
  z.strictObject({
    action: z.enum(["redeem", "refer"]),
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-F0-9]{16,24}$/),
  }),
]);
export async function POST(request: Request) {
  try {
    const { actor, user, suspended } = await verifiedSession(request, true);
    const target = suspended
      ? null
      : ((await businessMembership(user))?.business_id ?? null);
    const input = actions.parse(await request.json());
    const cmd =
      input.action === "redeem"
        ? { action: "redeem", digest: digest(input.code) }
        : input;
    return json(
      await mutation("platform_member_action", { actor, target, cmd }),
    );
  } catch (e) {
    return fail(e);
  }
}
export async function GET(request: Request) {
  try {
    const { actor, user, sid, operator, factor, verified, suspended } =
        await verifiedSession(request, true),
      db = admin();
    const [workspace, devices, cases, read] = await Promise.all([
      suspended ? null : loadBusiness(user),
      db.rpc("platform_devices", { actor, sid }),
      db
        .from("platform_cases")
        .select("id,topic,message,reply,state,updated_at")
        .eq("requester", actor)
        .order("updated_at", { ascending: false })
        .limit(50),
      db
        .from("platform_read")
        .select("seen")
        .eq("user_id", actor)
        .maybeSingle(),
    ]);
    const account = {
      suspended,
      factor,
      operator,
      canAdmin: operator && verified,
      devices: checked(devices),
      cases: checked(cases),
      seen: checked(read)?.seen,
    };
    if (!workspace) return json(account);
    const { role, state, businessId } = workspace,
      owner = role === "Owner",
      manage = owner || role === "Manager",
      industry = industryFor(state.profile.type);
    const [news, rent, plan, reward, invite, referral, joined] =
      await Promise.all([
        db
          .from("platform_notices")
          .select("id,message,created_at")
          .or("industry.is.null,industry.eq." + industry.id)
          .gt("expires_at", new Date().toISOString())
          .order("created_at", { ascending: false }),
        manage && industry.id === "real-estate"
          ? db
              .from("industry_workspaces")
              .select("records")
              .eq("business_id", businessId)
              .eq("sector", industry.id)
              .maybeSingle()
          : null,
        owner ? businessSubscription(businessId) : null,
        owner
          ? db
              .from("platform_grants")
              .select("ends_at,platform_campaigns(sponsor)")
              .eq("business_id", businessId)
              .maybeSingle()
          : null,
        owner
          ? db
              .from("platform_referrers")
              .select("code")
              .eq("business_id", businessId)
              .maybeSingle()
          : null,
        owner
          ? db
              .from("platform_referrals")
              .select("state")
              .eq("business_id", businessId)
              .maybeSingle()
          : null,
        owner
          ? db
              .from("platform_referrals")
              .select("state")
              .eq("referrer", businessId)
          : null,
      ]);
    const alerts: { text: string; path: string }[] = [];
    const today = new Date(Date.now() + 10800000).toISOString().slice(0, 10);
    const stock = productsAtReorderLevel(state).length;
    if (manage && stock && industry.tools.includes("inventory"))
      alerts.push({
        text: stock + " items at or below reorder level",
        path: "inventory",
      });
    const overdue = state.operations.documents.filter(
      (d) =>
        d.branch === state.operations.activeBranch &&
        d.kind === "Invoice" &&
        d.status === "Issued locally" &&
        d.due &&
        d.due < today &&
        invoiceBalance(d) > 0,
    ).length;
    if (manage && overdue)
      alerts.push({ text: overdue + " overdue invoices", path: "documents" });
    const due =
      rent &&
      ((checked(rent)?.records ?? []) as IndustryRecord[]).filter(
        (r) =>
          r.module === "rent" &&
          !["Received", "Voided"].includes(r.status) &&
          String(r.values.due) <= today,
      ).length;
    if (due)
      alerts.push({
        text: due + " rent payments due or overdue",
        path: "industry?module=rent",
      });
    const end = plan?.trialEndsAt ?? plan?.periodEndsAt;
    if (end && Date.parse(end) < Date.now() + 14 * 86400000)
      alerts.push({
        text:
          (plan?.status === "expired" ? "Access ended " : "Access ends ") +
          end.slice(0, 10),
        path: "subscription",
      });
    return json({
      ...account,
      owner,
      industry: industry.label,
      alerts,
      notices: checked(news),
      plan,
      grant: reward && checked(reward),
      code: invite && checked(invite)?.code,
      referral: referral && checked(referral)?.state,
      rewards:
        joined && checked(joined)?.filter((r) => r.state === "Rewarded").length,
    });
  } catch (e) {
    return fail(e);
  }
}
