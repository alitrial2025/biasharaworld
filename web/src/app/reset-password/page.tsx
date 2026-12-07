import { PasswordResetPage } from "@/components/auth";

export const metadata = { title: "Choose a new password" };

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return <PasswordResetPage next={next} />;
}
