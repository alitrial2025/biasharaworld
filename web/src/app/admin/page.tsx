"use client";
import { useState, useEffect, type ReactNode, type FormEvent } from "react";
import Link from "next/link";
import { industries } from "@/lib/industries";
import { useDemo } from "@/lib/store";
import { accountApi, type Centre } from "@/lib/centre";
import { Authenticator } from "@/components/security";
type Campaign = {
  id: string;
  slug: string;
  sponsor: string;
  capacity: number;
  redeemed: number;
  activated: number | null;
  codes: number;
  enabled: boolean;
  expires_at: string;
};
type Overview = {
  stats: Record<string, number>;
  accounts: {
    id: string;
    email: string;
    reason?: string;
    last_sign_in_at: string;
  }[];
  businesses: {
    id: string;
    name: string;
    industry: string;
    owner_id: string;
    hold?: string;
    identity: string;
    company: string;
    kyc: string;
    kyb: string;
    registry: boolean;
    active_plan: string;
    requested_plan: string;
    period_ends_at: string;
    growth_trial_ends_at: string;
    bonus_ends_at: string | null;
  }[];
  cases: (Centre["cases"][number] & {
    requester: string;
    business_id: string;
  })[];
  referrals: { business_id: string; referrer: string }[];
  inbox: {
    id: string;
    name: string;
    email: string;
    business: string;
    topic: string;
    message: string;
    created_at: string;
  }[];
  campaigns: Campaign[];
  rules: { industry: string; feature: string }[];
  notices: {
    id: string;
    industry: string;
    message: string;
    expires_at: string;
  }[];
  costs: { category: string; month: string; kes: number }[];
  audit: {
    id: number;
    actor: string;
    action: string;
    subject: string;
    note: string;
    created_at: string;
  }[];
};
const date = (s?: string | null) =>
  s ? new Date(s).toLocaleDateString("en-GB") : "—";
const tabs = [
  "Overview",
  "Accounts",
  "Businesses",
  "Support",
  "Public enquiries",
  "Sponsors",
  "Referrals",
  "Announcements",
  "Features",
  "Costs",
  "Audit",
];
const options = industries.map((i) => (
  <option key={i.id} value={i.id}>
    {i.label}
  </option>
));
const note = (
  <textarea
    name="note"
    placeholder="Reason for change"
    required
    minLength={4}
    maxLength={600}
    aria-label="Reason for change"
  />
);
const days = (value = 14, max = 365) => (
  <label>
    Days
    <input
      type="number"
      defaultValue={value}
      name="days"
      min={1}
      max={max}
      required
    />
  </label>
);
function report(c: Campaign) {
  const csv =
    "campaign,capacity,redeemed,activated_after_first_update,expires\r\n" +
    [
      c.slug,
      c.capacity,
      c.redeemed,
      c.activated ?? "withheld",
      c.expires_at.slice(0, 10),
    ].join(",");
  return (
    <a
      href={"data:text/csv;charset=utf-8," + encodeURIComponent(csv)}
      download={c.slug + "-impact.csv"}
    >
      Aggregate report ↓
    </a>
  );
}
export default function Platform() {
  const { store } = useDemo();
  return <PlatformSession key={store.sessionKey} />;
}
function PlatformSession() {
  const { store } = useDemo(),
    [tab, choose] = useState(tabs[0]),
    [overview, show] = useState<Overview>(),
    [busy, wait] = useState(false),
    [message, say] = useState(""),
    [code, expose] = useState(""),
    [query, search] = useState(""),
    [eligible, allow] = useState(false);
  const id = store.workspace?.businessId,
    ready = store.authenticated && store.ready;
  useEffect(() => {
    let current = true;
    if (ready)
      accountApi()
        .then((d) => {
          if (!current) return;
          if (d.operator && !d.factor) {
            allow(true);
            return;
          }
          if (!d.canAdmin) throw Error("Administrator access required.");
          return accountApi<Overview>(undefined, "/api/platform").then(
            (data) => {
              if (current) show(data);
            },
          );
        })
        .catch((e) => {
          if (current) say(e.message);
        });
    return () => {
      current = false;
    };
  }, [ready, id]);
  async function refresh(term = query) {
    const result = await accountApi<Overview>(
      undefined,
      "/api/platform?q=" + encodeURIComponent(term),
    );
    search(term);
    show(result);
  }
  async function mutate(body: object) {
    wait(true);
    say("");
    expose("");
    try {
      const result = await accountApi<{ code?: string }>(body, "/api/platform");
      expose(result.code ?? "");
      window.scrollTo({ top: 0 });
      say("Change saved and logged.");
      try {
        await refresh();
      } catch {
        say("Saved. Refresh to see the new records.");
      }
    } catch (e) {
      say(e instanceof Error ? e.message : "Please retry.");
    } finally {
      wait(false);
    }
  }
  function action(label: string, base: object, children?: ReactNode) {
    return (
      <form
        onSubmit={(e: FormEvent<HTMLFormElement>) => {
          e.preventDefault();
          const values: Record<string, unknown> = { ...base };
          for (const [k, v] of new FormData(e.currentTarget))
            values[k] = ["days", "uses", "kes", "capacity"].includes(k)
              ? Number(v)
              : v || null;
          if (
            window.confirm(label + "? This will be recorded in the audit log.")
          )
            void mutate(values);
        }}
      >
        {children}
        <button>{label}</button>
      </form>
    );
  }
  function filter(term: string) {
    void refresh(term).catch((e) => say(e.message));
  }
  const d = overview;
  if (!ready || !d)
    return (
      <main className="hub narrow">
        <h1>Platform administration</h1>
        {!store.authenticated && store.ready ? (
          <Link href="/login?next=/admin">Sign in to continue</Link>
        ) : eligible ? (
          <Authenticator
            done={async () => {
              await refresh();
            }}
          />
        ) : (
          <p>{message || "Checking access…"}</p>
        )}
        <Link href="/dashboard">Back to workspace</Link>
      </main>
    );
  return (
    <main className="hub admin">
      <header>
        <small>BiasharaOS / Restricted</small>
        <h1>Platform administration</h1>
        <Link href="/dashboard/centre">← Account centre</Link>
      </header>
      <nav>
        {tabs.map((t) => (
          <button
            className={tab === t ? "" : "soft"}
            key={t}
            onClick={() => {
              choose(t);
              expose("");
              say("");
              if (query) filter("");
            }}
          >
            {t}
          </button>
        ))}
      </nav>
      {message && (
        <p className="hub-status" role="status">
          {message}
        </p>
      )}
      {code && (
        <section className="hub-card">
          <strong>Copy now. This code is only shown once.</strong>
          <code>{code}</code>
          <button onClick={() => expose("")}>Hide</button>
        </section>
      )}
      {["Businesses", "Accounts", "Support", "Public enquiries"].includes(
        tab,
      ) && (
        <form
          key={tab + query}
          onSubmit={(e) => {
            e.preventDefault();
            filter(String(new FormData(e.currentTarget).get("q") || ""));
          }}
        >
          <input
            name="q"
            defaultValue={query}
            placeholder={
              tab === "Businesses"
                ? "Business name or ID, owner ID"
                : tab === "Support"
                  ? "Request or account ID"
                  : "Email or account ID"
            }
          />
          <button>Search</button>
          <button className="soft" type="button" onClick={() => filter("")}>
            Clear
          </button>
        </form>
      )}
      <h2>{tab}</h2>
      <fieldset disabled={busy} key={tab} className="hub-grid">
        {tab === "Overview" && (
          <>
            {Object.entries({
              accounts: "Accounts",
              businesses: "Businesses",
              paid: "Current paid terms",
              trials: "Active trials & grants",
              revenue: "Live subscriptions · KES",
              db: "Database · MiB",
              storage: "Object storage · MiB",
            }).map(([key, label]) => (
              <section className="hub-card" key={key}>
                <small>{label}</small>
                <h1>
                  {(
                    d.stats[key] /
                    (["db", "storage"].includes(key) ? 1048576 : 1)
                  ).toLocaleString("en-KE", { maximumFractionDigits: 2 })}
                </h1>
              </section>
            ))}
            <p>
              Receipts include confirmed live checkouts before fees and refunds.
              Enter monthly provider invoices under Costs.
            </p>
          </>
        )}
        {tab === "Accounts" &&
          d.accounts?.map((u) => (
            <section className="hub-card" key={u.id}>
              <h3>{u.email}</h3>
              <code>{u.id}</code>
              <p>Last sign-in · {date(u.last_sign_in_at)}</p>
              {u.reason && <p>Suspended · {u.reason}</p>}
              {action(
                u.reason ? "Restore account" : "Suspend account",
                { action: "suspend", id: u.id, blocked: !u.reason },
                note,
              )}
            </section>
          ))}
        {tab === "Businesses" &&
          d.businesses?.map((b) => (
            <section className="hub-card" key={b.id}>
              <small>{b.industry}</small>
              <h2>{b.name}</h2>
              <code>{b.id}</code>
              <p>Owner · {b.owner_id}</p>
              <p>
                Plan · {b.active_plan ?? "No paid term"} ·{" "}
                {date(b.period_ends_at)}
                <br />
                Requested · {b.requested_plan ?? "—"}
                <br />
                Trial · {date(b.growth_trial_ends_at)} · Bonus ·{" "}
                {date(b.bonus_ends_at)}
              </p>
              <p>
                Identity · {b.identity || "No result"}
                <br />
                Company · {b.company || "No result"} · Registry{" "}
                {b.registry ? "passed" : "unconfirmed"}
              </p>
              {(["Identity", "Company"] as const).map(
                (kind) =>
                  (kind === "Identity" ? b.identity : b.company) ===
                    "Declined" && (
                    <div key={kind}>
                      {[false, true].map((retry) => (
                        <div key={String(retry)}>
                          {action(
                            kind +
                              (retry
                                ? " · allow resubmission"
                                : " · send feedback only"),
                            {
                              action: "review",
                              kind,
                              id: b.id,
                              attempt: kind === "Identity" ? b.kyc : b.kyb,
                              retry,
                            },
                            <textarea
                              name="note"
                              required
                              minLength={4}
                              maxLength={600}
                              placeholder="Instructions visible to owner"
                            />,
                          )}
                        </div>
                      ))}
                    </div>
                  ),
              )}
              <details>
                <summary>
                  {b.hold ? "Restore business" : "Pause business"}
                </summary>
                <p>
                  {b.hold ||
                    "Stops team workspace access and hides the public shop or website."}
                </p>
                {action(
                  b.hold ? "Restore business" : "Pause business",
                  { action: "hold", id: b.id, blocked: !b.hold },
                  note,
                )}
              </details>
              <details>
                <summary>Extend Growth</summary>
                {action(
                  "Extend access",
                  { action: "extend", id: b.id, previous: b.bonus_ends_at },
                  <>
                    {days(14, 60)}
                    {note}
                  </>,
                )}
              </details>
            </section>
          ))}
        {tab === "Public enquiries" && (
          <>
            <p>
              These messages come from the public contact form. Verify ownership
              independently before processing a recovery or deletion. Follow up
              by email, then mark the enquiry handled.
            </p>
            {d.inbox?.map((c) => (
              <section className="hub-card" key={c.id}>
                <small>
                  {date(c.created_at)} · {c.topic}
                </small>
                <h3>{c.name}</h3>
                <p>{c.business}</p>
                <code>{c.email}</code>
                <p>{c.message}</p>
                {action("Mark handled", { action: "handled", id: c.id })}
              </section>
            ))}
          </>
        )}
        {tab === "Support" &&
          d.cases?.map((c) => (
            <section className="hub-card" key={c.id}>
              <small>
                {c.state} · {date(c.updated_at)}
              </small>
              <h3>{c.topic}</h3>
              <code>{c.id}</code>
              <p>
                From · {c.requester}
                <br />
                Business · {c.business_id || "—"}
              </p>
              <p>{c.message}</p>
              <strong>{c.reply}</strong>
              {!["Resolved", "Cancelled"].includes(c.state) &&
                !(c.topic === "Deletion" && c.state === "Open") &&
                action(
                  "Reply",
                  { action: "reply", id: c.id },
                  <>
                    <textarea
                      required
                      name="note"
                      minLength={4}
                      maxLength={600}
                      placeholder="Reply to account holder"
                    />
                    <select name="state">
                      <option>Reviewing</option>
                      <option>Resolved</option>
                    </select>
                  </>,
                )}
            </section>
          ))}
        {tab === "Sponsors" && (
          <>
            <section className="hub-card">
              <small>Founding Merchants</small>
              <h2>New sponsor</h2>
              <p>
                Each owner receives six months of Growth from redemption.
                Activity is withheld below five participants.
              </p>
              {action(
                "Create programme",
                { action: "campaign" },
                <>
                  <input
                    name="sponsor"
                    required
                    placeholder="Sponsor name"
                    minLength={2}
                    maxLength={100}
                  />
                  <input
                    name="slug"
                    required
                    pattern="[a-z0-9][a-z0-9\-]{2,49}"
                    placeholder="Public slug"
                  />
                  <label>
                    Places
                    <input
                      name="capacity"
                      type="number"
                      min={1}
                      max={10000}
                      required
                      defaultValue={30}
                    />
                  </label>
                  {days(90)}
                </>,
              )}
            </section>
            {d.campaigns?.map((c) => (
              <section className="hub-card" key={c.id}>
                <small>
                  {c.enabled ? "Open" : "Paused"} · until {date(c.expires_at)}
                </small>
                <h2>{c.sponsor}</h2>
                <p>
                  {c.redeemed} of {c.capacity} places used · {c.codes} codes
                  issued
                </p>
                <Link href={"/founding/" + c.slug}>Onboarding page ↗</Link> ·{" "}
                {report(c)}
                {c.enabled &&
                  action(
                    "Issue private code",
                    { action: "issue", id: c.id },
                    <label>
                      Redemptions · 1 for an invite, more for a promo
                      <input
                        type="number"
                        required
                        defaultValue={1}
                        name="uses"
                        min={1}
                        max={c.capacity}
                      />
                    </label>,
                  )}
                {action(c.enabled ? "Pause programme" : "Reopen programme", {
                  action: "pause",
                  id: c.id,
                  paused: c.enabled,
                })}
              </section>
            ))}
          </>
        )}
        {tab === "Referrals" &&
          d.referrals?.map((r) => (
            <section key={r.business_id} className="hub-card">
              <p>
                New business · {r.business_id}
                <br />
                Referrer · {r.referrer}
              </p>
              <p>Check both owners and setup before issuing a reward.</p>
              {[true, false].map((approve) => (
                <div key={String(approve)}>
                  {action(
                    approve ? "Grant 14 days" : "Decline",
                    { action: "reward", id: r.business_id, approve },
                    note,
                  )}
                </div>
              ))}
            </section>
          ))}
        {tab === "Announcements" && (
          <>
            <section className="hub-card">
              {action(
                "Publish notice",
                { action: "notice" },
                <>
                  <select name="industry">
                    <option value="">All industries</option>
                    {options}
                  </select>
                  {days(7)}
                  <textarea
                    required
                    name="note"
                    minLength={4}
                    maxLength={600}
                    placeholder="Message"
                  />
                </>,
              )}
            </section>
            {d.notices?.map((n) => (
              <section className="hub-card" key={n.id}>
                <small>
                  {n.industry || "All industries"} · until {date(n.expires_at)}
                </small>
                <p>{n.message}</p>
                {action("Withdraw", { action: "withdraw", id: n.id })}
              </section>
            ))}
          </>
        )}
        {tab === "Features" && (
          <>
            <section className="hub-card">
              <p>
                Pause changes while keeping existing records readable. Merchants
                can still unpublish.
              </p>
              {action(
                "Pause feature",
                { action: "rule", disabled: true },
                <>
                  <select name="industry">{options}</select>
                  <select name="feature">
                    <option value="industry">Industry module writes</option>
                    <option value="exports">Industry CSV exports</option>
                    <option value="builder">Public page editor</option>
                  </select>
                </>,
              )}
            </section>
            {d.rules?.map((r) => (
              <section key={r.industry + r.feature} className="hub-card">
                <h3>
                  {r.industry} · {r.feature}
                </h3>
                {action("Resume", { action: "rule", disabled: false, ...r })}
              </section>
            ))}
          </>
        )}
        {tab === "Costs" && (
          <>
            <section className="hub-card">
              <h3>Monthly provider invoices</h3>
              <p>Saving replaces the total for this provider and month.</p>
              {action(
                "Save total",
                { action: "cost" },
                <>
                  <input name="month" type="month" required />
                  <select name="category">
                    {[
                      "Vercel",
                      "Supabase",
                      "Verification",
                      "Messaging",
                      "Other",
                    ].map((c) => (
                      <option key={c}>{c}</option>
                    ))}
                  </select>
                  <input
                    required
                    name="kes"
                    min={0}
                    type="number"
                    step=".01"
                    placeholder="KES"
                  />
                </>,
              )}
            </section>
            <section className="hub-card">
              {d.costs?.map((c) => (
                <p key={c.category + c.month}>
                  {c.month.slice(0, 7)} · {c.category} · KES{" "}
                  {c.kes.toLocaleString()}
                </p>
              ))}
            </section>
          </>
        )}
        {tab === "Audit" &&
          d.audit?.map((a) => (
            <section className="hub-card" key={a.id}>
              <small>{new Date(a.created_at).toLocaleString()}</small>
              <h3>
                {a.action} · {a.subject}
              </h3>
              <p>{a.note}</p>
              <code>{a.actor}</code>
            </section>
          ))}
      </fieldset>
      {["Accounts", "Businesses", "Support", "Referrals", "Audit"].includes(
        tab,
      ) && <p>Up to 100 matching records. Open requests appear first.</p>}
    </main>
  );
}
