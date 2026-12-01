import { forwardTo } from "@/lib/proxy/forward";

export const dynamic = "force-dynamic";

/** Public media (MinIO or a CDN origin) on the web origin. MEDIA_PROXY_TARGET is read at request time. */
async function handle(req: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const target = (process.env.MEDIA_PROXY_TARGET ?? "").replace(/\/+$/, "");
  if (!target) return new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
  const { path } = await ctx.params;
  const search = new URL(req.url).search;
  return forwardTo(req, `${target}/${path.map(encodeURIComponent).join("/")}${search}`);
}

export const GET = handle;
export const HEAD = handle;
