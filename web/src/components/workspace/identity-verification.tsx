"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Check, ShieldCheck } from "lucide-react";
import "./merchant-setup.css";
import { Button, PageHeading, SelectField } from "@/components/ui";
import { industryFor } from "@/lib/industries";
import { useDemo } from "@/lib/store";
import { supabase } from "@/lib/supabase";

type Status = { reason?:string; retry?:boolean;
  enabled: boolean;
  status?: string | null;
  checkedAt?: string | null;
  next?: string | null;
  requiresOwner?: boolean;
  needsStructure?: boolean;
  individual?: boolean;
  legalStructure?: "individual" | "registered_entity" | null;
  merchantStatus?:
    | "business_type_required"
    | "owner_identity_required"
    | "company_verification_required"
    | "verified";
  needsSupport?: boolean;
  starting?: boolean;
  kenyaRegistryPassed?: boolean;
  representativeReview?: "Pending" | "Approved" | "Declined" | null;
};
const restartable = new Set(["Expired", "Abandoned", "Kyc Expired"]);
type Action =
  | { action: "start" | "refresh" }
  | {
      action: "declare";
      legalStructure: NonNullable<Status["legalStructure"]>;
    };

async function requestVerification(
  company: boolean,
  action?: Action,
  signal?: AbortSignal,
): Promise<Status> {
  const {
    data: { session },
  } = await supabase().auth.getSession();
  if (!session) throw new Error("Sign in to continue.");
  const response = await fetch(
    company ? "/api/company-verification" : "/api/identity-verification",
    {
      method: action ? "POST" : "GET",
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        ...(action ? { "Content-Type": "application/json" } : {}),
      },
      body: action ? JSON.stringify(action) : undefined,
      signal,
    },
  );
  const result = await response.json();
  if (!response.ok)
    throw new Error(result.error || "Could not check verification.");
  return result;
}

export function IdentityVerificationPage({
  company = false,
}: {
  company?: boolean;
}) {
  const { state, store } = useDemo();
  const website =
    industryFor(state.profile.type, store.workspace?.siteKind).siteKind ===
    "website";
  const [attempt, retry] = useState(0);
  const owner = store.workspace?.role === "Owner";
  const businessId = store.workspace?.businessId;
  const [result, setResult] = useState<Status | null>(null);
  const [error, setError] = useState("");
  const [consent, setConsent] = useState(false);
  const [structure, setStructure] = useState<
    "" | NonNullable<Status["legalStructure"]>
  >("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!owner) return;
    const controller = new AbortController();
    async function load() {
      const status = await requestVerification(
        company,
        undefined,
        controller.signal,
      );
      if (!controller.signal.aborted) setError("");
      if (controller.signal.aborted) return;
      setResult(status);
      const params = new URLSearchParams(window.location.search);
      const returned = params.get("didit") === "return" || params.has("verificationSessionId") || params.has("session_id");
      if (returned && status.enabled && status.status && !status.needsSupport) {
        const updated = await requestVerification(
          company,
          { action: "refresh" },
          controller.signal,
        );
        if (!controller.signal.aborted) setResult(updated);
      }
    }
    load().catch((failure: Error) => {
      if (!controller.signal.aborted) setError(failure.message);
    });
    return () => controller.abort();
  }, [owner, businessId, company, attempt]);

  async function submit(action: Action) {
    setBusy(true);
    setError("");
    try {
      setResult(await requestVerification(company, action));
      if (action.action === "start") setConsent(false);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Could not check verification.",
      );
    } finally {
      setBusy(false);
    }
  }

  const ready =
    result?.enabled &&
    !result.requiresOwner &&
    !result.needsSupport &&
    !result.starting &&
    !result.needsStructure &&
    !result.individual &&
    (company || !!result.legalStructure);
  const verified = result?.merchantStatus === "verified";
  const ownerPassed =
    !company && result?.merchantStatus === "company_verification_required";
  const canStart =
    !verified &&
    !ownerPassed &&
    ready &&
    (!result.status || result.retry || restartable.has(result.status));
  const registered =
    result?.legalStructure === "registered_entity" ||
    structure === "registered_entity" ||
    (company && !result?.needsStructure && !result?.individual);
  const progress = [
    {
      title: "Legal structure",
      done: !!result?.legalStructure || !!(company && !result?.needsStructure),
    },
    {
      title: "Owner ID",
      done:
        verified || result?.merchantStatus === "company_verification_required",
    },
    ...(registered ? [{ title: "Organisation", done: verified }] : []),
  ];
  const title = company
    ? "Kenyan company verification"
    : "Owner identity verification";
  return (
    <>
      <PageHeading
        title={title}
        description={
          company
            ? "Check a registered company and your authority to act for it."
            : "Confirm your legal structure and identity before publishing your public page or receiving customer payments."
        }
      />
      {owner && result && (
        <ol className="verify-progress" aria-label="Verification steps">
          {progress.map((step, i) => (
            <li
              key={step.title}
              className={step.done ? "complete" : ""}
              aria-current={
                progress.findIndex((item) => !item.done) === i
                  ? "step"
                  : undefined
              }
            >
              <span>
                {step.done ? <Check size={16} aria-label="Completed" /> : i + 1}
              </span>
              {step.title}
            </li>
          ))}
        </ol>
      )}
      <section className="panel settings-panel verify-details">
        {!owner ? (
          <p>Ask the business owner to complete verification.</p>
        ) : (
          <>
            <Link className="text-link" href="/dashboard?setup=1">
              Back to business setup
            </Link>
            {!company &&
              result?.merchantStatus === "business_type_required" && (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (structure)
                      void submit({
                        action: "declare",
                        legalStructure: structure,
                      });
                  }}
                >
                  <SelectField
                    label="Legal structure"
                    value={structure}
                    onChange={(value) =>
                      setStructure(
                        value === "registered_entity" || value === "individual"
                          ? value
                          : "",
                      )
                    }
                    required
                  >
                    <option value="">Choose your legal structure</option>
                    <option value="individual">
                      Individual or sole proprietor
                    </option>
                    <option value="registered_entity">
                      Company or other registered entity
                    </option>
                  </SelectField>
                  <div className="merchant-note">
                    <ShieldCheck size={21} aria-hidden />
                    <div>
                      <strong>
                        {registered
                          ? "Company and representative checks"
                          : "Before you confirm"}
                      </strong>
                      <p>
                        {registered
                          ? "Have your registration documents ready. After your ID check, a reviewer will confirm your authority to represent the organisation."
                          : "If you trade as an individual or sole proprietor, you’ll need your own ID and a selfie."}
                      </p>
                      <p>Changing this choice later requires support.</p>
                    </div>
                  </div>
                  <Button type="submit" disabled={busy || !structure}>
                    Confirm legal structure
                  </Button>
                </form>
              )}
            {!company && result?.legalStructure && (
              <p>
                {result.legalStructure === "individual"
                  ? "Individual or sole proprietor"
                  : "Company or other registered entity"}
              </p>
            )}
            {!company &&
              result?.legalStructure === "registered_entity" &&
              !ownerPassed &&
              !verified && (
                <p>
                  After identity verification, you’ll need registration
                  documents and proof of your authority to represent the
                  organisation.
                </p>
              )}
            {result &&
              !result.enabled &&
              !verified &&
              !ownerPassed &&
              !result.needsStructure && (
                <p>
                  {title} is unavailable right now. You can keep working
                  privately. <Link href="/contact">Contact support</Link>
                </p>
              )}
            {result?.needsStructure && (
              <p>
                Declare your legal structure in{" "}
                <Link href="/dashboard/verification">
                  owner identity verification
                </Link>{" "}
                first.
              </p>
            )}
            {result?.individual && (
              <p>
                Individual and sole-proprietor businesses complete{" "}
                <Link href="/dashboard/verification">
                  owner identity verification
                </Link>
                .
              </p>
            )}
            {result?.requiresOwner && (
              <p>
                Complete{" "}
                <Link href="/dashboard/verification">
                  owner identity verification
                </Link>{" "}
                first.
              </p>
            )}
            {result?.needsSupport && (
              <p>
                <Link href="/contact">Contact support</Link> to update your
                verification session.
              </p>
            )}
            {result?.starting && (
              <p role="status">
                Your company session is being prepared. If this persists, <Link href="/contact">contact support</Link>.{" "}
                <button
                  type="button"
                  className="text-link"
                  onClick={() => retry(attempt + 1)}
                >
                  Reload status
                </button>
              </p>
            )}
            {ready && !verified && !ownerPassed && (
              <p role="status">
                {company ? "Didit session" : "Status"} ·{" "}
                {result.status ?? "Not started"}
              </p>
            )}
            {result?.checkedAt && <p>
              Last checked · <time dateTime={result.checkedAt}>{new Date(result.checkedAt).toLocaleString("en-KE", {
                dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Nairobi"
              })} EAT</time>
            </p>}
            {canStart && (
              <>
                <p>
                  {company
                    ? "For a company, have your Certificate of Incorporation and a current BRS official search (CR12) ready. Other registered entities need their registration evidence. Provide authorization if your role is unclear. Follow the secure submission instructions."
                    : "Didit collects and processes your ID and selfie for this check. BiasharaOS saves your verification reference and status."}
                </p>
                <p>
                  <Link href="/privacy">BiasharaOS privacy notice</Link> ·{" "}
                  <a href="https://didit.me/terms/privacy-policy">
                    Didit privacy policy
                  </a>
                </p>
                <label>
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={(event) => setConsent(event.target.checked)}
                  />{" "}
                  I agree to continue to Didit for{" "}
                  {company ? "company" : "identity"} verification.
                </label>
                <Button
                  disabled={busy || !consent}
                  onClick={() => void submit({ action: "start" })}
                >
                  Start verification
                </Button>
              </>
            )}
            {!verified && !ownerPassed && result?.next && (
              <Button href={result.next}>Continue on Didit</Button>
            )}
            {ready && result.status && (
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => void submit({ action: "refresh" })}
              >
                {!result.next &&
                [
                  "Not Started",
                  "In Progress",
                  "Awaiting User",
                  "Resubmitted",
                ].includes(result.status)
                  ? "Resume verification"
                  : "Refresh status"}
              </Button>
            )}
            {result?.status === "Declined" && (
              <p>
                {result.reason || "Your verification was declined."} {result.retry && "You can submit a new check."} <Link href="/dashboard/centre">Ask for a review</Link>
              </p>
            )}
            {ownerPassed && (
              <>
                <p>
                  Your identity check passed. Next, verify the organisation and
                  your authority to represent it.
                </p>
                <Button href="/dashboard/company-verification">
                  Verify organisation
                </Button>
              </>
            )}
            {verified && (
              <>
                <p role="status">Merchant verification passed.</p>
                <div className="button-row">
                  <Button
                    href={
                      website ? "/dashboard/website" : "/dashboard/online-shop"
                    }
                  >
                    {website ? "Set up your website" : "Set up your shop"}
                  </Button>
                  <Button variant="secondary" href="/dashboard/payments">
                    Set up payments
                  </Button>
                </div>
              </>
            )}
            {company &&
              result?.status === "Approved" &&
              !result.kenyaRegistryPassed && (
                <p>The Kenyan registry check needs support review.</p>
              )}
            {result?.representativeReview === "Pending" && (
              <p>
                The Kenyan registry check passed. A reviewer will check your
                authority to represent the company.
              </p>
            )}
            {result?.representativeReview === "Approved" && (
              <p>Company and representative verification passed.</p>
            )}
            {result?.representativeReview === "Declined" && (
              <p>
                The representative review was declined. Contact support to
                request a review.
              </p>
            )}
            {!result && !error && <p role="status">Checking verification…</p>}
            {error && (
              <p role="alert">
                {error}{" "}
                <Button
                  variant="secondary"
                  disabled={busy}
                  onClick={() => retry(attempt + 1)}
                >
                  Reload status
                </Button>
              </p>
            )}
          </>
        )}
      </section>
    </>
  );
}
