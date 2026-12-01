import { test, expect, type Page } from "@playwright/test";
import { loginAsAdmin } from "./helpers";
import { purgeE2ERows } from "./cleanup";

// Every row this file creates is named "E2E ..." and is purged after the tests (defect F11).
test.afterAll(async () => {
  await purgeE2ERows();
});

const tag = () => `E2E ${Date.now()}`;

async function openNew(page: Page, path: string, button: RegExp) {
  await page.goto(path);
  await page.getByRole("button", { name: button }).first().click();
  return page.getByRole("dialog");
}

async function saveAndExpectSaved(page: Page) {
  await page.getByRole("dialog").getByRole("button", { name: /^save/i }).click();
  await expect(page.getByText(/^saved$/i).first()).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 20_000 });
}

test.describe("admin creates without a slug (defects N4, D5, D7)", () => {
  test.beforeEach(async ({ page }) => {
    await loginAsAdmin(page);
  });

  test("a product category is created with the slug left empty", async ({ page }) => {
    const name = tag();
    const dialog = await openNew(page, "/admin/product-categories", /new category/i);
    await dialog.getByRole("textbox", { name: "Name", exact: true }).fill(name);
    await saveAndExpectSaved(page);
    await expect(page.getByRole("cell", { name, exact: true })).toBeVisible();
  });

  test("a brand is created with the slug left empty", async ({ page }) => {
    const name = tag();
    const dialog = await openNew(page, "/admin/brands", /new brand/i);
    await dialog.getByRole("textbox", { name: "Name", exact: true }).fill(name);
    await dialog.getByRole("combobox", { name: "Type", exact: true }).selectOption("PARTNER");
    await dialog.getByLabel(/short description/i).fill("A test brand created by the end-to-end suite.");
    await saveAndExpectSaved(page);
    await expect(page.getByRole("cell", { name, exact: true })).toBeVisible();
  });

  test("a service is created with the slug left empty", async ({ page }) => {
    const title = tag();
    const dialog = await openNew(page, "/admin/services", /new service/i);
    await dialog.getByRole("textbox", { name: "Title", exact: true }).fill(title);
    await dialog.getByLabel(/short description/i).fill("A test service created by the end-to-end suite.");
    await saveAndExpectSaved(page);
    await expect(page.getByRole("cell", { name: title, exact: true })).toBeVisible();
  });

  test("a news article is created with the slug left empty", async ({ page }) => {
    const title = tag();
    const dialog = await openNew(page, "/admin/news", /new article/i);
    await dialog.getByRole("textbox", { name: "Title", exact: true }).fill(title);
    await dialog.getByLabel(/summary/i).fill("Summary written by the end-to-end suite.");
    await dialog.locator(".ProseMirror").first().click();
    await page.keyboard.type("Body text written by the end-to-end suite.");
    await saveAndExpectSaved(page);
    await expect(page.getByRole("cell", { name: title, exact: true })).toBeVisible();
  });
});

test.describe("FAQ groups publish (defects D7, N5)", () => {
  test("a new FAQ group can be created and published", async ({ page }) => {
    await loginAsAdmin(page);
    const title = tag();
    const dialog = await openNew(page, "/admin/faq", /new faq group/i);
    await dialog.getByRole("textbox", { name: "Group title", exact: true }).fill(title);
    await saveAndExpectSaved(page);
    const row = page.getByRole("row", { name: new RegExp(title) });
    await row.getByRole("button", { name: `Publish ${title}` }).click();
    // The row's status badge changes to "published" and its button becomes "Unpublish".
    await expect(row.getByText("published", { exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(row.getByRole("button", { name: `Unpublish ${title}` })).toBeVisible();
  });
});

test.describe("required fields and server errors are shown (defect N6)", () => {
  test("saving an empty subsidiary shows the missing fields and keeps the dialog open", async ({ page }) => {
    await loginAsAdmin(page);
    const dialog = await openNew(page, "/admin/subsidiaries", /new subsidiary/i);
    await dialog.getByRole("button", { name: /^save/i }).click();
    await expect(dialog.getByRole("alert").first()).toBeVisible();
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText(/is required/i).first()).toBeVisible();
  });

  test("the required markers are present on the subsidiary form", async ({ page }) => {
    await loginAsAdmin(page);
    const dialog = await openNew(page, "/admin/subsidiaries", /new subsidiary/i);
    await expect(dialog.getByText("Introduction", { exact: false })).toBeVisible();
    await expect(dialog.locator("label", { hasText: "Introduction" }).locator("span", { hasText: "*" })).toHaveCount(1);
  });
});

test.describe("settings footer (amendment A4)", () => {
  test("the footer settings have no developer credit fields", async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto("/admin/settings");
    await expect(page.getByLabel(/credit/i)).toHaveCount(0);
    await expect(page.getByText(/show the developer credit/i)).toHaveCount(0);
  });
});

test.describe("label casing (defect N16)", () => {
  test("block editor labels are not mis-cased", async ({ page }) => {
    await loginAsAdmin(page);
    await page.goto("/admin/homepage");
    const labels = await page.locator("label").allTextContents();
    expect(labels.some((t) => /^TItle|SUbtitle/.test(t))).toBe(false);
  });
});
