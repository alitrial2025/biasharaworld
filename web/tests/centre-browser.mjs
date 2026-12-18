import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fixtures } from "./subscription-fixtures.mjs";
import { currentAuthenticatorCode } from "./totp-fixture.mjs";
import assert from "node:assert/strict";
const baseURL = "http://127.0.0.1:3002";
const { actor, business, request, cleanup } = fixtures(baseURL);
const browser = await chromium.launch({
  executablePath: existsSync("/usr/bin/chromium")
    ? "/usr/bin/chromium"
    : undefined,
  args: ["--no-sandbox"],
});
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
  ]);
const owner = await actor();
try {
  await business(owner, "Account centre test", "Retail");
  const ctx = await browser.newContext({
    baseURL,
    viewport: { width: 375, height: 812 },
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const key =
    "sb-" +
    new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0] +
    "-auth-token";
  const session = (await owner.client.auth.getSession()).data.session;
  await page.addInitScript(
    ({ key, session }) => {
      if (!localStorage.getItem(key))
        localStorage.setItem(key, JSON.stringify(session));
    },
    { key, session },
  );
  await page.goto("/dashboard/centre");
  const button = (name) => page.getByRole("button", { name, exact: true });
  await button("Get my referral code").click();
  await page.getByText("0 approved referrals").waitFor();
  await page
    .getByLabel("Message", { exact: true })
    .fill("Please check my setup");
  await button("Send request").click();
  await page.getByText("Support · Open").waitFor();
  await page.getByLabel("Description", { exact: true }).fill("Courier");
  await page.getByLabel("Cash amount in KES").fill("90");
  await ctx.setOffline(true);
  await button("Record expense").click();
  await button("Sync 1 pending").waitFor();
  await ctx.setOffline(false);
  await button("Sync 1 pending").waitFor({ state: "detached" });
  assert.equal(
    (await request(owner, "/api/workspace")).workspace.state.expenses.length,
    1,
  );
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  await page.screenshot({ path: "/tmp/centre-phone.png" });
  await page.goto("/admin");
  await page.getByText("Administrator access required.").waitFor();
  sql("insert into public.platform_operators values('" + owner.id + "')");
  await page.reload();
  await button("Set up two-step verification").click();
  const secret = await page.locator(".hub-card code").innerText();
  await page
    .getByLabel("Six-digit authenticator code")
    .fill(currentAuthenticatorCode(secret));
  await button("Verify code").click();
  await button("Sponsors").click();
  await page.getByText("New sponsor").waitFor();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  await button("Businesses").click();
  await page.getByText("Account centre test", { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS browser MFA enrollment, restricted dashboard, phone layout, support, referrals and offline reconnect",
  );
} finally {
  await browser.close();
  await cleanup();
  sql("delete from public.platform_cases where requester='" + owner.id + "'");
}
