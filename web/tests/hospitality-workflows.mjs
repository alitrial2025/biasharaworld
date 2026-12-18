import assert from "node:assert/strict";

export async function verifyHospitalityWorkflows({
  actor,
  business,
  add,
  move,
  getRecord,
  today,
  dateOffset,
}) {
  const restaurant = await actor();
  await business(restaurant, "restaurant");
  const table = await add(restaurant, "restaurant", "tables", "Patio 10", {
    capacity: 4,
  });
  await add(
    restaurant,
    "restaurant",
    "seatings",
    "Party too large",
    { table: table.id, party: 5 },
    409,
  );
  const seating = await add(
    restaurant,
    "restaurant",
    "seatings",
    "Patio lunch",
    { table: table.id, party: 4 },
  );
  await add(
    restaurant,
    "restaurant",
    "seatings",
    "Double seating",
    { table: table.id, party: 1 },
    409,
  );
  const starters = await add(
    restaurant,
    "restaurant",
    "kitchen",
    "Lunch course 1",
    {
      seating: seating.id,
      course: 1,
      items: "4 soups",
    },
  );
  const mains = await add(
    restaurant,
    "restaurant",
    "kitchen",
    "Lunch course 2",
    {
      seating: seating.id,
      course: 2,
      items: "4 mains",
    },
  );
  assert.equal(starters.values.table, table.id);
  assert.equal(mains.status, "Held");
  await move(restaurant, "restaurant", mains, "Queued", 409);
  await move(restaurant, "restaurant", seating, "Cleared", 409);
  await move(restaurant, "restaurant", table, "Inactive", 409);
  await move(restaurant, "restaurant", starters, "Preparing");
  await move(
    restaurant,
    "restaurant",
    { ...starters, status: "Preparing" },
    "Ready",
  );
  await move(
    restaurant,
    "restaurant",
    { ...starters, status: "Ready" },
    "Served",
  );
  await move(restaurant, "restaurant", mains, "Queued");
  await move(
    restaurant,
    "restaurant",
    { ...mains, status: "Queued" },
    "Cancelled",
    409,
  );
  await move(
    restaurant,
    "restaurant",
    { ...mains, status: "Queued" },
    "Cancelled",
    200,
    "Guest declined the main course",
  );
  assert.equal(
    (await getRecord(restaurant, mains.name)).history.at(-1).note,
    "Guest declined the main course",
  );
  await move(restaurant, "restaurant", seating, "Cleared");
  await move(restaurant, "restaurant", table, "Inactive");

  const hotel = await actor();
  await business(hotel, "hospitality");
  const room = await add(hotel, "hospitality", "rooms", "Room 204", {
    capacity: 2,
    rate: 250000,
  });
  const stay = await add(hotel, "hospitality", "stays", "Guest stay A", {
    room: room.id,
    guest: "Guest A",
    guests: 2,
    start: today,
    end: dateOffset(1),
  });
  await add(
    hotel,
    "hospitality",
    "stays",
    "Overlapping reservation",
    {
      room: room.id,
      guest: "Guest B",
      start: today,
      end: dateOffset(2),
    },
    409,
  );
  await move(hotel, "hospitality", stay, "Checked in");
  await move(hotel, "hospitality", room, "Out of service", 409);
  const extra = await add(hotel, "hospitality", "guest-extras", "Extra-1", {
    stay: stay.id, item: "Breakfast", price: 20000, quantity: 2,
  });
  assert.equal(extra.values.total, 40000);
  await move(hotel, "hospitality", { ...stay, status: "Checked in" }, "Checked out", 409);
  await move(hotel, "hospitality", extra, "Posted", 200, "FOLIO-1");
  await move(hotel, "hospitality", { ...extra, status: "Posted" }, "Settled", 200, "RCPT-1");
  await move(
    hotel,
    "hospitality",
    { ...stay, status: "Checked in" },
    "Checked out",
  );
  const dirty = await getRecord(hotel, room.name);
  assert.equal(dirty.status, "Needs cleaning");
  assert.equal(dirty.history.at(-1).note, "Guest checked out.");
  const next = await add(
    hotel,
    "hospitality",
    "stays",
    "Same-day reservation",
    {
      room: room.id,
      guest: "Guest B",
      start: today,
      end: dateOffset(2),
    },
  );
  await move(hotel, "hospitality", next, "Checked in", 409);
  await move(hotel, "hospitality", dirty, "Available", 409);
  await move(hotel, "hospitality", dirty, "Cleaning");
  await move(
    hotel,
    "hospitality",
    { ...dirty, status: "Cleaning" },
    "Ready for inspection",
  );
  await move(
    hotel,
    "hospitality",
    { ...dirty, status: "Ready for inspection" },
    "Available",
  );
  await move(hotel, "hospitality", next, "Checked in");
}
