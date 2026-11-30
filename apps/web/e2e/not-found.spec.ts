import { test, expect } from "@playwright/test";

/** Unknown dynamic routes answer with a real 404 status, not a 200 page (defect N1). */
const MISSING = [
  "/products/zz-no-such-product-xyz",
  "/news/zz-no-such-article-xyz",
  "/products/category/zz-no-such-category-xyz",
  "/news/tag/zz-no-such-tag-xyz",
  "/brands/zz-no-such-brand-xyz",
  "/services/zz-no-such-service-xyz",
];

test.describe("unknown routes", () => {
  for (const path of MISSING) {
    test(`${path} returns HTTP 404`, async ({ request }) => {
      const res = await request.get(path, { maxRedirects: 0 });
      expect(res.status(), path).toBe(404);
      // The not-found page signals noindex in its robots meta tag.
      expect(await res.text(), path).toMatch(/<meta name="robots" content="[^"]*noindex/);
    });
  }

  test("an unknown product page shows the branded not-found heading", async ({ page }) => {
    const res = await page.goto("/products/zz-no-such-product-xyz");
    expect(res?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: /page not found/i })).toBeVisible();
  });

  test("an existing product still answers 200", async ({ request }) => {
    const list = await request.get("/api/v1/public/products?pageSize=1");
    const slug = ((await list.json()) as { data: { slug: string }[] }).data[0]?.slug;
    test.skip(!slug, "no published products");
    const res = await request.get(`/products/${slug}`, { maxRedirects: 0 });
    expect(res.status()).toBe(200);
  });
});
