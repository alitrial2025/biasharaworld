import {
  admin,
  ApiError,
  fail,
  verifiedSession,
  json,
  loadBusiness,
} from "@/lib/backend/server";
import {
  merchantStructure,
  merchantVerificationStatus,
} from "@/lib/backend/merchant-verification";
import { ownerVerification } from "@/lib/backend/identity-verification";
import { companyVerification } from "@/lib/backend/company-verification";
import {
  shopSandbox,
  settlementVerified,
} from "@/lib/backend/payments/paystack";
import { directPayments } from "@/lib/backend/payments/direct";
import { guideSteps } from "@/lib/getting-started";
import { industryFor } from "@/lib/industries";

async function accessConfigured(business: string, industry: string) {
  const db = admin();
  const query =
    industry === "services"
      ? db
          .from("customer_service_slots")
          .select("business_id")
          .eq("enabled", true)
          .gt("starts_at", new Date().toISOString())
      : industry === "entertainment"
        ? db
            .from("customer_event_offers")
            .select("business_id")
            .eq("enabled", true)
        : industry === "real-estate"
          ? db
              .from("customer_rent_links")
              .select("business_id")
              .gt("expires_at", new Date().toISOString())
          : null;
  if (!query) return false;
  const result = await query.eq("business_id", business).limit(1);
  if (result.error) throw new ApiError("Could not check customer access.", 503);
  return !!result.data?.length;
}

async function paymentStatus(id: string, verified: boolean) {
  const methods = await directPayments(id);
  if (methods.some(({ type }) => type === "mpesa_till" || type === "mpesa_paybill"))
    return "direct";
  if (!verified || !shopSandbox()) return "none";
  const account = await admin()
    .from("merchant_payment_accounts")
    .select("subaccount_code")
    .eq("business_id", id)
    .maybeSingle();
  if (account.error) return "unknown";
  if (!account.data) return "none";
  const code = account.data.subaccount_code;
  if (!code) return "unknown";
  return (await settlementVerified(code)) ? "connected" : "pending";
}

async function reviewStatus(id: string, user: string, company: boolean) {
  const result = company
    ? await companyVerification(id, user)
    : await ownerVerification(id, user);
  if (!result.enabled) return "Temporarily unavailable";
  if ("needsSupport" in result && result.needsSupport) return "Contact support";
  if ("representativeReview" in result && result.representativeReview) {
    if (result.representativeReview === "Pending") return "In review";
    if (result.representativeReview === "Declined") return "Contact support";
  }
  if (result.status === "Declined" || result.status === "Approved")
    return "Check status";
  return result.status || "Not started";
}

export async function GET(request: Request) {
  try {
    const {user,factor} = await verifiedSession(request);
    const workspace = await loadBusiness(user, true);
    if (workspace?.role !== "Owner")
      throw new ApiError("Only the business owner can view setup.", 403);
    const { businessId, state, siteKind } = workspace;
    const industry = industryFor(state.profile.type, siteKind);
    const { slug, module } = industry.firstTask;
    const [structure, verification, records, page] = await Promise.all([
      merchantStructure(businessId, user.id),
      merchantVerificationStatus(businessId),
      module
        ? admin()
            .from("industry_workspaces")
            .select("sector")
            .eq("business_id", businessId)
            .eq("sector", industry.id)
            .filter("records", "cs", JSON.stringify([{ module }]))
            .maybeSingle()
        : null,
      admin()
        .from("business_storefronts")
        .select("liveKind:live->>kind")
        .eq("business_id", businessId)
        .not("live", "is", null)
        .maybeSingle(),
    ]);
    if (records?.error || page.error)
      throw new ApiError("Could not check setup progress.", 503);
    const verified = verification === "verified";
    const [review, payment, customerAccess] = await Promise.all([
      !verified && structure
        ? reviewStatus(
            businessId,
            user.id,
            verification === "company_verification_required",
          ).catch(() => "Check status")
        : "",
      paymentStatus(businessId, verified).catch(() => "unknown" as const),
      verified && accessConfigured(businessId, industry.id),
    ]);
    const firstRecord = module
      ? !!records?.data
      : slug === "bookings"
        ? !!state.operations.services?.length
        : slug === "customers"
          ? !!state.customers.length
          : !!state.products.length;
    const liveKind = page.data?.liveKind ?? "shop";
    // Only return progress and destinations, never documents, bank details or customer records.
    return json({
      businessId,
      steps: guideSteps(industry, {
        factor,
        structure,
        verification,
        review,
        firstRecord,
        customerAccess,
        payment,
        draft: !!siteKind,
        pageLive:
          verified &&
          state.operations.shop.published &&
          liveKind === industry.siteKind,
      }),
    });
  } catch (e) {
    return fail(e);
  }
}
