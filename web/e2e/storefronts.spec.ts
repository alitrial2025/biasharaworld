import {
  test,
  expect,
  devices,
  type Page,
  type Browser,
} from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { randomUUID } from "node:crypto";

const base =
  process.env.STOREFRONT_TEST_BASE_URL ===
  "https://biasharaworld-staging.vercel.app"
    ? process.env.STOREFRONT_TEST_BASE_URL
    : "http://127.0.0.1:3002";
const database = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const databaseHost = new URL(database).hostname;
if (
  base.startsWith("https:")
    ? databaseHost !== "umwgenrzuignqmxauyzn.supabase.co"
    : !["localhost", "127.0.0.1"].includes(databaseHost)
) {
  throw new Error(
    "Use the dedicated staging project or a local database for shop fixtures.",
  );
}
const admin = createClient(database, process.env.SUPABASE_SECRET_KEY!, {
  auth: { persistSession: false },
});
const storageKey =
  "sb-" + new URL(database).hostname.split(".")[0] + "-auth-token";

test("an owner designs and publishes a shop through the dashboard", async ({
  page,
  browser,
}) => {
  await publishPage("retail", page, browser);
});

test("a service business publishes a website without checkout or a shop listing", async ({
  page,
  browser,
}) => {
  await publishPage("services", page, browser);
});

async function publishPage(
  industry: "services" | "retail",
  page: Page,
  browser: Browser,
) {
  test.setTimeout(base.startsWith("https:") ? 120_000 : 60_000);
  const email = `shop-browser-${randomUUID()}@biashara-test.invalid`;
  const password = randomUUID() + "Aa9!";
  const prefix = industry === "services" ? "amani-atelier" : "shop-browser";
  const username = `${prefix}-${randomUUID().slice(0, 8)}`;
  const account = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (account.error) throw account.error;
  const owner = account.data.user.id;
  let business = "";
  try {
    const client = createClient(
      database,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      { auth: { persistSession: false } },
    );
    const login = await client.auth.signInWithPassword({ email, password });
    if (login.error) throw login.error;
    const session = login.data.session!;
    async function post(path: string, input: unknown) {
      const response = await fetch(base + path, {
        method: "POST",
        headers: {
          Authorization: "Bearer " + session.access_token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(input),
      });
      const data = await response.json();
      expect(response.status, JSON.stringify(data)).toBe(200);
      return data;
    }
    const { workspace } = await post("/api/workspace", {
      type: "createBusiness",
      profile: {
        name: "Store owner",
        business:
          industry === "services" ? "Amani Atelier" : "Design test shop",
        location: "Nairobi",
        type: industry,
      },
    });
    business = workspace.businessId;
    await post("/api/identity-verification", {
      action: "declare",
      legalStructure: "individual",
    });
    const verification = await admin
      .from("business_identity_verifications")
      .insert({
        business_id: business,
        owner_id: owner,
        status: "Approved",
        workflow_id: randomUUID(),
        session_id: randomUUID(),
        checked_at: new Date().toISOString(),
      });
    expect(verification.error).toBeNull();
    if (industry === "retail") {
      await post("/api/payments/direct", {
        methods: [{ type: "mpesa_till", number: "004455", recipient: "Design test shop" }],
      });
    }

    await page.addInitScript(
      ({ key, value }) => localStorage.setItem(key, value),
      { key: storageKey, value: JSON.stringify(session) },
    );
    if (industry === "services") {
      const { result } = await post("/api/workspace", {
        revision: workspace.revision,
        requestId: randomUUID(),
        command: {
          type: "saveService",
          name: "Private fitting",
          active: true,
          priceMinor: 150000,
          duration: 45,
        },
      });
      await page.goto("/dashboard");
      await expect(
        page.getByRole("link", { name: "Shops", exact: true }),
      ).toHaveCount(0);
      await page
        .getByRole("link", { name: "Website builder", exact: true })
        .click();
      await expect(page).toHaveURL(base + "/dashboard/website");
      await page.getByLabel("Website username").fill(username);
      await page
        .getByRole("button", { name: "Save username and continue" })
        .click();
      await page.getByRole("radio", { name: /Studio/ }).check();
      const clay = page.getByRole("button", { name: "Clay", exact: true });
      await clay.click();
      await expect(clay).toHaveAttribute("aria-pressed", "true");
      await page.getByRole("button", { name: "Forest", exact: true }).click();
      await page.setViewportSize({ width: 1280, height: 1060 });
      await page.evaluate(() =>
        window.scrollTo({ top: 0, behavior: "instant" }),
      );
      await page.screenshot({
        path: test.info().outputPath("website-design.png"),
        fullPage: true,
      });
      await page.setViewportSize({ width: 320, height: 740 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(320);
      await page.screenshot({
        path: test.info().outputPath("website-design-mobile.png"),
        fullPage: true,
      });
      await page.setViewportSize({ width: 1280, height: 900 });
      const next = page.getByRole("button", { name: "Save and continue" });
      await next.click();
      await page
        .getByLabel("Homepage headline")
        .fill("Tailored to your story.");
      await page
        .getByLabel("About the business")
        .fill(
          "Our Nairobi studio creates made-to-measure pieces in handpicked fabrics, from the first sketch to the final fitting.",
        );
      await page
        .getByLabel("Upload cover image")
        .setInputFiles("public/images/textiles.webp");
      await expect(
        page.getByText(
          "Image added to your draft. Save or publish to apply it.",
        ),
      ).toBeVisible();
      await next.click();
      await expect(page.getByLabel("Public product catalogue")).toHaveCount(0);
      await page.getByLabel("Show active services and prices").check();
      await page.getByLabel("Button label").fill("Book a fitting");
      await page
        .getByLabel("Button link (HTTPS)")
        .fill("https://example.org/fittings");
      await next.click();
      await expect(page.getByLabel("Order fulfilment")).toHaveCount(0);
      await page.getByLabel("Public location").fill("Westlands, Nairobi");
      await page.getByLabel("Public email address").fill("studio@example.org");
      await page.getByLabel("Opening hours").fill("Mon – Sat, 9 am – 6 pm");
      await next.click();
      await expect(page.locator(".business-website")).toBeVisible();
      await page
        .getByRole("button", { name: "Publish website", exact: true })
        .click();
      await page.getByRole("link", { name: "View live website" }).click();
      await expect(page).toHaveURL(base + "/" + username);
      await expect(
        page.getByRole("link", { name: "Book a fitting" }),
      ).toHaveAttribute("href", "https://example.org/fittings");
      await expect(
        page.getByText("Private fitting", { exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("link", { name: "studio@example.org" }),
      ).toHaveAttribute("href", "mailto:studio@example.org");
      await expect(page.locator(".storefront, #order")).toHaveCount(0);
      const listed = await page.request.get("/api/shops?saved=" + username);
      expect((await listed.json()).shops).toEqual([]);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({
        path: test.info().outputPath("website.png"),
        fullPage: true,
      });
      await page.setViewportSize({ width: 320, height: 740 });
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBeLessThanOrEqual(320);
      await page.screenshot({
        path: test.info().outputPath("website-mobile.png"),
        fullPage: true,
      });
      expect(
        (await page.request.get("/api/shop/" + workspace.slug)).status(),
      ).toBe(404);
      await post("/api/customer-access", {
        action: "addSlot",
        serviceId: result.id,
        memberId: 1,
        startsAt: new Date(Date.now() + 86400_000).toISOString(),
      });
      const current = await (
        await fetch(base + "/api/storefront", {
          headers: { Authorization: "Bearer " + session.access_token },
        })
      ).json();
      const saved = await post("/api/storefront", {
        action: "save",
        username,
        revision: current.revision,
        draft: {
          ...current.draft,
          catalog: "all",
          actionLabel: "",
          actionUrl: "",
        },
      });
      expect(saved.draft.catalog).toBe("off");
      await post("/api/storefront", {
        action: "publish",
        revision: saved.revision,
        requestId: randomUUID(),
      });
      await page.reload();
      await page.getByRole("link", { name: "Book an appointment" }).click();
      await expect(page).toHaveURL(
        base + "/portal/" + workspace.slug + "/services",
      );
      await page.setViewportSize({ width: 1280, height: 900 });
      await page.goto("/dashboard?setup=1");
      const guide = page.getByRole("region", { name: "Business setup" });
      await expect(
        guide.getByRole("link", { name: /Offer appointments/ }),
      ).toContainText("Configured");
      await expect(
        guide.getByRole("link", { name: /Publish your website/ }),
      ).toContainText("Live");
      await expect(
        guide.getByRole("link", { name: /Verify your identity/ }),
      ).toContainText("Verified");
      await guide.getByRole("link", { name: /Publish your website/ }).click();
      await page.getByRole("button", { name: "Address", exact: true }).click();
      await page.getByLabel("Public page type").selectOption("shop");
      await page
        .getByRole("button", { name: "Save username and continue" })
        .click();
      await expect(
        page.getByRole("link", { name: "Shops", exact: true }),
      ).toBeVisible();
      await expect(page).toHaveURL(base + "/dashboard/online-shop");
      await page.reload();
      await expect(
        page.getByRole("heading", { name: "Shop builder", exact: true }),
      ).toBeVisible();
      await page.getByRole("button", { name: "Publish updates" }).click();
      await expect(
        page.getByText("Replace the website with a shop?"),
      ).toBeVisible();
      await page.getByRole("button", { name: "Keep editing" }).click();
      expect(
        (await (await page.request.get("/api/shops?saved=" + username)).json())
          .shops,
      ).toEqual([]);
      await page
        .getByRole("button", { name: "Restore last published" })
        .click();
      await page
        .getByRole("button", { name: "Restore draft", exact: true })
        .click();
      await expect(
        page.getByRole("link", { name: "Website builder", exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("heading", { name: "Website builder", exact: true }),
      ).toBeVisible();
      await expect(page).toHaveURL(base + "/dashboard/website");
      await expect(
        page.getByRole("button", { name: "Restore last published" }),
      ).toHaveCount(0);
      await expect(
        page.getByRole("link", { name: "View live website" }),
      ).toHaveAttribute("href", "/" + username);
      return;
    }

    const stocked = await post("/api/workspace", {
      revision: workspace.revision,
      requestId: randomUUID(),
      command: {
        type: "addProduct",
        product: {
          name: "Handmade gift",
          size: "1 item",
          sku: "GIFT",
          category: "Gifts",
          price: 125,
          cost: 60,
          stock: 10,
          reorder: 2,
          art: 3,
        },
      },
    });
    const productId = stocked.workspace.state.products[0].id as number;
    const legacy = await post("/api/workspace", {
      revision: stocked.workspace.revision,
      requestId: randomUUID(),
      command: { type: "shop", published: true },
    });
    const slug = legacy.workspace.slug as string;
    const legacyResponse = await page.request.get(`/shop/${slug}`, {
      maxRedirects: 0,
    });
    expect(legacyResponse.status()).toBe(200);
    expect(await legacyResponse.text()).toContain("Design test shop");

    await page.goto("/dashboard");
    await page.getByRole("button", { name: /Search anything/ }).click();
    const search = page.getByRole("dialog", { name: "Search workspace" });
    await search
      .getByPlaceholder("Search tools, products or customers…")
      .fill("Shop builder");
    await search
      .getByRole("button", { name: "Shop builder", exact: true })
      .click();
    await page.getByLabel("Shop username").fill(username);
    await page.getByRole("button", { name: "Check availability" }).click();
    await expect(page.getByText(username + " is available.")).toBeVisible();
    await page
      .getByRole("button", { name: "Save username and continue" })
      .click();
    const shopStatus = page.locator(".shop-builder-status");
    await expect(
      shopStatus.getByText(`/shop/${slug}`, { exact: true }),
    ).toBeVisible();
    await expect(
      shopStatus.getByText(`Draft address /${username}`),
    ).toBeVisible();
    await expect(page.getByRole("radio")).toHaveCount(3);
    await page.getByRole("radio", { name: /Studio/ }).check();
    await page.getByRole("button", { name: "Save and continue" }).click();
    await page
      .getByLabel("Homepage headline")
      .fill("Made for the neighbourhood");
    await page
      .getByLabel("About the business")
      .fill("Custom collections and made-to-order gifts.");
    const image = await sharp({
      create: { width: 80, height: 48, channels: 3, background: "#236447" },
    })
      .png()
      .toBuffer();
    await page.getByLabel("Upload cover image").setInputFiles({
      name: "cover.png",
      mimeType: "image/png",
      buffer: image,
    });
    await expect(
      page
        .getByRole("status")
        .filter({ hasText: "Image added to your draft." }),
    ).toBeVisible();
    const uploadedCover = await page
      .getByRole("textbox", { name: "Cover image URL", exact: true })
      .inputValue();
    expect(uploadedCover).toMatch(/^\/api\/storefront-media\//);
    const photo = await page.request.get(uploadedCover);
    expect(photo.status()).toBe(200);
    expect(photo.headers()["content-type"]).toBe("image/webp");
    await page.getByLabel("Upload logo").setInputFiles({
      name: "logo.png",
      mimeType: "image/png",
      buffer: image,
    });
    await expect(
      page.getByRole("textbox", { name: "Logo image URL", exact: true }),
    ).toHaveValue(/^\/api\/storefront-media\//);
    await page.getByRole("button", { name: "Save and continue" }).click();
    await page.getByLabel("Public product catalogue").selectOption("off");
    await page.getByRole("button", { name: "Save and continue" }).click();
    await page.getByLabel("Public email address").fill("contact@example.com");
    await page.getByRole("button", { name: "Save and continue" }).click();
    await expect(
      page.getByRole("region", { name: "Publication checklist" }),
    ).toBeVisible();
    await expect(
      page.locator(".storefront-preview.storefront-studio"),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Publish shop", exact: true })
      .click();
    await page.getByRole("link", { name: "View live shop" }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page).toHaveURL(base + "/" + username);
    await expect(page).toHaveTitle(/Design test shop/);
    await expect(
      page.getByRole("heading", { name: "Made for the neighbourhood" }),
    ).toBeVisible();
    await expect(page.getByRole("heading", { name: "Contact" })).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    ).toBe(true);
    await page.getByRole("link", { name: "Sign in", exact: true }).click();
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Return to shop" }).click();
    await expect(page).toHaveURL(base + "/" + username);

    const visitor = await browser.newContext({
      ...devices["iPhone SE"],
      viewport: { width: 320, height: 700 },
      colorScheme: "dark",
    });
    try {
      const mobile = await visitor.newPage();
      for (const legacyPath of [
        `/shop/${slug}`,
        `/shop/${username}`,
        `/${username.toUpperCase()}`,
      ]) {
        const response = await mobile.goto(base + legacyPath);
        expect(response?.status()).toBe(200);
        await expect(mobile).toHaveURL(base + "/" + username);
      }

      const setupResponse = await fetch(base + "/api/storefront", {
        headers: { Authorization: "Bearer " + session.access_token },
      });
      expect(setupResponse.status).toBe(200);
      let setup = await setupResponse.json();
      const file = new FormData();
      file.set(
        "image",
        new Blob([new Uint8Array(image)], { type: "image/png" }),
        "product.png",
      );
      const uploaded = await fetch(base + "/api/storefront-media", {
        method: "POST",
        body: file,
        headers: { Authorization: "Bearer " + session.access_token },
      });
      expect(uploaded.status).toBe(200);
      const { path: productImage } = await uploaded.json();
      const draft = {
        ...setup.draft,
        catalog: "all",
        fulfillment: "pickup",
        pickup: "City Market, Nairobi",
        productDetails: {
          [productId]: {
            image: productImage,
            description: "Packed by hand and ready for pickup.",
          },
        },
        email:
          "questions-for-customers-and-order-collections@neighbourhood-gifts.example.com",
      };
      for (const template of ["market", "studio", "directory"]) {
        setup = await post("/api/storefront", {
          action: "save",
          revision: setup.revision,
          username,
          draft: { ...draft, template },
        });
        setup = await post("/api/storefront", {
          action: "publish",
          revision: setup.revision,
          requestId: randomUUID(),
        });

        const response = await mobile.goto(base + "/" + username);
        expect(response?.status()).toBe(200);
        await expect(mobile.locator(`.storefront-${template}`)).toBeVisible();
        await expect(
          mobile.getByRole("link", { name: "My orders" }),
        ).toBeVisible();
        await mobile.getByLabel("Quantity for Handmade gift").fill("2");
        await expect(mobile.locator("#order .order-line")).toContainText(
          "2 × Handmade gift",
        );
        await expect(mobile.locator("#order .order-line strong")).toHaveText(
          "KES 250",
        );
        await mobile.getByLabel("Remove one Handmade gift").click();
        await expect(mobile.locator("#order .order-total strong")).toHaveText(
          "KES 125",
        );
        await expect(
          mobile.getByRole("link", { name: "Basket (1)" }),
        ).toBeVisible();
        expect(
          await mobile.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth + 1,
          ),
        ).toBe(true);
      }

      await mobile.getByRole("link", { name: "Shops", exact: true }).click();
      await mobile.getByLabel("Search shops").fill("Handmade gift");
      await mobile.getByRole("button", { name: "Pickup", exact: true }).click();
      await mobile.getByRole("button", { name: "Save @" + username }).click();
      await mobile.getByRole("button", { name: /^Saved/ }).click();
      await mobile.reload();
      await expect(mobile.getByText("Saved in this browser")).toBeVisible();
      await expect(
        mobile.getByRole("button", { name: "Unsave @" + username }),
      ).toBeVisible();
      expect(
        await mobile.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      ).toBe(true);
      await mobile
        .getByRole("link", { name: "Handmade gift", exact: true })
        .click();
      await expect(mobile).toHaveURL(
        base + "/" + username + "?product=" + productId,
      );
      await expect(
        mobile.getByRole("button", { name: "Share product" }),
      ).toBeVisible();
      await mobile.getByRole("button", { name: "Unsave @" + username }).click();
      await expect(
        mobile.getByRole("heading", { name: "Handmade gift" }),
      ).toBeVisible();
      await expect(
        mobile.getByText("Packed by hand and ready for pickup."),
      ).toBeVisible();
      await expect(
        mobile.getByRole("img", { name: "Handmade gift" }),
      ).toBeVisible();
      expect(
        await mobile.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      ).toBe(true);

      await mobile.getByRole("link", { name: "My orders" }).click();
      await expect(mobile).toHaveURL(base + `/portal/${slug}`);
      await mobile.getByRole("link", { name: "Sign in", exact: true }).click();
      await expect(mobile).toHaveURL(
        (url) =>
          url.pathname === "/login" &&
          url.searchParams.get("next") === `/portal/${slug}`,
      );
      await mobile.getByLabel("Email address").fill(email);
      await mobile.getByLabel("Password", { exact: true }).fill(password);
      await mobile.getByRole("button", { name: "Return to portal" }).click();
      await expect(mobile).toHaveURL(base + `/portal/${slug}`);
      await mobile.goto(base + "/" + username);
      await mobile.getByLabel("Quantity for Handmade gift").fill("1");
      await mobile
        .getByLabel("Pickup instructions or contact number")
        .fill("Contact at the desk");
      const shopApi = base + "/api/shop/" + slug;
      let confirmedOrderId: number | undefined;
      await mobile.route(
        shopApi,
        async (route) => {
          if (route.request().method() !== "POST") return route.continue();
          const response = await route.fetch();
          if (response.ok()) confirmedOrderId = (await response.json()).id;
          await route.fulfill({
            status: 503,
            contentType: "application/json",
            body: "{}",
          });
        },
        { times: 1 },
      );
      await mobile.getByRole("button", { name: "Send order" }).click();
      await expect(mobile.locator("#order").getByRole("alert")).toContainText(
        "Retry to check the same order",
      );
      const retry = mobile.waitForResponse(
        (response) =>
          response.url() === shopApi && response.request().method() === "POST",
      );
      await mobile.getByRole("button", { name: "Retry order" }).click();
      const retried = await retry;
      expect(retried.status()).toBe(200);
      const order = await retried.json();
      expect(confirmedOrderId).toBe(order.id);
      await mobile.getByRole("link", { name: "View your order" }).click();
      await expect(mobile).toHaveURL(base + `/portal/${slug}`);
      const updates = mobile.getByRole("region", { name: "Order updates" });
      await expect(
        updates.getByRole("link", { name: /Order received/ }),
      ).toBeVisible();
      for (const command of [
        { type: "orderStatus", id: order.id, status: "Confirmed" },
        { type: "orderStatus", id: order.id, status: "Packing" },
        { type: "pack", id: order.id, productId },
        { type: "orderStatus", id: order.id, status: "Dispatched" },
      ]) {
        const response = await fetch(base + "/api/workspace", {
          headers: { Authorization: "Bearer " + session.access_token },
        });
        const current = (await response.json()).workspace;
        await post("/api/workspace", {
          revision: current.revision,
          requestId: randomUUID(),
          command,
        });
      }
      await mobile.getByRole("button", { name: "Refresh orders" }).click();
      await expect(
        updates.getByRole("link", { name: /Ready for pickup/ }),
      ).toBeVisible();
      await expect(
        mobile.getByText("Pickup · City Market, Nairobi"),
      ).toBeVisible();
      await expect(
        mobile.getByText(/Ready for pickup · KES 125 · Awaiting payment/),
      ).toBeVisible();
    } finally {
      await visitor.close();
    }
  } finally {
    if (business) {
      const { data: files } = await admin.storage
        .from("storefront-media")
        .list(business);
      if (files?.length)
        await admin.storage
          .from("storefront-media")
          .remove(files.map((file) => business + "/" + file.name));
      await admin
        .from("business_commands")
        .delete()
        .eq("business_id", business);
      await admin.from("businesses").delete().eq("id", business);
    }
    await admin.auth.admin.deleteUser(owner);
  }
}

test("a phone gets a useful 404 for missing pages and shop links", async ({
  browser,
}) => {
  const mobile = await browser.newContext({
    ...devices["iPhone SE"],
    colorScheme: "dark",
  });
  try {
    const page = await mobile.newPage();
    const missing = `missing-${randomUUID().slice(0, 8)}`;
    for (const [path, title] of [
      [`/${missing}/details`, "Page not found"],
      [`/${missing}`, "Shop unavailable"],
      [`/shop/${missing}`, "Shop unavailable"],
    ]) {
      const response = await page.goto(base + path);
      expect(response?.status(), path).toBe(404);
      await expect(page.getByRole("heading", { name: title })).toBeVisible();
      await expect(
        page.getByRole("link", { name: "Back to home" }),
      ).toBeVisible();
      if (title === "Shop unavailable")
        await expect(
          page.getByRole("link", { name: "Open Shop builder" }),
        ).toBeVisible();
      const bounds = await page.locator(".unavailable-card").boundingBox();
      expect(bounds?.x).toBeGreaterThan(0);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      ).toBe(true);
    }
  } finally {
    await mobile.close();
  }
});
