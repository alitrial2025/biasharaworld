import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { setTimeout as wait } from "node:timers/promises";
import { fixtures } from "./subscription-fixtures.mjs";

const origin = "http://127.0.0.1:3086";
const { actor, business, request, command, admin, cleanup } = fixtures(origin);
const dir = mkdtempSync(tmpdir() + "/provider-fixtures-");
const file = dir + "/state.json";
function state(values = {}) {
  writeFileSync(file, JSON.stringify(values));
}
state();
const server = spawn(
  process.execPath,
  [
    "--import",
    "./tests/local-providers.mjs",
    "node_modules/next/dist/bin/next",
    "start",
    "--hostname",
    "127.0.0.1",
    "--port",
    "3086",
  ],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      FIXTURE_CONTROL: file,
      VERCEL_ENV: "",
      NEXT_PUBLIC_APP_URL: "https://fixture.invalid",
      DIDIT_API_KEY: "sk_test_local",
      DIDIT_WEBHOOK_SECRET: "testfixture",
      DIDIT_WORKFLOW_ID: randomUUID(),
      DIDIT_COMPANY_WORKFLOW_ID: randomUUID(),
      PAYSTACK_SECRET_KEY: "sk_test_fixture",
      PAYSTACK_SHOP_SANDBOX: "true",
      PAYSTACK_SUBSCRIPTIONS: "true",
      PAYSTACK_CALLBACK_ORIGIN: "https://fixture.invalid",
    },
  },
);
async function webhook(ref, didit = false, expected = 200, valid = true) {
  const body = JSON.stringify(
    didit
      ? { session_id: ref }
      : { event: "charge.success", data: { reference: ref } },
  );
  const key = valid ? (didit ? "testfixture" : "sk_test_fixture") : "wrong";
  const result = await fetch(
    origin +
      (didit ? "/api/identity-verification/webhook" : "/api/payments/webhook"),
    {
      method: "POST",
      body,
      headers: {
        "x-timestamp": String(Math.floor(Date.now() / 1000)),
        [didit ? "x-signature" : "x-paystack-signature"]: createHmac(
          didit ? "sha256" : "sha512",
          key,
        )
          .update(body)
          .digest("hex"),
      },
    },
  );
  assert.equal(result.status, expected, await result.text());
}
try {
  for (let i = 0; i < 80; i++) {
    assert.equal(server.exitCode, null);
    if (
      (await fetch(origin + "/api/subscription").catch(() => null))?.status ===
      401
    )
      break;
    await wait(200);
  }
  const [owner, manager, entity, buyer] = await Promise.all([
    actor(),
    actor(),
    actor(),
    actor(),
  ]);
  const id = await business(owner, "Checkout fixture", "Retail");
  await business(entity, "Entity fixture", "Retail");
  await command(owner, {
    type: "inviteMember",
    member: { email: manager.email, name: "Manager", role: "Manager" },
  });
  const kyc = "/api/identity-verification",
    kyb = "/api/company-verification",
    bank = "/api/payments/settlement",
    billing = "/api/subscription";
  for (const [user, legalStructure] of [
    [owner, "individual"],
    [entity, "registered_entity"],
  ]) {
    await request(user, kyc, { action: "start" }, 403);
    await request(user, kyc, { action: "declare", legalStructure });
    const check = await request(user, kyc, { action: "start" });
    const session = new URL(check.next).pathname.slice(1);
    await webhook(session, true, 401, false);
    assert.equal(
      (await request(user, kyc)).merchantStatus,
      "owner_identity_required",
    );
    await webhook(session, true);
    assert.equal(
      (await request(user, kyc)).merchantStatus,
      user === owner ? "verified" : "company_verification_required",
    );
  }
  await request(owner, kyb, { action: "start" }, 403);
  const company = await request(entity, kyb, { action: "start" });
  await webhook(new URL(company.next).pathname.slice(1), true);
  const reviewed = await request(entity, kyb);
  assert.equal(reviewed.kenyaRegistryPassed, true);
  assert.equal(reviewed.representativeReview, "Pending");
  assert.equal(reviewed.merchantStatus, "company_verification_required");
  const details = { bankCode: "002", accountNumber: "12345678" };
  await request(entity, bank, details, 403);
  await request(manager, bank, details, 403);
  assert.equal((await request(owner, bank, details)).status, "pending");
  console.log(
    "PASS signed KYC and KYB, independent representative gate and settlement authorization",
  );
  await command(owner, {
    type: "addProduct",
    product: {
      name: "Fixture",
      size: "1 unit",
      sku: "TEST",
      category: "Food",
      price: 100,
      cost: 60,
      stock: 5,
      reorder: 2,
      art: 7,
    },
  });
  const { workspace } = await command(owner, {
    type: "shop",
    published: true,
    name: "Demo shop",
  });
  const slug = workspace.slug;
  const order = await request(buyer, "/api/shop/" + slug, {
    requestId: randomUUID(),
    address: "Nairobi",
    cart: { [workspace.state.products[0].id]: 1 },
  });
  for (const status of ["Confirmed", "Packing", "Dispatched", "Delivered"]) {
    await command(owner, { type: "orderStatus", id: order.id, status });
    if (status === "Packing")
      await command(owner, {
        type: "pack",
        id: order.id,
        productId: workspace.state.products[0].id,
      });
  }
  const portal = async () =>
    (await request(buyer, "/api/portal/" + slug)).orders[0];
  const checkout = "/api/payments/order/" + slug,
    input = { orderId: order.id, action: "start" };
  assert.equal((await portal()).onlinePayment, null);
  await request(buyer, checkout, input, 409);
  state({ bank: true });
  assert.equal((await portal()).onlinePayment, "available");
  const orderUrl = (await request(buyer, checkout, input)).checkoutUrl;
  state();
  assert.equal((await request(buyer, checkout, input)).status, "suspended");
  state({ bank: true, paid: true });
  const ref = new URL(orderUrl).pathname.slice(1);
  await webhook(ref);
  await webhook(ref);
  assert.equal((await portal()).paid, true);
  assert.equal((await request(owner, billing)).subscription.status, "pilot");
  console.log(
    "PASS verified settlement, suspended checkout and idempotent delivered order reconciliation",
  );
  const pay = { plan: "growth", action: "checkout", periodEndsAt: null };
  await request(manager, billing, pay, 403);
  await request(owner, billing, { ...pay, amount: 1 }, 400);
  await request(owner, billing, { ...pay, plan: "starter" }, 400);
  state();
  const started = await request(owner, billing, pay);
  const plan = new URL(started.checkoutUrl).pathname.slice(1);
  assert.ok(plan.startsWith("plan-"));
  assert.equal(
    (await request(owner, billing, pay)).checkoutUrl,
    started.checkoutUrl,
  );
  assert.equal((await request(manager, billing)).billing, undefined);
  await request(owner, billing, { ...pay, plan: "business" }, 409);
  assert.equal(
    (await request(owner, billing, { action: "refresh" })).subscription.status,
    "pilot",
  );
  await webhook(plan, false, 401, false);
  for (const override of [
    { amount: 1 },
    { currency: "USD" },
    { domain: "live" },
    { reference: "other" },
    { channel: "unknown" },
    { subaccount: { id: 12 } },
    { subaccount: { subaccount_code: "ACCT_fixture" } },
  ]) {
    state({ paid: true, override });
    await webhook(plan, false, 409);
  }
  assert.equal((await request(owner, billing)).subscription.status, "pilot");
  state({ paid: true });
  await Promise.all([webhook(plan), webhook(plan)]);
  const first = await request(owner, billing);
  assert.equal(first.subscription.activePlan, "growth");
  assert.equal(first.billing.lastPayment.amountMinor, 50000);
  assert.equal(first.billing.pending, null);
  await webhook(plan);
  assert.equal(
    (await request(owner, billing)).subscription.periodEndsAt,
    first.subscription.periodEndsAt,
  );
  await request(owner, billing, pay, 409);
  const renewal = { ...pay, periodEndsAt: first.subscription.periodEndsAt };
  await request(owner, billing, { ...renewal, plan: "business" }, 409);
  await request(owner, billing, renewal);
  const next = await request(owner, billing, { action: "refresh" });
  assert.ok(
    Date.parse(next.subscription.periodEndsAt) -
      Date.parse(first.subscription.periodEndsAt) >=
      28 * 86400000,
  );
  const forbidden = await owner.client.rpc("confirm_subscription_checkout", {
    ref: plan,
    provider_id: "12",
    paid: new Date().toISOString(),
    amount: 50000,
    provider_mode: "test",
  });
  assert.ok(forbidden.error);
  const ledger = await admin
    .from("subscription_checkouts")
    .select("reference")
    .eq("business_id", id);
  assert.equal(ledger.data.length, 2);
  console.log(
    "PASS isolated plan billing, mismatches, duplicate webhooks, refresh, renewal and stale checkout protection",
  );
} finally {
  server.kill();
  await cleanup();
  unlinkSync(file);
  rmdirSync(dir);
}
