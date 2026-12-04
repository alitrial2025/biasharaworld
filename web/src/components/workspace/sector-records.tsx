"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { T } from "@/components/locale";
import { Badge, Button, Field, Modal, SelectField } from "@/components/ui";
import { downloadCsvBlob } from "@/lib/csv";
import { supabase } from "@/lib/supabase";
import { workspaceRequest } from "@/lib/workspace-request";

type RecordField = {
  key: string;
  label: string;
  kind: "text" | "date" | "money" | "quantity";
  required: boolean;
};

type RecordType = {
  id: string;
  label: string;
  fields: RecordField[];
  ownerOnly?: boolean;
};

type RecordEntry = {
  id: string;
  type: string;
  values: Record<string, string>;
  createdAt: string;
  voidedAt: string | null;
};

type RecordPage = {
  types: RecordType[];
  records: RecordEntry[];
  nextPage: number | null;
  summary: { label: string; value: string }[];
};

type SaveRecord = {
  action: "record";
  workId: string;
  id: string;
  type: string;
  values: Record<string, string>;
};

type VoidRecord = { action: "void"; workId: string; id: string };

const path = "/api/sector-records";
const recordedDate = new Intl.DateTimeFormat("en-KE", {
  dateStyle: "medium",
  timeZone: "Africa/Nairobi",
});

function signalFor(controller: AbortController) {
  return AbortSignal.any([controller.signal, AbortSignal.timeout(30000)]);
}

function errorMessage(failure: unknown, fallback: string) {
  if (failure instanceof DOMException && failure.name === "TimeoutError") {
    return "The request timed out. Try again.";
  }
  return failure instanceof Error ? failure.message : fallback;
}

export function SectorRecordsDialog({
  healthcare,
  onClose,
  owner,
  workId,
  workTitle,
}: {
  healthcare: boolean;
  onClose: () => void;
  owner: boolean;
  workId: string;
  workTitle: string;
}) {
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [loaded, setLoaded] = useState<{ query: string; result: RecordPage }>();
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [selected, setSelected] = useState<string>();
  const [values, setValues] = useState<Record<string, string>>({});
  const [confirmingVoid, setConfirmingVoid] = useState<string>();
  const write = useRef<AbortController | null>(null);
  const exportRequest = useRef<AbortController | null>(null);
  const retry = useRef<{ signature: string; id: string } | null>(null);
  const query = `${workId}:${page}:${revision}`;
  const data = loaded?.query === query ? loaded.result : undefined;
  const availableTypes = data?.types.filter((type) => owner || !type.ownerOnly);
  const type =
    availableTypes?.find((option) => option.id === selected) ??
    availableTypes?.[0];
  const nextPage = data?.nextPage ?? null;

  useEffect(() => {
    const controller = new AbortController();
    void workspaceRequest<RecordPage>(
      `${path}?workId=${encodeURIComponent(workId)}&page=${page}`,
      undefined,
      signalFor(controller),
    )
      .then((result) => {
        if (!controller.signal.aborted) setLoaded({ query, result });
      })
      .catch((failure: unknown) => {
        if (!controller.signal.aborted) {
          setLoadError(
            errorMessage(failure, "Could not load the work records."),
          );
        }
      });
    return () => controller.abort();
  }, [workId, page, query]);

  useEffect(() => () => {
    write.current?.abort();
    exportRequest.current?.abort();
  }, []);

  function load(next: number) {
    setLoaded(undefined);
    setLoadError("");
    setConfirmingVoid(undefined);
    setPage(next);
    setRevision((value) => value + 1);
  }

  async function save(input: SaveRecord | VoidRecord) {
    if (write.current || exportRequest.current) return;
    const controller = new AbortController();
    write.current = controller;
    setBusy(true);
    setSaveError("");
    setNotice("");
    try {
      await workspaceRequest<{ record: RecordEntry }>(
        path,
        input,
        signalFor(controller),
      );
      if (controller.signal.aborted) return;
      if (input.action === "record") {
        retry.current = null;
        setValues({});
        setNotice("Record saved.");
        load(0);
      } else {
        setNotice("Record voided.");
        load(page);
      }
    } catch (failure) {
      if (!controller.signal.aborted) {
        setSaveError(
          errorMessage(failure, "Could not update the work records."),
        );
      }
    } finally {
      write.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  async function exportCsv() {
    if (write.current || exportRequest.current) return;
    const controller = new AbortController();
    const signal = signalFor(controller);
    exportRequest.current = controller;
    setExporting(true);
    setSaveError("");
    setNotice("");
    try {
      const { data: { session } } = await supabase().auth.getSession();
      signal.throwIfAborted();
      if (!session) throw new Error("Sign in to continue.");
      const response = await fetch(`${path}?workId=${encodeURIComponent(workId)}&format=csv`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
        signal,
        cache: "no-store",
      });
      if (!response.ok) {
        const result = await response.json().catch(() => null);
        throw new Error(result?.error || "Could not export the work records.");
      }
      if (!response.headers.get("content-type")?.startsWith("text/csv")) {
        throw new Error("Could not export the work records.");
      }
      const content = await response.blob();
      signal.throwIfAborted();
      downloadCsvBlob("sector-records.csv", content);
    } catch (failure) {
      if (!controller.signal.aborted) {
        setSaveError(errorMessage(failure, "Could not export the work records."));
      }
    } finally {
      exportRequest.current = null;
      if (!controller.signal.aborted) setExporting(false);
    }
  }

  function addRecord(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!type || write.current || exportRequest.current) return;
    const entries = type.fields
      .map((field) => [field.key, values[field.key]?.trim() ?? ""])
      .filter(([, value]) => value !== "");
    const clean = Object.fromEntries(entries);
    const signature = JSON.stringify([type.id, clean]);
    if (retry.current?.signature !== signature) {
      retry.current = { signature, id: crypto.randomUUID() };
    }
    void save({
      action: "record",
      workId,
      id: retry.current.id,
      type: type.id,
      values: clean,
    });
  }

  return (
    <Modal
      open
      onClose={onClose}
      title="Work records"
      description={workTitle}
      wide
    >
      <div className="sector-record-dialog">
        {notice && (
          <p role="status">
            <T>{notice}</T>
          </p>
        )}
        {saveError && (
          <p className="operation-error" role="alert">
            <T>{saveError}</T>
          </p>
        )}
        {loadError && (
          <>
            <p className="operation-error" role="alert">
              <T>{loadError}</T>
            </p>
            <Button onClick={() => load(page)} variant="secondary">
              <T>Retry</T>
            </Button>
          </>
        )}
        {!data && !loadError && (
          <p role="status">
            <T>Loading work records…</T>
          </p>
        )}
        {data && (
          <>
            {data.summary.length > 0 && (
              <section aria-labelledby="sector-record-summary-title">
                <h3 id="sector-record-summary-title">
                  <T>Summary</T>
                </h3>
                <dl className="sector-record-summary">
                  {data.summary.map(({ label, value }) => (
                    <div key={label}>
                      <dt>
                        <T>{label}</T>
                      </dt>
                      <dd>{value}</dd>
                    </div>
                  ))}
                </dl>
              </section>
            )}
            {type && (
              <form aria-label="Add work record" onSubmit={addRecord}>
                <fieldset className="sector-record-form" disabled={busy || exporting}>
                  <legend>
                    <T>Add record</T>
                  </legend>
                  {healthcare && (
                    <p>
                      <T>
                        Use administrative details only. Keep patient names and
                        health records out of these records.
                      </T>
                    </p>
                  )}
                  <SelectField
                    label="Record type"
                    onChange={(id) => {
                      setSelected(id);
                      setValues({});
                      setSaveError("");
                      setNotice("");
                    }}
                    value={type.id}
                  >
                    {availableTypes?.map((option) => (
                      <option key={option.id} value={option.id}>
                        <T>{option.label}</T>
                      </option>
                    ))}
                  </SelectField>
                  <div className="sector-record-fields">
                    {type.fields.map((field) => (
                      <Field
                        key={`${type.id}:${field.key}`}
                        label={field.label}
                        maxLength={field.kind === "text" ? 200 : undefined}
                        min={field.kind === "date" ? "0001-01-01" : undefined}
                        max={field.kind === "date" ? "9999-12-31" : undefined}
                        inputMode={
                          field.kind === "money" || field.kind === "quantity"
                            ? "decimal"
                            : undefined
                        }
                        pattern={
                          field.kind === "money"
                            ? "[0-9]+(?:\\.[0-9]{1,2})?"
                            : field.kind === "quantity"
                              ? "[0-9]+(?:\\.[0-9]{1,3})?"
                              : undefined
                        }
                        type={field.kind === "date" ? "date" : "text"}
                        required={field.required}
                        onChange={(event) =>
                          setValues({
                            ...values,
                            [field.key]: event.target.value,
                          })
                        }
                        value={values[field.key] ?? ""}
                      />
                    ))}
                  </div>
                  <Button type="submit" disabled={busy}>
                    <T>Save record</T>
                  </Button>
                </fieldset>
              </form>
            )}
            <section aria-labelledby="sector-record-history-title">
              <h3 id="sector-record-history-title">
                <T>Record history</T>
              </h3>
              <Button
                disabled={busy || exporting}
                onClick={() => void exportCsv()}
                size="small"
                variant="secondary"
              >
                <T>{exporting ? "Downloading…" : "Download CSV"}</T>
              </Button>
              {!data.records.length && (
                <p>
                  <T>No records yet.</T>
                </p>
              )}
              <ul className="sector-record-history">
                {data.records.map((entry) => {
                  const entryType = data.types.find(
                    (option) => option.id === entry.type,
                  );
                  return (
                    <li key={entry.id}>
                      <div className="sector-record-heading">
                        <h4>
                          <T>{entryType?.label ?? entry.type}</T>
                        </h4>
                        {entry.voidedAt && (
                          <Badge tone="gray">
                            <T>Voided</T>
                          </Badge>
                        )}
                        <time dateTime={entry.createdAt}>
                          {recordedDate.format(new Date(entry.createdAt))}
                        </time>
                      </div>
                      <dl className="sector-record-values">
                        {entryType?.fields.map((field) => {
                          const value = entry.values[field.key];
                          if (value === undefined) return null;
                          return (
                            <div key={field.key}>
                              <dt>
                                <T>{field.label}</T>
                              </dt>
                              <dd>{value}</dd>
                            </div>
                          );
                        })}
                      </dl>
                      {!entry.voidedAt &&
                        entryType &&
                        (owner || !entryType.ownerOnly) &&
                        (confirmingVoid === entry.id ? (
                          <div className="sector-record-confirm">
                            <p>
                              <T>
                                Void this record? It will stay in the history
                                and be excluded from totals.
                              </T>
                            </p>
                            <div className="button-row">
                              <Button
                                disabled={busy || exporting}
                                onClick={() =>
                                  void save({
                                    action: "void",
                                    workId,
                                    id: entry.id,
                                  })
                                }
                                size="small"
                                variant="danger"
                              >
                                <T>Confirm void</T>
                              </Button>
                              <Button
                                disabled={busy}
                                onClick={() => setConfirmingVoid(undefined)}
                                size="small"
                                variant="secondary"
                              >
                                <T>Cancel</T>
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <Button
                            disabled={busy || exporting}
                            onClick={() => setConfirmingVoid(entry.id)}
                            size="small"
                            variant="secondary"
                          >
                            <T>Void record</T>
                          </Button>
                        ))}
                    </li>
                  );
                })}
              </ul>
              {(page > 0 || nextPage !== null) && (
                <div className="button-row">
                  {page > 0 && (
                    <Button
                      disabled={busy}
                      onClick={() => load(page - 1)}
                      variant="secondary"
                    >
                      <T>Previous records</T>
                    </Button>
                  )}
                  {nextPage !== null && (
                    <Button
                      disabled={busy}
                      onClick={() => load(nextPage)}
                      variant="secondary"
                    >
                      <T>Next records</T>
                    </Button>
                  )}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </Modal>
  );
}
