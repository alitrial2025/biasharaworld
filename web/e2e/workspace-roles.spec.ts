import { expect, test } from "@playwright/test";
import {
  industries,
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
