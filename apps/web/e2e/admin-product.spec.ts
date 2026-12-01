import { test, expect } from "@playwright/test";
import { loginAsAdmin } from "./helpers";
import { purgeE2ERows } from "./cleanup";

// Every row this file creates is named "E2E ..." and is purged after the tests (defect F11).
test.afterAll(async () => {
  await purgeE2ERows();
});

test.describe("admin product editing", () => {
  test("create a product, see it in the list, then delete it", async ({ page }) => {
    const title = `E2E Drill ${Date.now()}`;
    await loginAsAdmin(page);
    await page.goto("/admin/products");
    await page.getByRole("button", { name: /new product/i }).click();
    await page.getByLabel(/^Title/).fill(title);
    await page.getByLabel(/short description/i).fill("An end-to-end test product. Safe to delete.");
    await page.getByRole("button", { name: /save product/i }).click();
    await expect(page.getByText(/product saved/i)).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("cell", { name: title }).first()).toBeVisible();
    await page.getByRole("button", { name: `Delete ${title}` }).click();
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByRole("cell", { name: title })).toHaveCount(0, { timeout: 20_000 });

  });
});
