import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { fixtures } from "./subscription-fixtures.mjs";
import { currentAuthenticatorCode } from "./totp-fixture.mjs";
const origin = process.env.TEST_BASE_URL ?? "http://127.0.0.1:3002";
const { actor, request, business, cleanup } = fixtures(origin);
const sql = (query) =>
  execFileSync("docker", [
    "exec",
    "supabase_db_biasharaworld",
    "psql",
    "-U",
    "postgres",
    "-v",
    "ON_ERROR_STOP=1",
    "-Atc",
    query,
  ])
    .toString()
    .trim();
const hub = "/api/centre",
  admin = "/api/platform";
const operator = await actor(),
  a = await actor(),
  b = await actor();
const slug = "pilot-" + randomUUID();
const issue = (body) => request(operator, admin, body);
try {
  const first = await business(a, "Test A", "Retail shop");
  const second = await business(b, "Test B", "Real estate");
  await request(null, admin, undefined, 401);
  await request(a, admin, undefined, 403);
  const direct = await a.client.rpc("platform_overview", {
    actor: operator.id,
    sid: randomUUID(),
    term: "",
  });
  assert.ok(direct.error);
  sql("insert into public.platform_operators values('" + operator.id + "')");
  await request(operator, admin, undefined, 403);
  const { data: enrol, error } = await operator.client.auth.mfa.enroll({
    factorType: "totp",
  });
  assert.equal(error, null);
  const check = await operator.client.auth.mfa.challengeAndVerify({
    factorId: enrol.id,
    code: currentAuthenticatorCode(enrol.totp.secret),
  });
  assert.equal(check.error, null);
  await request(operator, "/api/workspace", undefined, 428);
  operator.token = check.data.access_token;
  assert.equal((await request(operator, hub)).canAdmin, true);
  await issue({
    action: "campaign",
    slug,
    sponsor: "Pilot",
    days: 30,
    capacity: 1,
  });
  const campaign = (await issue()).campaigns.find((c) => c.slug === slug);
  const { code } = await issue({ action: "issue", id: campaign.id, uses: 1 });
  const promo = await issue({ action: "issue", id: campaign.id, uses: 1 });
  assert.equal((await fetch(origin + "/founding/" + slug)).status, 200);
  await issue({ action: "pause", id: campaign.id, paused: true });
  await request(a, hub, { action: "redeem", code }, 409);
  await issue({ action: "pause", id: campaign.id, paused: false });
  await request(a, hub, { action: "redeem", code });
  await request(a, hub, { action: "redeem", code }, 409);
  await request(b, hub, { action: "redeem", code }, 409);
  await request(b, hub, { action: "redeem", code: promo.code }, 409);
  const summary = await request(a, hub);
  assert.equal(summary.grant.platform_campaigns.sponsor, "Pilot");
  const access = await request(a, "/api/subscription");
  assert.deepEqual(access.subscription, summary.plan);
  assert.equal(access.subscription.bonus, true);
  assert.ok(Date.parse(summary.plan.trialEndsAt) > Date.now() + 150 * 86400000);
  assert.equal(
    (await issue()).campaigns.find((c) => c.slug === slug).activated,
    null,
  );
  const invite = await request(a, hub, { action: "invite" });
  await request(a, hub, { action: "refer", code: invite.code }, 409);
  await request(b, hub, { action: "refer", code: invite.code });
  const reward = {
    action: "reward",
    id: second,
    approve: true,
    note: "Verified onboarding",
  };
  await issue(reward);
  await request(operator, admin, reward, 409);
  assert.equal((await request(a, hub)).rewards, 1);
  const extension = {
    action: "extend",
    id: second,
    days: 10,
    previous: null,
    note: "Customer support",
  };
  await issue(extension);
  await request(operator, admin, extension, 409);
  const { id } = await request(a, hub, {
    action: "ticket",
    topic: "Support",
    message: "Private request",
  });
  assert.ok(!(await request(b, hub)).cases.some((c) => c.id === id));
  await issue({
    action: "reply",
    id,
    note: "We have resolved this.",
    state: "Resolved",
  });
  assert.equal((await request(a, hub)).cases[0].state, "Resolved");
  const removal = await request(a, hub, { action: "deletion" });
  const confirm = { action: "confirm", id: removal.id, confirmation: "DELETE" };
  await request(b, hub, confirm, 409);
  await request(a, hub, confirm);
  await request(
    operator,
    admin,
    { action: "reply", id: removal.id, note: "Testing", state: "Resolved" },
    409,
  );
  await request(a, hub, { action: "cancel", id: removal.id });
  await issue({
    action: "suspend",
    id: b.id,
    blocked: true,
    note: "Review requested",
  });
  await request(b, "/api/workspace", undefined, 423);
  assert.equal((await request(b, hub)).suspended, true);
  await issue({
    action: "suspend",
    id: b.id,
    blocked: false,
    note: "Verified owner",
  });
  await issue({
    action: "hold",
    id: second,
    blocked: true,
    note: "Fraud review",
  });
  await request(b, "/api/workspace", undefined, 423);
  await issue({
    action: "hold",
    id: second,
    blocked: false,
    note: "Review complete",
  });
  const { workspace } = await request(b, "/api/workspace");
  const input = {
    businessId: first,
    requestId: randomUUID(),
    revision: workspace.revision,
    command: {
      type: "addExpense",
      expense: {
        method: "Cash",
        category: "Other",
        amount: 120,
        date: "2026-12-18",
        name: "Bus fare",
      },
    },
  };
  await request(b, "/api/workspace", input, 409);
  input.businessId = second;
  await request(b, "/api/workspace", input);
  assert.equal(
    (await request(b, "/api/workspace", input)).result.duplicate,
    true,
  );
  assert.equal(
    (await issue()).audit.some(
      (row) => row.actor === operator.id && row.action === "reward",
    ),
    true,
  );
  const attempt = randomUUID();
  sql(
    "insert into public.business_identity_verifications(business_id,owner_id,workflow_id,session_id,status,checked_at) values('" +
      first +
      "','" +
      a.id +
      "','" +
      randomUUID() +
      "','" +
      attempt +
      "','Declined',now())",
  );
  const feedback = {
    action: "review",
    kind: "Identity",
    id: first,
    attempt,
    note: "Please use a clearer photo.",
    retry: true,
  };
  await request(operator, admin, { ...feedback, attempt: randomUUID() }, 409);
  await issue(feedback);
  assert.equal(
    sql(
      "select retry from public.platform_reviews where session_id='" +
        attempt +
        "'",
    ),
    "t",
  );
  assert.equal(
    sql(
      "select status from public.business_identity_verifications where session_id='" +
        attempt +
        "'",
    ),
    "Declined",
  );
  const body = { action: "notice", industry: "retail", days: 1, note: slug };
  await issue(body);
  const update = (await request(a, hub)).notices.find(
    (n) => n.message === slug,
  );
  assert.ok(update);
  assert.equal(
    (await request(b, hub)).notices.some((n) => n.message === slug),
    false,
  );
  await issue({ action: "withdraw", id: update.id });
  const contact = await request(null, "/api/contact", {
    name: "Account holder",
    business: "Example",
    email: a.email,
    topic: "Recovery",
    message: slug,
  });
  assert.ok((await issue()).inbox.some((item) => item.id === contact.id));
  await issue({ action: "handled", id: contact.id });
  assert.ok(!(await issue()).inbox?.some((item) => item.id === contact.id));
  // Move the disposable business past both deadlines. No provider is configured.
  sql(`update public.platform_grants set ends_at=now()-interval '1 day' where business_id='${first}';
       update public.businesses set bonus_ends_at=now()-interval '1 day',
       growth_trial_ends_at=now()-interval '2 days' where id='${first}'`);
  const ended = await request(a, "/api/subscription");
  assert.equal(ended.subscription.status, "expired");
  assert.equal(ended.subscription.activePlan, null);
  assert.equal(
    sql(`select count(*) from public.subscription_checkouts where business_id='${first}'`),
    "0",
  );
  await operator.client.auth.signOut();
  await request(operator, admin, undefined, 401);
  console.log(
    "PASS verified operator, session revocation, scoped tickets, deletion, grants, referrals, suspensions, audit and offline replay",
  );
} finally {
  await cleanup();
  sql(
    "delete from public.contact_inquiries where message='" +
      slug +
      "';delete from public.platform_notices where message='" +
      slug +
      "';",
  );
  sql(
    "delete from public.platform_cases where requester in ('" +
      a.id +
      "','" +
      b.id +
      "'); delete from public.platform_audit where actor='" +
      operator.id +
      "'; delete from public.platform_codes where campaign in (select id from public.platform_campaigns where slug='" +
      slug +
      "'); delete from public.platform_campaigns where slug='" +
      slug +
      "';",
  );
}
