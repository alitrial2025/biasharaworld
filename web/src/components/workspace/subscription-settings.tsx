"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { T } from "@/components/locale";
import { Button, SelectField } from "@/components/ui";
import { subscriptionPlan, subscriptionPlanId, type SubscriptionPlanId, type SubscriptionResponse } from "@/lib/subscription-plans";
import { workspaceRequest } from "@/lib/workspace-request";

const path = "/api/subscription";

export function SubscriptionSettings({ owner, preferred }: { owner: boolean; preferred?: SubscriptionPlanId }) {
  const [result, setResult] = useState<SubscriptionResponse>();
  const [selected, setSelected] = useState<SubscriptionPlanId>("starter");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saving, setSaving] = useState(false);
  const [revision, setRevision] = useState(0);
  const write = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void workspaceRequest<SubscriptionResponse>(path, undefined, controller.signal)
      .then((response) => {
        if (controller.signal.aborted) return;
        setResult(response);
        setSelected(preferred ?? response.subscription.requestedPlan ?? response.subscription.activePlan ?? "starter");
      })
      .catch((failure: Error) => { if (!controller.signal.aborted) setError(failure.message); });
    return () => controller.abort();
  }, [revision, preferred]);
  useEffect(() => () => write.current?.abort(), []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (write.current) return;
    const controller = new AbortController();
    write.current = controller;
    setSaving(true);
    setNotice("");
    setError("");
    try {
      const response = await workspaceRequest<SubscriptionResponse>(path, { plan: selected }, controller.signal);
      if (controller.signal.aborted) return;
      setResult(response);
      setNotice("Plan preference saved.");
    } catch (failure) {
      if (!controller.signal.aborted) setError(failure instanceof Error ? failure.message : "Could not save your plan preference.");
    } finally {
      if (write.current === controller) write.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  }

  const subscription = result?.subscription;
  const option = subscriptionPlan(selected);

  return (
    <>
      {owner && <Link className="text-link" href="/dashboard?setup=1">Continue business setup</Link>}
      <div className="panel-heading"><div>
        <h2><T>Plan & billing</T></h2>
        <p><T>Plans are shared across business types.</T></p>
      </div></div>
      {!result && !error && <p role="status"><T>Loading subscription plan…</T></p>}
      {error && <p role="alert" className="operation-error"><T>{error}</T></p>}
      {!result && error && <Button onClick={() => { setError(""); setRevision(value => value + 1); }} variant="secondary"><T>Retry</T></Button>}
      {subscription && <div className="current-plan">
        <h3><T>{subscription.status === "pilot" ? "Pilot access" : subscription.status === "expired" ? "Starter access" : subscription.activePlan && subscriptionPlan(subscription.activePlan).label}</T></h3>
        {subscription.status === "pilot" && <p><T>Current workspace access continues during the pilot.</T></p>}
        {subscription.status === "expired" && <p><T>Your paid term ended. Existing records stay available.</T></p>}
        {subscription.status === "active" && subscription.periodEndsAt && <p>
          <T>Current term ends</T>{" "}<time dateTime={subscription.periodEndsAt}>{new Intl.DateTimeFormat("en-KE", {
            dateStyle: "medium", timeZone: "Africa/Nairobi",
          }).format(new Date(subscription.periodEndsAt))}</time>.
        </p>}
        {subscription.requestedPlan && <p><T>Requested plan</T>{" · "}{subscriptionPlan(subscription.requestedPlan).label}</p>}
      </div>}
      {result && owner && <form onSubmit={save}>
        <SelectField label="Preferred plan" value={selected} onChange={value => {
          const plan = subscriptionPlanId(value);
          if (plan && !saving) setSelected(plan);
        }}>
          {result.plans.map(plan => <option key={plan.id} value={plan.id}>{plan.label}</option>)}
        </SelectField>
        <p><T>{`KES ${option.monthlyKes.toLocaleString("en-KE")} per month · ${option.branchLimit} ${option.branchLimit === 1 ? "branch" : "branches"} · ${option.teamLimit} ${option.teamLimit === 1 ? "team seat" : "team seats"}`}</T></p>
        <p><T>Prices are proposed. Saving a preference does not charge you or change your access.</T></p>
        <div className="button-row">
          <Button type="submit" disabled={saving || selected === subscription?.requestedPlan}><T>{saving ? "Saving…" : "Save plan preference"}</T></Button>
          <Button href="/pricing" variant="secondary"><T>Compare plans</T></Button>
        </div>
      </form>}
      {result && !owner && <p><T>The business owner can change the plan preference.</T>{" "}<Link href="/pricing"><T>Compare plans</T></Link></p>}
      {notice && <p role="status"><T>{notice}</T></p>}
    </>
  );
}
