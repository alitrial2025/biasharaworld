import { admin, ApiError } from "./server";
import { industryFor } from "../industries";
import { createHash } from "node:crypto";
export function digest(code: string) {
  return createHash("sha256").update(code.toUpperCase()).digest("hex");
}
export function checked<T>({ data, error }: { data: T; error: unknown }): T {
  if (error)
    throw new ApiError("Could not load account details. Please retry.", 503);
  return data;
}
export async function checkFeature(
  industry: string,
  feature: "industry" | "exports" | "builder",
) {
  if (
    checked(
      await admin()
        .from("platform_rules")
        .select("industry")
        .eq("industry", industry)
        .eq("feature", feature)
        .maybeSingle(),
    )
  )
    throw new ApiError(
      "This tool is temporarily paused for your industry. Contact support for details.",
      403,
    );
}
export async function checkExports(id: string) {
  const row = checked(
    await admin()
      .from("business_records")
      .select("type:state->profile->>type")
      .eq("business_id", id)
      .single(),
  );
  await checkFeature(industryFor(row?.type ?? "").id, "exports");
}
export async function mutation(name: string, args: Record<string, unknown>) {
  const { data, error } = await admin().rpc(name, args);
  if (error)
    throw new ApiError(
      error.code === "P0001"
        ? error.message
        : error.code === "23505"
          ? "Already recorded. Refresh to see the current status."
          : "Could not save this change. Check the details and retry.",
      409,
    );
  return data;
}
