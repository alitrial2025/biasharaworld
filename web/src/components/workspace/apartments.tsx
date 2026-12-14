"use client";
import Link from "next/link";
import { useEffect, useState, useRef, type FormEvent } from "react";
import {
  Building2,
  ChevronDown,
  Download,
  CalendarDays,
  Upload,
} from "lucide-react";
import { Badge, Button, Field, Modal, SelectField } from "@/components/ui";
import type { RentRoll } from "@/lib/backend/apartments";
import { kesMinor } from "@/lib/settlements";
import { workspaceRequest } from "@/lib/workspace-request";

type Unit = RentRoll["rows"][number];
type Action =
  | { kind: "import" }
  | { kind: "bill" }
  | { kind: "assign"; unit: Unit }
  | { kind: "payment"; bill: Unit["bills"][number] };
type Preview = { lines: string[]; total: number; command: object };
const path = "/api/industry";
const kes = (n: number) =>
  "KES " + (n / 100).toLocaleString("en-KE", { maximumFractionDigits: 2 });
const date = (d: string) =>
  new Date(d + "T00:00:00Z").toLocaleDateString("en-KE", {
    dateStyle: "medium",
    timeZone: "UTC",
  });
const titles = {
  import: "Import apartments",
  bill: "Prepare monthly rent",
  assign: "Assign managing agent",
  payment: "Record rent payment",
};
function download(text: string, file: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\uFEFF", text], { type: "text/csv;charset=utf-8" }),
  );
  a.download = file;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export function Apartments() {
  const [roll, setRoll] = useState<RentRoll>();
  const [version, setVersion] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [action, setAction] = useState<Action>();
  const [preview, setPreview] = useState<Preview>();
  const [csv, setCsv] = useState("");
  const [query, setQuery] = useState("");
  const [building, setBuilding] = useState("");
  const [filter, setFilter] = useState("All units");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    void workspaceRequest<RentRoll>(
      path + "?view=apartments",
      undefined,
      controller.signal,
    )
      .then((result) => {
        if (!controller.signal.aborted) setRoll(result);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message);
      });
    return () => controller.abort();
  }, [version]);
  function open(next?: Action) {
    if (lock.current) return;
    setError("");
    setNotice("");
    setPreview(undefined);
    setCsv("");
    setAction(next);
  }
  async function run(job: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await job();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Refresh and try again.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function review(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!roll || !action) return;
    const form = new FormData(e.currentTarget);
    await run(async () => {
      const kind = action.kind;
      const task =
        action.kind === "import"
          ? { kind, csv }
          : action.kind === "assign"
            ? { kind, property: action.unit.id, agent: form.get("agent") }
            : action.kind === "payment"
              ? {
                  kind,
                  rent: action.bill.id,
                  reference: form.get("reference"),
                  amount: kesMinor(String(form.get("amount"))),
                }
              : { kind, building: form.get("building"), due: form.get("due") };
      const command = {
        sector: "real-estate",
        action: "apartments",
        requestId: crypto.randomUUID(),
        revision: roll.revision,
        task,
      };
      const result = await workspaceRequest<Omit<Preview, "command">>(path, {
        ...command,
        preview: true,
      });
      setPreview({ ...result, command });
    });
  }
  function confirm() {
    if (!preview) return;
    void run(async () => {
      await workspaceRequest(path, { ...preview.command, preview: false });
      setAction(undefined);
      setPreview(undefined);
      setCsv("");
      setNotice("Changes saved. Refreshing the rent roll…");
      setRoll(undefined);
      setVersion((v) => v + 1);
      setQuery("");
      setFilter("All units");
      setBuilding("");
    });
  }
  const rows = roll?.rows ?? [];
  const buildings = Array.from(new Set(rows.map((r) => r.building)));
  const group = rows.filter(
    (r) =>
      (!building || building === r.building) &&
      [
        r.name,
        r.tenant,
        r.landlord,
        r.agent,
        r.unit,
        r.address,
        r.building,
        r.lease,
        ...r.bills.map((b) => b.tenant),
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const occupied = group.filter((r) => r.occupancy === "Occupied").length;
  const sum = (k: "monthly" | "arrears" | "balance") =>
    group.reduce((s, r) => s + r[k], 0);
  const filters: Record<string, (r: Unit) => boolean> = {
    "All units": () => true,
    Vacant: (r) => r.occupancy === "Vacant",
    Arrears: (r) => r.arrears > 0,
    "Expiring in 30 days": (r) => r.expiring,
    "Open repairs": (r) => r.repairs > 0,
  };
  const visible = group.filter(filters[filter]);
  return (
    <div className="rent-roll">
      <div className="roll-title">
        <div>
          <p className="eyebrow">Property management</p>
          <h1>Apartment rent roll</h1>
          <p>
            {roll
              ? "As of " + date(roll.today) + " · All branches"
              : "Loading portfolio…"}
          </p>
        </div>
        <div className="button-row">
          <Button
            variant="secondary"
            icon={Upload}
            disabled={busy || !roll}
            onClick={() => open({ kind: "import" })}
          >
            Import units
          </Button>
          <Button
            icon={CalendarDays}
            disabled={busy || !rows.length}
            onClick={() => open({ kind: "bill" })}
          >
            Prepare rent
          </Button>
        </div>
      </div>
      {!action && error && (
        <p role="alert" className="operation-error">
          {error}
        </p>
      )}
      {notice && <p role="status">{roll ? "Changes saved." : notice}</p>}
      <nav className="industry-tabs" aria-label="Property tools">
        <Link href="/dashboard/industry?module=properties">Units & leases</Link>
        <Link href="/dashboard/industry?module=maintenance">Maintenance</Link>
        <Link href="/dashboard/customer-access">Reminders & receipts</Link>
        <Button
          variant="secondary"
          onClick={() => {
            setError("");
            setNotice("");
            setRoll(undefined);
            setVersion((v) => v + 1);
          }}
          disabled={busy}
        >
          Refresh
        </Button>
      </nav>
      {roll && (
        <>
          <section className="roll-stats" aria-label="Property totals">
            <div>
              <span>Occupied units</span>
              <strong>
                {occupied} / {group.length}
              </strong>
              <progress
                max={group.length || 1}
                value={occupied}
                aria-label="Occupancy"
              />
            </div>
            <div>
              <span>Monthly rent</span>
              <strong>{kes(sum("monthly"))}</strong>
            </div>
            <div>
              <span>Outstanding</span>
              <strong>{kes(sum("balance"))}</strong>
            </div>
            <div>
              <span>Overdue</span>
              <strong>{kes(sum("arrears"))}</strong>
            </div>
          </section>
          {!rows.length ? (
            <section className="panel workspace-stack">
              <Building2 />
              <h2>Bring in your first building</h2>
              <p>
                Paste rows from a spreadsheet or import a CSV. Start with vacant
                units or include tenants, lease dates and monthly rent.
              </p>
              <div className="button-row">
                <Button onClick={() => open({ kind: "import" })}>
                  Import apartments
                </Button>
                <Button
                  href="/dashboard/industry?module=properties"
                  variant="secondary"
                >
                  Add one unit
                </Button>
              </div>
            </section>
          ) : (
            <section className="panel roll-list">
              <div className="roll-search">
                <Field
                  label="Search portfolio"
                  placeholder="Agent, tenant, landlord or unit"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <SelectField
                  label="Building"
                  value={building}
                  onChange={setBuilding}
                >
                  <option value="">All buildings</option>
                  {buildings.map((b) => (
                    <option key={b}>{b}</option>
                  ))}
                </SelectField>
                <Button
                  icon={Download}
                  variant="secondary"
                  disabled={busy}
                  onClick={() =>
                    void run(async () =>
                      download(
                        (
                          await workspaceRequest<{ csv: string }>(
                            path + "?view=rent-roll",
                          )
                        ).csv,
                        "rent-roll-" + roll.today + ".csv",
                      ),
                    )
                  }
                >
                  Export all units
                </Button>
              </div>
              <div className="roll-filters">
                {Object.entries(filters).map(([key, test]) => (
                  <button
                    type="button"
                    aria-pressed={filter === key}
                    key={key}
                    onClick={() => setFilter(key)}
                  >
                    {key} <span>{group.filter(test).length}</span>
                  </button>
                ))}
              </div>
              {!visible.length && <p>No units match these filters.</p>}
              {visible.map((r) => (
                <details key={r.id} className="roll-unit">
                  <summary>
                    <div>
                      <strong>
                        {r.building} · {r.unit}
                      </strong>
                      <small>{r.agent || "Unassigned"}</small>
                    </div>
                    <div>
                      {r.tenant || r.occupancy}
                      <small>{r.end ? "Ends " + date(r.end) : r.address}</small>
                    </div>
                    <div>
                      {kes(r.monthly)}
                      <small>Monthly rent</small>
                    </div>
                    <Badge
                      tone={
                        r.arrears
                          ? "amber"
                          : r.balance || !r.tenant
                            ? "gray"
                            : "green"
                      }
                    >
                      {r.arrears
                        ? kes(r.arrears) + " overdue"
                        : r.balance
                          ? kes(r.balance) + " due"
                          : r.expiring
                            ? "Expiring soon"
                            : r.occupancy}
                    </Badge>
                    <ChevronDown size={17} />
                  </summary>
                  <div className="roll-detail">
                    <strong>{r.address}</strong>
                    <p>
                      Landlord · {r.landlord || "Unspecified"} &nbsp; / &nbsp;
                      Open repairs · {r.repairs}
                    </p>
                    <Button
                      variant="secondary"
                      onClick={() => open({ kind: "assign", unit: r })}
                    >
                      Assign agent
                    </Button>
                    <h3>Rent history</h3>
                    {!r.bills.length && <p>No rent recorded yet.</p>}
                    {r.bills.map((b) => (
                      <div key={b.id} className="roll-bill">
                        <div>
                          <strong>
                            {b.tenant} · {date(b.due)}
                          </strong>
                          <small>{b.name}</small>
                          {b.instalments.map((part) => (
                            <small key={part.reference}>
                              {new Date(part.at).toLocaleDateString("en-KE", {
                                timeZone: "Africa/Nairobi",
                              })}{" "}
                              · {part.reference} · {kes(part.amount)}
                            </small>
                          ))}
                          <p>
                            {kes(b.paid)} received of {kes(b.amount)}
                            {b.balance ? " · " + kes(b.balance) + " left" : ""}
                          </p>
                        </div>
                        {b.balance > 0 ? (
                          <Button
                            onClick={() => open({ kind: "payment", bill: b })}
                          >
                            Record payment
                          </Button>
                        ) : (
                          <Badge>Paid · {b.reference}</Badge>
                        )}
                      </div>
                    ))}
                  </div>
                </details>
              ))}
            </section>
          )}
        </>
      )}
      <Modal
        title={action ? titles[action.kind] : ""}
        open={!!action}
        onClose={() => open()}
      >
        {action && roll && (
          <>
            {error && (
              <p role="alert" className="operation-error">
                {error}
              </p>
            )}
            <form
              className="workspace-stack"
              hidden={!!preview}
              onSubmit={review}
            >
              {action.kind === "import" ? (
                <>
                  <p>
                    Use the template column order. Enter dates as YYYY-MM-DD and
                    rent in KES. For vacant units, leave the last six columns
                    blank. Import up to 100 units at a time.
                  </p>
                  <Button
                    variant="secondary"
                    onClick={() =>
                      download(roll.headers + "\r\n", "apartments.csv")
                    }
                  >
                    Download CSV template
                  </Button>
                  <a
                    download
                    className="text-link"
                    href="/BiasharaOS-apartments.xlsx"
                  >
                    Download Excel template
                  </a>
                  <p>
                    From Excel, paste the Units sheet including headings or save
                    it as CSV.
                  </p>
                  <Field
                    label="Choose CSV file"
                    type="file"
                    accept=".csv,text/csv"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (file)
                        void run(async () => {
                          setCsv("");
                          if (file.size > 90000)
                            throw new Error("Choose a CSV up to 90 KB.");
                          setCsv(await file.text());
                        });
                    }}
                  />
                  <label>
                    Paste spreadsheet rows or CSV
                    <textarea
                      className="input"
                      required
                      rows={5}
                      value={csv}
                      placeholder={roll.headers}
                      onChange={(e) => setCsv(e.target.value)}
                    />
                  </label>
                </>
              ) : action.kind === "bill" ? (
                <>
                  <p>
                    Prepare one full month for each active lease covering the
                    due date. Previously billed leases for this month are
                    skipped. No payments or reminders are sent.
                  </p>
                  <SelectField
                    label="Bill building"
                    name="building"
                    defaultValue={building}
                  >
                    <option value="">All buildings</option>
                    {buildings.map((b) => (
                      <option key={b}>{b}</option>
                    ))}
                  </SelectField>
                  <Field
                    type="date"
                    name="due"
                    label="Rent due date"
                    required
                    defaultValue={roll.today}
                  />
                </>
              ) : action.kind === "assign" ? (
                <>
                  <p>
                    {action.unit.name} · Assignment is for tracking. Manage
                    account access under Team.
                  </p>
                  <Field
                    label="Managing agent"
                    name="agent"
                    defaultValue={action.unit.agent}
                    required
                    maxLength={100}
                  />
                </>
              ) : (
                <>
                  <p>
                    {action.bill.tenant} · {action.bill.name} ·{" "}
                    {kes(action.bill.balance)} left
                  </p>
                  <p>
                    Record money already received. Enter a smaller amount for a
                    part payment.
                  </p>
                  <Field
                    label="Received (KES)"
                    inputMode="decimal"
                    name="amount"
                    required
                    defaultValue={(action.bill.balance / 100).toFixed(2)}
                  />
                  <Field
                    label="Payment reference"
                    name="reference"
                    required
                    maxLength={100}
                  />
                </>
              )}
              <Button type="submit" disabled={busy}>
                Review changes
              </Button>
            </form>
            {preview && (
              <div className="workspace-stack">
                <h3>Review before saving</h3>
                <p>
                  {preview.lines.length}{" "}
                  {preview.lines.length === 1 ? "entry" : "entries"}
                  {preview.total ? " · " + kes(preview.total) : ""}
                </p>
                <ul className="roll-preview">
                  {preview.lines.map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
                <div className="button-row">
                  <Button disabled={busy} onClick={confirm}>
                    Confirm and save
                  </Button>
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => {
                      setPreview(undefined);
                      setError("");
                    }}
                  >
                    Edit
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </Modal>
    </div>
  );
}
