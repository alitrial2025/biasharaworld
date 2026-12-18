export const subscriptionPlanIds = ["starter", "growth", "business"] as const;
export type SubscriptionPlanId = (typeof subscriptionPlanIds)[number];

export const subscriptionPlans = [
  {
    id: "starter",
    label: "Starter",
    monthlyKes: 0,
    branchLimit: 1,
    teamLimit: 1,
    advancedReports: false,
    csvExports: false,
  },
  {
    id: "growth",
    label: "Growth",
    monthlyKes: 500,
    branchLimit: 3,
    teamLimit: 5,
    advancedReports: true,
    csvExports: true,
  },
  {
    id: "business",
    label: "Business",
    monthlyKes: 1500,
    branchLimit: 10,
    teamLimit: 20,
    advancedReports: true,
    csvExports: true,
  },
] as const;

export type Subscription = {
  requestedPlan: SubscriptionPlanId | null;
  activePlan: SubscriptionPlanId | null;
  status: "pilot" | "active" | "expired";
  periodEndsAt: string | null;
  bonus?: boolean;
  trialEndsAt?: string;
};

export type PlanBilling = {
  enabled: boolean;
  test?: boolean;
  lastPayment?: {
    plan: SubscriptionPlanId;
    amountMinor: number;
    paidAt: string;
  } | null;
  pending?: {
    plan: "growth" | "business";
    amountMinor: number;
    ready: boolean;
  } | null;
};

export type SubscriptionResponse = {
  billing?: PlanBilling;
  checkoutUrl?: string;
  subscription: Subscription;
  plans: typeof subscriptionPlans;
};

export function subscriptionPlanId(
  value: unknown,
): SubscriptionPlanId | undefined {
  if (typeof value !== "string") return;
  return subscriptionPlanIds.find((id) => id === value.trim().toLowerCase());
}

export function subscriptionPlan(id: SubscriptionPlanId) {
  return subscriptionPlans.find((plan) => plan.id === id)!;
}

export function planDestination(
  hasWorkspace: boolean,
  plan?: SubscriptionPlanId,
) {
  const path = hasWorkspace ? "/dashboard/subscription" : "/onboarding";
  return plan ? `${path}?plan=${plan}` : hasWorkspace ? "/dashboard" : path;
}

// A saved preference is never a paid entitlement. Earlier pilot workspaces
// have no trial deadline, and paid terms always take precedence over trials.
export function subscriptionAccess(
  current: Pick<Subscription, "activePlan" | "periodEndsAt" | "requestedPlan">,
  deadline: string | null,
  now = Date.now(),
): Subscription {
  if (current.activePlan) {
    const valid =
      current.activePlan === "starter" ||
      (current.periodEndsAt && Date.parse(current.periodEndsAt) > now);
    return { ...current, status: valid ? "active" : "expired" };
  }
  if (!deadline) return { ...current, status: "pilot" };
  return {
    ...current,
    trialEndsAt: deadline,
    status: Date.parse(deadline) > now ? "pilot" : "expired",
  };
}

export function effectivePlan(subscription: Subscription) {
  if (subscription.status === "pilot")
    return subscription.trialEndsAt ? subscriptionPlan("growth") : null;
  return subscriptionPlan(
    subscription.status === "expired"
      ? "starter"
      : (subscription.activePlan ?? "starter"),
  );
}
