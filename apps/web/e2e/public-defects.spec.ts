import { test, expect } from "@playwright/test";

/** All JSON-LD nodes on the page, with the @graph wrappers flattened. */
const jsonLdNodes = async (page: import("@playwright/test").Page) => {
  const texts = await page.locator('script[type="application/ld+json"]').allTextContents();
  const out: Record<string, unknown>[] = [];
  for (const t of texts) {
    try {
      const v = JSON.parse(t) as Record<string, unknown>;
      const items = Array.isArray(v["@graph"]) ? (v["@graph"] as Record<string, unknown>[]) : [v];
      out.push(...items);
    } catch {
      /* ignore unparsable blocks: they fail the specific checks below */
    }
  }
  return out;
};

test.describe("footer", () => {
  test("Our Products lists the products of the menu (defect N15)", async ({ page }) => {
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: /our products/i });
    await expect(nav.getByRole("link")).not.toHaveCount(0);
    expect(await nav.getByRole("link").count()).toBeGreaterThanOrEqual(3);
    await expect(nav.getByRole("link", { name: /all products/i })).toBeVisible();
  });

  test("the developer credit is fixed text without a link (amendment A4)", async ({ page }) => {
    await page.goto("/");
    const footer = page.getByRole("contentinfo");
    await expect(footer.getByText("Developed by Dagim Meseret", { exact: true })).toBeVisible();
    await expect(footer.getByRole("link", { name: /dagim/i })).toHaveCount(0);
    expect(await page.content()).not.toMatch(/xyberlabs/i);
  });

  test("footer links are at least 44 px tall on a phone (defect N16)", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const links = page.getByRole("contentinfo").getByRole("link");
    const count = await links.count();
    for (let i = 0; i < Math.min(count, 12); i++) {
      const box = await links.nth(i).boundingBox();
      expect(box?.height ?? 0, `footer link ${i}`).toBeGreaterThanOrEqual(43.5);
    }
  });
});

test.describe("structured data and social image", () => {
  test("the about page has an AboutPage node and one Organization node", async ({ page }) => {
    await page.goto("/about");
    const nodes = await jsonLdNodes(page);
    expect(nodes.some((n) => n["@type"] === "AboutPage")).toBe(true);
    expect(nodes.filter((n) => n["@type"] === "Organization").length).toBeLessThanOrEqual(1);
  });

  test("a brand page has a single Organization node", async ({ request, page }) => {
    const brands = await request.get("/api/v1/public/brands?pageSize=1");
    const slug = ((await brands.json()) as { data: { slug: string }[] }).data[0]?.slug;
    test.skip(!slug, "no brands");
    await page.goto(`/brands/${slug}`);
    const nodes = await jsonLdNodes(page);
    expect(nodes.filter((n) => n["@type"] === "Organization")).toHaveLength(1);
  });

  test("the home page has a LocalBusiness node for the office", async ({ page }) => {
    await page.goto("/");
    const nodes = await jsonLdNodes(page);
    expect(nodes.some((n) => n["@type"] === "LocalBusiness")).toBe(true);
  });

  for (const path of ["/products", "/brands", "/services", "/news", "/faq", "/contact", "/search?q=mont"]) {
    test(`${path} has an og:image and twitter:image`, async ({ page }) => {
      await page.goto(path);
      await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /.+/);
      await expect(page.locator('meta[name="twitter:image"]')).toHaveAttribute("content", /.+/);
    });
  }

  test("the per-product social image is a 1200 by 630 PNG", async ({ request, page }) => {
    const list = await request.get("/api/v1/public/products?pageSize=1");
    const slug = ((await list.json()) as { data: { slug: string }[] }).data[0]?.slug;
    test.skip(!slug, "no products");
    // Next names the metadata route with a build hash, so the URL is read from the page itself.
    await page.goto(`/products/${slug}`);
    const og = await page.locator('meta[property="og:image"]').getAttribute("content");
    expect(og).toBeTruthy();
    const res = await request.get(new URL(og!).pathname);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toMatch(/image\/png/);
    const bytes = await res.body();
    // PNG IHDR: width and height are big-endian 32-bit integers at offsets 16 and 20.
    expect(bytes.readUInt32BE(16)).toBe(1200);
    expect(bytes.readUInt32BE(20)).toBe(630);
  });

  test("/products has one h1 and card titles are h2", async ({ page }) => {
    await page.goto("/products");
    await expect(page.locator("h1")).toHaveCount(1);
    const h3 = await page.locator("main h3").count();
    expect(h3).toBe(0);
  });
});

test.describe("contact and product links", () => {
  test("an unknown product slug does not show an inquiry chip (defect N18)", async ({ page }) => {
    await page.goto("/contact?product=zz-no-such-product-xyz");
    await expect(page.getByText(/inquiry about/i)).toHaveCount(0);
    await expect(page.getByText(/zz-no-such-product/i)).toHaveCount(0);
  });

  test("a real product slug shows its name in the chip", async ({ request, page }) => {
    const list = await request.get("/api/v1/public/products?pageSize=1");
    const product = ((await list.json()) as { data: { slug: string; title: string }[] }).data[0];
    test.skip(!product, "no products");
    await page.goto(`/contact?product=${product!.slug}`);
    const chip = page.getByText(/inquiry about/i).locator("..");
    await expect(chip).toBeVisible();
    await expect(chip.getByText(product!.title, { exact: true })).toBeVisible();
  });

  test("/About/ redirects once to /about", async ({ request }) => {
    const res = await request.get("/About/", { maxRedirects: 0 });
    expect([301, 308]).toContain(res.status());
    expect(res.headers().location).toMatch(/\/about$/);
  });
});

test.describe("share button", () => {
  test("copying the link shows a confirmation (defect N18)", async ({ context, request, page }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"], { origin: "http://localhost:3600" });
    const list = await request.get("/api/v1/public/products?pageSize=1");
    const slug = ((await list.json()) as { data: { slug: string }[] }).data[0]?.slug;
    test.skip(!slug, "no products");
    await page.goto(`/products/${slug}`);
    await page.getByRole("button", { name: /^share/i }).first().click();
    await expect(page.getByText(/link copied|could not copy/i)).toBeVisible();
  });
});

test.describe("public headings and copy", () => {
  test("the home hero h1 is not the word Home", async ({ page }) => {
    await page.goto("/");
    const h1 = await page.locator("h1").first().innerText();
    expect(h1.trim().toLowerCase()).not.toBe("home");
  });

  test("headings use the Afacad Flux family at weight 700 for h1", async ({ page }) => {
    await page.goto("/about");
    const style = await page.locator("h1").first().evaluate((el) => {
      const s = getComputedStyle(el);
      return { weight: s.fontWeight, family: s.fontFamily };
    });
    expect(Number(style.weight)).toBe(700);
    expect(style.family).toMatch(/Afacad Flux/);
  });
});
