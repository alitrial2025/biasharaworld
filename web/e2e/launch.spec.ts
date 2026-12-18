import { test, expect } from "@playwright/test";
import { compareTerms } from "../src/lib/borrowing";
import {
  subscriptionAccess,
  effectivePlan,
  subscriptionPlans,
} from "../src/lib/subscription-plans";

test("compare equal payments using exact cents and separate fees", () => {
  const a = { monthly: "9000", months: "6", fees: "500" };
  expect(compareTerms("50000", a)).toEqual({ total: 5450000, cost: 450000 });
  expect(
    compareTerms("10.01", { monthly: "5.01", months: "2", fees: "0.02" }),
  ).toEqual({ total: 1004, cost: 3 });
  expect(
    compareTerms("50000", { monthly: "4700", months: "12", fees: "" }),
  ).toEqual({ total: 5640000, cost: 640000 });
  for (const bad of ["1e5", "0", "-1", "8.999", "60000", ""])
    expect(compareTerms(bad, a)).toBeNull();
  for (const months of ["0", "3.5", "361", "6x"])
    expect(compareTerms("1", { ...a, months })).toBeNull();
  expect(compareTerms("1", { ...a, fees: "-1" })).toBeNull();
});

test("trial expiry, preferences, paid renewals and earlier pilots are separate", () => {
  const current = {
    requestedPlan: "business" as const,
    activePlan: null,
    periodEndsAt: null,
  };
  const end = "2027-01-01T12:00:00Z",
    now = Date.parse(end);
  expect(effectivePlan(subscriptionAccess(current, null, now))).toBeNull();
  expect(
    effectivePlan(subscriptionAccess(current, end, now - 1)),
  ).toMatchObject({ id: "growth", teamLimit: 5, branchLimit: 3 });
  expect(effectivePlan(subscriptionAccess(current, end, now))).toMatchObject({
    id: "starter",
    teamLimit: 1,
    csvExports: false,
  });
  const paid = {
    ...current,
    activePlan: "business" as const,
    periodEndsAt: end,
  };
  expect(effectivePlan(subscriptionAccess(paid, null, now - 1))?.id).toBe(
    "business",
  );
  expect(effectivePlan(subscriptionAccess(paid, "2028-01-01", now))?.id).toBe(
    "starter",
  );
  expect(subscriptionPlans.map((p) => p.monthlyKes * 100)).toEqual([
    0, 50000, 150000,
  ]);
});

test("mobile pricing carries the actual monthly plan to signup", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/pricing");
  await expect(page.locator(".plan-price strong")).toHaveText([
    "0",
    "500",
    "1,500",
  ]);
  await expect(page.getByText("Save 20%")).toHaveCount(0);
  await expect(page.getByText(/30 days of Growth/).first()).toBeVisible();
  await page.locator(".pricing-card").nth(1).getByRole("link").click();
  await expect(page).toHaveURL(/signup\?plan=growth/);
});

test("privacy and billing links select the right support queue", async ({
  page,
}) => {
  for (const [path, topic] of [
    ["/privacy", "Privacy and account deletion"],
    ["/terms", "Plans and billing"],
  ]) {
    await page.goto(path);
    await page.getByRole("link", { name: topic, exact: true }).click();
    await expect(page.locator("#contact-topic")).toHaveValue(topic);
  }
});

import { emptyBusiness } from "../src/lib/backend/empty";
import { customerReturn } from "../src/lib/storefront";

test("financing keeps its signed-out return path", () => {
  expect(customerReturn("/dashboard/financing")).toBe("/dashboard/financing");
  expect(customerReturn("//example.org/dashboard/financing")).toBe("");
});

test("borrowing comparison and billing use only the session's workspace", async ({
  page,
}) => {
  test.skip(
    process.env.NEXT_PUBLIC_SUPABASE_URL !== "https://fixture.supabase.co",
    "Use the isolated fixture build",
  );
  await page.setViewportSize({ width: 375, height: 812 });
  const state = emptyBusiness({ type: "Retail shop", business: "Market" });
  await page.addInitScript(() =>
    localStorage.setItem(
      "sb-fixture-auth-token",
      JSON.stringify({
        user: { id: "fixture" },
        access_token: "fixture",
        refresh_token: "fixture",
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        token_type: "bearer",
      }),
    ),
  );
  await page.route("**/api/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    const json =
      path === "/api/workspace"
        ? {
            workspace: {
              state,
              role: "Owner",
              slug: "demo",
              businessId: "fixture",
              revision: 1,
              updatedAt: new Date().toISOString(),
            },
          }
        : path === "/api/subscription"
          ? {
              plans: subscriptionPlans,
              subscription: {
                activePlan: null,
                periodEndsAt: null,
                requestedPlan: null,
                status: "pilot",
                trialEndsAt: "2030-08-01T21:00:00Z",
              },
              billing: { enabled: false },
            }
          : {};
    await route.fulfill({ json });
  });
  await page.goto("/dashboard/financing");
  await expect(page.getByText("Coming soon", { exact: true })).toBeVisible();
  await expect(page.getByText("Option A costs KES 1,900 less")).toBeVisible();
  await page.getByLabel("Monthly payment (KES)").first().fill("9999");
  await expect(page.getByText("Option B costs KES 4,094 less")).toBeVisible();
  await page.getByRole("button", { name: "Reset example" }).click();
  await expect(page.getByText("Option A costs KES 1,900 less")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  ).toBe(true);
  await page.screenshot({
    path: test.info().outputPath("borrowing.png"),
    fullPage: true,
  });
  await page.goto("/dashboard/subscription?plan=growth");
  await expect(page.getByText("Growth trial", { exact: true })).toBeVisible();
  await expect(page.getByText(/Paid checkout is unavailable/)).toBeVisible();
  await expect(page.getByText(/KES 500 per month/)).toBeVisible();
  await expect(page.getByRole("button", { name: /Pay KES/ })).toHaveCount(0);
});
