import { test, expect } from "@playwright/test";
import { ADMIN_EMAIL, loginAsAdmin } from "./helpers";

test.describe("admin sign in", () => {
  test("a wrong password shows a generic error and stays on the login page", async ({ page }) => {
    await page.goto("/admin/login");
    await page.locator('input[name="identifier"], input[name="email"]').first().fill(ADMIN_EMAIL);
    await page.locator('input[name="password"]').fill("Wrong-Password-12345");
    await page.getByRole("button", { name: /sign in|log in|login/i }).click();
    await expect(page.getByRole("alert")).toBeVisible();
    await expect(page).toHaveURL(/\/admin\/login/);
  });

  test("the admin dashboard loads after signing in", async ({ page }) => {
    await loginAsAdmin(page);
    await expect(page.getByRole("heading", { name: /dashboard|overview/i }).first()).toBeVisible();
  });

  test("the forgot password page always shows the same generic message", async ({ page }) => {
    await page.goto("/admin/forgot-password");
    await page.locator("#identifier").fill("nobody@example.invalid");
    await page.getByRole("button", { name: /reset|continue|send|submit/i }).click();
    await expect(page.getByText(/if the account exists/i)).toBeVisible();
  });
});

/**
 * Forced password change (amendment A2). This test resets the real admin password to ADMIN_RESET_PASSWORD, so it only runs
 * when E2E_ALLOW_PASSWORD_RESET=1 and the caller restores the password afterwards with `pnpm --filter api admin:reset-password`.
 */
test.describe("forgot password forced change", () => {
  test.skip(process.env.E2E_ALLOW_PASSWORD_RESET !== "1", "Set E2E_ALLOW_PASSWORD_RESET=1 to run (changes the admin password)");

  test("the reset constant is refused as the new password with the API's message", async ({ page }) => {
    const constant = process.env.E2E_RESET_CONSTANT ?? "";
    test.skip(!constant, "Set E2E_RESET_CONSTANT to the ADMIN_RESET_PASSWORD value");
    await page.goto("/admin/login");
    await page.getByLabel(/email|username|identifier/i).fill(ADMIN_EMAIL);
    await page.getByLabel(/password/i).fill(constant);
    await page.getByRole("button", { name: /sign in|log in|login/i }).click();
    await page.waitForURL(/change-password-required/, { timeout: 20_000 });
    await page.getByLabel(/new password/i).first().fill(constant);
    await page.getByLabel(/confirm/i).fill(constant);
    await page.getByRole("button", { name: /change|save|update/i }).click();
    await expect(page.getByRole("alert")).toContainText(/default|reset|different|differ/i);
  });
});
