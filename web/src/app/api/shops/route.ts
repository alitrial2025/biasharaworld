import { z } from "zod";
import { admin, ApiError, fail, json } from "@/lib/backend/server";
import { storefrontUsername } from "@/lib/storefront";

const query = z.object({
  q: z.string().trim().max(100).default(""),
  filter: z
    .enum(["all", "products", "services", "pickup", "delivery"])
    .default("all"),
  after: storefrontUsername.optional(),
  saved: z
    .string()
    .transform((value) => value.split(","))
    .pipe(z.array(storefrontUsername).max(50))
    .optional(),
});

export async function GET(request: Request) {
  try {
    const parsed = query.safeParse(
      Object.fromEntries(new URL(request.url).searchParams),
    );
    if (!parsed.success) throw new ApiError("Invalid shop search.", 400);
    const { q, filter, after, saved } = parsed.data;
    const { data, error } = await admin().rpc("browse_shops", {
      term: q.replace(/^@/, "").toLowerCase(),
      facet: filter,
      after_username: after ?? "",
      handles: saved ?? null,
    });
    if (error) throw new ApiError("Shops are temporarily unavailable.", 503);
    return json({
      shops: data.slice(0, 12),
      next: data.length > 12 ? data[11].username : null,
    });
  } catch (error) {
    return fail(error);
  }
}
