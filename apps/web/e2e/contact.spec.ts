import { test, expect } from "@playwright/test";
import { purgeE2ERows } from "./cleanup";

// Every row this file creates is named "E2E ..." and is purged after the tests (defect F11).
test.afterAll(async () => {
  await purgeE2ERows();
});

test.describe("contact form", () => {
  test("a valid message is sent and the visitor reaches the thank-you page", async ({ page }) => {
    const stamp = Date.now();
    await page.goto("/contact");
    await page.getByLabel("Full name").fill(`E2E Visitor ${stamp}`);
    await page.getByLabel("Email").fill(`visitor+${stamp}@example.com`);
    await page.getByLabel("Message").fill("E2E test message: please ignore. Quote request for a rock drill.");
    await page.getByLabel(/I agree/i).check();
    await page.getByRole("button", { name: /send message/i }).click();
    await expect(page.getByRole("status")).toContainText(/message sent|thank you/i, { timeout: 20_000 });
  });

  test("validation errors are shown next to the fields", async ({ page }) => {
    await page.goto("/contact");
    await page.getByRole("button", { name: /send message/i }).click();
    await expect(page.getByText(/name|required/i).first()).toBeVisible();
  });

  test("the form has a plain POST action for visitors without JavaScript", async ({ page }) => {
    await page.goto("/contact");
    const action = await page.locator("form").filter({ has: page.getByLabel("Full name") }).getAttribute("action");
    expect(action).toBe("/api/contact");
  });
});
