"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { industries } from "@/lib/industries";
import { customerReturn } from "@/lib/storefront";
import { subscriptionPlanId } from "@/lib/subscription-plans";
import { supabase } from "@/lib/supabase";

const expired =
  "This link expired or could not be verified in this browser. Try signing in or request a new reset link.";

export default function Callback() {
  const [error, setError] = useState("");
  const [nextQuery, setNextQuery] = useState("");
  const [recovery, setRecovery] = useState(false);

  useEffect(() => {
    let active = true;
    async function confirm() {
      const params = new URLSearchParams(location.search);
      const destination = customerReturn(params.get("next"));
      const plan = subscriptionPlanId(params.get("plan"));
      const industry = industries.find(
        (i) => i.id === params.get("industry"),
      )?.id;
      const query = destination
        ? "?next=" + encodeURIComponent(destination)
        : plan
          ? "?plan=" + plan
          : industry
            ? "?industry=" + industry
            : "";
      const isRecovery = params.get("intent") === "recovery";
      try {
        if (
          params.has("error") ||
          params.has("error_code") ||
          params.has("error_description")
        )
          throw new Error(expired);
        const { data, error } = await supabase().auth.getSession();
        if (error || !data.session) throw new Error(expired);
        if (active)
          location.replace(
            isRecovery
              ? "/reset-password" + query
              : destination ||
                  (plan || industry ? "/onboarding" + query : "/dashboard"),
          );
      } catch {
        if (!active) return;
        setNextQuery(query);
        setRecovery(isRecovery);
        setError(expired);
      }
    }
    void confirm();
    return () => {
      active = false;
    };
  }, []);

  return (
    <main id="main-content" className="container section">
      <h1>
        {error ? "Account link needs attention" : "Confirming your account…"}
      </h1>
      {error && (
        <>
          <p role="alert">{error}</p>
          <div className="button-row">
            <Link href={"/login" + nextQuery}>Return to sign in</Link>
            {recovery && (
              <Link href={"/forgot-password" + nextQuery}>
                Request a new reset link
              </Link>
            )}
          </div>
        </>
      )}
    </main>
  );
}
