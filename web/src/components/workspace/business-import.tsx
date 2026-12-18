"use client";

import { useState, type FormEvent } from "react";
import { LocalTextarea } from "@/components/locale";
import { Button, Field, PageHeading, SelectField } from "@/components/ui";
import { businessImport, importHeaders, type ImportKind } from "@/lib/business-import";
import { downloadCSV } from "@/lib/csv";
import { industryFor } from "@/lib/industries";
import { useDemo } from "@/lib/store";

const maxCsvLength = 90_000;

export function BusinessImportPage() {
  const { store, state } = useDemo();
  const [kind, setKind] = useState<ImportKind>("products");
  const [csv, setCsv] = useState("");
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const allowed = ["Owner", "Manager"].includes(store.workspace?.role ?? "");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      businessImport(kind, csv);
      const result = await store.saveRecord({ type: "importBusiness", kind, csv });
      setNotice(result.message);
      setCsv("");
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not import records.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <PageHeading
        title="Import business records"
        description="Bring products and opening stock or customer records and opening balances into your workspace."
      />
      {allowed && industryFor(state.profile.type).id==="real-estate" && <Button href="/dashboard/industry?module=apartments">Import apartments and leases</Button>}
      {allowed ? (
        <section className="panel settings-panel import-panel" aria-label="CSV import">
          <form className="workspace-stack import-form" onSubmit={submit}>
            <div className="workspace-stack import-options">
              <SelectField
                label="Records to import"
                value={kind}
                onChange={(value) => {
                  if (busy) return;
                  setKind(value === "customers" ? "customers" : "products");
                  setCsv("");
                  setError("");
                  setNotice("");
                }}
                disabled={busy}
              >
                <option value="products">Products and opening stock</option>
                <option value="customers">Customers and opening balances</option>
              </SelectField>
              <div className="import-notes">
                <p>Import up to 100 records at a time. The import checks each row before saving the file.</p>
                {kind === "products" && <p>Opening stock will be recorded in your active branch.</p>}
              </div>
              <Button
                variant="secondary"
                onClick={() => downloadCSV(`import-${kind}.csv`, [...importHeaders[kind]], [])}
              >
                Download CSV template
              </Button>
            </div>
            <div className="workspace-stack import-data">
              <Field
                label="CSV file"
                type="file"
                accept=".csv,text/csv"
                disabled={busy}
                onChange={async (event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  if (!file) return;
                  setError("");
                  setNotice("");
                  if (file.size > maxCsvLength) {
                    setError("The CSV file is too large. Import up to 100 records at a time.");
                    return;
                  }
                  try {
                    setCsv(await file.text());
                  } catch {
                    setError("Could not read this CSV file.");
                  }
                }}
              />
              <div className="field">
                <label htmlFor="import-csv">CSV text</label>
                <LocalTextarea
                  id="import-csv"
                  className="input import-csv"
                  value={csv}
                  onChange={(event) => setCsv(event.target.value)}
                  rows={8}
                  maxLength={maxCsvLength}
                  disabled={busy}
                  required
                />
              </div>
              <Button type="submit" disabled={busy || !csv.trim()}>
                {busy ? "Importing…" : "Import records"}
              </Button>
              {notice && <p role="status">{notice}</p>}
              {error && <p role="alert">{error}</p>}
            </div>
          </form>
        </section>
      ) : (
        <p>Ask an owner or manager to import records.</p>
      )}
    </>
  );
}
