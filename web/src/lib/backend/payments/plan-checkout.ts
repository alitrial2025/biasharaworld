import { randomUUID } from "node:crypto";
import { admin, ApiError } from "../server";
import {
  subscriptionPlan,
  type SubscriptionPlanId,
  type PlanBilling,
} from "../../subscription-plans";
import {
  hostedCheckoutUrl,
  initializePlanCheckout,
  paystackConfig,
  PaystackError,
  verifyCheckout,
} from "./paystack";

const table = "subscription_checkouts";
export const planReference = /^plan-[a-f0-9-]{36}$/;
type Bill = {
  reference: string;
  owner_id: string;
  plan: "growth" | "business";
  amount_minor: number;
  domain: "live" | "test";
  checkout_url: string | null;
  paid_at: string | null;
};

export function planCheckoutEnabled() {
  return process.env.PAYSTACK_SUBSCRIPTIONS === "true" && !!paystackConfig();
}

async function pending(businessId: string, ownerId: string) {
  const { data, error } = await admin()
    .from(table)
    .select("*")
    .eq("business_id", businessId)
    .is("paid_at", null)
    .maybeSingle<Bill>();
  if (error)
    throw new ApiError(
      "Could not load checkout. Check your plan before retrying.",
      503,
    );
  if (
    data &&
    (data.owner_id !== ownerId || data.domain !== paystackConfig()?.domain)
  ) {
    throw new ApiError(
      "An earlier subscription payment needs support review.",
      409,
    );
  }
  return data;
}

export async function planBilling(
  businessId: string,
  ownerId: string,
): Promise<PlanBilling> {
  if (!planCheckoutEnabled()) return { enabled: false };
  const bill = await pending(businessId, ownerId);
  const latest = await admin()
    .from(table)
    .select("plan,amount_minor,paid_at")
    .eq("business_id", businessId)
    .eq("owner_id", ownerId)
    .eq("domain", paystackConfig()!.domain)
    .not("paid_at", "is", null)
    .order("paid_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (latest.error)
    throw new ApiError("Could not read subscription history.", 503);
  return {
    enabled: true,
    test: paystackConfig()?.domain === "test",
    lastPayment: latest.data
      ? {
          plan: latest.data.plan,
          amountMinor: latest.data.amount_minor,
          paidAt: latest.data.paid_at,
        }
      : null,
    pending: bill
      ? {
          plan: bill.plan,
          amountMinor: bill.amount_minor,
          ready: !!bill.checkout_url,
        }
      : null,
  };
}

export async function startPlanCheckout(
  businessId: string,
  ownerId: string,
  email: string,
  plan: SubscriptionPlanId,
  expectedEnd: string | null,
) {
  const config = paystackConfig();
  if (!config || !planCheckoutEnabled())
    throw new ApiError("Plan checkout is unavailable.", 503);
  const amount = subscriptionPlan(plan).monthlyKes * 100;
  if (!amount) throw new ApiError("Starter does not need a payment.", 400);
  const existing = await pending(businessId, ownerId);
  if (existing) {
    if (
      existing.plan !== plan ||
      existing.amount_minor !== amount ||
      !existing.checkout_url
    )
      throw new ApiError(
        "Check the existing payment before opening a new checkout.",
        409,
      );
    return hostedCheckoutUrl(existing.checkout_url);
  }
  const db = admin();
  const ref = "plan-" + randomUUID();
  const { error } = await db.rpc("begin_subscription_checkout", {
    target: businessId,
    actor: ownerId,
    chosen: plan,
    amount,
    provider_mode: config.domain,
    ref,
    expected_end: expectedEnd,
  });
  if (error?.code === "42501")
    throw new ApiError("Only the business owner can pay for a plan.", 403);
  if (error?.code === "22023" || error?.code === "23505")
    throw new ApiError(
      "Refresh your subscription. Only the current paid plan can be renewed before expiry.",
      409,
    );
  if (error)
    throw new ApiError("Could not prepare the subscription payment.", 503);
  let url: string;
  try {
    url = await initializePlanCheckout(email, ref, amount);
  } catch (failure) {
    // Only release a reservation after an explicit rejection. A timeout is ambiguous.
    if (
      failure instanceof PaystackError &&
      [400, 422].includes(failure.providerStatus ?? 0)
    )
      await db
        .from(table)
        .delete()
        .eq("reference", ref)
        .is("paid_at", null)
        .is("checkout_url", null);
    throw failure;
  }
  const result = await db
    .from(table)
    .update({ checkout_url: url })
    .eq("reference", ref)
    .is("paid_at", null)
    .select("reference")
    .maybeSingle();
  if (!result.data || result.error)
    throw new ApiError("Check your subscription status before retrying.", 409);
  return url;
}

export async function refreshPlanCheckout(businessId: string, ownerId: string) {
  if (!planCheckoutEnabled()) return;
  const bill = await pending(businessId, ownerId);
  if (bill) await reconcilePlanCheckout(bill.reference);
}

// Continue reconciling payments already initiated even if new checkouts are switched off.
export async function reconcilePlanCheckout(reference: string) {
  if (!planReference.test(reference)) return;
  const db = admin();
  const { data: bill, error } = await db
    .from(table)
    .select("*")
    .eq("reference", reference)
    .maybeSingle<Bill>();
  if (error) throw new ApiError("Could not check subscription payment.", 503);
  if (!bill || bill.paid_at) return;
  if (bill.domain !== paystackConfig()?.domain)
    throw new ApiError("Payment environment mismatch.", 409);
  const charge = await verifyCheckout(reference);
  if (charge.status !== "success") return;
  if (
    charge.reference !== reference ||
    charge.domain !== bill.domain ||
    charge.currency !== "KES" ||
    charge.amount !== bill.amount_minor ||
    !charge.paid_at ||
    Object.keys(charge.subaccount ?? {}).length > 0 ||
    !["card", "mobile_money"].includes(charge.channel)
  ) {
    throw new ApiError(
      "Payment details do not match this subscription. Contact support.",
      409,
    );
  }
  const saved = await db.rpc("confirm_subscription_checkout", {
    ref: reference,
    provider_id: String(charge.id),
    paid: charge.paid_at,
    amount: charge.amount,
    provider_mode: charge.domain,
  });
  if (saved.error)
    throw new ApiError(
      "Could not apply the payment. Refresh your subscription before retrying.",
      503,
    );
}
