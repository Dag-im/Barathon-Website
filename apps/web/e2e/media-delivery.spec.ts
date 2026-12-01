import fs from "node:fs";
import path from "node:path";
import { test, expect, request as playwrightRequest, type Page } from "@playwright/test";
import { API, ADMIN_EMAIL, ADMIN_PASSWORD } from "./helpers";
import { purgeE2ERows } from "./cleanup";

/**
 * Uploaded media is shown from /media (the API's responsive AVIF and WebP variants and the original), never through
 * /_next/image. The web container cannot reach the public media URL, so the optimiser would fail there (release check D2).
 */
const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const SAMPLE = path.join(__dirname, "fixtures", "media-sample.jpg");

let mediaId = "";
let productSlug = "";
let pageSlug = "";
let pageId = "";

test.beforeAll(async () => {
  const ctx = await playwrightRequest.newContext({ baseURL: API });
  // The API requires an Origin header on unsafe requests (CSRF and origin checks), so the web origin is sent.
  const origin = { Origin: BASE };
  const login = await ctx.post("/api/v1/auth/login", { headers: origin, data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
  if (!login.ok()) throw new Error(`media e2e: sign-in failed with HTTP ${login.status()}`);
  const { csrfToken } = (await login.json()) as { csrfToken: string };
  const headers = { ...origin, "X-CSRF-Token": csrfToken };

  const upload = await ctx.post("/api/v1/admin/media", {
    headers,
    multipart: { file: { name: "E2E media sample.jpg", mimeType: "image/jpeg", buffer: fs.readFileSync(SAMPLE) }, alt: "E2E sample photo", intent: "IMAGE" },
  });
  if (!upload.ok()) throw new Error(`media e2e: upload failed with HTTP ${upload.status()} ${await upload.text()}`);
  const uploaded = (await upload.json()) as { data: Array<{ ok: boolean; media?: { id: string } }> };
  mediaId = uploaded.data[0]?.media?.id ?? "";
  if (!mediaId) throw new Error("media e2e: upload response has no id");

  const created = await ctx.post("/api/v1/admin/products", {
    headers,
    data: {
      title: `E2E Media product ${Date.now()}`,
      shortDescription: "An end-to-end test product with an uploaded photo. Safe to delete.",
      heroImageMediaId: mediaId,
      images: [{ mediaId }],
      isFeatured: true,
    },
  });
  if (!created.ok()) throw new Error(`media e2e: product create failed with HTTP ${created.status()} ${await created.text()}`);
  const product = (await created.json()) as { id: string; slug: string };
  productSlug = product.slug;
  const published = await ctx.post(`/api/v1/admin/products/${product.id}/publish`, { headers, data: {} });
  if (!published.ok()) throw new Error(`media e2e: product publish failed with HTTP ${published.status()}`);

  // A page with an image block, so an uploaded image can be checked on a page other than the product.
  pageSlug = `e2e-media-${Date.now()}`;
  const page = await ctx.post("/api/v1/admin/pages", {
    headers,
    data: {
      title: `E2E Media page ${Date.now()}`,
      slug: pageSlug,
      blocks: [{ type: "IMAGE_TEXT", data: { heading: "E2E uploaded photo", bodyHtml: "<p>Test page. Safe to delete.</p>", imageMediaId: mediaId, imagePosition: "LEFT" } }],
    },
  });
  if (!page.ok()) throw new Error(`media e2e: page create failed with HTTP ${page.status()} ${await page.text()}`);
  pageId = ((await page.json()) as { id: string }).id;
  const pagePublished = await ctx.post(`/api/v1/admin/pages/${pageId}/publish`, { headers, data: {} });
  if (!pagePublished.ok()) throw new Error(`media e2e: page publish failed with HTTP ${pagePublished.status()}`);
  await ctx.dispose();
});

test.afterAll(async () => {
  await purgeE2ERows();
  const ctx = await playwrightRequest.newContext({ baseURL: API });
  const origin = { Origin: BASE };
  const login = await ctx.post("/api/v1/auth/login", { headers: origin, data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
  if (login.ok()) {
    const { csrfToken } = (await login.json()) as { csrfToken: string };
    const headers = { ...origin, "X-CSRF-Token": csrfToken };
    if (mediaId) await ctx.delete(`/api/v1/admin/media/${mediaId}?force=true`, { headers });
  }
  await ctx.dispose();
});

/** Opens a page, waits for every media image to finish loading, and returns what the browser did. */
async function openAndInspect(page: Page, url: string) {
  const requested: string[] = [];
  const consoleErrors: string[] = [];
  page.on("request", (req) => requested.push(req.url()));
  page.on("console", (msg) => { if (msg.type() === "error") consoleErrors.push(msg.text()); });
  page.on("pageerror", (err) => consoleErrors.push(err.message));
  await page.goto(url, { waitUntil: "networkidle" });
  const mediaImages = page.locator('img[src*="/media/"]');
  await expect(mediaImages.first()).toBeAttached({ timeout: 20_000 });
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll<HTMLImageElement>('img[src*="/media/"]')).every((img) => img.complete),
  );
  const images = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLImageElement>('img[src*="/media/"]')).map((img) => ({
      src: img.getAttribute("src") ?? "",
      currentSrc: img.currentSrc,
      naturalWidth: img.naturalWidth,
      inPicture: img.parentElement?.tagName === "PICTURE",
    })),
  );
  const sources = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLSourceElement>("picture source")).map((s) => s.srcset),
  );
  return { images, sources, requested, consoleErrors };
}

function expectDirectMedia(result: Awaited<ReturnType<typeof openAndInspect>>) {
  expect(result.requested.filter((u) => u.includes("/_next/image")), "no optimiser requests").toEqual([]);
  expect(result.images.length).toBeGreaterThan(0);
  for (const img of result.images) {
    expect(new URL(img.src, BASE).pathname.startsWith("/media/"), img.src).toBe(true);
    expect(img.naturalWidth, `loaded ${img.src}`).toBeGreaterThan(0);
    expect(new URL(img.currentSrc, BASE).pathname.startsWith("/media/"), `current ${img.currentSrc}`).toBe(true);
  }
  for (const srcset of result.sources) {
    for (const candidate of srcset.split(",").map((c) => c.trim().split(/\s+/)[0])) {
      expect(new URL(candidate, BASE).pathname.startsWith("/media/"), candidate).toBe(true);
    }
  }
  expect(result.consoleErrors, "no console errors").toEqual([]);
}

test.describe("uploaded media delivery", () => {
  test("product page uses /media sources and the uploaded image loads", async ({ page }) => {
    const result = await openAndInspect(page, `/products/${productSlug}`);
    expectDirectMedia(result);
    expect(result.images.some((img) => img.inPicture), "API variants are offered as picture sources").toBe(true);
  });

  test("a page with an image block shows the uploaded image from /media without the optimiser", async ({ page }) => {
    const result = await openAndInspect(page, `/${pageSlug}`);
    expectDirectMedia(result);
  });
});
