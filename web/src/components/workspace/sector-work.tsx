"use client";

import Link from "next/link";
import {
  ArrowRight,
  ClipboardList,
  GraduationCap,
  HardHat,
  HeartHandshake,
  HeartPulse,
  Sprout,
  Truck,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { LocalSelect, T } from "@/components/locale";
import { Badge, Button, EmptyState, Field, PageHeading } from "@/components/ui";
import { localDate } from "@/lib/operations";
import { useDemo } from "@/lib/store";
import { workspaceRequest } from "@/lib/workspace-request";
import { SectorRecordsDialog } from "./sector-records";

const sectors = {
  transport: {
    name: "Transport and logistics",
    starter: "Delivery run",
    icon: Truck,
    links: [
      ["Customer deliveries", "deliveries"],
      ["Expenses", "expenses"],
    ],
  },
  construction: {
    name: "Construction and trades",
    starter: "Site job",
    icon: HardHat,
    links: [
      ["Quotes & invoices", "documents"],
      ["Expenses", "expenses"],
    ],
  },
  agriculture: {
    name: "Agriculture and farming",
    starter: "Harvest preparation",
    icon: Sprout,
    links: [
      ["Batches & expiry", "expiry"],
      ["Stocktaking", "stocktakes"],
    ],
  },
  education: {
    name: "Education and training",
    starter: "Class preparation",
    icon: GraduationCap,
    links: [
      ["Services and bookings", "bookings"],
      ["Quotes & invoices", "documents"],
    ],
  },
  healthcare: {
    name: "Healthcare administration",
    starter: "Supplies check",
    icon: HeartPulse,
    links: [
      ["Batches & expiry", "expiry"],
      ["Stocktaking", "stocktakes"],
    ],
  },
  nonprofit: {
    name: "Nonprofits and community groups",
    starter: "Outreach event",
    icon: HeartHandshake,
    links: [
      ["Expenses", "expenses"],
      ["Financial overview", "financial-overview"],
    ],
  },
} as const;

type Sector = keyof typeof sectors;

const statusLabels = {
  planned: "Planned",
  in_progress: "In progress",
  completed: "Completed",
} as const;

type Status = keyof typeof statusLabels;
type WorkItem = {
  id: string;
  sector: Sector;
  title: string;
  dueDate: string | null;
  status: Status;
  createdAt: string;
  updatedAt: string;
};
type WorkPage = { items: WorkItem[]; nextPage: number | null };
type CreateTask = {
  action: "create";
  id: string;
  sector: Sector;
  title: string;
  dueDate: string | null;
};
type UpdateStatus = { action: "set-status"; id: string; status: Status };

const apiPath = "/api/sector-work";
const dateFormatter = new Intl.DateTimeFormat("en-KE", {
  dateStyle: "medium",
  timeZone: "UTC",
});

function requestSignal(controller: AbortController) {
  return AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]);
}

function requestError(error: unknown, fallback: string) {
  if (error instanceof DOMException && error.name === "TimeoutError") {
    return "The request timed out. Try again.";
  }
  return error instanceof Error ? error.message : fallback;
}

export function SectorWorkPage() {
  const { store } = useDemo();
  const workspace = store.workspace;
  if (workspace?.role !== "Owner" && workspace?.role !== "Manager") {
    return (
      <PageHeading
        title="Industry workflows"
        description="An owner or manager can view and manage industry work for this business."
      />
    );
  }
  return (
    <SectorWorkPanel
      key={`${workspace.businessId}:${workspace.role}`}
      owner={workspace.role === "Owner"}
    />
  );
}

function SectorWorkPanel({ owner }: { owner: boolean }) {
  const [sector, setSector] = useState<Sector>("transport");
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [loaded, setLoaded] = useState<{ query: string; result: WorkPage }>();
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [title, setTitle] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [recordWork, setRecordWork] = useState<WorkItem>();
  const mutation = useRef<AbortController | null>(null);
  const retry = useRef<CreateTask | null>(null);
  const current = sectors[sector];
  const query = `${sector}:${page}:${revision}`;
  const data = loaded?.query === query ? loaded.result : undefined;
  const nextPage = data?.nextPage ?? null;
  const today = localDate();

  useEffect(() => {
    const controller = new AbortController();
    void workspaceRequest<WorkPage>(
      `${apiPath}?sector=${sector}&page=${page}`,
      undefined,
      requestSignal(controller),
    )
      .then((result) => {
        if (!controller.signal.aborted) setLoaded({ query, result });
      })
      .catch((failure: unknown) => {
        if (!controller.signal.aborted) {
          setLoadError(requestError(failure, "Could not load work items."));
        }
      });
    return () => controller.abort();
  }, [sector, page, query]);

  useEffect(() => () => mutation.current?.abort(), []);

  function changePage(nextPage: number) {
    setLoaded(undefined);
    setLoadError("");
    setPage(nextPage);
  }

  function refresh() {
    changePage(page);
    setRevision((value) => value + 1);
  }

  function selectSector(nextSector: Sector) {
    if (sector === nextSector) return;
    changePage(0);
    setSector(nextSector);
    setTitle("");
    setDueDate("");
    setError("");
    setNotice("");
    retry.current = null;
  }

  async function save(input: CreateTask | UpdateStatus) {
    if (mutation.current) return;
    const controller = new AbortController();
    mutation.current = controller;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const result = await workspaceRequest<{ item: WorkItem }>(
        apiPath,
        input,
        requestSignal(controller),
      );
      if (controller.signal.aborted) return;
      if (input.action === "create") {
        retry.current = null;
        setTitle("");
        setDueDate("");
        setNotice("Work item added.");
        changePage(0);
        setRevision((value) => value + 1);
      } else {
        setLoaded(
          (value) =>
            value && {
              ...value,
              result: {
                ...value.result,
                items: value.result.items.map((item) =>
                  item.id === result.item.id ? result.item : item,
                ),
              },
            },
        );
        setNotice("Work status updated.");
      }
    } catch (failure) {
      if (!controller.signal.aborted) {
        setError(requestError(failure, "Could not save the work item."));
      }
    } finally {
      mutation.current = null;
      if (!controller.signal.aborted) setSaving(false);
    }
  }

  function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = title.trim();
    const date = dueDate || null;
    if (!name || mutation.current) return;
    if (retry.current?.title !== name || retry.current.dueDate !== date) {
      retry.current = {
        action: "create",
        id: crypto.randomUUID(),
        sector,
        title: name,
        dueDate: date,
      };
    }
    void save(retry.current);
  }

  return (
    <>
      <PageHeading
        title="Industry workflows"
        description="Plan work, set due dates and track progress with your team on web and Android."
      >
        <Button
          disabled={saving || (!data && !loadError)}
          onClick={refresh}
          variant="secondary"
        >
          <T>Refresh work items</T>
        </Button>
      </PageHeading>
      <div className="sector-picker" role="group" aria-label="Business sector">
        {(Object.keys(sectors) as Sector[]).map((key) => {
          const { name, icon: Icon } = sectors[key];
          return (
            <button
              aria-pressed={sector === key}
              className="panel sector-option"
              disabled={saving}
              key={key}
              onClick={() => selectSector(key)}
              type="button"
            >
              <Icon aria-hidden="true" size={21} />
              <T>{name}</T>
            </button>
          );
        })}
      </div>
      <section
        className="panel sector-form"
        aria-labelledby="sector-form-title"
      >
        <div>
          <h2 id="sector-form-title">
            <T>{current.name}</T>
          </h2>
          <div className="sector-links">
            {current.links.map(([label, slug]) => (
              <Link
                className="text-link"
                href={`/dashboard/${slug}`}
                key={slug}
                prefetch={false}
              >
                <T>{label}</T> <ArrowRight aria-hidden="true" size={14} />
              </Link>
            ))}
          </div>
        </div>
        {sector === "healthcare" && (
          <p>
            <T>
              Keep patient names and clinical details out of this administrative
              tracker.
            </T>
          </p>
        )}
        <form onSubmit={addTask}>
          <div className="sector-form-fields">
            <Field
              label="Work title"
              disabled={saving}
              maxLength={160}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={current.starter}
              required
              value={title}
            />
            <Field
              label="Due date (optional)"
              disabled={saving}
              onChange={(event) => setDueDate(event.target.value)}
              type="date"
              value={dueDate}
            />
          </div>
          <div className="button-row">
            <Button type="submit" disabled={saving || !data || !title.trim()}>
              <T>Add work item</T>
            </Button>
            <Button
              disabled={saving}
              onClick={() => setTitle(current.starter)}
              variant="secondary"
            >
              <T>{`Use starter: ${current.starter}`}</T>
            </Button>
          </div>
        </form>
      </section>
      {notice && (
        <p className="sector-feedback" role="status">
          <T>{notice}</T>
        </p>
      )}
      {error && (
        <p className="operation-error" role="alert">
          <T>{error}</T>
        </p>
      )}
      <section
        className="panel sector-list"
        aria-labelledby="sector-list-title"
      >
        <h2 id="sector-list-title">
          <T>Work items</T>
        </h2>
        {loadError && (
          <div>
            <p className="operation-error" role="alert">
              <T>{loadError}</T>
            </p>
            <Button onClick={refresh} variant="secondary">
              <T>Retry</T>
            </Button>
          </div>
        )}
        {!data && !loadError && (
          <p role="status">
            <T>Loading work items…</T>
          </p>
        )}
        {data && data.items.length === 0 && (
          <EmptyState
            icon={ClipboardList}
            title="No work items"
            description="Add a work item to start tracking this sector."
          />
        )}
        {data && data.items.length > 0 && (
          <ul className="sector-items">
            {data.items.map((item) => (
              <li key={item.id}>
                <div>
                  <h3>{item.title}</h3>
                  {item.dueDate && (
                    <p>
                      <T>Due</T>{" "}
                      <time dateTime={item.dueDate}>
                        {dateFormatter.format(new Date(item.dueDate))}
                      </time>
                      {item.dueDate < today && item.status !== "completed" && (
                        <>
                          {" "}
                          <Badge tone="red">
                            <T>Overdue</T>
                          </Badge>
                        </>
                      )}
                    </p>
                  )}
                </div>
                <div className="sector-item-actions">
                  <label className="field">
                    <T>Status</T>
                    <LocalSelect
                      aria-label={`Status for ${item.title}`}
                      className="input"
                      disabled={saving}
                      onChange={(event) =>
                        void save({
                          action: "set-status",
                          id: item.id,
                          status: event.target.value as Status,
                        })
                      }
                      value={item.status}
                    >
                      {(Object.keys(statusLabels) as Status[]).map((status) => (
                        <option key={status} value={status}>
                          <T>{statusLabels[status]}</T>
                        </option>
                      ))}
                    </LocalSelect>
                  </label>
                  <Button
                    disabled={saving}
                    onClick={() => setRecordWork(item)}
                    size="small"
                    variant="secondary"
                  >
                    <T>Records</T>
                  </Button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {data && (page > 0 || nextPage !== null) && (
          <div className="button-row">
            <Button
              disabled={saving || page === 0}
              onClick={() => changePage(page - 1)}
              variant="secondary"
            >
              <T>Previous page</T>
            </Button>
            {nextPage !== null && (
              <Button
                disabled={saving}
                onClick={() => changePage(nextPage)}
                variant="secondary"
              >
                <T>Next page</T>
              </Button>
            )}
          </div>
        )}
      </section>
      {recordWork && (
        <SectorRecordsDialog
          healthcare={recordWork.sector === "healthcare"}
          key={recordWork.id}
          onClose={() => setRecordWork(undefined)}
          owner={owner}
          workId={recordWork.id}
          workTitle={recordWork.title}
        />
      )}
    </>
  );
}
