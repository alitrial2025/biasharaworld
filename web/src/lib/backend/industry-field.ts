import type { IndustryRecord } from "../industries";
import type { IndustryRuleContext } from "./industry-rule-context";

const openProject = ["Planned", "Active", "On hold"];
const billableProject = ["Active", "On hold", "Completed"];
const assignableDispatch = ["Scheduled", "Exception"];
const zero = BigInt(0);
const maxProjectBudget = BigInt(1_000_000_000_000);

function dispatchAssignment(records: IndustryRecord[], dispatchId: string) {
  return records.find(
    (entry) =>
      entry.module === "dispatch-assignments" &&
      entry.values.dispatch === dispatchId &&
      entry.status === "Assigned",
  );
}

function validateDispatchAssignment(context: IndustryRuleContext) {
  const { record, records, get, nextStatus, now } = context;
  const dispatch = get(record, "dispatch");
  context.requireRule(
    dispatch && assignableDispatch.includes(dispatch.status),
    "Choose a scheduled dispatch or one with an exception before assigning or releasing a driver.",
  );

  if (nextStatus === "Released") {
    delete dispatch.values.driver;
    delete dispatch.values.routeStop;
    dispatch.updatedAt = now.toISOString();
    return;
  }

  const driver = get(record, "driver");
  context.requireRule(
    driver?.status === "Available",
    "Choose an available driver.",
  );
  context.requireRule(
    !dispatchAssignment(records, dispatch.id),
    "Release the current driver assignment before assigning this dispatch again.",
  );

  const stop = record.values.routeStop;
  if (stop !== undefined) {
    const scheduled = new Set(
      records
        .filter(
          (entry) =>
            entry.module === "dispatch" &&
            entry.values.due === dispatch.values.due,
        )
        .map((entry) => entry.id),
    );
    context.requireRule(
      !records.some(
        (entry) =>
          entry.module === "dispatch-assignments" &&
          entry.status !== "Released" &&
          entry.values.driver === driver.id &&
          entry.values.routeStop === stop &&
          scheduled.has(String(entry.values.dispatch)),
      ),
      "This driver already has that route stop number on the scheduled date.",
    );
    dispatch.values.routeStop = stop;
  }
  dispatch.values.driver = driver.id;
  dispatch.updatedAt = now.toISOString();
}

function validateDispatch(context: IndustryRuleContext) {
  const { record, records, get, nextStatus, now, role } = context;
  const assignment = dispatchAssignment(records, record.id);
  if (!assignment) return;

  if (nextStatus === "Dispatched") {
    context.requireRule(
      get(assignment, "driver")?.status === "Available",
      "The assigned driver is unavailable. Release the assignment and choose an available driver.",
    );
  }
  if (nextStatus === "Delivered" || nextStatus === "Cancelled") {
    const at = now.toISOString();
    const status = nextStatus === "Delivered" ? "Completed" : "Released";
    assignment.status = status;
    assignment.updatedAt = at;
    assignment.history = [
      ...(assignment.history ?? []),
      {
        status,
        at,
        role,
        note:
          nextStatus === "Delivered"
            ? "Dispatch delivered"
            : "Dispatch cancelled",
      },
    ];
  }
}

function projectFinancials(
  project: IndustryRecord,
  records: IndustryRecord[],
  transition?: { id: string; status: string },
) {
  let approvedBudget = BigInt(project.values.budget ?? 0);
  let certifiedClaims = zero;
  let recordedPayments = zero;
  for (const entry of records) {
    if (entry.values.project !== project.id) continue;
    const status =
      transition?.id === entry.id ? transition.status : entry.status;
    if (entry.module === "change-orders" && status === "Approved") {
      approvedBudget +=
        BigInt(entry.values.additionalCost ?? 0) -
        BigInt(entry.values.credit ?? 0);
    }
    if (
      entry.module === "progress-claims" &&
      ["Certified", "Paid"].includes(status)
    ) {
      const amount = BigInt(entry.values.amount);
      certifiedClaims += amount;
      if (status === "Paid") recordedPayments += amount;
    }
  }
  return { approvedBudget, certifiedClaims, recordedPayments };
}

function updateProjectFinancials(
  context: IndustryRuleContext,
  project: IndustryRecord,
  transition?: { id: string; status: string },
) {
  const { approvedBudget, certifiedClaims, recordedPayments } =
    projectFinancials(project, context.records, transition);
  context.requireRule(
    approvedBudget >= zero && approvedBudget <= maxProjectBudget,
    "Keep the approved budget between KES 0 and KES 10 billion.",
  );
  context.requireRule(
    certifiedClaims <= approvedBudget,
    "Certified claims must stay within the approved project budget.",
  );
  project.values.approvedBudget = Number(approvedBudget);
  project.values.certifiedClaims = Number(certifiedClaims);
  project.values.recordedPayments = Number(recordedPayments);
  project.updatedAt = context.now.toISOString();
}

function validateProject(context: IndustryRuleContext) {
  const { record, records, nextStatus } = context;
  if (nextStatus === "Completed" || nextStatus === "Cancelled") {
    for (const entry of records) {
      if (entry.values.project !== record.id) continue;
      context.requireRule(
        entry.module !== "jobs" ||
          ["Complete", "Cancelled"].includes(entry.status),
        "Complete or cancel the remaining work orders first.",
      );
      context.requireRule(
        entry.module !== "change-orders" || entry.status !== "Submitted",
        "Resolve pending change orders first.",
      );
      context.requireRule(
        nextStatus !== "Cancelled" ||
          entry.module !== "progress-claims" ||
          !["Submitted", "Certified"].includes(entry.status),
        "Resolve submitted or certified progress claims before cancelling this project.",
      );
    }
  }
  updateProjectFinancials(context, record);
}

function validateChangeOrder(context: IndustryRuleContext) {
  const { record, get, nextStatus } = context;
  if (nextStatus && !["Submitted", "Approved"].includes(nextStatus)) return;
  const project = get(record, "project");
  context.requireRule(
    project && openProject.includes(project.status),
    "Select an open project for this change order.",
  );
  if (nextStatus === "Approved") {
    updateProjectFinancials(context, project, {
      id: record.id,
      status: nextStatus,
    });
  }
}

function validateProgressClaim(context: IndustryRuleContext) {
  const { record, get, nextStatus } = context;
  const project = get(record, "project");
  if (!nextStatus) {
    context.requireRule(
      Number(record.values.amount) > 0,
      "Enter a positive claim amount.",
    );
    const workOrder = get(record, "workOrder");
    context.requireRule(
      !workOrder || workOrder.values.project === project?.id,
      "Choose a work order from the same project.",
    );
    return;
  }
  if (!["Submitted", "Certified", "Paid"].includes(nextStatus)) return;
  context.requireRule(
    project && billableProject.includes(project.status),
    "The project must have started before this claim can proceed.",
  );
  const workOrder = get(record, "workOrder");
  context.requireRule(
    !workOrder || workOrder.status === "Complete",
    "Complete the linked work order before submitting this claim.",
  );
  if (nextStatus !== "Submitted") {
    updateProjectFinancials(context, project, {
      id: record.id,
      status: nextStatus,
    });
  }
}

export function validateFieldOperations(context: IndustryRuleContext) {
  const { record, records, get, nextStatus } = context;
  switch (record.module) {
    case "drivers":
      if (nextStatus === "Inactive") {
        context.requireRule(
          !records.some(
            (entry) =>
              entry.module === "dispatch-assignments" &&
              entry.values.driver === record.id &&
              entry.status === "Assigned",
          ),
          "Release or complete this driver's assignments before making the driver inactive.",
        );
      }
      break;
    case "dispatch-assignments":
      validateDispatchAssignment(context);
      break;
    case "dispatch":
      if (nextStatus) validateDispatch(context);
      break;
    case "projects":
      validateProject(context);
      break;
    case "jobs":
      if (nextStatus === "In progress") {
        context.requireRule(
          get(record, "project")?.status === "Active",
          "Activate the project before starting or resuming this work order.",
        );
      }
      break;
    case "change-orders":
      validateChangeOrder(context);
      break;
    case "progress-claims":
      validateProgressClaim(context);
      break;
  }
}
