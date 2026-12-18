import { admin, ApiError, fail, identity, json } from "@/lib/backend/server";
import { shopRecord } from "@/lib/backend/shop";
import { merchantSettlementCode } from "@/lib/backend/payments/customer-orders";
import { checkoutChannels, shopSandbox, settlementVerified } from "@/lib/backend/payments/paystack";
import { paymentMethods } from "@/lib/payment-methods";
import { merchantVerificationStatus } from "@/lib/backend/merchant-verification";
import { orderProgress } from "@/lib/order-progress";
import { invoiceBalance } from "@/lib/operations";
import type { DirectPaymentMethod } from "@/lib/direct-payments";

export const dynamic = "force-dynamic";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  try {
    const user = await identity(request);
    if (!user.email || !user.email_confirmed_at) {
      throw new ApiError("Confirm your email to see your records.", 403);
    }
    const { id, state } = await shopRecord((await params).slug, false);
    const db = admin();
    const email = user.email.toLowerCase();
    const customer = state.customers.find((record) => record.email.toLowerCase() === email);
    const legacyCustomer = customer && !state.customers.some(
      (record) => record.id !== customer.id && record.name === customer.name,
    ) ? customer : undefined;
    const deliveries = state.operations.deliveries;
    const legacyOrders = new Set(legacyCustomer
      ? deliveries.filter((order) => order.customer === legacyCustomer.name).map((order) => order.id)
      : []);
    // A verified legacy customer can see unassigned records. Recorded buyer ownership takes priority.
    const access = await db.rpc("customer_portal_order_access", {
      target_business: id, buyer: user.id, legacy_orders: [...legacyOrders],
    });
    if (access.error || !access.data) throw new ApiError("Could not load your orders.", 503);
    const ownedOrders = new Set<number>(access.data.owned);
    const assignedElsewhere = new Set<number>(access.data.assigned_elsewhere);
    const eligibleOrders = new Set(deliveries.filter(
      (order) => ownedOrders.has(order.id) && (order.status === "Delivered" || (!!order.mpesa && order.status!=="Cancelled")) && !order.paid && order.total > 0,
    ).map((order) => order.id));

    const hold=await db.from("platform_holds").select("business_id").eq("business_id",id).maybeSingle();
    const verified = eligibleOrders.size > 0 && !hold.error && !hold.data &&
      await merchantVerificationStatus(id).then((status) => status === "verified").catch(() => false);
    const pending = new Set<number>(access.data.pending_payments);
    const methods: DirectPaymentMethod[] = verified ? access.data.direct_methods : [];
    const code = verified && shopSandbox() && (!methods.length || pending.size)
      ? await merchantSettlementCode(id).catch(() => null) : null;
    // A stored subaccount code can still be unverified or deactivated.
    const settlement = code && await settlementVerified(code).catch(() => false);
    const orders = deliveries.filter((order) =>
      ownedOrders.has(order.id) || (legacyOrders.has(order.id) && !assignedElsewhere.has(order.id)),
    ).map((order) => {
      const eligible = eligibleOrders.has(order.id);
      const paymentPending = pending.has(order.id);
      return {
        id: order.id,
        status: order.status,
        total: order.total,
        paid: order.paid,
        lines: order.lines.map(({ productId, name, quantity, unit, net }) => ({ productId, name, quantity, unit, net })),
        ...orderProgress(order),
        paymentStatus: order.paid?"Paid":order.status==="Cancelled"?"Cancelled":"Awaiting payment",
        receiptId: order.paid?order.receiptId:undefined,
        onlinePayment: eligible && !order.mpesa
          ? paymentPending ? (settlement ? "pending" : "suspended") : (settlement && !methods.length ? "available" : null)
          : null,
        directPaymentMethods: eligible && !paymentPending && verified
          ? order.mpesa ? order.mpesa.filter(saved=>methods.some(current=>
            current.type===saved.type && current.recipient===saved.recipient && current.number===saved.number &&
            (saved.type!=="mpesa_paybill" || (current.type==="mpesa_paybill" && current.account===saved.account))))
          : methods.filter(m=>m.type!=="bank_transfer") : [],
      };
    });
    const documents = legacyCustomer ? state.operations.documents
      .filter((doc) => doc.customer === legacyCustomer.name && doc.status !== "Draft")
      .map((doc) => ({
        id: doc.id, kind: doc.kind, total: doc.total, status: doc.status, due: doc.due,
        outstanding: doc.kind === "Invoice" ? invoiceBalance(doc) : null,
      })) : [];
    const preferences = customer || ownedOrders.size ? await db.from("customer_marketing_events").select("email_opt_in")
      .eq("business_id", id).eq("customer_user", user.id).order("recorded_at", { ascending: false })
      .order("id", { ascending: false }).limit(1).maybeSingle() : null;
    return json({
      business: state.profile.business,
      customer: customer?.name || user.user_metadata?.name || "Customer",
      balance: customer?.balance ?? 0,
      points: legacyCustomer ? state.operations.loyalty[legacyCustomer.name] ?? 0 : 0,
      orders,
      checkoutMethods: settlement ? checkoutChannels().map((channel) => paymentMethods[channel]) : [],
      documents,
      emailOptIn: preferences && !preferences.error ? preferences.data?.email_opt_in ?? false : null,
    });
  } catch (error) { return fail(error); }
}
