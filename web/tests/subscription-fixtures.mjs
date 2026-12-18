import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const database = process.env.NEXT_PUBLIC_SUPABASE_URL;
export function fixtures(origin) {
  for (const target of [database, origin]) {
    assert.ok(
      ["127.0.0.1", "localhost"].includes(new URL(target).hostname),
      "Use the disposable local database.",
    );
  }
  const auth = { persistSession: false, autoRefreshToken: false };
  const admin = createClient(database, process.env.SUPABASE_SECRET_KEY, {
    auth,
  });
  const users = [];
  const businesses = [];

  async function actor() {
    const email = `subscription-${randomUUID()}@biashara-test.invalid`;
    const password = `${randomUUID()}Aa1!`;
    const created = await admin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });
    assert.equal(created.error, null);
    users.push(created.data.user.id);
    const client = createClient(
      database,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
      { auth },
    );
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
      type: "createBusiness",
      profile: { name, business: name, type, location: "Nairobi" },
    });
    businesses.push(workspace.businessId);
    return workspace.businessId;
  }

  async function command(actor, command, status) {
    const { workspace } = await request(actor, "/api/workspace");
    return request(
      actor,
      "/api/workspace",
      { requestId: randomUUID(), revision: workspace.revision, command },
      status,
    );
  }

  async function cleanup() {
    for (const id of businesses) {
      await admin.from("business_commands").delete().eq("business_id", id);
      await admin.from("businesses").delete().eq("id", id);
    }
    for (const id of users) await admin.auth.admin.deleteUser(id);
  }

  return { admin, actor, request, business, command, cleanup };
}
