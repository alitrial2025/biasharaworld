"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ArrowUpRight,
  Check,
  ChevronDown,
  Compass,
  Globe,
  Landmark,
  ListChecks,
  ShieldCheck,
  Store,
  WalletCards,
} from "lucide-react";
import { Button, Modal } from "@/components/ui";
import { T } from "@/components/locale";
import { workspaceRequest } from "@/lib/workspace-request";
import type { Guide, GuideStep } from "@/lib/getting-started";
import "./setup-guide.css";

function destination(step: GuideStep) {
  return (
    "/dashboard/" +
    step.slug +
    (step.module ? "?module=" + encodeURIComponent(step.module) : "")
  );
}
const stepIcons: Record<string, typeof Compass> = {
  settings: Compass,
  verification: ShieldCheck,
  "company-verification": Landmark,
  "online-shop": Store,
  website: Globe,
  payments: WalletCards,
};
export function SetupGuide({
  businessId,
  industry,
}: {
  businessId: string;
  industry: string;
}) {
  const [guide, setGuide] = useState<Guide>();
  const [attempt, retry] = useState(0);
  const [failed, setFailed] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [tour, toggleTour] = useState(false);
  const [position, setPosition] = useState("");
  const key = "biashara.tour." + businessId + "." + industry;
  useEffect(() => {
    const abort = new AbortController();
    const params = new URLSearchParams(location.search);
    const show = params.get("setup") === "1";
    workspaceRequest<Guide>("/api/getting-started", undefined, abort.signal)
      .then((data) => {
        if (abort.signal.aborted || data.businessId !== businessId) return;
        setGuide(data);
        setFailed(false);
        if (show) setExpanded(true);
        try {
          setPosition(localStorage.getItem(key) || "");
        } catch {
          /* Storage is optional. */
        }
      })
      .catch(() => {
        if (!abort.signal.aborted) setFailed(true);
      });
    return () => abort.abort();
  }, [attempt, businessId, key]);

  function remember(slug: string) {
    setPosition(slug);
    try {
      localStorage.setItem(key, slug);
    } catch {
      /* Keep progress in memory. */
    }
  }
  if (failed)
    return (
      <div className="guide-bar" role="status">
        <T>Setup progress unavailable.</T>
        <Button variant="secondary" onClick={() => retry(attempt + 1)}>
          Retry
        </Button>
      </div>
    );
  if (!guide) return null;
  const { steps } = guide;
  const core = steps.filter((s) => !s.optional);
  const complete = core.filter((s) => s.done).length;
  const next = core.find((s) => !s.done);
  const index = Math.max(
    0,
    steps.findIndex((s) => s.slug === position),
  );
  const current = steps[index];
  const Icon = stepIcons[current.slug] ?? ListChecks;
  return (
    <section className="setup-guide" aria-label="Business setup">
      <div className="guide-bar">
        <span
          className="guide-progress"
          aria-hidden
          style={{
            background:
              "conic-gradient(#107654 " +
              (complete / core.length) * 100 +
              "%, #cfdfd5 0)",
          }}
        >
          <b>
            {complete}/{core.length}
          </b>
        </span>
        <div className="guide-copy">
          <h2>
            <T>{next ? "Finish setting up" : "Your workspace is ready"}</T>
          </h2>
          {next ? (
            <Link href={destination(next)}>
              <T>{next.title}</T> <ArrowUpRight size={15} />
            </Link>
          ) : (
            <p>
              <T>Review your settings anytime.</T>
            </p>
          )}
        </div>
        <button
          type="button"
          className="guide-tour"
          onClick={() => {
            remember(current.slug);
            toggleTour(true);
          }}
        >
          <Compass size={17} />
          <T>
            {position === "finished"
              ? "Replay tour"
              : position
                ? "Resume tour"
                : "Take the tour"}
          </T>
        </button>
        <button
          type="button"
          className="guide-list"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
        >
          <T>{expanded ? "Hide steps" : "View setup"}</T>
          <ChevronDown size={16} />
        </button>
      </div>
      {expanded && (
        <div className="guide-rows">
          {steps.map((step) => {
            const Symbol = step.done
              ? Check
              : (stepIcons[step.slug] ?? ListChecks);
            return (
              <Link
                key={step.slug}
                href={destination(step)}
                className={step.done ? "is-done" : ""}
              >
                <span className="guide-symbol">
                  <Symbol size={19} />
                </span>
                <span>
                  <strong>
                    <T>{step.title}</T>
                  </strong>
                  <small>
                    <T>{step.detail}</T>
                  </small>
                </span>
                <b>
                  <T>{step.status}</T>
                </b>
                <ArrowUpRight size={16} aria-hidden />
              </Link>
            );
          })}
          <div className="guide-foot">
            <T>Progress updates when you return here.</T>
            <button type="button" onClick={() => retry(attempt + 1)}>
              <T>Refresh progress</T>
            </button>
          </div>
        </div>
      )}
      <Modal
        open={tour}
        onClose={() => toggleTour(false)}
        title="Workspace tour"
      >
        <div className="tour-body">
          <div className="tour-track" aria-hidden>
            {steps.map((step, i) => (
              <span key={step.slug} data-reached={i <= index} />
            ))}
          </div>
          <div aria-live="polite" aria-atomic="true" className="tour-card">
            <Icon size={32} />
            <span>
              {index + 1} / {steps.length} · <T>{current.status}</T>
            </span>
            <h3>
              <T>{current.title}</T>
            </h3>
            <p>
              <T>{current.detail}</T>
            </p>
            <Link href={destination(current)} onClick={() => toggleTour(false)}>
              <T>Open this step</T> <ArrowUpRight size={16} />
            </Link>
          </div>
          <div className="tour-actions">
            <Button variant="ghost" onClick={() => toggleTour(false)}>
              Finish later
            </Button>
            {index > 0 && (
              <Button
                variant="secondary"
                onClick={() => remember(steps[index - 1].slug)}
              >
                Back
              </Button>
            )}
            <Button
              onClick={() => {
                if (index + 1 < steps.length) remember(steps[index + 1].slug);
                else {
                  remember("finished");
                  toggleTour(false);
                  setExpanded(true);
                }
              }}
            >
              {index + 1 === steps.length ? "Finish tour" : "Next"}
            </Button>
          </div>
        </div>
      </Modal>
    </section>
  );
}
