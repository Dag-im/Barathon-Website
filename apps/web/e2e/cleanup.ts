import { request as playwrightRequest, type APIRequestContext } from "@playwright/test";
import { API, ADMIN_EMAIL, ADMIN_PASSWORD } from "./helpers";

/**
 * Removes the rows the e2e specs create (defect F11). Every spec names what it creates with the prefix "E2E ", and this
 * cleanup purges only rows whose name starts with that prefix, through the admin API: a trashed row is purged with
 * DELETE /admin/{resource}/{id}/purge, a live row is first moved to the trash. Seeded rows never carry the prefix.
 * Run from `test.afterAll` in each spec that creates data, so repeated runs leave the database as they found it.
 */
export const E2E_PREFIX = "E2E ";

/** Admin content resources the specs can create rows in (the CRUD purge route exists for each). */
const RESOURCES = ["products", "brands", "services", "product-categories", "posts", "faq-groups", "testimonials", "leader-messages", "subsidiaries", "videos", "pages"];

type Row = { id: string; title?: unknown; name?: unknown; heading?: unknown; question?: unknown };

const isE2ERow = (row: Row) =>
  [row.title, row.name, row.heading, row.question].some((v) => typeof v === "string" && v.startsWith(E2E_PREFIX));

async function listAll(ctx: APIRequestContext, path: string, extra = ""): Promise<Row[]> {
  const out: Row[] = [];
  for (let page = 1; page <= 20; page++) {
    const res = await ctx.get(`/api/v1/admin/${path}?pageSize=100&page=${page}${extra}`);
    if (!res.ok()) break;
    const body = (await res.json()) as { data: Row[]; meta: { totalPages: number } };
    out.push(...body.data);
    if (page >= body.meta.totalPages) break;
  }
  return out;
}

export async function purgeE2ERows(): Promise<number> {
  const ctx = await playwrightRequest.newContext({ baseURL: API });
  let removed = 0;
  try {
    // The API requires an Origin header on unsafe requests (CSRF and origin checks), so the web origin is sent.
    const origin = { Origin: process.env.E2E_BASE_URL ?? "http://localhost:3000" };
    const login = await ctx.post("/api/v1/auth/login", { headers: origin, data: { email: ADMIN_EMAIL, password: ADMIN_PASSWORD } });
    if (!login.ok()) throw new Error(`e2e cleanup: admin sign-in failed with HTTP ${login.status()}`);
    const { csrfToken } = (await login.json()) as { csrfToken: string };
    const headers = { ...origin, "X-CSRF-Token": csrfToken };

    for (const resource of RESOURCES) {
      const live = (await listAll(ctx, resource, "&deleted=false")).filter(isE2ERow);
      const trashed = (await listAll(ctx, resource, "&deleted=true")).filter(isE2ERow);
      for (const row of live) {
        await ctx.delete(`/api/v1/admin/${resource}/${row.id}`, { headers });
        trashed.push(row);
      }
      for (const row of trashed) {
        const res = await ctx.delete(`/api/v1/admin/${resource}/${row.id}/purge`, { headers });
        if (res.ok()) removed++;
      }
    }

    // Contact messages are removed outright by the admin API (DELETE /admin/messages/:id).
    for (const message of (await listAll(ctx, "messages")).filter((m) => isE2ERow({ id: m.id, name: (m as unknown as { name?: unknown }).name }))) {
      const res = await ctx.delete(`/api/v1/admin/messages/${message.id}`, { headers });
      if (res.ok()) removed++;
    }
  } finally {
    await ctx.dispose();
  }
  return removed;
}
