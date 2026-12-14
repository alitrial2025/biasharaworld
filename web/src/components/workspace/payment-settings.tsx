"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button, Field, PageHeading, SelectField } from "@/components/ui";
import type { DirectPaymentMethod } from "@/lib/direct-payments";
import { WalletCards } from "lucide-react";
import "./merchant-setup.css";
import { industryFor } from "@/lib/industries";
import { useDemo } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import { workspaceRequest } from "@/lib/workspace-request";

type Settlement = {
  status:
    | "unavailable"
    | "verification_required"
    | "unconnected"
    | "review"
    | "pending"
    | "connected";
  verification?:
    | "verified"
    | "business_type_required"
    | "owner_identity_required"
    | "company_verification_required";
  banks?: { code: string; name: string }[];
  bankName?: string;
  lastFour?: string;
};
async function settlementRequest(
  input?: { bankCode: string; accountNumber: string },
  signal?: AbortSignal,
): Promise<Settlement> {
  const {
    data: { session },
  } = await supabase().auth.getSession();
  if (!session) throw new Error("Sign in to continue.");
  const response = await fetch("/api/payments/settlement", {
    method: input ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      ...(input ? { "Content-Type": "application/json" } : {}),
    },
    body: input ? JSON.stringify(input) : undefined,
    signal,
  });
  const result = await response.json();
  if (!response.ok)
    throw new Error(result.error || "Could not check settlement setup.");
  return result;
}

const directMethodTypes = [
  { type: "mpesa_till", label: "M-Pesa Buy Goods", identifier: "Till number" },
  {
    type: "mpesa_paybill",
    label: "M-Pesa Paybill",
    identifier: "Paybill number",
  },
  {
    type: "bank_transfer",
    label: "Bank transfer",
    identifier: "Bank account number",
  },
] as const;

function DirectPaymentsPanel() {
  const [methods, setMethods] = useState<DirectPaymentMethod[] | null>(null);
  const [enabled, setEnabled] = useState<DirectPaymentMethod["type"][]>([]);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const pendingSave = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    workspaceRequest<{ methods: DirectPaymentMethod[] }>(
      "/api/payments/direct",
      undefined,
      controller.signal,
    )
      .then(({ methods }) => {
        if (controller.signal.aborted) return;
        setEnabled(methods.map(({ type }) => type));
        setMethods(methods);
      })
      .catch((failure: Error) => {
        if (!controller.signal.aborted) setError(failure.message);
      });
    return () => controller.abort();
  }, [loadAttempt]);
  useEffect(() => () => pendingSave.current?.abort(), []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pendingSave.current) return;
    const fields = new FormData(event.currentTarget);
    const field = (type: string, name: string) =>
      String(fields.get(`${type}-${name}`) ?? "").trim();
    const nextMethods: DirectPaymentMethod[] = enabled.map((type) => {
      const common = {
        recipient: field(type, "recipient"),
        number: field(type, "number"),
      };
      if (type === "mpesa_paybill")
        return { ...common, type, account: field(type, "account") };
      if (type === "bank_transfer")
        return { ...common, type, bank: field(type, "bank") };
      return { ...common, type };
    });
    setError("");
    setSaved(false);
    setSaving(true);
    const controller = new AbortController();
    pendingSave.current = controller;
    try {
      const result = await workspaceRequest<{ methods: DirectPaymentMethod[] }>(
        "/api/payments/direct",
        { methods: nextMethods },
        controller.signal,
      );
      if (!controller.signal.aborted) {
        setMethods(result.methods);
        setSaved(true);
      }
    } catch (failure) {
      if (!controller.signal.aborted) {
        setError(
          failure instanceof Error
            ? failure.message
            : "Could not save the payment methods.",
        );
      }
    } finally {
      pendingSave.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  }

  return (
    <section
      className="panel settings-panel workspace-stack"
      aria-labelledby="direct-payments-heading"
    >
      <h2 id="direct-payments-heading">Direct payments</h2>
      <p>
        Use the registered recipient name and double-check each number.
        Customers see these details when paying for delivered orders.
      </p>
      {methods === null ? (
        error ? (
          <Button
            variant="secondary"
            onClick={() => {
              setError("");
              setLoadAttempt((attempt) => attempt + 1);
            }}
          >
            Retry
          </Button>
        ) : (
          <p role="status">Loading payment methods…</p>
        )
      ) : (
        <form className="workspace-stack" onSubmit={save}>
          {directMethodTypes.map(({ type, label, identifier }) => {
            const active = enabled.includes(type);
            const method = methods.find((method) => method.type === type);
            return (
              <div className="payment-method-fields workspace-stack" key={type}>
                <label className="payment-method-toggle">
                  <input
                    type="checkbox"
                    checked={active}
                    disabled={saving}
                    onChange={(event) => {
                      const checked = event.currentTarget.checked;
                      setEnabled((current) =>
                        checked
                          ? [...current, type]
                          : current.filter((value) => value !== type),
                      );
                      setSaved(false);
                    }}
                  />{" "}
                  {label}
                </label>
                {active && (
                  <div
                    className="workspace-stack"
                    onChange={() => setSaved(false)}
                  >
                    <Field
                      label={`${label} recipient name`}
                      name={`${type}-recipient`}
                      defaultValue={method?.recipient}
                      autoComplete="off"
                      maxLength={100}
                      required
                      disabled={saving}
                    />
                    {type === "bank_transfer" && (
                      <Field
                        label="Bank name"
                        name={`${type}-bank`}
                        defaultValue={method?.type === type ? method.bank : ""}
                        autoComplete="off"
                        maxLength={100}
                        required
                        disabled={saving}
                      />
                    )}
                    <Field
                      label={identifier}
                      name={`${type}-number`}
                      defaultValue={method?.number}
                      inputMode="numeric"
                      pattern={
                        type === "bank_transfer" ? "[0-9]{6,24}" : "[0-9]{4,12}"
                      }
                      maxLength={type === "bank_transfer" ? 24 : 12}
                      autoComplete="off"
                      required
                      disabled={saving}
                    />
                    {type === "mpesa_paybill" && (
                      <Field
                        label="Paybill account reference"
                        name={`${type}-account`}
                        defaultValue={
                          method?.type === type ? method.account : ""
                        }
                        autoComplete="off"
                        maxLength={50}
                        required
                        disabled={saving}
                      />
                    )}
                  </div>
                )}
              </div>
            );
          })}
          <Button type="submit" disabled={saving}>
            {saving ? "Saving…" : "Save payment methods"}
          </Button>
        </form>
      )}
      {saved && <p role="status">Direct payment methods saved.</p>}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}

export function PaymentSettingsPage() {
  const { state, store } = useDemo();
  const website =
    industryFor(state.profile.type, store.workspace?.siteKind).siteKind ===
    "website";
  const owner = store.workspace?.role === "Owner";
  const businessId = store.workspace?.businessId;
  const [settlement, setSettlement] = useState<Settlement | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!owner) return;
    const controller = new AbortController();
    settlementRequest(undefined, controller.signal)
      .then(setSettlement)
      .catch((failure: Error) => {
        if (!controller.signal.aborted) setError(failure.message);
      });
    return () => controller.abort();
  }, [businessId, owner]);

  async function update(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    const form = event?.currentTarget;
    const fields = form && new FormData(form);
    const input = fields
      ? {
          bankCode: String(fields.get("bank") ?? ""),
          accountNumber: String(fields.get("account") ?? "").trim(),
        }
      : undefined;

    setError("");
    setBusy(true);
    try {
      setSettlement(await settlementRequest(input));
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Could not check settlement setup.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeading
        title="Receive payments"
        description="Set where customers pay for delivered orders."
      >
        {owner && (
          <Button href="/dashboard/payment-activity" variant="secondary">
            Payment activity
          </Button>
        )}
      </PageHeading>
      {owner && (
        <section className="payment-intro">
          <Link href="/dashboard?setup=1" className="text-link">
            Back to business setup
          </Link>
          {website && (
            <p>
              Your website works without payment setup. These methods apply only
              to delivered orders.
            </p>
          )}
          <div className="merchant-note">
            <WalletCards size={22} aria-hidden />
            <div>
              <strong>Choose how you confirm payments</strong>
              <p>
                With <a href="#direct-payments-heading">direct transfers</a>,
                you check the funds yourself. For{" "}
                <a href="#online-checkout">automatic confirmation</a>, connect a
                settlement account and leave direct methods off.
              </p>
            </div>
          </div>
          {settlement?.verification &&
            settlement.verification !== "verified" && (
              <p>
                You can save direct methods now. Complete{" "}
                <Link
                  className="text-link"
                  href={
                    settlement.verification === "company_verification_required"
                      ? "/dashboard/company-verification"
                      : "/dashboard/verification"
                  }
                >
                  merchant verification
                </Link>{" "}
                before customers can use them.
              </p>
            )}
        </section>
      )}
      {owner && <DirectPaymentsPanel key={businessId} />}
      <section className="panel settings-panel">
        <h2 id="online-checkout">Online checkout</h2>
        {!owner && (
          <p>
            Ask the business owner to manage payment methods and settlement.
          </p>
        )}
        {owner && !settlement && !error && (
          <p role="status">Checking settlement setup…</p>
        )}
        {settlement?.status === "unavailable" && (
          <p>
            Online checkout is unavailable right now. You can still set up
            direct transfers above.
          </p>
        )}
        {settlement?.status === "verification_required" && (
          <p>Complete verification before connecting a settlement account.</p>
        )}
        {settlement?.status === "unconnected" && (
          <form onSubmit={update}>
            <SelectField name="bank" label="Settlement bank" required>
              <option value="">Choose your bank</option>
              {settlement.banks?.map((bank) => (
                <option key={bank.code} value={bank.code}>
                  {bank.name}
                </option>
              ))}
            </SelectField>
            <Field
              name="account"
              label="Bank account number"
              type="password"
              inputMode="numeric"
              autoComplete="off"
              required
              pattern="[0-9]{6,24}"
              maxLength={24}
            />
            <p>
              Paystack receives these details for verification and settlement.
              BiasharaOS saves the bank name and last four digits.
            </p>
            <Button type="submit" disabled={busy || !settlement.banks?.length}>
              Connect bank account
            </Button>
          </form>
        )}
        {settlement?.bankName && (
          <p>
            {settlement.bankName} · ending {settlement.lastFour}
          </p>
        )}
        {settlement?.status === "review" && (
          <p role="status">Bank setup has not been confirmed. Check again shortly. If this persists, <Link href="/contact">contact support</Link> before resubmitting.</p>
        )}
        {settlement?.status === "pending" && (
          <p role="status">
            Paystack must verify the account before customers can pay online.
          </p>
        )}
        {settlement?.status === "connected" && (
          <p role="status">
            Settlement account verified. Card and M-Pesa checkout is offered for
            delivered orders when no direct payment methods are enabled.
          </p>
        )}
        {owner && (
          <Button
            variant="secondary"
            disabled={busy}
            onClick={() => void update()}
          >
            Check settlement status
          </Button>
        )}
        {error && <p role="alert">{error}</p>}
      </section>
    </>
  );
}
