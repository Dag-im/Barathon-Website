import { test, expect } from "@playwright/test";
import { loginAsAdmin } from "./helpers";
import { purgeE2ERows } from "./cleanup";

// Every row this file creates is named "E2E ..." and is purged after the tests (defect F11).
test.afterAll(async () => {
  await purgeE2ERows();
});

/** About content administration (defect N12): leader message, timeline and mission items. */
test.describe("admin about content", () => {
  test("a leader message can be created with a message and shown in the list", async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto("/admin/about");
    await page.getByRole("tab", { name: /ceo message/i }).click();
    const name = `E2E Leader ${Date.now()}`;
    await page.getByRole("button", { name: /new leader message/i }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox", { name: "Name", exact: true }).fill(name);
    await dialog.getByRole("textbox", { name: "Job title", exact: true }).fill("Chief Executive");
    await dialog.locator(".ProseMirror").first().click();
    await page.keyboard.type("Since our founding we have worked with customers across Ethiopia.");
    await dialog.getByRole("button", { name: /^save/i }).click();
    await expect(page.getByText(/^saved$/i).first()).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("cell", { name })).toBeVisible();
  });

  test("a leader message without the required message shows an error", async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto("/admin/about");
    await page.getByRole("tab", { name: /ceo message/i }).click();
    await page.getByRole("button", { name: /new leader message/i }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: /^save/i }).click();
    await expect(dialog.getByText(/message is required/i).first()).toBeVisible();
  });

  test("the timeline tab lists entries with move and visibility controls", async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto("/admin/about");
    await page.getByRole("tab", { name: /timeline/i }).click();
    await expect(page.getByRole("heading", { name: "Timeline", level: 2 })).toBeVisible();
    const firstMove = page.getByRole("button", { name: /^move .* down$/i }).first();
    await expect(firstMove).toBeVisible();
  });

  test("mission and values tabs load their own lists", async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto("/admin/about");
    await page.getByRole("tab", { name: /^mission$/i }).click();
    await expect(page.getByRole("heading", { name: /mission statements/i })).toBeVisible();
    await page.getByRole("tab", { name: /^values$/i }).click();
    await expect(page.getByRole("heading", { name: /^values$/i })).toBeVisible();
  });
});
