import { z } from "zod";
import { admin, ApiError, businessMembership, fail, identity, json } from "@/lib/backend/server";
import { businessSubscription, requestBusinessPlan } from "@/lib/backend/subscriptions";
import { subscriptionPlanIds, subscriptionPlans } from "@/lib/subscription-plans";

const preference = z.object({ plan: z.enum(subscriptionPlanIds) }).strict();

async function access(request: Request) {
  const user = await identity(request);
  const db = admin();
  const membership = await businessMembership(user, db);
  if (!membership) throw new ApiError("Create your business first.", 409);
  return { user, membership, db };
}

export async function GET(request: Request) {
  try {
    const { membership, db } = await access(request);
    const subscription = await businessSubscription(membership.business_id, db);
    return json({ subscription, plans: subscriptionPlans });
  } catch (error) { return fail(error); }
}

export async function POST(request: Request) {
  try {
    const { user, membership, db } = await access(request);
    if (membership.role !== "Owner") throw new ApiError("Only the owner can choose a subscription plan.", 403);
    const raw = await request.text();
    if (raw.length > 1000) throw new ApiError("The plan request is too large.", 413);
    const { plan } = preference.parse(JSON.parse(raw));
    await requestBusinessPlan(membership.business_id, user.id, plan, db);
    return json({ subscription: await businessSubscription(membership.business_id, db), plans: subscriptionPlans });
  } catch (error) { return fail(error); }
}
