"use client";
import { Button } from "@/components/ui";
export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <main className="error-page" id="main-content" tabIndex={-1}>
      <h1>We couldn’t load this page</h1>
      <p>Try loading it again.</p>
      <Button onClick={retry}>Try again</Button>
      <Button href="/" variant="secondary">
        Back to home
      </Button>
    </main>
  );
}
