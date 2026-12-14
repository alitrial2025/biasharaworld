"use client";

import { Apartments } from "./apartments";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  dailyActions,
  dailyActionPath,
  industryQueueMatcher,
} from "@/lib/workspace-activity";
import { Badge, Button, Field, PageHeading, SelectField } from "@/components/ui";
import { BankCaseDecision } from "./bank-case-decision";
import { TicketCamera } from "./ticket-camera";
import {
  industryActionReference,
  industryFor,
  openStatuses,
  ticketBars,
  workspaceCanUse,
  type Industry,
  type IndustryRecord,
} from "@/lib/industries";
import { downloadTicketImage, showtimeLabel } from "@/lib/ticket-image";
import { kesMinor } from "@/lib/settlements";
import { LocalButton } from "@/components/locale";
import { useDemo } from "@/lib/store";
import { workspaceRequest } from "@/lib/workspace-request";

type RecordView = Omit<IndustryRecord, "createdBy" | "reviewerId"> & {
  own: boolean;
  assignedToMe?: boolean;
};
const kenyaDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Nairobi",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
const recordMoney = new Intl.NumberFormat("en-KE", {
  style: "currency",
  currency: "KES",
});
type Records = {
  records: RecordView[];
  manage: boolean;
  scan: boolean;
  sector: string;
};
type Command =
  | {
      action: "create";
      name: string;
      module: string;
      values: IndustryRecord["values"];
    }
  | {
      action: "transition";
      id: string;
      from: string;
      status: string;
      reference?: string;
    }
  | { action: "admit"; code: string }
  | {
      action: "createSeats";
      show: string;
      section: string;
      row: string;
      first: number;
      count: number;
    };

export function IndustryPage({
  moduleId,
  attention,
}: {
  moduleId?: string;
  attention: boolean;
}) {
  const { state, store } = useDemo();
  const industry = industryFor(state.profile.type);
  const role = store.workspace?.role ?? "";
  if (!workspaceCanUse("industry", industry, role))
    return (
      <div className="page-heading">
        <div>
          <h1>Industry operations</h1>
          <p>
            Specialized records are unavailable for your current business type
            or role.
          </p>
        </div>
      </div>
    );
  return (
    industry.id === "real-estate" && moduleId === "apartments" ? <Apartments key={store.workspace?.businessId}/> :
    <IndustryRecords
      key={`${store.workspace?.businessId}:${industry.id}:${role}`}
      industry={industry}
      role={role}
      moduleId={moduleId}
      attention={attention}
    />
  );
}

function IndustryRecords({
  industry,
  role,
  moduleId,
  attention,
}: {
  industry: Industry;
  role: string;
  moduleId?: string;
  attention: boolean;
}) {
  const router = useRouter();
  const {state} = useDemo();
  const [lookup, setLookup] = useState("");
  const [data, setData] = useState<Records>();
  const [loadedAt, setLoadedAt] = useState(() => Date.now());
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [next, setNext] = useState<{ record: RecordView; status: string }>();
  const [filter, setFilter] = useState("");
  const [limit, setLimit] = useState(30);
  const inflight = useRef(false);
  const pending = useRef<{ signature: string; requestId: string } | null>(null);
  const selectedModule =
    industry.modules.find((item) => item.id === moduleId) ??
    industry.modules[0];
  const writableFields = selectedModule.fields.filter(
    (field) => !field.readOnly,
  );
  const load = useCallback(
    async (signal?: AbortSignal) => {
      const result = await workspaceRequest<Records>(
        "/api/industry",
        undefined,
        signal,
      );
      if (result.sector !== industry.id)
        throw new Error("Your business type changed. Refresh the workspace.");
      setData(result);
      setLoadedAt(Date.now());
    },
    [industry.id],
  );
  useEffect(() => {
    const controller = new AbortController();
    void Promise.resolve()
      .then(() => load(controller.signal))
      .catch((issue) => {
        if (!controller.signal.aborted) setError(String(issue.message));
      });
    return () => controller.abort();
  }, [load]);

  async function save(command: Command) {
    if (inflight.current) return false;
    inflight.current = true;
    setBusy(true);
    setError("");
    setNotice("");
    const signature = JSON.stringify(command);
    if (pending.current?.signature !== signature)
      pending.current = { signature, requestId: crypto.randomUUID() };
    try {
      const result = await workspaceRequest<{
        status?: string;
        duplicate?: boolean;
        created?: number;
      }>("/api/industry", {
        ...command,
        sector: industry.id,
        requestId: pending.current.requestId,
      });
      pending.current = null;
      setNotice(
        result.duplicate
          ? "Change already saved."
          : command.action === "admit"
            ? "Ticket accepted. Guest checked in."
            : command.action === "createSeats"
              ? `Seats added: ${result.created}`
              : `Saved · ${result.status}`,
      );
    } catch (issue) {
      setError(
        issue instanceof Error ? issue.message : "Could not save this record.",
      );
      return false;
    } finally {
      inflight.current = false;
      setBusy(false);
    }
    void load().catch(() =>
      setError("Change saved. Select Refresh to update the list."),
    );
    return true;
  }

  async function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    try {
      const values: IndustryRecord["values"] = {};
      for (const field of writableFields) {
        const raw = String(fields.get(field.key) ?? "").trim();
        if (!raw && field.optional) continue;
        values[field.key] =
          field.type === "money"
            ? kesMinor(raw)
            : field.type === "count"
              ? Number(raw)
              : field.type === "datetime" && raw
                ? `${raw}:00+03:00`
                : raw;
      }
      if (
        await save({
          action: "create",
          module: selectedModule.id,
          name: String(fields.get("name")),
          values,
        })
      )
        form.reset();
    } catch (issue) {
      setError(
        issue instanceof Error ? issue.message : "Check the record fields.",
      );
    }
  }

  async function createSeats(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    const saved = await save({
      action: "createSeats",
      show: String(fields.get("show")),
      section: String(fields.get("section")),
      row: String(fields.get("row")),
      first: Number(fields.get("first")),
      count: Number(fields.get("count")),
    });
    if (saved) form.reset();
  }

  const index = useMemo(() => {
    const byId = new Map<string, RecordView>();
    const byModule = new Map<string, RecordView[]>();
    for (const record of data?.records ?? []) {
      byId.set(record.id, record);
      const group = byModule.get(record.module);
      if (group) group.push(record);
      else byModule.set(record.module, [record]);
    }
    return { byId, byModule };
  }, [data]);
  const recordsFor = (module: string | undefined) =>
    index.byModule.get(module ?? "") ?? [];
  function downloadTicket(ticket: RecordView) {
    const seat = index.byId.get(String(ticket.values.seat));
    const show = index.byId.get(String(seat?.values.show));
    const event = index.byId.get(String(show?.values.event));
    if (!ticket.code || !seat || !show || !event) {
      setError("Ticket details are incomplete. Refresh the record.");
      return;
    }
    try {
      setError("");
      downloadTicketImage({
        code: ticket.code,
        title: event.name,
        details: [
          `${event.values.venue} · ${show.values.room}`,
          `${showtimeLabel(String(show.values.start))} EAT`,
          `Seat ${seat.name} · ${seat.values.section}`,
          `Booking ${ticket.name}`,
        ],
      });
    } catch (issue) {
      setError(
        issue instanceof Error
          ? issue.message
          : "Could not download the ticket.",
      );
    }
  }

  const nameOf = (value: string | number) =>
    index.byId.get(String(value))?.name ?? String(value);
  const query = lookup.trim().toLowerCase();
  const suggestions = query ? state.products.filter(product =>
    [product.sku, product.name, product.barcode].some(value => value?.toLowerCase().includes(query))
  ).slice(0,4) : [];
  const active = openStatuses(selectedModule);
  const action = selectedModule.work
    ? { slug: "industry", label: "Open work", queue: {module: selectedModule.id, statuses: active} }
    : dailyActions(industry.id, role)?.find((item) => item.queue?.module === selectedModule.id);
  const today = kenyaDate.format(loadedAt);
  const loadTime = new Date(loadedAt).toISOString();
  const matchQueue =
    attention && action?.queue
      ? industryQueueMatcher(action.queue, today, loadedAt)
      : null;
  const term = filter.trim().toLowerCase();
  const matches = recordsFor(selectedModule.id).filter(
    (record) =>
      (!matchQueue || matchQueue(record)) &&
      (!term ||
        `${record.name} ${record.status} ${Object.values(record.values).map(nameOf).join(" ")}`
          .toLowerCase()
          .includes(term)),
  );

  if (matchQueue && selectedModule.work) {
    const date = (r: RecordView) => String(r.values.due ?? r.values.start ?? "");
    matches.sort((a,b) => date(a).localeCompare(date(b)));
  }

  function resetRecordView() {
    setLookup("");
    setFilter("");
    setLimit(30);
    setNext(undefined);
  }

  return (
    <div className="industry-page">
      <PageHeading
        title={industry.label}
        description={industry.id === "finance"
          ? "Managers submit cases. A different owner reviewer records the decision with an authenticator code and a reason."
          : undefined}
      >
        <Button
          variant="secondary"
          onClick={() => {
            setError("");
            void load().catch((issue) => setError(String(issue.message)));
          }}
          disabled={busy}
        >
          Refresh
        </Button>
      </PageHeading>
      {data?.manage && industry.id==="real-estate" && <Link className="text-link" href="/dashboard/industry?module=apartments">Apartment rent roll</Link>}
      {data?.manage &&
        ["entertainment", "real-estate"].includes(industry.id) && (
          <Link className="text-link" href="/dashboard/customer-access">
            {industry.id === "entertainment"
              ? "Public ticketing"
              : "Rent receipts and reminders"}
          </Link>
        )}
      {error && (
        <p role="alert" className="operation-error">
          {error}
        </p>
      )}
      {notice && (
        <p role="status" className="connection-banner">
          {notice}
        </p>
      )}
      {!data && !error && <p role="status">Loading industry records…</p>}
      {data?.scan &&
        (!data.manage || !moduleId || selectedModule.id === "tickets") && (
          <form
            className="panel industry-form workspace-stack"
            onSubmit={async (event) => {
              event.preventDefault();
              const form = event.currentTarget;
              if (
                await save({
                  action: "admit",
                  code: String(new FormData(form).get("code")),
                })
              )
                form.reset();
            }}
          >
            <h2>Ticket admission</h2>
            <Field
              label="Scan or enter ticket code"
              name="code"
              required
              maxLength={16}
              pattern="[A-Fa-f0-9]{16}"
              autoComplete="off"
            />
            <Button type="submit" disabled={busy}>
              Check in guest
            </Button>
            <TicketCamera
              disabled={busy}
              onScan={(code) => void save({ action: "admit", code })}
            />
          </form>
        )}
      {data?.manage && (
        <>
          <div className="industry-module-picker">
            <SelectField
              label="Record type"
              value={selectedModule.id}
              onChange={(module) => {
                if (!industry.modules.some(({ id }) => id === module)) return;
                resetRecordView();
                router.push(`/dashboard/industry?module=${module}`);
              }}
            >
              {industry.modules.map(({ id, label }) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </SelectField>
          </div>
          <nav
            className="industry-tabs industry-module-links"
            aria-label="Industry records"
          >
            {industry.modules.map((item) => (
              <Link
                key={item.id}
                href={`/dashboard/industry?module=${item.id}`}
                aria-current={
                  item.id === selectedModule.id ? "page" : undefined
                }
                onClick={resetRecordView}
              >
                {item.label}
              </Link>
            ))}
          </nav>
          {selectedModule.id === "seats" && (
            <details className="panel industry-form">
              <summary>Add numbered seats</summary>
              <form onSubmit={createSeats} className="industry-seat-form workspace-stack">
                <p>Create up to 250 seats in one row, such as A-1 to A-50.</p>
                <div className="industry-fields">
                  <SelectField
                    name="show"
                    label="Showtime for seat range"
                    required
                    defaultValue=""
                  >
                    <option value="">Choose a showtime</option>
                    {recordsFor("showtimes")
                      .filter(
                        (record) =>
                          record.status === "Scheduled" &&
                          Date.parse(String(record.values.end)) > loadedAt,
                      )
                      .map((show) => (
                        <option value={show.id} key={show.id}>
                          {show.name}
                        </option>
                      ))}
                  </SelectField>
                  <Field
                    name="section"
                    label="Section for seat range"
                    required
                    maxLength={240}
                  />
                  <Field
                    name="row"
                    label="Row name"
                    required
                    pattern="[A-Za-z0-9\-]{1,16}"
                    maxLength={16}
                  />
                  <Field
                    name="first"
                    label="First seat number"
                    type="number"
                    required
                    min={1}
                    max={9999}
                    defaultValue={1}
                  />
                  <Field
                    name="count"
                    label="Number of seats"
                    type="number"
                    required
                    min={1}
                    max={250}
                  />
                </div>
                <Button type="submit" disabled={busy}>
                  Create seat range
                </Button>
              </form>
            </details>
          )}
          {selectedModule.work && (
            <div className="queue-intro">
              <strong>{selectedModule.label}</strong>
              <p>{selectedModule.work}</p>
              {writableFields.filter(field => field.module).map(field => (
                <Link key={field.key} className="text-link" href={`/dashboard/industry?module=${field.module}`} onClick={resetRecordView}>
                  View {industry.modules.find(item => item.id === field.module)?.label.toLowerCase()} →
                </Link>
              ))}
            </div>
          )}
          {!matchQueue && !(industry.id === "finance" && role === "Owner") && (
            <form
              className="panel industry-form workspace-stack"
              key={selectedModule.id}
              onSubmit={create}
              onReset={() => setLookup("")}
            >
              <h2>Add {selectedModule.label.toLowerCase()} record</h2>
              <div className="industry-fields">
                <Field
                  label={selectedModule.name}
                  name="name"
                  required
                  maxLength={240}
                />
                {writableFields.map((field) =>
                  field.type === "reference" ? (
                    <SelectField
                      key={field.key}
                      label={field.label}
                      name={field.key}
                      required={!field.optional}
                      defaultValue=""
                    >
                      <option value="">
                        Choose {field.label.toLowerCase()}
                      </option>
                      {recordsFor(field.module)
                        .filter(
                          (record) =>
                            !field.statuses ||
                            field.statuses.includes(record.status),
                        )
                        .map((record) => (
                          <option value={record.id} key={record.id}>
                            {record.name}
                            {record.module === "tenants" && " · " + record.values.reference}
                            {record.module === "seats" &&
                              ` · ${record.values.section} · ${nameOf(record.values.show)}`}{" "}
                            · {record.status}
                          </option>
                        ))}
                    </SelectField>
                  ) : field.inventory ? (
                    <div key={field.key}>
                      <Field label={field.label} name={field.key} required maxLength={240}
                        autoComplete="off" onChange={(event) => setLookup(event.currentTarget.value)}
                        hint="Search inventory by name, SKU or barcode, or enter your own reference."/>
                      {suggestions.map(product => (
                        <LocalButton type="button" key={product.id} className="queue-product"
                          onClick={event => {
                            const form = event.currentTarget.form!;
                            const item = form.elements.namedItem(field.key) as HTMLInputElement;
                            item.value = [product.name,product.sku].filter(Boolean).join(" · ").slice(0,240);
                            const target = selectedModule.id === "customer-holds" ? "price" :
                              selectedModule.id === "price-audits" ? "till" : undefined;
                            if (target) (form.elements.namedItem(target) as HTMLInputElement).value = product.price.toFixed(2);
                            setLookup("");
                            item.focus();
                          }}>
                          <strong>{product.name}</strong>
                          <small>{product.sku} · {recordMoney.format(product.price)}</small>
                        </LocalButton>
                      ))}
                    </div>
                  ) : (
                    <Field
                      key={field.key}
                      label={field.label}
                      name={field.key}
                      required={!field.optional}
                      maxLength={240}
                      type={
                        field.type === "date"
                          ? "date"
                          : field.type === "datetime"
                            ? "datetime-local"
                            : field.type === "count"
                              ? "number"
                              : "text"
                      }
                      inputMode={field.type === "money" ? "decimal" : undefined}
                      min={field.type === "count" ? (field.allowZero ? 0 : 1) : undefined}
                    />
                  ),
                )}
              </div>
              <Button type="submit" disabled={busy}>
                Save record
              </Button>
            </form>
          )}
          {action && (
            <nav className="industry-tabs" aria-label="Record view">
              <Link
                href={`/dashboard/${dailyActionPath(action)}`}
                aria-current={attention ? "page" : undefined}
              >
                {action.label}
              </Link>
              <Link
                href={`/dashboard/industry?module=${selectedModule.id}`}
                aria-current={!attention ? "page" : undefined}
              >
                {selectedModule.work && !(industry.id === "finance" && role === "Owner") ? "All records & add" : "All records"}
              </Link>
            </nav>
          )}
          <Field
            label={`Search ${selectedModule.label.toLowerCase()}`}
            name="record-search"
            value={filter}
            onChange={(event) => {
              setFilter(event.target.value);
              setLimit(30);
            }}
          />
          <div className="industry-records">
            {!matches.length && <p className="muted">{matchQueue && selectedModule.work && !term ? "No open work." : "No matching records."}</p>}
            {matches.slice(0, limit).map((record) => (
              <article className="panel industry-record workspace-stack" key={record.id}>
                <header>
                  <h3>{record.name}</h3>
                  <Badge tone="gray">
                    {record.status === "Reserved" &&
                    record.expiresAt &&
                    record.expiresAt <= loadTime
                      ? "Reservation expired"
                      : record.status}
                  </Badge>
                  {selectedModule.work && active.includes(record.status) &&
                    typeof record.values.due === "string" && record.values.due <= today && (
                      <Badge tone="amber">{record.values.due === today ? "Due today" : "Overdue"}</Badge>
                    )}
                  {industry.id === "finance" &&
                    ["Submitted", "In review"].includes(record.status) &&
                    typeof record.values.reviewDue === "string" &&
                    record.values.reviewDue < today && (
                      <Badge tone="amber">Overdue</Badge>
                    )}
                </header>
                {record.module==="rent" && record.status==="Due" && <Link className="text-link" href="/dashboard/industry?module=apartments">Record a full or partial payment</Link>}
                {record.assignedToMe && record.status === "In review" && (
                  <p className="muted">Assigned to you</p>
                )}
                <dl>
                  {selectedModule.fields.map((field) => {
                    const value = record.values[field.key];
                    if (value === undefined) return null;
                    return (
                      <div key={field.key}>
                        <dt>{field.label}</dt>
                        <dd>
                          {field.type === "money"
                            ? recordMoney.format(Number(value) / 100)
                            : field.type === "reference"
                              ? nameOf(value)
                              : field.type === "datetime"
                                ? `${showtimeLabel(String(value))} EAT`
                                : value}
                        </dd>
                      </div>
                    );
                  })}
                  {selectedModule.id === "tickets" && record.values.payment && (
                    <div>
                      <dt>Payment reference</dt>
                      <dd>{record.values.payment}</dd>
                    </div>
                  )}
                </dl>
                {record.code &&
                  ["Issued", "Checked in"].includes(record.status) && (
                    <div className="industry-ticket">
                      <div className="industry-barcode" aria-hidden="true">
                        {Array.from(`*${record.code}*`).flatMap(
                          (letter, index) =>
                            [...ticketBars[letter], "n"].map((width, bar) => (
                              <span
                                key={`${index}-${bar}`}
                                style={{
                                  flexGrow: width === "w" ? 3 : 1,
                                  background: bar % 2 === 0 ? "#000" : "#fff",
                                }}
                              />
                            )),
                        )}
                      </div>
                      <code>{record.code}</code>
                    </div>
                  )}
                {!!record.history?.length && (
                  <details className="industry-history">
                    <summary>Activity history</summary>
                    <ol>
                      {[...record.history].reverse().map((entry, index) => (
                        <li key={index}>
                          <strong>{entry.status}</strong>
                          <span>
                            {entry.role} ·{" "}
                            <time dateTime={entry.at}>
                              {showtimeLabel(entry.at)} EAT
                            </time>
                          </span>
                          {entry.note && <p>{entry.note}</p>}
                        </li>
                      ))}
                    </ol>
                  </details>
                )}
                <div className="industry-actions">
                  {record.code && record.status === "Issued" && (
                    <Button
                      variant="secondary"
                      onClick={() => downloadTicket(record)}
                    >
                      Download ticket
                    </Button>
                  )}
                  {selectedModule.flow[record.status]
                    ?.filter(
                      (status) =>
                        !(record.module==="rent" && record.values.paid) &&
                        (!selectedModule.ownerOnly?.includes(status) ||
                          role === "Owner") &&
                        !(
                          status === "Refund recorded" && !record.values.payment
                        ) &&
                        !(
                          industry.id === "finance" &&
                          ["Approved", "Declined"].includes(status) &&
                          (role !== "Owner" || record.own)
                        ),
                    )
                    .map((status) => {
                      const reference = industryActionReference(
                        selectedModule,
                        status,
                        record.values,
                      );
                      return (
                        <Button
                          key={status}
                          variant="secondary"
                          disabled={busy}
                          onClick={() =>
                            reference
                              ? setNext({ record, status })
                              : void save({
                                  action: "transition",
                                  id: record.id,
                                  from: record.status,
                                  status,
                                })
                          }
                        >
                          Mark as {status.toLowerCase()}
                        </Button>
                      );
                    })}
                </div>
                {next?.record.id === record.id &&
                industry.id === "finance" &&
                ["Approved", "Declined"].includes(next.status) ? (
                  <BankCaseDecision
                    key={next.status}
                    busy={busy}
                    cancel={() => setNext(undefined)}
                    save={async (reference) => {
                      if (
                        await save({
                          action: "transition",
                          id: record.id,
                          from: record.status,
                          status: next.status,
                          reference,
                        })
                      )
                        setNext(undefined);
                    }}
                  />
                ) : (
                  next?.record.id === record.id && (
                    <form
                      className="workspace-stack"
                      onSubmit={async (event) => {
                        event.preventDefault();
                        const reference = String(
                          new FormData(event.currentTarget).get("reference"),
                        );
                        if (
                          await save({
                            action: "transition",
                            id: record.id,
                            from: record.status,
                            status: next.status,
                            reference,
                          })
                        )
                          setNext(undefined);
                      }}
                    >
                      <Field
                        label={industryActionReference(
                          selectedModule,
                          next.status,
                          record.values,
                        )}
                        name="reference"
                        maxLength={240}
                        required
                      />
                      <div className="industry-actions">
                        <Button type="submit" disabled={busy}>
                          Confirm
                        </Button>
                        <Button
                          variant="secondary"
                          onClick={() => setNext(undefined)}
                        >
                          Cancel
                        </Button>
                      </div>
                    </form>
                  )
                )}
              </article>
            ))}
          </div>
          {matches.length > limit && (
            <Button variant="secondary" onClick={() => setLimit(limit + 30)}>
              Show more records
            </Button>
          )}
        </>
      )}
    </div>
  );
}
