import { defineConfig, devices } from "@playwright/test";

/**
 * End-to-end tests for the public site and the admin (defect item 10).
 * They run against a web server and an API that are already started. Defaults:
 *   E2E_BASE_URL   the web origin (default http://localhost:3000)
 *   E2E_API_URL    the API origin, used for test data checks (default http://localhost:3001)
 *   E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD   the admin used for login tests (the seeded dev admin by default)
 *   CHROME_PATH    optional path to a Chrome or Chromium binary (for example /usr/bin/google-chrome)
 * See the README ("Tests") for the full recipe.
 */
const chromePath = process.env.CHROME_PATH;

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never", outputFolder: "playwright-report" }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    ...(chromePath ? { launchOptions: { executablePath: chromePath } } : {}),
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
