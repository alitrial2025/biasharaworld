import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { chromium } from "@playwright/test";
import { fixtures } from "./subscription-fixtures.mjs";

const origin = "http://127.0.0.1:3000";
assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL, "http://127.0.0.1:54321");
const { actor, cleanup } = fixtures(origin);
const mail = "http://127.0.0.1:54324/api/v1";
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium")
    ? "/usr/bin/chromium"
    : undefined,
  args: ["--no-sandbox"],
});
try {
  const user = await actor();
  const page = await browser.newPage({
    baseURL: origin,
    viewport: { width: 360, height: 800 },
  });
  page.setDefaultTimeout(15000);
  await page.goto("/forgot-password");
  await page.getByLabel("Email address").fill(user.email);
  await page.getByRole("button", { name: "Send reset link" }).click();
  await page.getByText(/If an account exists/).waitFor();
  let message;
  for (let i = 0; i < 30 && !message; i++) {
    const query = new URLSearchParams({ query: "to:" + user.email });
    const inbox = await (await fetch(mail + "/search?" + query)).json();
    message = inbox.messages?.find((m) =>
      m.To.some((t) => t.Address === user.email),
    );
    if (!message) await wait(250);
  }
  assert.ok(message, "No recovery mail in local Mailpit");
  const body = await (await fetch(mail + "/message/" + message.ID)).json();
  const link = body.HTML.match(/href="([^"]+\/verify\?[^"]+)"/)?.[1].replaceAll(
    "&amp;",
    "&",
  );
  assert.ok(
    link && new URL(link).origin === process.env.NEXT_PUBLIC_SUPABASE_URL,
  );
  assert.ok(
    new URL(link).searchParams
      .get("redirect_to")
      ?.startsWith(origin + "/auth/callback?intent=recovery"),
  );
  await page.goto(link).catch(() => {
    throw new Error("Local recovery navigation failed");
  });
  const password = randomUUID() + "Aa1!";
  await page.locator('[name="password"]').fill(password);
  await page.locator('[name="confirm"]').fill(password);
  await page.getByRole("button", { name: "Save password" }).click();
  await page.getByRole("heading", { name: "Password updated" }).waitFor();
  const result = await user.client.auth.signInWithPassword({
    email: user.email,
    password,
  });
  assert.ok(!result.error && result.data.user.id === user.id);
  console.log(
    "PASS 360px forgot password, local Mailpit link, callback, reset and fresh sign-in for the same account",
  );
} finally {
  await browser.close();
  await cleanup();
}
