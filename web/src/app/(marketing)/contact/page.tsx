import type { Metadata } from "next";
import { ContactPage } from "@/components/marketing/pages";
export const metadata: Metadata = { title: "Let’s talk business" };
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ topic?: string }>;
}) {
  const { topic } = await searchParams;
  return (
    <ContactPage
      topic={
        topic === "privacy"
          ? "Privacy and account deletion"
          : topic === "billing"
            ? "Plans and billing"
            : undefined
      }
    />
  );
}
