"use client";
import { T } from "@/components/locale";
import Link from "next/link";
import { PageHeading } from "@/components/ui";
export function CheckoutHeading() {
  return (
    <>
      <Link href="/dashboard/sales" className="back-link">
        <T>← Back to sales</T>
      </Link>
      <PageHeading
        title="New sale"
        description="Select products or scan a barcode to start a sale."
      />
    </>
  );
}
