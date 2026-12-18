import { z } from "zod";
import {
  admin,
  ApiError,
  businessMembership,
  fail,
  identity,
  json,
} from "@/lib/backend/server";
import {
  businessSubscription,
  requestBusinessPlan,
} from "@/lib/backend/subscriptions";
import {
  subscriptionPlanIds,
  subscriptionPlans,
} from "@/lib/subscription-plans";

import {
  planBilling,
  startPlanCheckout,
  refreshPlanCheckout,
} from "@/lib/backend/payments/plan-checkout";

const preference = z.union([
  z.object({ plan: z.enum(subscriptionPlanIds) }).strict(),
  z
    .object({
      action: z.literal("checkout"),
      plan: z.enum(["growth", "business"]),
      periodEndsAt: z.iso.datetime({ offset: true }).nullable(),
    })
    .strict(),
  z.object({ action: z.literal("refresh") }).strict(),
]);

async function snapshot(businessId: string, ownerId?: string) {
  const billing = ownerId ? await planBilling(businessId, ownerId) : undefined;
  return {
    subscription: await businessSubscription(businessId),
    plans: subscriptionPlans,
    billing,
  };
}

async function access(request: Request) {
  const user = await identity(request);
  const db = admin();
  const membership = await businessMembership(user, db);
  if (!membership) throw new ApiError("Create your business first.", 409);
  return { user, membership, db };
}

export async function GET(request: Request) {
  try {
    const { user, membership } = await access(request);
    return json(
      await snapshot(
        membership.business_id,
        membership.role === "Owner" ? user.id : undefined,
      ),
    );
  } catch (error) {
    return fail(error);
  }
}

export async function POST(request: Request) {
  try {
    const { user, membership, db } = await access(request);
    if (membership.role !== "Owner")
      throw new ApiError("Only the owner can choose a subscription plan.", 403);
    const raw = await request.text();
    if (raw.length > 1000)
      throw new ApiError("The plan request is too large.", 413);
    const input = preference.parse(JSON.parse(raw));
    const id = membership.business_id;
    let checkoutUrl: string | undefined;
    if (!("action" in input))
      await requestBusinessPlan(id, user.id, input.plan, db);
    else if (input.action === "refresh") await refreshPlanCheckout(id, user.id);
    else {
      if (!user.email || !user.email_confirmed_at)
        throw new ApiError("Confirm your email before payment.", 403);
      checkoutUrl = await startPlanCheckout(
        id,
        user.id,
        user.email,
        input.plan,
        input.periodEndsAt,
      );
    }
    return json({ ...(await snapshot(id, user.id)), checkoutUrl });
  } catch (error) {
    return fail(error);
  }
}
