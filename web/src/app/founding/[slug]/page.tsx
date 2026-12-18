import { admin } from "@/lib/backend/server";
import { notFound } from "next/navigation";
import Link from "next/link";
export const dynamic = "force-dynamic";
export default async function Founding({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  if (!/^[a-z0-9][a-z0-9-]{2,49}$/.test(slug)) notFound();
  const { data, error } = await admin()
    .from("platform_campaigns")
    .select("sponsor,expires_at,capacity,platform_grants(count)")
    .eq("slug", slug)
    .eq("enabled", true)
    .gt("expires_at", new Date().toISOString())
    .maybeSingle();
  if (error) throw Error("Please try again shortly.");
  if (!data) notFound();
  const full = data.platform_grants[0].count >= data.capacity;
  return (
    <main className="hub narrow">
      <header>
        <small>BiasharaOS / Founding Merchants</small>
        <h1>Your sponsor invitation</h1>
        <p>Sponsored by {data.sponsor}</p>
      </header>
      <section className="hub-card">
        {full ? (
          <h2>All places have been claimed.</h2>
        ) : (
          <>
            <h2>Join with your invitation</h2>
            <p>1. Create an account and confirm your email.</p>
            <p>2. Set up your business in the industry you work in.</p>
            <p>
              3. In Account centre, redeem the code your sponsor shared
              privately.
            </p>
            <Link href="/signup?next=/dashboard/centre">
              Create my business ↗
            </Link>{" "}
            · <Link href="/login?next=/dashboard/centre">Sign in ↗</Link>
            <p>
              Claim by {new Date(data.expires_at).toLocaleDateString("en-KE")}{" "}
              while places last. One grant per owner and business. No card or
              automatic charge. Paid terms must end first. Sponsors receive
              aggregate counts only.
            </p>
          </>
        )}
        <Link href="/terms">Terms</Link> · <Link href="/privacy">Privacy</Link>
      </section>
    </main>
  );
}
