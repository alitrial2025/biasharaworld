import { checkExports } from "./platform";
import { admin, ApiError } from "./server";
import {
  effectivePlan,
  subscriptionAccess,
  subscriptionPlanId,
  type Subscription,
  type SubscriptionPlanId,
} from "../subscription-plans";

export async function businessSubscription(
  businessId: string,
  db = admin(),
): Promise<Subscription> {
  const { data, error } = await db
    .from("businesses")
    .select(
      "bonus_ends_at,growth_trial_ends_at,business_subscriptions(requested_plan,active_plan,period_ends_at)",
    )
    .eq("id", businessId)
    .single();
  if (error || !data)
    throw new ApiError("Could not load your subscription plan.", 503);
  const child = data.business_subscriptions;
  const row = Array.isArray(child) ? child[0] : child;
  const paid =
    row?.active_plan &&
    row.active_plan !== "starter" &&
    Date.parse(row.period_ends_at) > Date.now();
  if (!paid && Date.parse(data.bonus_ends_at) > Date.now()) {
    const deadline =
      Date.parse(data.growth_trial_ends_at) > Date.parse(data.bonus_ends_at)
        ? data.growth_trial_ends_at
        : data.bonus_ends_at;
    return {
      bonus: true,
      ...subscriptionAccess(
        {
          requestedPlan: subscriptionPlanId(row?.requested_plan) ?? null,
          activePlan: null,
          periodEndsAt: row?.period_ends_at ?? null,
        },
        deadline,
      ),
    };
  }
  return subscriptionAccess(
    {
      requestedPlan: subscriptionPlanId(row?.requested_plan) ?? null,
      activePlan: subscriptionPlanId(row?.active_plan) ?? null,
      periodEndsAt: row?.period_ends_at ?? null,
    },
    data.growth_trial_ends_at,
  );
}

export async function requestBusinessPlan(
  businessId: string,
  actor: string,
  plan: SubscriptionPlanId,
  db = admin(),
) {
  const { error } = await db.rpc("request_business_plan", {
    target_business: businessId,
    actor,
    plan,
  });
  if (error?.code === "42501")
    throw new ApiError("Only the owner can choose a subscription plan.", 403);
  if (error) throw new ApiError("Could not save the plan preference.", 503);
}

async function entitlements(businessId: string) {
  return effectivePlan(await businessSubscription(businessId));
}

export async function requireSubscriptionFeature(
  businessId: string,
  feature: "advancedReports" | "csvExports",
) {
  if (feature === "csvExports") await checkExports(businessId);
  const plan = await entitlements(businessId);
  if (plan && !plan[feature])
    throw new ApiError("This feature requires Growth or Business access.", 403);
}

export async function requireSubscriptionCapacity(
  businessId: string,
  kind: "branchLimit" | "teamLimit",
  count: number,
) {
  const plan = await entitlements(businessId);
  if (!plan || count < plan[kind]) return;
  const resource = kind === "branchLimit" ? "branches" : "team seats";
  throw new ApiError(
    `Your ${plan.label} plan includes ${plan[kind]} ${resource}.`,
    409,
  );
}
