import assert from "node:assert/strict";
import test from "node:test";
import { diditConfig, matchesDiditSessionEnvironment } from "../src/lib/backend/provider-config.mjs";

test("Didit separates hosted credentials and requires live production decisions", () => {
  const fixtures = {
    VERCEL_ENV: "production",
    BIASHARA_PRODUCTION_SUPABASE_URL: "https://production.example",
    NEXT_PUBLIC_SUPABASE_URL: "https://preview.example",
    DIDIT_API_KEY: "sk_test_fixture",
    DIDIT_WEBHOOK_SECRET: "fixture",
    DIDIT_WORKFLOW_ID: "11111111-1111-4111-8111-111111111111",
    DIDIT_COMPANY_WORKFLOW_ID: "22222222-2222-4222-8222-222222222222",
  };
  const original = Object.fromEntries(Object.keys(fixtures).map((key) => [key, process.env[key]]));

  try {
    Object.assign(process.env, fixtures);
    for (const kind of ["user", "business"]) assert.equal(diditConfig(kind), null);

    process.env.DIDIT_API_KEY = "sk_live_fixture";
    assert.equal(diditConfig("user")?.workflowId, fixtures.DIDIT_WORKFLOW_ID);
    assert.equal(diditConfig("business")?.workflowId, fixtures.DIDIT_COMPANY_WORKFLOW_ID);
    assert.equal(matchesDiditSessionEnvironment("sandbox", false), false);
    assert.equal(matchesDiditSessionEnvironment("sandbox", true), false);
    assert.equal(matchesDiditSessionEnvironment(undefined, false), true);
    assert.equal(matchesDiditSessionEnvironment(undefined, true), false);
    assert.equal(matchesDiditSessionEnvironment("live", true), true);

    process.env.DIDIT_WORKFLOW_ID = "aaaaaaaa-1111-4111-8111-111111111111";
    process.env.DIDIT_COMPANY_WORKFLOW_ID = process.env.DIDIT_WORKFLOW_ID.toUpperCase();
    assert.equal(diditConfig("business"), null);
    delete process.env.DIDIT_WORKFLOW_ID;
    assert.equal(diditConfig("business"), null);
    process.env.DIDIT_WORKFLOW_ID = fixtures.DIDIT_WORKFLOW_ID;
    process.env.DIDIT_COMPANY_WORKFLOW_ID = fixtures.DIDIT_COMPANY_WORKFLOW_ID;
    process.env.DIDIT_API_KEY = "legacy-fixture";
    assert.ok(diditConfig("user"));

    process.env.VERCEL_ENV = "preview";
    process.env.DIDIT_API_KEY = "sk_live_fixture";
    for (const kind of ["user", "business"]) assert.equal(diditConfig(kind), null);
    process.env.DIDIT_API_KEY = "sk_test_fixture";
    for (const kind of ["user", "business"]) assert.ok(diditConfig(kind));
    assert.equal(matchesDiditSessionEnvironment("live", true), false);
    assert.equal(matchesDiditSessionEnvironment("sandbox", true), true);
  } finally {
    for (const [key, value] of Object.entries(original)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
