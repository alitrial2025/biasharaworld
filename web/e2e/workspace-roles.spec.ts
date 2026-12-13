import { expect, test } from "@playwright/test";
import {
  industries,
  industryFor,
  searchWorkspace,
  workspaceCanUse,
  workspaceDirectory,
} from "../src/lib/industries";
import { dailyActions } from "../src/lib/workspace-activity";

test("all business types have usable shortcuts for every team role", () => {
  const known = new Set(workspaceDirectory.map(({ slug }) => slug));
  for (const industry of industries) {
    for (const role of ["Owner", "Manager", "Cashier", "Viewer"]) {
      const context = `${industry.label} / ${role}`;
      const shortcuts = searchWorkspace(industry, role, "");
      expect(shortcuts.length, context).toBeGreaterThan(0);
      for (const shortcut of shortcuts) {
        const slug = shortcut.slug.split("?")[0];
        expect(known.has(slug), context + " " + slug).toBeTruthy();
        expect(
          workspaceCanUse(slug, industry, role),
          context + " " + slug,
        ).toBeTruthy();
      }
      for (const action of dailyActions(industry.id, role) ?? []) {
        if (!action.queue) continue;
        expect(
          industry.modules.map((m) => m.id),
          context,
        ).toContain(action.queue.module);
      }
      const restricted =
        role === "Owner"
          ? []
          : [
              "payments",
              "company-verification",
              "verification",
              "online-shop",
              "website",
              ...(role === "Manager"
                ? []
                : [
                    "industries",
                    "team",
                    "imports",
                    "supplier-network",
                    "customer-service",
                    "payment-activity",
                    "settlements",
                    "financial-overview",
                    "bookings",
                  ]),
              ...(role === "Viewer" ? ["sales/new", "split-payments"] : []),
            ];
      for (const slug of restricted) {
        const tool = workspaceDirectory.find((entry) => entry.slug === slug)!;
        expect(
          searchWorkspace(industry, role, tool.label).map(
            (entry) => entry.slug,
          ),
          context,
        ).not.toContain(slug);
      }
    }
  }
});

test("the industry determines the owner’s default public page", () => {
  for (const industry of industries) {
    const shop = [
      "retail",
      "supermarket",
      "online",
      "wholesale",
      "restaurant",
    ].includes(industry.id);
    const tools = searchWorkspace(industry, "Owner", "builder").map(
      (tool) => tool.slug,
    );
    expect(tools, industry.id).toContain(shop ? "online-shop" : "website");
    expect(tools, industry.id).not.toContain(shop ? "website" : "online-shop");
  }
});

test("owner shortcuts follow the saved format without changing industry defaults", () => {
  const website = industryFor("online", "website");
  expect(website.siteKind).toEqual("website");
  expect(website.tools).toContain("website");
  expect(website.tools).not.toContain("online-shop");
  expect(
    searchWorkspace(website, "Owner", "").map((item) => item.slug),
  ).toContain("website");
  expect(workspaceCanUse("website", website, "Manager")).toBe(false);
  expect(industryFor("online").siteKind).toBe("shop");
  const shop = industryFor("services", "shop");
  expect(workspaceCanUse("online-shop", shop, "Owner")).toBe(true);
  expect(workspaceCanUse("website", shop, "Owner")).toBe(false);
  expect(industryFor("services").siteKind).toBe("website");
});
