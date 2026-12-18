"use client";

import { useState } from "react";
import { LockKeyhole, RotateCcw } from "lucide-react";
import { Button, Field, PageHeading } from "@/components/ui";
import { T } from "@/components/locale";
import { compareTerms, type Terms } from "@/lib/borrowing";
import styles from "./borrowing.module.css";

const examples = [
  { monthly: "9000", months: "6", fees: "500" },
  { monthly: "4700", months: "12", fees: "0" },
];
function kes(value: number) {
  return (
    "KES " + (value / 100).toLocaleString("en-KE", { maximumFractionDigits: 2 })
  );
}
export function FinancingPage() {
  const [cash, setCash] = useState("50000");
  const [options, setOptions] = useState<Terms[]>(examples);
  const [a, b] = options.map((option) => compareTerms(cash, option));
  const difference = a && b ? b.cost - a.cost : null;
  function edit(index: number, field: keyof Terms, value: string) {
    setOptions((prev) =>
      prev.map((option, i) =>
        i === index ? { ...option, [field]: value } : option,
      ),
    );
  }
  return (
    <>
      <PageHeading
        title="Business borrowing"
        description="Compare two repayment schedules before you borrow."
      />
      <section className={styles.lock}>
        <LockKeyhole size={20} aria-hidden />
        <div>
          <strong>
            <T>Loan applications</T>
            <span>
              <T>Coming soon</T>
            </span>
          </strong>
          <p>
            <T>
              Applications and eligibility checks are closed. No details are
              sent to a lender.
            </T>
          </p>
        </div>
      </section>
      <section className={styles.planner}>
        <div className={styles.header}>
          <div>
            <h2>
              <T>Repayment planner</T>
            </h2>
            <p>
              <T>
                Replace the examples with your own figures. Your entries stay on
                this screen.
              </T>
            </p>
          </div>
          <Button
            variant="secondary"
            icon={RotateCcw}
            onClick={() => {
              setCash("50000");
              setOptions(examples);
            }}
          >
            Reset example
          </Button>
        </div>
        <Field
          label="Cash received in both options (KES)"
          value={cash}
          inputMode="decimal"
          autoComplete="off"
          maxLength={12}
          onChange={(e) => setCash(e.target.value)}
          hint="Use the amount you receive after deductions. Only add fees paid separately."
        />
        <div className={styles.grid}>
          {options.map((item, index) => {
            const result = index === 0 ? a : b;
            return (
              <fieldset key={index}>
                <legend>
                  <T>{index === 0 ? "Option A" : "Option B"}</T>
                </legend>
                {(
                  [
                    ["monthly", "Monthly payment (KES)"],
                    ["months", "Months (1–360)"],
                    ["fees", "Separate fees (KES)"],
                  ] as const
                ).map(([key, label]) => (
                  <Field
                    key={key}
                    label={label}
                    inputMode={key === "months" ? "numeric" : "decimal"}
                    maxLength={key === "months" ? 3 : 12}
                    value={item[key]}
                    autoComplete="off"
                    onChange={(e) => edit(index, key, e.target.value)}
                  />
                ))}
                {result ? (
                  <dl>
                    <div>
                      <dt>
                        <T>Total paid</T>
                      </dt>
                      <dd>{kes(result.total)}</dd>
                    </div>
                    <div>
                      <dt>
                        <T>Cost of borrowing</T>
                      </dt>
                      <dd>{kes(result.cost)}</dd>
                    </div>
                  </dl>
                ) : (
                  <p role="status">
                    Use positive amounts, up to two decimal places and whole
                    months. Total payments must cover the cash received.
                  </p>
                )}
              </fieldset>
            );
          })}
        </div>
        <div className={styles.summary} aria-live="polite">
          <strong>
            {difference === null
              ? "Check both options"
              : difference === 0
                ? "Both options cost the same"
                : `Option ${difference > 0 ? "A" : "B"} costs ${kes(Math.abs(difference))} less`}
          </strong>
          <p>
            Assumes equal monthly payments and no final lump sum. Compare the
            monthly commitment as well as the total cost.
          </p>
        </div>
      </section>
    </>
  );
}
