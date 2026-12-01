import { NextResponse, type NextRequest } from "next/server";

const ACCESS = ["bt_at", "__Host-bt_at", "bt_rt", "__Secure-bt_rt"];
const PUBLIC_ADMIN = ["/admin/login", "/admin/forgot-password"];
const MOCKS = process.env.NEXT_PUBLIC_USE_MOCKS === "1" && (process.env.NODE_ENV !== "production" || process.env.NEXT_PUBLIC_ALLOW_MOCK_PRODUCTION === "1");
const REDIRECT_TTL_MS = 60_000;
/**
 * Hubs whose filters and paging are read from the query string. The base pages stay static and cacheable (defect F8);
 * a request with a query string is rewritten to the matching /filtered route, and the URL the visitor sees is unchanged.
 */
const FILTERED_HUBS = new Set(["/products", "/brands", "/news", "/contact"]);

type RedirectRule = { source: string; target: string; type: "MOVED_301" | "FOUND_302" | "TEMP_307" | "PERM_308"; match: "EXACT" | "PREFIX" };
const STATUS: Record<RedirectRule["type"], number> = { MOVED_301: 301, FOUND_302: 302, TEMP_307: 307, PERM_308: 308 };

let redirectCache: { at: number; rules: RedirectRule[] } | null = null;

/**
 * CMS redirect table (defect D13, item 5). Loaded from the API's public redirect list and cached in memory for 60 seconds
 * per edge instance. Doing this here, instead of in a 404 handler, keeps every public page statically renderable
 * (a `headers()` call in the global not-found page made the whole site dynamic). A failed lookup never blocks a page.
 */
async function cmsRedirects(): Promise<RedirectRule[]> {
  if (redirectCache && Date.now() - redirectCache.at < REDIRECT_TTL_MS) return redirectCache.rules;
  const base = (process.env.API_INTERNAL_URL ?? "http://localhost:3001").replace(/\/+$/, "");
  try {
    const res = await fetch(`${base}/api/v1/public/redirects`, { cache: "no-store", headers: { Accept: "application/json" } });
    if (res.ok) {
      const body = (await res.json()) as { data?: RedirectRule[] };
      redirectCache = { at: Date.now(), rules: Array.isArray(body.data) ? body.data : [] };
    } else {
      redirectCache = { at: Date.now(), rules: redirectCache?.rules ?? [] };
    }
  } catch {
    redirectCache = { at: Date.now(), rules: redirectCache?.rules ?? [] };
  }
  return redirectCache.rules;
}

function matchRule(rules: RedirectRule[], path: string): RedirectRule | null {
  const exact = rules.find((r) => r.match === "EXACT" && r.source === path);
  if (exact) return exact;
  return rules.find((r) => r.match === "PREFIX" && (path === r.source || path.startsWith(`${r.source.replace(/\/+$/, "")}/`))) ?? null;
}

/**
 * Edge middleware (plan 4.7):
 * - resolves CMS redirects (legacy /product/<id>, /company/<id>, /comapny/<id> and renamed slugs) with the right status;
 * - gates /admin on the presence of a session cookie (validity is checked by the layout);
 * - normalises public paths (lowercase, no trailing slash) with a 301;
 * - sets x-pathname and adds X-Robots-Tag on admin and when indexing is disabled.
 */
export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  const indexing = (process.env.NEXT_PUBLIC_ENABLE_INDEXING ?? "true") !== "false";

  if (pathname.startsWith("/admin")) {
    const isPublicAdmin = PUBLIC_ADMIN.some((p) => pathname === p);
    const hasSession = ACCESS.some((c) => req.cookies.has(c));
    if (!isPublicAdmin && !hasSession && !MOCKS) {
      const url = req.nextUrl.clone();
      url.pathname = "/admin/login";
      url.search = `?next=${encodeURIComponent(pathname + search)}`;
      const res = NextResponse.redirect(url, 307);
      res.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
      return res;
    }
    if (isPublicAdmin && hasSession && !MOCKS) {
      const url = req.nextUrl.clone();
      url.pathname = "/admin";
      url.search = "";
      return NextResponse.redirect(url, 307);
    }
  } else if (!pathname.startsWith("/api") && !pathname.startsWith("/_next")) {
    const lower = pathname.toLowerCase().replace(/\/+$/, "") || "/";
    // Legacy typo of the company path on the old site.
    const canonicalLookup = lower.startsWith("/comapny/") ? lower.replace("/comapny/", "/company/") : lower;
    const rules = await cmsRedirects();
    const hit = matchRule(rules, canonicalLookup);
    if (hit && hit.target !== canonicalLookup) {
      const target = hit.match === "PREFIX" ? `${hit.target.replace(/\/+$/, "")}${canonicalLookup.slice(hit.source.replace(/\/+$/, "").length)}` : hit.target;
      const url = req.nextUrl.clone();
      const [targetPath = "/", targetQuery] = target.split("?");
      url.pathname = targetPath;
      url.search = targetQuery ? `?${targetQuery}` : "";
      return NextResponse.redirect(url, STATUS[hit.type] ?? 308);
    }
    // Plain URL objects: NextURL would keep the trailing slash of the request (/About/ must go to /about, one hop).
    if (lower !== pathname && lower !== "/") {
      return NextResponse.redirect(new URL(`${lower}${search}`, req.url), 301);
    }
    if (pathname.length > 1 && pathname.endsWith("/")) {
      return NextResponse.redirect(new URL(`${lower}${search}`, req.url), 301);
    }
  }

  const headers = new Headers(req.headers);
  headers.set("x-pathname", pathname);
  const filteredTarget = search.length > 1 && (FILTERED_HUBS.has(pathname) || /^\/products\/category\/[^/]+$/.test(pathname));
  if (filteredTarget) {
    const url = req.nextUrl.clone();
    url.pathname = `/filtered${pathname}`;
    const rewritten = NextResponse.rewrite(url, { request: { headers } });
    if (!indexing) rewritten.headers.set("X-Robots-Tag", "noindex, nofollow");
    return rewritten;
  }
  const res = NextResponse.next({ request: { headers } });
  if (pathname.startsWith("/admin") || !indexing) res.headers.set("X-Robots-Tag", "noindex, nofollow");
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|brand/|placeholders/|mock/|api/v1/|media/|.*\\.(?:svg|png|jpg|jpeg|webp|avif|mp4|woff2?|pdf|xml|txt|webmanifest|json)$).*)"],
};
