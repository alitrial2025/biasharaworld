"use client";
import Link from "next/link";
import { useState, useEffect, type FormEvent } from "react";
import { Bell, ShieldCheck, ArrowUpRight } from "lucide-react";
import { useDemo } from "@/lib/store";
import { supabase } from "@/lib/supabase";
import { accountApi, type Centre } from "@/lib/centre";
import { Authenticator } from "../security";
import { usePathname } from "next/navigation";

export function CentreLink({ close }: { close: () => void }) {
  const { store } = useDemo(),
    path = usePathname();
  const viewingCentre = path === "/dashboard/centre";
  const [count, set] = useState(0);
  useEffect(() => {
    let active = true;
    const refresh = () =>
      accountApi()
        .then((d) => {
          if (active)
            set(
              (d.alerts?.length ?? 0) +
                [
                  ...(d.notices ?? []).map((n) => n.created_at),
                  ...d.cases.filter((c) => c.reply).map((c) => c.updated_at),
                ].filter((t) => Date.parse(t) > Date.parse(d.seen || "1970"))
                  .length,
            );
        })
        .catch(() => {});
    void refresh();
    window.addEventListener("centre-seen", refresh);
    return () => {
      active = false;
      window.removeEventListener("centre-seen", refresh);
    };
  }, [store.workspace?.businessId, store.workspace?.revision, viewingCentre]);
  return (
    <Link
      href="/dashboard/centre"
      onClick={close}
      className={path === "/dashboard/centre" ? "active" : ""}
    >
      <Bell size={18} />
      <span>Account centre {count > 0 && "· " + count}</span>
    </Link>
  );
}
function CashBook() {
  const { store } = useDemo();
  const [msg, set] = useState("");
  let entries: ReturnType<typeof store.offlineEntries> = [];
  try {
    entries = store.offlineEntries();
  } catch {
    return <p>Allow local storage to use offline expenses.</p>;
  }
  async function sync() {
    set("");
    try {
      await store.syncCash();
      set(
        store.offlineEntries().length
          ? "Saved on this device. Reconnect or finish pending changes to sync."
          : "Cash expenses synced.",
      );
    } catch {
      set("Pending on this device. Check your connection and retry.");
    }
  }
  return (
    <section className="hub-card">
      <h2>Offline cash expenses</h2>
      <p>
        Keep this workspace open while offline. Entries stay in this browser
        until synced to Other expenses. Avoid shared devices.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          try {
            store.queueCash(String(f.get("name")), Number(f.get("amount")));
            e.currentTarget.reset();
            void sync();
          } catch {
            set("Could not save. Check the amount and browser storage.");
          }
        }}
      >
        <input
          required
          maxLength={120}
          name="name"
          aria-label="Description"
          placeholder="Expense name"
        />
        <input
          name="amount"
          aria-label="Cash amount in KES"
          type="number"
          min=".01"
          max="1000000000"
          step=".01"
          required
          placeholder="KES"
        />
        <button disabled={store.busy}>Record expense</button>
      </form>
      {entries.map((e) => (
        <p key={e.id}>
          {e.expense.date} · {e.expense.name} · KES {e.expense.amount}
        </p>
      ))}
      {!!entries.length && (
        <button disabled={store.busy} onClick={sync}>
          Sync {entries.length} pending
        </button>
      )}
      <p role="status">
        {!entries.length && msg && !msg.startsWith("Could not")
          ? "Cash expenses synced."
          : msg}
      </p>
    </section>
  );
}
export function CentrePage() {
  const { store } = useDemo();
  const [data, show] = useState<Centre>(),
    [busy, wait] = useState(false),
    [message, say] = useState("");
  useEffect(() => {
    let live = true;
    accountApi()
      .then((d) => {
        if (live) show(d);
      })
      .catch((e) => say(e.message));
    return () => {
      live = false;
    };
  }, [store.workspace?.businessId]);
  async function run(cmd?: object, task?: () => Promise<void>) {
    wait(true);
    say("");
    try {
      if (task) await task();
      if (cmd) await accountApi(cmd);
      show(await accountApi());
      window.dispatchEvent(new Event("centre-seen"));
      say(cmd || task ? "Account updated." : "Refreshed.");
      return true;
    } catch (e) {
      say(e instanceof Error ? e.message : "Please retry.");
      return false;
    } finally {
      wait(false);
    }
  }
  function submit(e: FormEvent<HTMLFormElement>, action: string, id?: string) {
    e.preventDefault();
    const form = e.currentTarget;
    void run({
      action,
      id,
      ...Object.fromEntries(new FormData(e.currentTarget)),
    }).then((saved) => {
      if (saved) form.reset();
    });
  }
  useEffect(() => {
    if (!message) return;
    const timer = window.setTimeout(() => say(""), 6000);
    return () => clearTimeout(timer);
  }, [message]);
  const deletion = data?.cases.some(
    (c) =>
      c.topic === "Deletion" && !["Cancelled", "Resolved"].includes(c.state),
  );
  return (
    <div className="hub">
      <header>
        <small>BiasharaOS / {data?.industry ?? "Account"}</small>
        <h1>Account centre</h1>
        {data?.suspended ? (
          <p>Access suspended. Open a support request for a review.</p>
        ) : (
          <p>Review what needs attention and manage your access.</p>
        )}
        <div>
          <button onClick={() => run()} disabled={busy}>
            Refresh
          </button>{" "}
          {data?.owner && (
            <Link href="/dashboard?setup=1">Business setup & tour ↗</Link>
          )}{" "}
          {data?.canAdmin && <Link href="/admin">Platform admin ↗</Link>}
        </div>
      </header>
      {message && (
        <p role="status" className="hub-status">
          {message}
        </p>
      )}
      {data && (
        <fieldset disabled={busy} className="hub-grid">
          <div>
            {!data.suspended && (
              <section className="hub-card">
                <small>Today</small>
                <h2>Reminders & news</h2>
                {data.alerts?.map((a) => (
                  <Link
                    className="hub-row"
                    key={a.path}
                    href={"/dashboard/" + a.path}
                  >
                    {a.text}
                    <ArrowUpRight size={18} />
                  </Link>
                ))}
                {data.notices?.map((n) => (
                  <p key={n.id}>{n.message}</p>
                ))}
                {!data.alerts?.length && !data.notices?.length && (
                  <p>You’re all caught up.</p>
                )}
                <button
                  className="soft"
                  onClick={() => run({ action: "seen" })}
                >
                  Mark updates read
                </button>
              </section>
            )}
            {data.owner && (
              <section className="hub-card">
                <small>Founding Merchants</small>
                <h2>Sponsored Growth</h2>
                {data.grant ? (
                  <p>
                    {data.grant.platform_campaigns.sponsor} · Sponsored until{" "}
                    {data.grant.ends_at.slice(0, 10)}
                  </p>
                ) : (
                  <>
                    <p>
                      Redeem an invitation or promo code for six months of
                      Growth. One per business and owner. No card required.
                    </p>
                    <form onSubmit={(e) => submit(e, "redeem")}>
                      <input
                        name="code"
                        required
                        maxLength={24}
                        placeholder="Sponsor code"
                        aria-label="Sponsor code"
                      />
                      <button>Redeem</button>
                    </form>
                  </>
                )}
                <Link href="/dashboard/subscription">
                  View plan & billing ↗
                </Link>
                <h3>Refer a business</h3>
                <p>
                  Earn 14 extra days of Growth for each approved referral. New
                  owners can enter a referral within 30 days of setup.
                </p>
                {data.code ? (
                  <>
                    <code>{data.code}</code>
                    <p>{data.rewards} approved referrals</p>
                  </>
                ) : (
                  <button onClick={() => run({ action: "invite" })}>
                    Get my referral code
                  </button>
                )}
                {data.referral ? (
                  <p>Your referral · {data.referral}</p>
                ) : (
                  <form onSubmit={(e) => submit(e, "refer")}>
                    <input
                      required
                      maxLength={16}
                      name="code"
                      placeholder="Friend’s referral code"
                      aria-label="Referral code"
                    />
                    <button className="soft">Apply referral</button>
                  </form>
                )}
              </section>
            )}
            {store.workspace &&
              ["Owner", "Manager"].includes(store.workspace.role) && (
                <CashBook />
              )}
          </div>
          <div>
            {data.factor ? (
              <section className="hub-card">
                <ShieldCheck />
                <h2>Two-step verification is on</h2>
                <p>
                  Keep your authenticator backup secure. Never share a sign-in
                  code.
                </p>
              </section>
            ) : (
              <Authenticator done={async () => {await run()}} />
            )}
            <section className="hub-card">
              <h2>Signed-in devices</h2>
              {data.devices.map((s, i) => (
                <p key={i}>
                  {s.device} ·{" "}
                  {s.current
                    ? "This session"
                    : new Date(s.updated).toLocaleString()}
                </p>
              ))}
              <button
                className="soft"
                onClick={() =>
                  run(undefined, async () => {
                    const { error } = await supabase().auth.signOut({
                      scope: "others",
                    });
                    if (error) throw error;
                  })
                }
              >
                Sign out other devices
              </button>{" "}
              <button
                className="soft"
                onClick={() => store.signOut().catch((e) => say(e.message))}
              >
                Sign out
              </button>
              <Link href="/forgot-password">Reset password ↗</Link>
            </section>
            <section className="hub-card">
              <h2>Private support</h2>
              <p>
                Replies appear here. Leave out passwords, IDs and payment
                details.
              </p>
              <form onSubmit={(e) => submit(e, "ticket")}>
                <select aria-label="Support topic" name="topic">
                  {[
                    "Support",
                    "Identity",
                    "Company",
                    "Billing",
                    "Recovery",
                  ].map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
                <textarea
                  name="message"
                  required
                  placeholder="How can we help?"
                  aria-label="Message"
                  minLength={6}
                  maxLength={1500}
                />
                <button>Send request</button>
              </form>
              {data.cases.map((c) => (
                <article key={c.id}>
                  <strong>
                    {c.topic} · {c.state}
                  </strong>
                  <p>{c.message}</p>
                  {c.reply && <p>Team · {c.reply}</p>}
                  {c.topic === "Deletion" &&
                    !["Cancelled", "Resolved"].includes(c.state) && (
                      <>
                        {c.state === "Open" && (
                          <form onSubmit={(e) => submit(e, "confirm", c.id)}>
                            <input
                              name="confirmation"
                              placeholder="Type DELETE"
                              required
                              pattern="DELETE"
                              aria-label="Type DELETE"
                            />
                            <button>Confirm request</button>
                          </form>
                        )}
                        <button
                          className="soft"
                          onClick={() => run({ action: "cancel", id: c.id })}
                        >
                          Cancel deletion
                        </button>
                      </>
                    )}
                </article>
              ))}
            </section>
            <section className="hub-card">
              <h2>Account deletion</h2>
              <p>
                Export what you need first. Confirm here to request manual
                review. The team will check ownership and legal retention
                requirements before erasing your account.
              </p>
              {!deletion && (
                <button
                  className="soft"
                  onClick={() => run({ action: "deletion" })}
                >
                  Request account deletion
                </button>
              )}
              <div>
                <Link href="/privacy">Privacy</Link> ·{" "}
                <Link href="/terms">Terms</Link>
              </div>
            </section>
          </div>
        </fieldset>
      )}
    </div>
  );
}
