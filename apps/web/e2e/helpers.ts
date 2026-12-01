import type { APIRequestContext, Page } from "@playwright/test";

export const API = process.env.E2E_API_URL ?? "http://localhost:3001";
export const ADMIN_EMAIL = process.env.E2E_ADMIN_EMAIL ?? "admin@example.com";
export const ADMIN_PASSWORD = process.env.E2E_ADMIN_PASSWORD ?? "Correct-Horse-Battery-9";

/** First published product slug from the public API (used to open a real detail page). */
export async function firstProductSlug(request: APIRequestContext): Promise<string> {
  const res = await request.get(`${API}/api/v1/public/products?pageSize=1`);
  const body = (await res.json()) as { data: { slug: string }[] };
  if (!body.data[0]) throw new Error("No published products in the API");
  return body.data[0].slug;
}

/** Signs in through the admin login form. */
export async function loginAsAdmin(page: Page, email = ADMIN_EMAIL, password = ADMIN_PASSWORD): Promise<void> {
  await page.goto("/admin/login");
  await page.locator('input[name="identifier"], input[name="email"]').first().fill(email);
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole("button", { name: /sign in|log in|login/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/admin/login"), { timeout: 20_000 });
}
