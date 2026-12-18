import assert from "node:assert/strict";

export async function verifyFieldWorkflows({
  actor,
  business,
  workspaceCommand,
  add,
  move,
  getRecord,
  dateOffset,
}) {
  const carrier = await actor();
  await business(carrier, "logistics");
  const dispatch = (name, due = dateOffset(1)) =>
    add(carrier, "logistics", "dispatch", name, {
      pickup: "Warehouse",
      dropoff: "Customer receiving bay",
      due,
    });
  const job = await dispatch("DEL-1");
  const second = await dispatch("DEL-2");
  const driver = await add(carrier, "logistics", "drivers", "Driver A", {
    vehicle: "Fleet van 1",
  });
  const otherCarrier = await actor();
  await business(otherCarrier, "logistics");
  const otherDriver = await add(
    otherCarrier,
    "logistics",
    "drivers",
    "Driver B",
    {},
  );
  await add(
    carrier,
    "logistics",
    "dispatch-assignments",
    "Cross-business driver link",
    { dispatch: job.id, driver: otherDriver.id },
    400,
  );
  await add(
    carrier,
    "logistics",
    "dispatch",
    "Unverified driver link",
    {
      pickup: "Warehouse",
      dropoff: "Store",
      due: dateOffset(1),
      driver: driver.id,
    },
    400,
  );
  const assign = (name, dispatch, routeStop = 1, status = 200) =>
    add(
      carrier,
      "logistics",
      "dispatch-assignments",
      name,
      { dispatch: dispatch.id, driver: driver.id, routeStop },
      status,
    );
  const assignment = await assign("Route A stop 1", job);
  await assign("Duplicate job assignment", job, 2, 409);
  await assign("Duplicate route stop", second, 1, 409);
  const separateDay = await dispatch("DEL-3", dateOffset(2));
  const replacement = await assign("Separate delivery date", separateDay);
  await move(carrier, "logistics", replacement, "Released", 409);
  await move(
    carrier,
    "logistics",
    replacement,
    "Released",
    200,
    "Driver reassigned",
  );
  const changedDispatch = await getRecord(carrier, separateDay.name);
  assert.equal(changedDispatch.values.driver, undefined);

  await move(carrier, "logistics", driver, "Unavailable");
  await move(carrier, "logistics", job, "Dispatched", 409);
  await move(
    carrier,
    "logistics",
    { ...driver, status: "Unavailable" },
    "Available",
  );
  await move(carrier, "logistics", job, "Dispatched");
  await move(carrier, "logistics", assignment, "Released", 409, "Move driver");
  const dispatched = { ...job, status: "Dispatched" };
  await move(carrier, "logistics", dispatched, "Delivered", 409);
  await move(
    carrier,
    "logistics",
    dispatched,
    "Delivered",
    200,
    "Signed delivery note DEL-1",
  );
  const closed = await getRecord(carrier, assignment.name);
  assert.equal(closed.status, "Completed");
  assert.equal(closed.history.at(-1).note, "Dispatch delivered");
  const delivered = await getRecord(carrier, job.name);
  assert.equal(delivered.values.proof, "Signed delivery note DEL-1");
  assert.equal(delivered.values.driver, driver.id);

  const builder = await actor();
  const supervisor = await actor();
  await business(builder, "construction");
  await workspaceCommand(builder, {
    type: "inviteMember",
    member: { name: "Site manager", email: supervisor.email, role: "Manager" },
  });
  const project = await add(
    builder,
    "construction",
    "projects",
    "Workshop refurbishment",
    {
      site: "Nairobi workshop",
      budget: 100_000,
      due: dateOffset(30),
    },
  );
  assert.equal(project.values.approvedBudget, 100_000);
  assert.equal(project.values.certifiedClaims, 0);
  const workOrder = await add(
    supervisor,
    "construction",
    "jobs",
    "Work order 1",
    {
      project: project.id,
      summary: "Roof installation",
      due: dateOffset(10),
    },
  );
  await move(supervisor, "construction", workOrder, "In progress", 409);
  await move(builder, "construction", project, "Active");
  const activeProject = { ...project, status: "Active" };
  await move(supervisor, "construction", workOrder, "In progress");
  await move(builder, "construction", activeProject, "Completed", 409);
  const claim = await add(
    supervisor,
    "construction",
    "progress-claims",
    "Claim C-1",
    {
      project: project.id,
      workOrder: workOrder.id,
      scope: "Roof and materials",
      amount: 130_000,
    },
  );
  await move(supervisor, "construction", claim, "Submitted", 409);
  await move(
    supervisor,
    "construction",
    { ...workOrder, status: "In progress" },
    "Complete",
  );
  await move(supervisor, "construction", claim, "Submitted");
  const submittedClaim = { ...claim, status: "Submitted" };
  await move(
    builder,
    "construction",
    submittedClaim,
    "Certified",
    409,
    "CERT-1",
  );

  const change = await add(
    supervisor,
    "construction",
    "change-orders",
    "Change CO-1",
    {
      project: project.id,
      scope: "Additional roof supports",
      additionalCost: 50_000,
    },
  );
  await move(supervisor, "construction", change, "Submitted");
  const submittedChange = { ...change, status: "Submitted" };
  await move(
    supervisor,
    "construction",
    submittedChange,
    "Approved",
    403,
    "CLIENT-1",
  );
  await move(builder, "construction", submittedChange, "Approved", 409);
  await move(
    builder,
    "construction",
    submittedChange,
    "Approved",
    200,
    "CLIENT-1",
  );
  await move(
    supervisor,
    "construction",
    submittedClaim,
    "Certified",
    403,
    "CERT-1",
  );
  await move(
    builder,
    "construction",
    submittedClaim,
    "Certified",
    200,
    "CERT-1",
  );
  const certified = { ...claim, status: "Certified" };
  await move(builder, "construction", certified, "Paid", 409);
  await move(builder, "construction", certified, "Paid", 200, "BANK-1");
  const financials = (await getRecord(builder, project.name)).values;
  assert.equal(financials.budget, 100_000);
  assert.equal(financials.approvedBudget, 150_000);
  assert.equal(financials.certifiedClaims, 130_000);
  assert.equal(financials.recordedPayments, 130_000);

  const credit = await add(
    supervisor,
    "construction",
    "change-orders",
    "Credit CO-2",
    {
      project: project.id,
      scope: "Proposed materials credit",
      credit: 30_000,
    },
  );
  await move(supervisor, "construction", credit, "Submitted");
  const pendingCredit = { ...credit, status: "Submitted" };
  await move(
    builder,
    "construction",
    pendingCredit,
    "Approved",
    409,
    "CLIENT-2",
  );
  await move(builder, "construction", activeProject, "Completed", 409);
  await move(
    builder,
    "construction",
    pendingCredit,
    "Rejected",
    200,
    "Certified claims are already due",
  );
  await move(builder, "construction", activeProject, "Completed");
  assert.equal(
    (await getRecord(builder, project.name)).values.approvedBudget,
    150_000,
  );
  console.log(
    "Field workflows passed for dispatch assignments, proof handoff, site work orders and owner-controlled approvals against the project budget.",
  );
}
