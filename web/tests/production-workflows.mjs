import assert from "node:assert/strict";

export async function verifyManufacturing(
  { add, move, getRecord, expect, summaryPath, today },
  owner,
  batch,
) {
  const sector = "manufacturing";
  const lotFields = {
    material: "Box board",
    supplier: "Supplier lot SUP-17",
    received: today,
    quantity: 10,
    unit: "sheets",
  };
  await add(
    owner,
    sector,
    "material-lots",
    "Forged balance",
    {
      ...lotFields,
      unassigned: 99,
    },
    400,
  );
  const lot = await add(owner, sector, "material-lots", "RAW-17", lotFields);
  const input = { batch: batch.id, lot: lot.id, quantity: 6 };
  await add(
    owner,
    sector,
    "batch-inputs",
    "Quarantined allocation",
    input,
    409,
  );
  await move(owner, sector, lot, "Available");
  await add(
    owner,
    sector,
    "batch-inputs",
    "Overallocated",
    { ...input, quantity: 11 },
    409,
  );
  const allocation = await add(
    owner,
    sector,
    "batch-inputs",
    "ALLOC-17",
    input,
  );
  assert.equal((await getRecord(owner, lot.name)).values.unassigned, 4);
  await move(owner, sector, allocation, "Consumed", 409);
  await move(owner, sector, batch, "In production");
  const active = { ...batch, status: "In production" };
  await move(owner, sector, active, "Quality check", 409);
  await move(owner, sector, allocation, "Consumed");
  assert.equal((await getRecord(owner, lot.name)).values.consumed, 6);
  await move(owner, sector, active, "Quality check");
  const quality = { ...batch, status: "Quality check" };
  await move(owner, sector, quality, "Released", 409, "QC-101");
  const output = await add(owner, sector, "batch-yields", "OUTPUT-17", {
    batch: batch.id,
    good: 5,
    scrap: 1,
  });
  await move(owner, sector, output, "Verified");
  assert.equal((await getRecord(owner, batch.name)).values.verifiedGood, 5);
  assert.equal((await getRecord(owner, batch.name)).values.verifiedScrap, 1);
  const available = { ...lot, status: "Available" };
  await move(owner, sector, available, "Quarantined");
  await move(owner, sector, quality, "Released", 409, "QC-101");
  await move(owner, sector, lot, "Available");
  await move(owner, sector, quality, "Released", 409);
  await move(owner, sector, quality, "Released", 200, "QC-101");
  assert.equal(
    (await getRecord(owner, batch.name)).history.at(-1).note,
    "QC-101",
  );
  assert.equal((await expect(owner, summaryPath)).counts.batches, 0);
}

export async function verifyAgriculture(
  { add, move, getRecord, expect, summaryPath, today, dateOffset },
  owner,
) {
  const sector = "agriculture";
  const cycle = await add(owner, sector, "growing", "Field A bean cycle", {
    crop: "Beans",
    plot: "Field A",
    start: dateOffset(-2),
    end: dateOffset(5),
  });
  const harvest = {
    cycle: cycle.id,
    collected: today,
    quantity: 8,
    unit: "crates",
  };
  await add(owner, sector, "harvest-lots", "Unplanted harvest", harvest, 409);
  await move(owner, sector, cycle, "Planted");
  const planted = { ...cycle, status: "Planted" };
  await move(owner, sector, planted, "Harvested", 409);
  await add(
    owner,
    sector,
    "harvest-lots",
    "Future harvest",
    { ...harvest, collected: dateOffset(1) },
    409,
  );
  const input = await add(owner, sector, "farm-inputs", "INPUT-17", {
    cycle: cycle.id,
    input: "Compost",
    lot: "SUP-12",
    quantity: 2,
    unit: "bags",
    applied: today,
  });
  const lot = await add(owner, sector, "harvest-lots", "HARVEST-17", {
    ...harvest,
    grade: "A",
  });
  await move(owner, sector, planted, "Harvested", 409);
  await move(owner, sector, input, "Applied");
  await move(owner, sector, planted, "Harvested");
  await move(owner, sector, lot, "Packed");
  const packed = { ...lot, status: "Packed" };
  await move(owner, sector, packed, "Handed over", 409);
  await move(
    owner,
    sector,
    packed,
    "Handed over",
    200,
    "County market / DN-17",
  );
  assert.equal(
    (await getRecord(owner, lot.name)).history.at(-1).note,
    "County market / DN-17",
  );
  assert.equal((await expect(owner, summaryPath)).counts["harvest-lots"], 0);
}
