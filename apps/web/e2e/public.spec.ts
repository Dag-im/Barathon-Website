import { test, expect } from "@playwright/test";
import { firstProductSlug } from "./helpers";

test.describe("public site renders with the real API", () => {
  test("home, about, products and services list pages return their main content", async ({ page }) => {
    for (const path of ["/", "/about", "/products", "/services", "/brands", "/faq", "/contact"]) {
      const res = await page.goto(path);
      expect(res?.status(), path).toBe(200);
      await expect(page.locator("main h1, main h2").first(), path).toBeVisible();
    }
  });

  test("a product detail page renders (defect D1)", async ({ page, request }) => {
    const slug = await firstProductSlug(request);
    const res = await page.goto(`/products/${slug}`);
    expect(res?.status()).toBe(200);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.locator('script[type="application/ld+json"]')).toHaveCount(3);
  });

  test("legacy product id URL redirects with 308/301 to the product page", async ({ request }) => {
    const res = await request.get("/product/67e8f5735d8bb94eec4cdf33", { maxRedirects: 0 });
    expect([301, 308]).toContain(res.status());
    expect(res.headers().location).toContain("/products/");
  });

  test("unknown pages return 404 with the branded page", async ({ page }) => {
    const res = await page.goto("/this-page-does-not-exist-xyz");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: /page not found/i })).toBeVisible();
  });

  test("every page has exactly one BreadcrumbList and a meta description on the home page", async ({ page }) => {
    await page.goto("/products");
    const crumbs = await page.locator('script[type="application/ld+json"]').allTextContents();
    expect(crumbs.filter((c) => c.includes('"BreadcrumbList"')).length).toBe(1);
    await page.goto("/");
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /.+/);
  });
});
