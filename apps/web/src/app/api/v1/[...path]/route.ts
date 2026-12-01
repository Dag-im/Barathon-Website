import { forwardTo } from "@/lib/proxy/forward";

export const dynamic = "force-dynamic";

/** Same-origin `/api/v1/*` for the browser and the public site; forwards to API_INTERNAL_URL at request time. */
async function handle(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  const base = (process.env.API_INTERNAL_URL ?? "http://localhost:3001").replace(/\/+$/, "");
  const search = new URL(req.url).search;
  return forwardTo(req, `${base}/api/v1/${path.map(encodeURIComponent).join("/")}${search}`);
}

export const GET = handle;
export const HEAD = handle;
export const POST = handle;
export const PUT = handle;
export const PATCH = handle;
export const DELETE = handle;
export const OPTIONS = handle;
