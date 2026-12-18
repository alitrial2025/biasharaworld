import { z } from "zod";
import type { DirectPaymentMethod } from "@/lib/direct-payments";
import { admin, ApiError } from "../server";

const singleLine = (max: number) => z.string().trim().min(1).max(max).regex(/^[^\u0000-\u001f\u007f]+$/);
const recipient = singleLine(100);
const mobileNumber = z.string().trim().regex(/^[0-9]{4,12}$/);
const method = z.discriminatedUnion("type", [
  z.object({ type: z.literal("mpesa_till"), recipient, number: mobileNumber }).strict(),
  z.object({ type: z.literal("mpesa_paybill"), recipient, number: mobileNumber, account: singleLine(50) }).strict(),
  z.object({ type: z.literal("bank_transfer"), recipient, number: z.string().trim().regex(/^[0-9]{6,24}$/), bank: singleLine(100) }).strict(),
]);
export const directPaymentsInput = z.object({
  methods: z.array(method).max(3).refine(
    (methods) => new Set(methods.map(({ type }) => type)).size === methods.length,
    "Choose each payment method once.",
  ),
}).strict();

export async function directPayments(businessId: string): Promise<DirectPaymentMethod[]> {
  const { data, error } = await admin().from("merchant_direct_payments").select("methods")
    .eq("business_id", businessId).maybeSingle<{ methods: DirectPaymentMethod[] }>();
  if (error) throw new ApiError("Could not load direct payment methods.", 503);
  return data?.methods ?? [];
}
