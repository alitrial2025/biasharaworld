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

test("an industry walkthrough carries the selected sector through signup and login", async ({
  page,
}) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/#tour");
  const demo = page.locator("#tour");
  await demo.getByRole("button", { name: "My industry" }).click();
  await demo.getByLabel("Business type").selectOption("education");
  await expect(
    demo.getByRole("heading", { name: "Add your first course" }),
  ).toBeVisible();
  await demo.getByRole("button", { name: "Next step" }).click();
  await demo.getByRole("button", { name: "Next step" }).click();
  await expect(
    demo.getByRole("heading", { name: "Publish a business website" }),
  ).toBeVisible();
  await page.setViewportSize({width:360,height:1110});
  await demo.evaluate(el=>window.scrollTo({top:el.getBoundingClientRect().top+window.scrollY-66,behavior:"instant"}));
  await page.screenshot({
    path: test.info().outputPath("industry-walkthrough.png"),
  });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(360);
  await demo.getByRole("link", { name: "Start with this industry" }).click();
  await expect(page).toHaveURL(/signup\?industry=education$/);
  await expect(page.locator(".selected-plan")).toContainText(
    "Education and training",
  );
  await page.getByRole("link", { name: "Log in", exact: true }).click();
  await expect(page).toHaveURL(/login\?industry=education$/);
});
