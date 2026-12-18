import type { Metadata } from "next";
import { ShopDirectory } from "@/components/shop-directory";
import "./shops.css";

export const metadata: Metadata = {
  title: "Shops",
  description:
    "Explore products and services from verified local merchants. Find shops offering delivery or pickup.",
  alternates: { canonical: "/shops" },
};

export default async function ShopsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; filter?: string; saved?: string }>;
}) {
  const params = await searchParams;
  return (
    <ShopDirectory
      search={typeof params.q === "string" ? params.q.slice(0, 100) : ""}
      filter={params.filter}
      saved={params.saved === "1"}
    />
  );
}
