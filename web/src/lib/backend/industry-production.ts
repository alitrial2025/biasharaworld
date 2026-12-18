import type { IndustryRuleContext } from "./industry-rule-context";

const kenyaDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Nairobi",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function validateProduction(context: IndustryRuleContext) {
  const { record, nextStatus, now } = context;
  switch (record.module) {
    case "batches":
      validateBatch(context);
      break;
    case "material-lots":
      if (!nextStatus) {
        context.requireRule(
          String(record.values.received) <= kenyaDay.format(now),
          "A material lot cannot be received in the future.",
        );
        record.values.unassigned = record.values.quantity;
        record.values.consumed = 0;
      }
      break;
    case "batch-inputs":
      validateBatchInput(context);
      break;
    case "batch-yields":
      if (!nextStatus || nextStatus === "Verified") validateBatchYield(context);
      break;
    case "growing":
      validateGrowingCycle(context);
      break;
    case "farm-inputs":
      if (!nextStatus || nextStatus === "Applied")
        validateFarmEntry(context, "applied");
      break;
    case "harvest-lots":
      if (!nextStatus) validateFarmEntry(context, "collected");
      if (nextStatus === "Handed over")
        context.requireRule(
          context.reference,
          "Enter the buyer and handoff reference.",
        );
      break;
  }
}

function validateBatch(context: IndustryRuleContext) {
  const { record, records, nextStatus, reference } = context;
  if (!nextStatus) {
    record.values.traceability = "required";
    record.values.verifiedGood = 0;
    record.values.verifiedScrap = 0;
    return;
  }
  if (
    !["Cancelled", "Quality check", "Released", "Rejected"].includes(nextStatus)
  ) {
    if (nextStatus === "In rework")
      context.requireRule(reference, "Enter the rework reason.");
    return;
  }

  const inputs = records.filter(
    (entry) =>
      entry.module === "batch-inputs" &&
      entry.values.batch === record.id &&
      entry.status !== "Voided",
  );
  if (nextStatus === "Cancelled") {
    context.requireRule(
      inputs.every((entry) => entry.status !== "Consumed"),
      "Material has been consumed. Close this batch through quality review.",
    );
    context.requireRule(
      !inputs.length,
      "Void outstanding allocations before cancelling this batch.",
    );
    context.requireRule(
      !records.some(
        (entry) =>
          entry.module === "batch-yields" &&
          entry.values.batch === record.id &&
          entry.status !== "Voided",
      ),
      "This batch has output on record. Finish the quality review instead.",
    );
    return;
  }
  context.requireRule(
    inputs.every((entry) => entry.status === "Consumed"),
    "Consume or void the open material allocations before completing this step.",
  );
  const traceabilityRequired = record.values.traceability === "required";
  if (traceabilityRequired || inputs.length)
    context.requireRule(
      inputs.length,
      "Record the material lots consumed by this batch.",
    );
  if (nextStatus === "Quality check") return;

  const outputs = records.filter(
    (entry) =>
      entry.module === "batch-yields" &&
      entry.values.batch === record.id &&
      entry.status !== "Voided",
  );
  context.requireRule(reference, "Enter the quality check reference.");
  context.requireRule(
    outputs.every((entry) => entry.status === "Verified"),
    "Verify or void the open yield records before closing this batch.",
  );
  if (traceabilityRequired || outputs.length)
    context.requireRule(
      outputs.length,
      "Record and verify the batch yield before closing it.",
    );
  if (nextStatus === "Released") {
    const availableLots = new Set(
      records
        .filter(
          (entry) =>
            entry.module === "material-lots" && entry.status === "Available",
        )
        .map((entry) => entry.id),
    );
    context.requireRule(
      inputs.every((entry) => availableLots.has(String(entry.values.lot))),
      "A consumed material lot is on hold. Resolve its quality status before releasing this batch.",
    );
    if (traceabilityRequired || outputs.length)
      context.requireRule(
        outputs.some((entry) => Number(entry.values.good) > 0),
        "Verify at least one good unit before releasing this batch.",
      );
  }
}

function validateBatchInput(context: IndustryRuleContext) {
  const { record, records, nextStatus, get, now } = context;
  const requireRule: IndustryRuleContext["requireRule"] = context.requireRule;
  const batch = get(record, "batch");
  const lot = get(record, "lot");
  const active = ["In production", "In rework"].includes(batch?.status ?? "");
  const batchOpen =
    nextStatus === "Consumed" ? active : active || batch?.status === "Planned";
  const voiding = nextStatus === "Voided";
  requireRule(
    voiding || batchOpen,
    "Choose a batch that is open for this material action.",
  );
  requireRule(
    lot && (voiding || lot.status === "Available"),
    "Choose a material lot that has cleared quarantine.",
  );
  const quantity = Number(record.values.quantity);
  let assigned = voiding ? 0 : quantity;
  let consumed = nextStatus === "Consumed" ? quantity : 0;
  for (const entry of records) {
    if (
      entry.id === record.id ||
      entry.module !== "batch-inputs" ||
      entry.values.lot !== lot.id ||
      entry.status === "Voided"
    )
      continue;
    assigned += Number(entry.values.quantity);
    if (entry.status === "Consumed") consumed += Number(entry.values.quantity);
  }
  const available = Number(lot.values.quantity);
  requireRule(
    assigned <= available,
    "This allocation exceeds the material lot’s unassigned quantity.",
  );
  lot.values.unassigned = available - assigned;
  lot.values.consumed = consumed;
  lot.updatedAt = now.toISOString();
}

function validateBatchYield(context: IndustryRuleContext) {
  const { record, records, get, nextStatus, now } = context;
  const requireRule: IndustryRuleContext["requireRule"] = context.requireRule;
  const batch = get(record, "batch");
  requireRule(
    batch?.status === "Quality check",
    "Move the batch to quality check before recording or verifying yield.",
  );
  requireRule(
    Number(record.values.good) > 0 || Number(record.values.scrap) > 0,
    "Enter the good units, scrap units, or both.",
  );
  if (nextStatus === "Verified") {
    const verified = records.filter(
      (entry) =>
        entry.module === "batch-yields" &&
        entry.values.batch === batch.id &&
        entry.status === "Verified",
    );
    batch.values.verifiedGood = [record, ...verified].reduce(
      (total, entry) => total + Number(entry.values.good ?? 0),
      0,
    );
    batch.values.verifiedScrap = [record, ...verified].reduce(
      (total, entry) => total + Number(entry.values.scrap ?? 0),
      0,
    );
    batch.updatedAt = now.toISOString();
  }
}

function validateGrowingCycle(context: IndustryRuleContext) {
  const { record, records, nextStatus, reference, now } = context;
  if (!nextStatus) {
    record.values.harvestLedger = "required";
    return;
  }
  if (nextStatus === "Planted" && record.values.harvestLedger === "required")
    context.requireRule(
      String(record.values.start) <= kenyaDay.format(now),
      "The planting date has not arrived yet.",
    );
  if (nextStatus !== "Harvested" && nextStatus !== "Abandoned") return;
  context.requireRule(
    !records.some(
      (entry) =>
        entry.module === "farm-inputs" &&
        entry.values.cycle === record.id &&
        entry.status === "Recorded",
    ),
    "Apply or void the open farm inputs before closing this cycle.",
  );
  const hasHarvest = records.some(
    (entry) =>
      entry.module === "harvest-lots" &&
      entry.values.cycle === record.id &&
      entry.status !== "Rejected",
  );
  if (nextStatus === "Abandoned") {
    context.requireRule(
      !hasHarvest,
      "Record a harvest for a cycle with usable harvest lots.",
    );
    context.requireRule(reference, "Enter the abandonment reason.");
  } else if (record.values.harvestLedger === "required") {
    context.requireRule(
      hasHarvest,
      "Record a harvest lot before closing this cycle.",
    );
  }
}

function validateFarmEntry(
  context: IndustryRuleContext,
  dateKey: "applied" | "collected",
) {
  const { record, get, now } = context;
  const requireRule: IndustryRuleContext["requireRule"] = context.requireRule;
  const cycle = get(record, "cycle");
  const historicalHarvest =
    dateKey === "collected" &&
    cycle?.status === "Harvested" &&
    cycle.values.harvestLedger !== "required";
  requireRule(
    cycle && (cycle.status === "Planted" || historicalHarvest),
    "Choose a planted growing cycle.",
  );
  const day = String(record.values[dateKey]);
  requireRule(
    day >= String(cycle.values.start) && day <= kenyaDay.format(now),
    "Choose a date between the cycle’s planting date and today.",
  );
}
