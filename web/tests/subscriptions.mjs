import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fixtures } from "./subscription-fixtures.mjs";
const origin = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3000";
const { admin, actor, request, business, command, cleanup } = fixtures(origin);
try {
  const [owner, manager, outsider] = await Promise.all([
    actor(),
    actor(),
    actor(),
  ]);
  const ownerBusiness = await business(owner, "Subscription fixture", "Retail");
  await business(
    outsider,
    "Isolated subscription fixture",
    "Transport and logistics",
  );
  await request(null, "/api/subscription", undefined, 401);
  await command(owner, {
    type: "inviteMember",
    member: { email: manager.email, name: "Manager", role: "Manager" },
  });

  const initial = await request(manager, "/api/subscription");
  assert.ok(Math.abs(Date.parse(initial.subscription.trialEndsAt) - Date.now() - 30*86400000) < 300000);
  assert.deepEqual(initial.subscription, {
    trialEndsAt: initial.subscription.trialEndsAt,
    requestedPlan: null,
    activePlan: null,
    periodEndsAt: null,
    status: "pilot",
  });
  assert.deepEqual(
    initial.plans.map((plan) => [plan.label, plan.monthlyKes]),
    [
      ["Starter", 0],
      ["Growth", 500],
      ["Business", 1500],
    ],
  );
  await request(manager, "/api/subscription", { plan: "business" }, 403);
  await request(
    owner,
    "/api/subscription",
    { plan: "business", activePlan: "business" },
    400,
  );
  await command(
    owner,
    { type: "updateProfile", profile: { plan: "Business" } },
    400,
  );

  const requested = await request(owner, "/api/subscription", {
    plan: "business",
  });
  assert.equal(requested.subscription.requestedPlan, "business");
  assert.equal(requested.subscription.status, "pilot");
  assert.equal(requested.subscription.activePlan, null);
  assert.deepEqual(
    (await request(outsider, "/api/subscription")).subscription.requestedPlan,
    null,
  );
  assert.deepEqual(
    (await request(manager, "/api/subscription")).subscription,
    requested.subscription,
  );
  const directActivation = await owner.client.rpc(
    "set_confirmed_business_plan",
    { target_business: ownerBusiness, plan: "starter" },
  );
  assert.ok(
    directActivation.error,
    "A customer token must not activate a subscription.",
  );

  const workId = randomUUID();
  await request(owner, "/api/sector-work", {
    action: "create",
    id: workId,
    sector: "transport",
    title: "Training day",
    dueDate: null,
  });
  const activate = (plan, paid_through) =>
    admin.rpc("set_confirmed_business_plan", {
      target_business: ownerBusiness,
      plan,
      ...(paid_through && { paid_through }),
    });
  assert.equal((await activate("starter")).error, null);
  const starter = await request(owner, "/api/subscription");
  assert.equal(starter.subscription.activePlan, "starter");
  assert.equal(starter.subscription.requestedPlan, "business");
  assert.equal(starter.subscription.status, "active");
  await command(
    owner,
    { type: "addBranch", name: "Overflow branch", location: "Nairobi" },
    409,
  );
  await command(
    owner,
    {
      type: "inviteMember",
      member: {
        email: "second-seat@biashara-test.invalid",
        name: "Extra seat",
        role: "Manager",
      },
    },
    409,
  );
  await request(owner, "/api/financial-overview", undefined, 403);
  await request(
    owner,
    `/api/sector-records?workId=${workId}&format=csv`,
    undefined,
    403,
  );
  await request(owner, `/api/sector-records?workId=${workId}`);

  assert.equal(
    (
      await activate(
        "growth",
        new Date(Date.now() + 86400 * 1000).toISOString(),
      )
    ).error,
    null,
  );
  await command(owner, { type: "addBranch", name: "Two", location: "Nairobi" });
  await command(owner, {
    type: "addBranch",
    name: "Three",
    location: "Mombasa",
  });
  await command(
    owner,
    { type: "addBranch", name: "Four", location: "Nakuru" },
    409,
  );
  await request(owner, "/api/financial-overview");
  const exportResponse = await fetch(
    `${origin}/api/sector-records?workId=${workId}&format=csv`,
    {
      headers: { Authorization: `Bearer ${owner.token}` },
      signal: AbortSignal.timeout(15000),
    },
  );
  assert.equal(exportResponse.status, 200);
  assert.match(exportResponse.headers.get("content-type"), /text\/csv/);
  await exportResponse.text();
  console.log(
    "PASS shared Subscription plan requests, role and tenant isolation, protected activation, and confirmed plan limits",
  );
} finally {
  await cleanup();
}
