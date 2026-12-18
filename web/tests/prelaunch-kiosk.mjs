import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { setTimeout as wait } from "node:timers/promises";
import { fixtures } from "./subscription-fixtures.mjs";

const origin = "http://127.0.0.1:3097";
const { actor, business, request, command, cleanup } = fixtures(origin);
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
    "3097",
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
      PAYSTACK_SHOP_SANDBOX: "false",
      PAYSTACK_SUBSCRIPTIONS: "true",
      PAYSTACK_CALLBACK_ORIGIN: "https://fixture.invalid",
    },
  },
);
import { chromium } from "@playwright/test";
import { existsSync } from "node:fs";
let browser;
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
  const [owner, cashier, other, buyer] = await Promise.all([
    actor(),
    actor(),
    actor(),
    actor(),
  ]);
  const kiosk = await business(owner, "Kiosk Macadamia", "Retail and kiosks");
  await business(other, "Second kiosk", "Retail and kiosks");
  const path = "/api/workspace",
    plan = "/api/subscription",
    shop = "/api/storefront";
  const get = async (user = owner) => (await request(user, path)).workspace;
  const invoice = async () => (await request(owner, plan)).subscription;
  const save = async (commandBody, user = owner) =>
    command(user, commandBody, 200);
  const username = "kiosk-" + randomUUID().slice(0, 8);
  const item = "Macadamia " + randomUUID().slice(0, 7);
  await save({
    type: "inviteMember",
    member: { email: cashier.email, name: "Cashier", role: "Cashier" },
  });
  await save({
    type: "addProduct",
    product: {
      name: item,
      size: "1 bag",
      category: "Food",
      sku: "NUT100",
      price: 100,
      cost: 60,
      stock: 5,
      reorder: 3,
      art: 2,
    },
  });
  const initial = await get(cashier);
  const id = initial.state.products[0].id;
  assert.equal(initial.role, "Cashier");
  assert.equal(initial.state.products[0].stock, 5);
  await request(
    cashier,
    plan,
    { action: "checkout", plan: "growth", periodEndsAt: null },
    403,
  );
  await request(cashier, "/api/financial-overview", undefined, 403);
  await request(cashier, "/api/payments/direct", undefined, 403);
  await request(
    owner,
    "/api/payments/settlement",
    { bankCode: "002", accountNumber: "12345678" },
    503,
  );
  await save({ type: "openRegister", amount: 20000 }, cashier);
  await save({ type: "cart", id, quantity: 1 }, cashier);
  const sale = {
    businessId: kiosk,
    requestId: randomUUID(),
    revision: (await get(cashier)).revision,
    command: {
      type: "checkout",
      payments: [{ method: "Cash", amount: 10000 }],
    },
  };
  // Treat the first response as lost. Reopen the workspace and replay the exact bytes.
  await request(cashier, path, sale);
  const reopen = await get(cashier);
  assert.equal(reopen.state.operations.receipts.length, 1);
  const retry = await request(cashier, path, JSON.parse(JSON.stringify(sale)));
  assert.equal(retry.result.duplicate, true);
  assert.equal(retry.workspace.state.products[0].stock, 4);
  assert.equal(retry.workspace.state.operations.receipts.length, 1);
  console.log(
    "PASS 5 → 4. Cashier POS KES 100. Lost response replayed, one receipt. Owner billing, direct settings and financial overview denied.",
  );
  const paybill = {
    type: "mpesa_paybill",
    recipient: "Kiosk Macadamia",
    number: "003322",
    account: "NUT-001",
  };
  const till = {
    type: "mpesa_till",
    recipient: "Kiosk Macadamia",
    number: "004455",
  };
  await request(owner, "/api/payments/direct", { methods: [till, paybill] });
  const setup = await request(owner, shop);
  const saved = await request(owner, shop, {
    action: "save",
    revision: setup.revision,
    username,
    draft: {
      ...setup.draft,
      template: "market",
      name: "Kiosk Macadamia",
      headline: "Shop fresh nuts",
      description: "Fresh nuts in Nairobi",
      email: "test@example.com",
      fulfillment: "pickup",
      pickup: "Nairobi West",
      catalog: "all",
    },
  });
  const publish = {
    action: "publish",
    revision: saved.revision,
    requestId: randomUUID(),
  };
  await request(owner, shop, publish, 403);
  const verify = "/api/identity-verification";
  await request(owner, verify, {
    action: "declare",
    legalStructure: "individual",
  });
  const kyc = await request(owner, verify, { action: "start" });
  assert.ok(kyc.next);
  state({ identity: "In Review" });
  assert.equal(
    (await request(owner, verify, { action: "refresh" })).status,
    "In Review",
  );
  await request(owner, shop, publish, 403);
  state({ identity: "Approved" });
  assert.equal(
    (await request(owner, verify, { action: "refresh" })).merchantStatus,
    "verified",
  );
  const paymentReady = async () =>
    (await request(owner, "/api/getting-started")).steps.find(
      (step) => step.slug === "payments",
    ).done;
  await request(owner, "/api/payments/direct", {
    methods: [
      {
        type: "bank_transfer",
        recipient: "Kiosk Macadamia",
        bank: "Fixture",
        number: "0000012345",
      },
    ],
  });
  assert.equal(await paymentReady(), false);
  await request(owner, "/api/payments/direct", { methods: [till, paybill] });
  assert.equal(await paymentReady(), true);
  const published = await request(owner, shop, publish);
  assert.equal(published.published, true);
  const slug = (await get()).slug;
  browser = await chromium.launch({
    executablePath: existsSync("/usr/bin/chromium")
      ? "/usr/bin/chromium"
      : undefined,
    args: ["--no-sandbox"],
  });
  const page = await browser.newPage({
    baseURL: origin,
    viewport: { width: 360, height: 800 },
  });
  page.setDefaultTimeout(12000);
  await page.goto("/" + published.username);
  await page.getByText(item, { exact: true }).first().waitFor();
  await page.goto("/shops");
  await page.getByPlaceholder("Search shops, products or services").fill(item);
  const found = page.locator('a[href="/' + published.username + '"]').first();
  await found.click();
  await page.waitForURL(origin + "/" + published.username);
  await page.getByText(item, { exact: true }).first().waitFor();
  assert.equal(new URL(page.url()).pathname, "/" + published.username);
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  console.log(
    "PASS public phone 360px. Signed out direct page and product search resolve to /" +
      published.username +
      ". Verification gates publish.",
  );
  const publicOrder = "/api/shop/" + slug,
    portal = "/api/portal/" + slug;
  const buy = {
    requestId: randomUUID(),
    cart: { [id]: 1 },
    address: "Saturday 10am",
  };
  const subBefore = await invoice();
  await request(null, publicOrder, buy, 401);
  const order = await request(buyer, publicOrder, buy);
  assert.equal(order.id, (await request(buyer, publicOrder, buy)).id);
  const orders = (await request(buyer, portal)).orders;
  assert.equal(orders.length, 1);
  assert.equal(orders[0].paymentStatus, "Awaiting payment");
  assert.equal(orders[0].total, 10000);
  assert.deepEqual(orders[0].directPaymentMethods, [till, paybill]);
  assert.equal(orders[0].onlinePayment, null);
  // A later settings edit cannot redirect a buyer with an outstanding order.
  await request(owner, "/api/payments/direct", {
    methods: [
      { ...till, number: "009999" },
      { ...paybill, account: "OTHER" },
    ],
  });
  assert.deepEqual(
    (await request(buyer, portal)).orders[0].directPaymentMethods,
    [],
  );
  await request(owner, "/api/payments/direct", { methods: [till, paybill] });
  console.log(
    "PASS changed Till and PayBill account cannot redirect a pending order.",
  );
  await request(
    buyer,
    "/api/payments/order/" + slug,
    { action: "start", orderId: order.id },
    409,
  );
  assert.equal((await request(other, portal)).orders.length, 0);
  const session = (await buyer.client.auth.getSession()).data.session;
  await page.evaluate(
    (s) => localStorage.setItem("sb-127-auth-token", JSON.stringify(s)),
    session,
  );
  await page.goto("/portal/" + slug);
  const picker = page.getByLabel("Pay the business directly");
  await picker.selectOption("mpesa_till");
  await page.getByText(till.number, { exact: true }).first().waitFor();
  await picker.selectOption("mpesa_paybill");
  for (const text of [paybill.account, paybill.number])
    await page.getByText(text, { exact: true }).first().waitFor();
  assert.equal(await page.getByText(/Paystack|Pay online/).count(), 0);
  const paid = {
    type: "orderPaid",
    id: order.id,
    method: "M-Pesa",
    received: 10000,
    reference: "ABCD123456",
  };
  await command(other, paid, 400);
  await command(owner, { ...paid, received: 9999 }, 400);
  const payRequest = {
    businessId: kiosk,
    requestId: randomUUID(),
    revision: (await get()).revision,
    command: paid,
  };
  await request(other, path, payRequest, 409);
  const receipt = await request(owner, path, payRequest);
  assert.ok(receipt.result.id);
  assert.equal((await request(owner, path, payRequest)).result.duplicate, true);
  await command(owner, paid, 400);
  await command(
    owner,
    { type: "orderStatus", id: order.id, status: "Cancelled" },
    400,
  );
  await command(
    owner,
    {
      type: "return",
      id: receipt.result.id,
      productId: id,
      quantity: 1,
      restock: true,
      reason: "Cannot restock before dispatch",
    },
    400,
  );
  assert.equal((await get()).state.products[0].stock, 4);
  for (const status of ["Confirmed", "Packing", "Dispatched", "Delivered"]) {
    await save({ type: "orderStatus", id: order.id, status });
    if (status === "Packing")
      await save({ type: "pack", id: order.id, productId: id });
  }
  assert.equal(
    (await request(buyer, portal)).orders[0].receiptId,
    receipt.result.id,
  );
  await save({ type: "closeRegister", amount: 30000 }, cashier);
  const lateReplay = await request(cashier, path, sale);
  assert.equal(lateReplay.result.duplicate, true);
  assert.equal(lateReplay.workspace.state.operations.receipts.length, 1);
  assert.equal(lateReplay.workspace.state.products[0].cost, 0);
  const final = (await get()).state;
  assert.deepEqual(await invoice(), subBefore);
  assert.equal(final.operations.deliveries.length, 1);
  assert.equal(final.products[0].stock, 3);
  assert.equal(final.sales.length, 2);
  assert.equal(final.operations.receipts.length, 2);
  assert.equal(final.operations.registers[0].counted, 30000);
  assert.equal(final.operations.registers[0].expected, 30000);
  assert.deepEqual((await request(owner, "/api/financial-overview")).inflows, {
    Cash: 10000,
    "M-Pesa": 10000,
  });
  assert.equal((await get(other)).state.sales.length, 0);
  assert.equal((await get(cashier)).state.operations.receipts.length, 1);
  console.log(
    "PASS 4 → 3. One KES 100 order paid by M-Pesa. Cash + M-Pesa = KES 200. Opening 200, expected 300, counted 300. Two receipts, no extra stock decrement. Other merchant isolated.",
  );
  if (process.env.KIOSK_CAPTURE) {
    // Strip fixture contact and session data before sharing with the native contract test.
    const sample = JSON.parse(JSON.stringify(final));
    sample.members = [];
    sample.customers = [];
    sample.profile.email = "";
    for (const r of sample.operations.receipts) delete r.recordedBy;
    writeFileSync(
      process.env.KIOSK_CAPTURE,
      JSON.stringify(sample).replaceAll(
        /[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}/gi,
        "fixture",
      ),
    );
  }
  const ledger = JSON.stringify(final);
  const checkout = { action: "checkout", plan: "growth", periodEndsAt: null };
  await request(owner, plan, checkout);
  state({ override: { status: "failed" } });
  const failed = await request(owner, plan, { action: "refresh" });
  assert.deepEqual(failed.subscription, subBefore);
  state({ paid: true });
  const first = await request(owner, plan, { action: "refresh" });
  assert.equal(first.subscription.activePlan, "growth");
  assert.equal(first.billing.lastPayment.amountMinor, 50000);
  await request(owner, plan, {
    ...checkout,
    periodEndsAt: first.subscription.periodEndsAt,
  });
  const renewal = await request(owner, plan, { action: "refresh" });
  assert.ok(
    Date.parse(renewal.subscription.periodEndsAt) >
      Date.parse(first.subscription.periodEndsAt),
  );
  assert.equal(JSON.stringify((await get()).state), ledger);
  console.log(
    "PASS simulated failed charge grants no access. KES 500 first charge and renewal leave all merchant records unchanged.",
  );
  const again = await request(buyer, publicOrder, {
    ...buy,
    requestId: randomUUID(),
  });
  await command(owner, { ...paid, id: again.id, reference: "abcd123456" }, 400);
  await save({ type: "orderStatus", id: again.id, status: "Cancelled" });
  assert.equal((await get()).state.operations.receipts.length, 2);
  console.log(
    "PASS normalized reference reuse on another order rejected. Cancel released its reservation.",
  );
} finally {
  await browser?.close();
  server.kill();
  await cleanup();
  unlinkSync(file);
  rmdirSync(dir);
}
