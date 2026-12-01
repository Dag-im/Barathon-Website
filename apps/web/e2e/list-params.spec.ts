import { test, expect } from "@playwright/test";

/** Invalid filter, page or sort values show the list, never the error boundary (defect N10). */
const BAD = [
  "/products?country=zzz",
  "/products?country=1",
  "/products?q=a",
  "/products?sort=bogus",
  "/products?page=abc",
  "/products?page=99999",
  "/products?category=Bad%20Slug!",
  "/news?page=-4",
];

test.describe("invalid list parameters", () => {
  for (const path of BAD) {
    test(`${path} renders the list with an h1`, async ({ page }) => {
      const res = await page.goto(path);
      expect(res?.status(), path).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await expect(page.getByText(/something went wrong/i)).toHaveCount(0);
    });
  }

  test("a country that matches nothing shows the empty state", async ({ page }) => {
    await page.goto("/products?country=ZZ");
    await expect(page.getByText(/no products match these filters/i)).toBeVisible();
  });
});

test.describe("product filters on small screens", () => {
  test.use({ viewport: { width: 390, height: 844 } });
  test("the Filters button opens a sheet with the filter form", async ({ page }) => {
    await page.goto("/products");
    await page.getByRole("button", { name: /^filters/i }).click();
    const sheet = page.getByRole("dialog", { name: /filter products/i });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole("button", { name: /apply/i })).toBeVisible();
  });
});
