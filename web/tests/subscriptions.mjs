import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const database = process.env.NEXT_PUBLIC_SUPABASE_URL;
const origin = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3000";
for (const target of [database, origin]) {
  assert.ok(["127.0.0.1", "localhost"].includes(new URL(target).hostname), "Use the disposable local database.");
}
const auth = { persistSession: false, autoRefreshToken: false };
const admin = createClient(database, process.env.SUPABASE_SECRET_KEY, { auth });
const users = [];
const businesses = [];

async function actor() {
  const email = `subscription-${randomUUID()}@biashara-test.invalid`;
  const password = `${randomUUID()}Aa1!`;
  const created = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  assert.equal(created.error, null);
  users.push(created.data.user.id);
  const client = createClient(database, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, { auth });
  const login = await client.auth.signInWithPassword({ email, password });
  assert.equal(login.error, null);
  const { access_token: token, user } = login.data.session;
  return { email, token, client, id: user.id };
}

async function request(actor, path, input, status = 200) {
  const response = await fetch(origin + path, {
    method: input === undefined ? "GET" : "POST",
    headers: {
      ...(actor && { Authorization: `Bearer ${actor.token}` }),
      ...(input !== undefined && { "Content-Type": "application/json" }),
    },
    body: input === undefined ? undefined : JSON.stringify(input),
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json();
  assert.equal(response.status, status, JSON.stringify(result));
  return result;
}

async function business(owner, name, type) {
  const { workspace } = await request(owner, "/api/workspace", {
    type: "createBusiness", profile: { name, business: name, type, location: "Nairobi" },
  });
  businesses.push(workspace.businessId);
  return workspace.businessId;
}

async function command(actor, command, status) {
  const { workspace } = await request(actor, "/api/workspace");
  return request(actor, "/api/workspace", { requestId: randomUUID(), revision: workspace.revision, command }, status);
}

try {
  const [owner, manager, outsider] = await Promise.all([actor(), actor(), actor()]);
  const ownerBusiness = await business(owner, "Subscription fixture", "Retail");
  await business(outsider, "Isolated subscription fixture", "Transport and logistics");
  await request(null, "/api/subscription", undefined, 401);
  await command(owner, { type: "inviteMember", member: { email: manager.email, name: "Manager", role: "Manager" } });

  const initial = await request(manager, "/api/subscription");
  assert.deepEqual(initial.subscription, { requestedPlan: null, activePlan: null, periodEndsAt: null, status: "pilot" });
  assert.deepEqual(initial.plans.map(plan => [plan.label, plan.monthlyKes]), [["Starter", 0], ["Growth", 990], ["Business", 2490]]);
  await request(manager, "/api/subscription", { plan: "business" }, 403);
  await request(owner, "/api/subscription", { plan: "business", activePlan: "business" }, 400);
  await command(owner, { type: "updateProfile", profile: { plan: "Business" } }, 400);

  const requested = await request(owner, "/api/subscription", { plan: "business" });
  assert.equal(requested.subscription.requestedPlan, "business");
  assert.equal(requested.subscription.status, "pilot");
  assert.equal(requested.subscription.activePlan, null);
  assert.deepEqual((await request(outsider, "/api/subscription")).subscription, initial.subscription);
  assert.deepEqual((await request(manager, "/api/subscription")).subscription, requested.subscription);
  const directActivation = await owner.client.rpc("set_confirmed_business_plan", { target_business: ownerBusiness, plan: "starter" });
  assert.ok(directActivation.error, "A customer token must not activate a subscription.");

  const workId = randomUUID();
  await request(owner, "/api/sector-work", { action: "create", id: workId, sector: "transport", title: "Training day", dueDate: null });
  const activate = (plan, paid_through) => admin.rpc("set_confirmed_business_plan", {
    target_business: ownerBusiness, plan, ...(paid_through && { paid_through }),
  });
  assert.equal((await activate("starter")).error, null);
  const starter = await request(owner, "/api/subscription");
  assert.equal(starter.subscription.activePlan, "starter");
  assert.equal(starter.subscription.requestedPlan, "business");
  assert.equal(starter.subscription.status, "active");
  await command(owner, { type: "addBranch", name: "Overflow branch", location: "Nairobi" }, 409);
  await command(owner, { type: "inviteMember", member: { email: "second-seat@biashara-test.invalid", name: "Extra seat", role: "Manager" } }, 409);
  await request(owner, "/api/financial-overview", undefined, 403);
  await request(owner, `/api/sector-records?workId=${workId}&format=csv`, undefined, 403);
  await request(owner, `/api/sector-records?workId=${workId}`);

  assert.equal((await activate("growth", new Date(Date.now() + 86400 * 1000).toISOString())).error, null);
  await command(owner, { type: "addBranch", name: "Two", location: "Nairobi" });
  await command(owner, { type: "addBranch", name: "Three", location: "Mombasa" });
  await command(owner, { type: "addBranch", name: "Four", location: "Nakuru" }, 409);
  await request(owner, "/api/financial-overview");
  const exportResponse = await fetch(`${origin}/api/sector-records?workId=${workId}&format=csv`, {
    headers: { Authorization: `Bearer ${owner.token}` }, signal: AbortSignal.timeout(15000),
  });
  assert.equal(exportResponse.status, 200);
  assert.match(exportResponse.headers.get("content-type"), /text\/csv/);
  await exportResponse.text();
  console.log("PASS shared Subscription plan requests, role and tenant isolation, protected activation, and confirmed plan limits");
} finally {
  for (const id of businesses) {
    await admin.from("business_commands").delete().eq("business_id", id);
    await admin.from("businesses").delete().eq("id", id);
  }
  for (const id of users) await admin.auth.admin.deleteUser(id);
}
