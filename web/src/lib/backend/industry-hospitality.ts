import type { IndustryRecord } from "../industries";
import type { IndustryRuleContext } from "./industry-rule-context";

const kenyaDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Africa/Nairobi",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

function openTicket(record: IndustryRecord) {
  return (
    record.module === "kitchen" &&
    record.status !== "Served" &&
    record.status !== "Cancelled"
  );
}

function occupiedStay(record: IndustryRecord, roomId: string) {
  return (
    record.module === "stays" &&
    record.values.room === roomId &&
    record.status === "Checked in"
  );
}

function validateSeating(context: IndustryRuleContext) {
  const { record, records, get, nextStatus } = context;
  if (nextStatus) {
    context.requireRule(
      !records.some(
        (ticket) => openTicket(ticket) && ticket.values.seating === record.id,
      ),
      "Serve or cancel all kitchen tickets before clearing this seating.",
    );
    return;
  }
  const table = get(record, "table");
  context.requireRule(
    table?.status === "Available",
    "Choose a table in service.",
  );
  context.requireRule(
    Number(record.values.party) <= Number(table.values.capacity),
    "The party is larger than this table’s seat count.",
  );
  context.requireRule(
    !records.some(
      (entry) =>
        entry.values.table === table.id &&
        ((entry.module === "seatings" && entry.status === "Seated") ||
          openTicket(entry)),
    ),
    "Clear the previous seating and kitchen tickets before seating this table.",
  );
}

function validateKitchenTicket(context: IndustryRuleContext) {
  const { record, records, get, nextStatus } = context;
  const course = Number(record.values.course);
  if (!nextStatus) {
    const selectedSeating = get(record, "seating");
    const seatingTable = selectedSeating && get(selectedSeating, "table");
    const selectedTable = get(record, "table");
    context.requireRule(
      !selectedSeating ||
        (selectedSeating.status === "Seated" &&
          seatingTable &&
          (!selectedTable || seatingTable.id === selectedTable.id)),
      "Choose an active seating for the selected table.",
    );
    const table = seatingTable ?? selectedTable;
    context.requireRule(
      table?.status === "Available",
      "Choose a table in service.",
    );
    const seating =
      selectedSeating ??
      records.find(
        (entry) =>
          entry.module === "seatings" &&
          entry.values.table === table.id &&
          entry.status === "Seated",
      );
    record.values.table = table.id;
    if (seating) record.values.seating = seating.id;
    if (record.values.course === undefined) return;
    context.requireRule(
      seating,
      "Choose a seating before numbering its courses.",
    );
    context.requireRule(course <= 20, "Enter a course number from 1 to 20.");
    const seatingTickets = records.filter(
      (entry) =>
        entry.module === "kitchen" && entry.values.seating === seating.id,
    );
    context.requireRule(
      course === 1 ||
        seatingTickets.some((entry) => entry.values.course === course - 1),
      "Add the previous course first.",
    );
    context.requireRule(
      !seatingTickets.some(
        (entry) =>
          Number(entry.values.course) > course &&
          ["Preparing", "Ready", "Served"].includes(entry.status),
      ),
      "A later course is already in preparation or served.",
    );
    if (
      seatingTickets.some(
        (entry) => openTicket(entry) && Number(entry.values.course) < course,
      )
    ) {
      record.status = "Held";
    }
    return;
  }
  if ((nextStatus === "Preparing" || nextStatus === "Queued") && course > 1) {
    context.requireRule(
      !records.some(
        (entry) =>
          openTicket(entry) &&
          entry.values.seating === record.values.seating &&
          Number(entry.values.course) < course,
      ),
      "Serve or cancel the earlier courses before sending this one to the kitchen.",
    );
  }
}

function validateStay(context: IndustryRuleContext) {
  const { record, records, get, nextStatus, role, now } = context;
  const room = get(record, "room");
  if (!nextStatus) {
    context.requireRule(
      room && room.status !== "Out of service",
      "Choose a room in service.",
    );
    context.requireRule(
      record.values.guests === undefined ||
        Number(record.values.guests) <= Number(room.values.capacity),
      "The party is larger than this room’s guest capacity.",
    );
    context.requireRule(
      !records.some(
        (entry) =>
          entry.module === "stays" &&
          entry.values.room === room.id &&
          ["Reserved", "Checked in"].includes(entry.status) &&
          String(entry.values.start) < String(record.values.end) &&
          String(record.values.start) < String(entry.values.end),
      ),
      "This room is already reserved for those dates.",
    );
  }
  if (nextStatus === "Checked in") {
    const today = kenyaDay.format(now);
    context.requireRule(
      room?.status === "Available",
      "Choose a room ready for check-in.",
    );
    context.requireRule(
      String(record.values.start) <= today && today < String(record.values.end),
      "Check-in must fall within the reserved dates.",
    );
    context.requireRule(
      !records.some((entry) => occupiedStay(entry, room.id)),
      "The previous guest must check out before this room can accept another guest.",
    );
  }
  if (nextStatus === "Checked out" && room?.status === "Available") {
    const at = now.toISOString();
    const status = "Needs cleaning";
    room.status = status;
    room.updatedAt = at;
    room.history = [
      ...(room.history ?? []),
      { status, at, role, note: "Guest checked out." },
    ];
  }
}

export function validateHospitality(context: IndustryRuleContext) {
  const { record, records, nextStatus } = context;
  switch (record.module) {
    case "tables":
      if (nextStatus === "Inactive") {
        context.requireRule(
          !records.some(
            (entry) =>
              entry.values.table === record.id &&
              ((entry.module === "seatings" && entry.status === "Seated") ||
                openTicket(entry)),
          ),
          "Clear the seating and kitchen tickets before taking this table out of service.",
        );
      }
      break;
    case "seatings":
      validateSeating(context);
      break;
    case "kitchen":
      validateKitchenTicket(context);
      break;
    case "stays":
      validateStay(context);
      break;
    case "rooms":
      if (nextStatus && nextStatus !== "Available") {
        context.requireRule(
          !records.some((entry) => occupiedStay(entry, record.id)),
          "Check out the current guest before changing the room’s housekeeping status.",
        );
      }
      break;
  }
}
