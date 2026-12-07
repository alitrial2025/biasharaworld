import { admin, ApiError } from "./server";
import { subscriptionPlan, subscriptionPlanId, type Subscription, type SubscriptionPlanId } from "../subscription-plans";

export async function businessSubscription(businessId: string, db = admin()): Promise<Subscription> {
  const { data, error } = await db.from("business_subscriptions")
    .select("requested_plan,active_plan,period_ends_at").eq("business_id", businessId).maybeSingle();
  if (error) throw new ApiError("Could not load your subscription plan.", 503);
  const activePlan = subscriptionPlanId(data?.active_plan) ?? null;
  const periodEndsAt = data?.period_ends_at ?? null;
  const status = !activePlan ? "pilot" : periodEndsAt && Date.parse(periodEndsAt) <= Date.now() ? "expired" : "active";
  return { requestedPlan: subscriptionPlanId(data?.requested_plan) ?? null, activePlan, periodEndsAt, status };
}

export async function requestBusinessPlan(
  businessId: string, actor: string, plan: SubscriptionPlanId, db = admin(),
) {
  const { error } = await db.rpc("request_business_plan", {
    target_business: businessId, actor, plan,
  });
  if (error?.code === "42501") throw new ApiError("Only the owner can choose a subscription plan.", 403);
  if (error) throw new ApiError("Could not save the plan preference.", 503);
}

async function entitlements(businessId: string) {
  const subscription = await businessSubscription(businessId);
  if (subscription.status === "pilot") return null;
  return subscriptionPlan(subscription.status === "expired" ? "starter" : subscription.activePlan!);
}

export async function requireSubscriptionFeature(businessId: string, feature: "advancedReports" | "csvExports") {
  const plan = await entitlements(businessId);
  if (plan && !plan[feature]) throw new ApiError("This feature requires Growth or Business access.", 403);
}

export async function requireSubscriptionCapacity(businessId: string, kind: "branchLimit" | "teamLimit", count: number) {
  const plan = await entitlements(businessId);
  if (!plan || count < plan[kind]) return;
  const resource = kind === "branchLimit" ? "branches" : "team seats";
  throw new ApiError(`Your ${plan.label} plan includes ${plan[kind]} ${resource}.`, 409);
}
