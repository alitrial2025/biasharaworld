import { admin, ApiError, businessMembership, fail, identity, json } from "@/lib/backend/server";
import { directPayments, directPaymentsInput } from "@/lib/backend/payments/direct";

async function owner(request: Request) {
  const user = await identity(request);
  const membership = await businessMembership(user);
  if (membership?.role !== "Owner") throw new ApiError("Only the owner can manage direct payments.", 403);
  return { businessId: membership.business_id, userId: user.id };
}

export async function GET(request: Request) {
  try {
    const { businessId } = await owner(request);
    return json({ methods: await directPayments(businessId) });
  } catch (error) { return fail(error); }
}

export async function POST(request: Request) {
  try {
    const { businessId, userId } = await owner(request);
    const raw = await request.text();
    if (raw.length > 4000) throw new ApiError("Payment settings are too large.", 413);
    const { methods } = directPaymentsInput.parse(JSON.parse(raw));
    const { error } = await admin().rpc("save_merchant_direct_payments", {
      target_business: businessId, actor: userId, payment_methods: methods,
    });
    if (error?.code === "42501") throw new ApiError("Only the owner can manage direct payments.", 403);
    if (error) throw new ApiError("Could not save payment methods.", 503);
    return json({ methods });
  } catch (error) { return fail(error); }
}
