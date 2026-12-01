import { test, expect } from "@playwright/test";
import { loginAsAdmin } from "./helpers";

/** The admin theme is remembered in localStorage and applied before paint on /admin only (defect F9). */
test.describe("admin theme", () => {
  test("the dark theme survives a reload and does not change the public site", async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto("/admin");
    await page.getByRole("button", { name: "Dark theme" }).first().click();
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);

    await page.reload();
    await expect(page.locator("html")).toHaveClass(/\bdark\b/);

    await page.goto("/");
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);

    await page.goto("/admin");
    await page.getByRole("button", { name: "Light theme" }).first().click();
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
    await page.reload();
    await expect(page.locator("html")).not.toHaveClass(/\bdark\b/);
  });
});

test("the site serves a favicon.ico", async ({ request }) => {
  const res = await request.get("/favicon.ico");
  expect(res.status()).toBe(200);
  expect(res.headers()["content-type"]).toMatch(/icon|octet-stream/);
});
