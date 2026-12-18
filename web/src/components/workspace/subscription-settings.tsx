"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { T } from "@/components/locale";
import { Button, SelectField } from "@/components/ui";
import {
  subscriptionPlan,
  subscriptionPlanId,
  type SubscriptionPlanId,
  type SubscriptionResponse,
} from "@/lib/subscription-plans";
import { workspaceRequest } from "@/lib/workspace-request";

const path = "/api/subscription";

export function SubscriptionSettings({
  owner,
  preferred,
}: {
  owner: boolean;
  preferred?: SubscriptionPlanId;
}) {
  const [result, setResult] = useState<SubscriptionResponse>();
  const [selected, setSelected] = useState<SubscriptionPlanId>("starter");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [revision, setRevision] = useState(0);
  const write = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void workspaceRequest<SubscriptionResponse>(
      path,
      undefined,
      controller.signal,
    )
      .then(async (response) => {
        if (controller.signal.aborted) return;
        setResult(response);
        setSelected(
          response.billing?.pending?.plan ??
            preferred ??
            response.subscription.requestedPlan ??
            response.subscription.activePlan ??
            "starter",
        );
        if (
          owner &&
          response.billing?.pending &&
          new URLSearchParams(window.location.search).has("reference")
        ) {
          setSaving(true);
          try {
            const latest = await workspaceRequest<SubscriptionResponse>(
              path,
              { action: "refresh" },
              controller.signal,
            );
            if (!controller.signal.aborted) setResult(latest);
          } finally {
            if (!controller.signal.aborted) setSaving(false);
          }
        }
      })
      .catch((failure: Error) => {
        if (!controller.signal.aborted) setError(failure.message);
      });
    return () => controller.abort();
  }, [revision, preferred, owner]);
  useEffect(() => () => write.current?.abort(), []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    await change("request");
  }

  async function change(action: "request" | "checkout" | "refresh") {
    if (write.current || saving || !result) return;
    const controller = new AbortController();
    write.current = controller;
    setSaving(true);
    setNotice("");
    setError("");
    try {
      const input =
        action === "request"
          ? { plan: selected }
          : action === "refresh"
            ? { action }
            : {
                action,
                plan: result.billing?.pending?.plan ?? selected,
                periodEndsAt: result.subscription.periodEndsAt,
              };
      const response = await workspaceRequest<SubscriptionResponse>(
        path,
        input,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      setResult(response);
      if (action === "checkout") {
        const url = new URL(response.checkoutUrl ?? "");
        if (
          url.origin !== "https://checkout.paystack.com" ||
          url.username ||
          url.password
        )
          throw new Error("Could not confirm the checkout destination.");
        window.location.assign(url.href);
      } else
        setNotice(
          action === "request"
            ? "Plan preference saved."
            : response.billing?.pending
              ? "Payment is still pending."
              : "Subscription status updated.",
        );
    } catch (failure) {
      if (!controller.signal.aborted)
        setError(
          failure instanceof Error
            ? failure.message
            : "Could not save your plan preference.",
        );
    } finally {
      if (write.current === controller) write.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  }

  const subscription = result?.subscription;
  const option = {
    ...subscriptionPlan(selected),
    ...result?.plans.find((plan) => plan.id === selected),
  };
  const billing = result?.billing;
  const pending = billing?.pending;
  const paid = billing?.lastPayment;
  const changeBlocked =
    subscription?.status === "active" &&
    !!subscription.periodEndsAt &&
    subscription.activePlan !== selected;

  return (
    <>
      {owner && (
        <Link className="text-link" href="/dashboard?setup=1">
          Continue business setup
        </Link>
      )}
      <div className="panel-heading">
        <div>
          <h2>
            <T>Plan & billing</T>
          </h2>
          <p>
            <T>One plan covers your business on web and Android.</T>
          </p>
        </div>
      </div>
      {!result && !error && (
        <p role="status">
          <T>Loading subscription plan…</T>
        </p>
      )}
      {error && (
        <p role="alert" className="operation-error">
          <T>{error}</T>
        </p>
      )}
      {!result && error && (
        <Button
          onClick={() => {
            setError("");
            setRevision((value) => value + 1);
          }}
          variant="secondary"
        >
          <T>Retry</T>
        </Button>
      )}
      {subscription && (
        <div className="current-plan">
          <h3>
            <T>
              {subscription.status === "pilot"
                ? subscription.trialEndsAt
                  ? subscription.bonus?"Extended Growth access":"Growth trial"
                  : "Pilot access"
                : subscription.status === "expired"
                  ? "Starter access"
                  : subscription.activePlan &&
                    subscriptionPlan(subscription.activePlan).label}
            </T>
          </h3>
          {subscription.status === "pilot" && (
            <p>
              {subscription.trialEndsAt ? (
                <>
                  {subscription.bonus?"Extended Growth access":"Growth trial"} ends{" "}
                  <time dateTime={subscription.trialEndsAt}>
                    {new Date(subscription.trialEndsAt).toLocaleString(
                      "en-KE",
                      {
                        timeZone: "Africa/Nairobi",
                        dateStyle: "medium",
                        timeStyle: "short",
                      },
                    )}
                  </time>{" "}
                  EAT. Starter limits follow. No automatic charges.
                </>
              ) : (
                <T>Current workspace access continues during the pilot.</T>
              )}
            </p>
          )}
          {subscription.status === "expired" && (
            <p>
              <T>Your term ended. Existing records stay available.</T>
            </p>
          )}
          {subscription.status === "active" && subscription.periodEndsAt && (
            <p>
              <T>Current term ends</T>{" "}
              <time dateTime={subscription.periodEndsAt}>
                {new Intl.DateTimeFormat("en-KE", {
                  dateStyle: "medium",
                  timeZone: "Africa/Nairobi",
                }).format(new Date(subscription.periodEndsAt))}
              </time>
              .
            </p>
          )}
          {subscription.requestedPlan && (
            <p>
              <T>Requested plan</T>
              {" · "}
              {subscriptionPlan(subscription.requestedPlan).label}
            </p>
          )}
          {paid && (
            <p>
              Last payment · {subscriptionPlan(paid.plan).label} · KES{" "}
              {(paid.amountMinor / 100).toLocaleString("en-KE")} ·{" "}
              {new Date(paid.paidAt).toLocaleDateString("en-KE", {
                timeZone: "Africa/Nairobi",
              })}
            </p>
          )}
        </div>
      )}
      {result && owner && (
        <form onSubmit={save}>
          <SelectField
            label="Preferred plan"
            value={selected}
            onChange={(value) => {
              const plan = subscriptionPlanId(value);
              if (plan && !saving) setSelected(plan);
            }}
          >
            {result.plans.map((plan) => (
              <option key={plan.id} value={plan.id}>
                {plan.label}
              </option>
            ))}
          </SelectField>
          <p>
            <T>{`KES ${option.monthlyKes.toLocaleString("en-KE")} per month · ${option.branchLimit} ${option.branchLimit === 1 ? "branch" : "branches"} · ${option.teamLimit} ${option.teamLimit === 1 ? "team seat" : "team seats"}`}</T>
          </p>
          {billing?.enabled ? (
            <div className="plan-checkout">
              <h3>{billing.test ? "Test checkout" : "Pay for BiasharaOS"}</h3>
              <p>
                One calendar month through Paystack. No automatic renewal. Shop
                payments stay separate.
              </p>
              {pending ? (
                <>
                  <p role="status">
                    {subscriptionPlan(pending.plan).label} · KES{" "}
                    {(pending.amountMinor / 100).toLocaleString("en-KE")}{" "}
                    pending. Check the status if you already paid.
                  </p>
                  {!pending.ready && (
                    <p>
                      Checkout has not been confirmed. If this persists,{" "}
                      <Link href="/contact?topic=billing">contact support</Link>{" "}
                      before paying again.
                    </p>
                  )}
                </>
              ) : changeBlocked ? (
                <p>
                  Choose a different paid plan after your current term ends.
                </p>
              ) : !option.monthlyKes ? (
                <p>
                  Starter is free. Saving a preference keeps your current
                  access.
                </p>
              ) : null}
              <div className="button-row">
                {pending?.ready ||
                (!pending && !!option.monthlyKes && !changeBlocked) ? (
                  <Button
                    disabled={saving}
                    onClick={() => void change("checkout")}
                  >
                    {pending
                      ? "Resume checkout"
                      : `Pay KES ${option.monthlyKes.toLocaleString("en-KE")} for ${option.label}`}
                  </Button>
                ) : null}
                <Button
                  disabled={saving}
                  variant="secondary"
                  onClick={() => void change("refresh")}
                >
                  Check payment status
                </Button>
              </div>
            </div>
          ) : null}
          <p>
            <T>
              {billing?.enabled
                ? "Saving a preference does not charge you or change your access."
                : "Paid checkout is unavailable. Saving a preference does not charge you or change your access."}
            </T>
          </p>
          <div className="button-row">
            <Button
              type="submit"
              disabled={saving || selected === subscription?.requestedPlan}
            >
              <T>{saving ? "Saving…" : "Save plan preference"}</T>
            </Button>
            <Button href="/pricing" variant="secondary">
              <T>Compare plans</T>
            </Button>
            {!billing?.enabled && (
              <Link className="text-link" href="/contact?topic=billing">
                Ask about billing
              </Link>
            )}
          </div>
        </form>
      )}
      {result && !owner && (
        <p>
          <T>The business owner can change the plan preference.</T>{" "}
          <Link href="/pricing">
            <T>Compare plans</T>
          </Link>
        </p>
      )}
      {notice && (
        <p role="status">
          <T>{notice}</T>
        </p>
      )}
    </>
  );
}
