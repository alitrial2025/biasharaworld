import { OnboardingPage } from "@/components/auth";
export const metadata = { title: "Make it yours" };
export default async function Page({ searchParams }: { searchParams: Promise<{ plan?: string }> }) {
  return <OnboardingPage plan={(await searchParams).plan} />;
}
