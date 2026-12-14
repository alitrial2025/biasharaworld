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
    monthlyKes: 990,
    branchLimit: 3,
    teamLimit: 5,
    advancedReports: true,
    csvExports: true,
  },
  {
    id: "business",
    label: "Business",
    monthlyKes: 2490,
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
};

export type PlanBilling = {
  enabled: boolean;
  test?: boolean;
  lastPayment?: { plan: SubscriptionPlanId; amountMinor: number; paidAt: string } | null;
  pending?: { plan: "growth" | "business"; amountMinor: number; ready: boolean } | null;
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
