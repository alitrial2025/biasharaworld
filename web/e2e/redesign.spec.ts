import { expect, test } from "@playwright/test";

test("phone visitors can switch tour examples and open the related feature", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await page.getByRole("button", { name: "Next business" }).click();
  await expect(page.getByText("Today’s bookings")).toBeVisible();
  await page.getByRole("button", { name: "Next business" }).click();
  await expect(page.getByText("Inventory updated")).toBeVisible();
  await page.getByRole("button", { name: "Next business" }).click();
  await expect(page.locator(".daily-sales")).toContainText("KES 12,450");
  await page.getByRole("link", { name: "See how it works" }).click();
  const tour = page.locator("#tour");
  await expect(tour.getByText("KES 790")).toBeVisible();
  await tour.getByRole("button", { name: "Complete sample sale" }).click();
  await tour.getByRole("button", { name: "Reports" }).click();
  await expect(tour.getByText("KES 13,240")).toBeVisible();
  await tour.getByRole("button", { name: "Inventory" }).click();
  await expect(tour.getByText("40 in stock")).toBeVisible();
  await expect(tour.getByText("1 product")).toBeVisible();
  await tour.getByRole("link", { name: "Explore features" }).click();
  await expect(page).toHaveURL(/\/features#stock$/);
  await expect(page.locator("#stock")).toBeVisible();
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
});
