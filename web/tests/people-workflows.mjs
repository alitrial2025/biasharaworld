import assert from "node:assert/strict";

export async function verifyPeopleWorkflows({
  actor,
  business,
  workspaceCommand,
  add,
  move,
  getRecord,
  expect,
  dateOffset,
  summaryPath,
}) {
  {
    const owner = await actor();
    await business(owner, "education");
    const course = await add(owner, "education", "courses", "TRAIN-101", {
      start: dateOffset(-1),
      end: dateOffset(7),
      capacity: 4,
    });
    await move(owner, "education", course, "Open");
    const enrolment = await add(owner, "education", "enrolments", "ENROL-101", {
      course: course.id,
      student: "LEARNER-101",
    });
    const classValues = {
      course: course.id,
      start: `${dateOffset(1)}T10:00:00+03:00`,
      minutes: 60,
    };
    const session = await add(
      owner,
      "education",
      "classes",
      "CLASS-101",
      classValues,
    );
    await add(
      owner,
      "education",
      "classes",
      "CLASS-CLASH",
      { ...classValues, start: `${dateOffset(1)}T10:59:00+03:00` },
      409,
    );
    await add(
      owner,
      "education",
      "attendance",
      "BEFORE-OPEN",
      { session: session.id, enrolment: enrolment.id },
      409,
    );
    await move(owner, "education", session, "Open");
    const form = { session: session.id, enrolment: enrolment.id };
    const attendance = await add(
      owner,
      "education",
      "attendance",
      "ATTEND-101",
      form,
    );
    await add(owner, "education", "attendance", "ATTEND-DUPLICATE", form, 409);
    const openSession = await getRecord(owner, "CLASS-101");
    await move(owner, "education", openSession, "Closed", 409);
    await move(owner, "education", attendance, "Present");
    await move(owner, "education", openSession, "Closed");
    await move(
      owner,
      "education",
      await getRecord(owner, "ATTEND-101"),
      "Absent",
      409,
    );
    const feeValues = {
      enrolment: enrolment.id,
      due: dateOffset(-1),
      amount: 25000,
    };
    const fee = await add(
      owner,
      "education",
      "school-fees",
      "FEE-101",
      feeValues,
    );
    const anotherFee = await add(
      owner,
      "education",
      "school-fees",
      "FEE-102",
      feeValues,
    );
    await move(owner, "education", fee, "Received", 409);
    await move(owner, "education", fee, "Received", 200, "TILL-101");
    await move(owner, "education", anotherFee, "Received", 409, "till-101");
    assert.equal(
      (await getRecord(owner, "FEE-101")).values.payment,
      "TILL-101",
    );
    assert.equal((await expect(owner, summaryPath)).counts["school-fees"], 1);
  }
  {
    const owner = await actor();
    await business(owner, "healthcare");
    const details = {
      client: "CLIENT-201",
      start: `${dateOffset(1)}T10:00:00+03:00`,
      service: "FRONT-DESK",
    };
    await add(
      owner,
      "healthcare",
      "appointments",
      "Private note in the title",
      details,
      400,
    );
    const appointment = await add(
      owner,
      "healthcare",
      "appointments",
      "APPT-201",
      details,
    );
    await add(
      owner,
      "healthcare",
      "appointments",
      "APPT-DUPLICATE",
      details,
      409,
    );
    await move(owner, "healthcare", appointment, "No show", 409);
    const handoff = { appointment: appointment.id, destination: "DESK-02" };
    await add(
      owner,
      "healthcare",
      "admin-handoffs",
      "HANDOFF-TOO-EARLY",
      handoff,
      409,
    );
    await move(owner, "healthcare", appointment, "Arrived");
    const administration = await add(
      owner,
      "healthcare",
      "admin-handoffs",
      "HANDOFF-201",
      handoff,
    );
    await add(
      owner,
      "healthcare",
      "admin-handoffs",
      "HANDOFF-DUPLICATE",
      handoff,
      409,
    );
    await move(owner, "healthcare", administration, "Acknowledged");
    await move(
      owner,
      "healthcare",
      await getRecord(owner, "HANDOFF-201"),
      "Closed",
    );
    const bill = await add(owner, "healthcare", "clinic-bills", "BILL-201", {
      appointment: appointment.id,
      amount: 30000,
      due: dateOffset(1),
    });
    await move(owner, "healthcare", bill, "Issued");
    const issued = await getRecord(owner, "BILL-201");
    await move(
      owner,
      "healthcare",
      issued,
      "Received",
      400,
      "a narrative entry",
    );
    await move(owner, "healthcare", issued, "Received", 200, "MPESA-201");
    assert.equal(
      (await getRecord(owner, "BILL-201")).values.payment,
      "MPESA-201",
    );
  }
  {
    const owner = await actor();
    await business(owner, "nonprofit");
    const manager = await actor();
    await workspaceCommand(owner, {
      type: "inviteMember",
      member: {
        name: "Programme manager",
        email: manager.email,
        role: "Manager",
      },
    });
    const programme = await add(
      owner,
      "nonprofit",
      "programmes",
      "PROGRAMME-301",
      { budget: 80000, due: dateOffset(21) },
    );
    const fund = await add(owner, "nonprofit", "funds", "FUND-301", {
      programme: programme.id,
      budget: 50000,
      purpose: "Classroom supplies",
    });
    assert.equal(fund.values.available, 0);
    await add(
      owner,
      "nonprofit",
      "funds",
      "FUND-FORGED",
      {
        programme: programme.id,
        budget: 50000,
        purpose: "Forged totals",
        available: 50000,
      },
      400,
    );
    await move(owner, "nonprofit", programme, "Active");
    const donation = await add(
      manager,
      "nonprofit",
      "donations",
      "DONATION-301",
      {
        programme: programme.id,
        fund: fund.id,
        donor: "DONOR-301",
        amount: 40000,
        date: dateOffset(0),
      },
    );
    const proposal = {
      fund: fund.id,
      amount: 30000,
      date: dateOffset(0),
      purpose: "Learning materials",
    };
    const expense = await add(
      manager,
      "nonprofit",
      "fund-spend",
      "EXPENSE-301",
      proposal,
    );
    const next = await add(
      manager,
      "nonprofit",
      "fund-spend",
      "EXPENSE-302",
      proposal,
    );
    await move(owner, "nonprofit", fund, "Closed", 409);
    await move(manager, "nonprofit", expense, "Recorded", 403, "SUPPLIER-301");
    await move(owner, "nonprofit", expense, "Recorded", 409, "SUPPLIER-301");
    await move(manager, "nonprofit", donation, "Received", 200, "RECEIPT-301");
    await move(owner, "nonprofit", expense, "Recorded", 200, "SUPPLIER-301");
    const totals = (await getRecord(owner, "FUND-301")).values;
    assert.equal(totals.received, 40000);
    assert.equal(totals.spent, 30000);
    assert.equal(totals.available, 10000);
    await move(owner, "nonprofit", next, "Recorded", 409, "SUPPLIER-302");
    await move(
      owner,
      "nonprofit",
      await getRecord(owner, "EXPENSE-301"),
      "Reversed",
      200,
      "REVERSAL-301",
    );
    assert.equal((await getRecord(owner, "FUND-301")).values.available, 40000);
    await move(owner, "nonprofit", next, "Recorded", 200, "SUPPLIER-302");
    await move(owner, "nonprofit", fund, "Closed");
  }
}
