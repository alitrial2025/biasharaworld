// Loaded only in the local test server spawned by provider-flows.mjs.
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";

assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL, "http://127.0.0.1:54321");
assert.equal(process.env.PAYSTACK_SECRET_KEY, "sk_test_fixture");
const original = globalThis.fetch;
const sessions = new Map();
const charges = new Map();
globalThis.fetch = async (input, init) => {
  const url = new URL(input.url || input);
  if (url.hostname === "127.0.0.1" || url.hostname === "localhost")
    return original(input, init);
  const request = new Request(input, init);
  const path = url.pathname;
  const state = JSON.parse(readFileSync(process.env.FIXTURE_CONTROL, "utf8"));
  if (url.hostname === "verification.didit.me") {
    assert.equal(request.headers.get("x-api-key"), "sk_test_local");
    if (path === "/v3/session/") {
      const { workflow_id, vendor_data, callback } = await request.json();
      assert.ok(callback.startsWith("https://fixture.invalid/dashboard/"));
      const session_id = randomUUID();
      const session = {
        session_id,
        workflow_id,
        vendor_data,
        environment: "sandbox",
        session_kind: vendor_data.startsWith("company:") ? "business" : "user",
        status: "Not Started",
        url: "https://verify.didit.me/" + session_id,
      };
      sessions.set(session_id, session);
      return Response.json(session);
    }
    const session = sessions.get(path.split("/")[3]);
    assert.ok(session);
    return Response.json({
      ...session,
      status: state.identity ?? "Approved",
      registry_checks: [
        {
          status: "Approved",
          data_resolved: true,
          company: { country_code: "KEN" },
        },
      ],
    });
  }
  assert.equal(url.hostname, "api.paystack.co");
  assert.equal(request.headers.get("authorization"), "Bearer sk_test_fixture");
  const ok = (data) => Response.json({ status: true, data });
  if (path === "/bank")
    return ok([
      { name: "Fixture", code: "002", active: true, currency: "KES" },
    ]);
  if (path === "/subaccount") {
    const body = await request.json();
    assert.equal(body.settlement_bank, "002");
    assert.equal(body.bank_code, undefined);
    assert.equal(body.account_number, "12345678");
    assert.equal(body.percentage_charge, 0);
    assert.ok(body.business_name);
    return ok({ subaccount_code: "ACCT_fixture" });
  }
  if (path === "/subaccount/ACCT_fixture")
    return ok({
      subaccount_code: "ACCT_fixture",
      active: true,
      is_verified: !!state.bank,
      currency: "KES",
      percentage_charge: 0,
    });
  if (path === "/transaction/initialize") {
    const charge = await request.json();
    const ref = charge.reference;
    assert.ok(!charges.has(ref));
    if (ref.startsWith("plan-")) {
      assert.equal(
        charge.callback_url,
        "https://fixture.invalid/dashboard/subscription",
      );
      assert.equal(charge.subaccount, undefined);
      assert.equal(charge.amount, 50000);
    } else assert.equal(charge.subaccount, "ACCT_fixture");
    charges.set(ref, charge);
    return ok({
      reference: ref,
      authorization_url: "https://checkout.paystack.com/" + ref,
    });
  }
  assert.ok(path.startsWith("/transaction/verify/"));
  const ref = path.split("/").pop();
  const charge = charges.get(ref);
  assert.ok(charge);
  return ok({
    status: state.paid ? "success" : "pending",
    reference: ref,
    id: parseInt(ref.split("-")[1], 16) + 1,
    domain: "test",
    channel: "mobile_money",
    amount: charge.amount,
    currency: "KES",
    paid_at: state.paid ? new Date().toISOString() : null,
    subaccount: charge.subaccount ? { subaccount_code: charge.subaccount } : {},
    ...state.override,
  });
};
