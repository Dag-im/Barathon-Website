import { test, expect } from "@playwright/test";

/** Header search palette (defect N3). Typing must list real results and never take the layout down. */
test.describe("header search palette", () => {
  test("typing a product name lists matching results without an error screen", async ({ page }) => {
    await page.goto("/");
    await page.locator("body").click({ position: { x: 5, y: 5 } });
    await page.keyboard.press("/");
    const dialog = page.getByRole("dialog", { name: /search/i });
    await expect(dialog).toBeVisible();
    await page.getByPlaceholder(/search products, brands, services/i).fill("mont");
    await expect(dialog.getByRole("option", { name: /montabert/i }).first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/something went wrong/i)).toHaveCount(0);
    // The dialog marks the rest of the page aria-hidden, so the header is checked by element rather than role.
    await expect(page.locator("header").first()).toBeAttached();
  });

  test("a malformed search payload does not break the layout", async ({ page }) => {
    await page.route("**/api/v1/public/search**", (route) =>
      route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ products: [{ title: 42 }, null, { title: "Ok", href: "/products/ok" }], brands: "x", services: [{ href: "javascript:alert(1)" }] }) }),
    );
    await page.goto("/");
    await page.locator("body").click({ position: { x: 5, y: 5 } });
    await page.keyboard.press("/");
    await page.getByPlaceholder(/search products, brands, services/i).fill("zz");
    await expect(page.getByRole("option", { name: /^Ok$/ })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText(/something went wrong/i)).toHaveCount(0);
    await expect(page.locator("h1").first()).toBeAttached();
  });

  test("the search page lists products, brands and services from the same API payload", async ({ page }) => {
    await page.goto("/search?q=mont");
    await expect(page.getByText(/results for/i)).toBeVisible();
    await expect(page.getByRole("link", { name: /montabert/i }).first()).toBeVisible();
    await expect(page.getByText(/something went wrong/i)).toHaveCount(0);
  });

  test("a palette failure is contained by its boundary", async ({ page }) => {
    // Throwing from the search endpoint's JSON parser must not reach the layout: the page keeps its header and footer.
    await page.route("**/api/v1/public/search**", (route) => route.fulfill({ status: 200, contentType: "application/json", body: "not json" }));
    await page.goto("/products");
    await page.locator("body").click({ position: { x: 5, y: 5 } });
    await page.keyboard.press("/");
    await page.getByPlaceholder(/search products, brands, services/i).fill("abc");
    await page.waitForTimeout(600);
    await expect(page.locator("footer").first()).toBeAttached();
    await expect(page.getByText(/something went wrong/i)).toHaveCount(0);
  });
});
