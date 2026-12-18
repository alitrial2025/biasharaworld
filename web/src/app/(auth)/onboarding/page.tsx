import { OnboardingPage } from "@/components/auth";
export const metadata = { title: "Make it yours" };
export default async function Page({ searchParams }: { searchParams: Promise<{ plan?: string; next?: string; industry?: string }> }) {
  const {plan,next,industry}=await searchParams;
  return <OnboardingPage plan={plan} next={next} industry={industry} />;
}
