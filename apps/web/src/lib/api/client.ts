import { connection } from "next/server";
import { env, USE_MOCKS } from "@/lib/env";
import { CSRF_COOKIES } from "@/lib/constants";
import { ApiError, toApiError } from "./errors";

export type Query = Record<string, string | number | boolean | null | undefined>;

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  query?: Query;
  body?: unknown;
  /** Next.js fetch cache options (server only). */
  next?: { tags?: string[]; revalidate?: number | false };
  cache?: RequestCache;
  /** Forwarded cookie header for server-side admin calls. */
  cookie?: string;
  /** Skip the automatic refresh-on-401 (used by auth endpoints themselves). */
  noRefresh?: boolean;
}

const isServer = typeof window === "undefined";
const UNSAFE = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function readCookie(names: readonly string[]): string | null {
  if (isServer) return null;
  for (const name of names) {
    const hit = document.cookie.split("; ").find((c) => c.startsWith(`${name}=`));
    if (hit) return decodeURIComponent(hit.slice(name.length + 1));
  }
  return null;
}

function buildPath(path: string, query?: Query): string {
  if (!query) return path;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (v === undefined || v === null || v === "") continue;
    params.set(k, String(v));
  }
  const qs = params.toString();
  return qs ? `${path}?${qs}` : path;
}

/** Single-flight refresh shared by all concurrent 401 responses in the browser. */
let refreshing: Promise<boolean> | null = null;
function refreshSession(): Promise<boolean> {
  if (!refreshing) {
    refreshing = (async () => {
      try {
        const csrf = readCookie(CSRF_COOKIES) ?? "";
        const res = await fetch(`${env.apiBasePath}/auth/refresh`, {
          method: "POST",
          credentials: "include",
          headers: { "X-CSRF-Token": csrf, "Content-Type": "application/json" },
          body: "{}",
        });
        return res.ok;
      } catch {
        return false;
      } finally {
        setTimeout(() => {
          refreshing = null;
        }, 0);
      }
    })();
  }
  return refreshing;
}

/**
 * Last successful public GET responses in this process. A cached public read that cannot reach the API (network error or
 * 5xx) is answered from here, so an ISR regeneration during an API outage keeps the last good content instead of
 * caching an error. Bounded: the oldest entry is dropped beyond LAST_GOOD_LIMIT.
 */
const LAST_GOOD_LIMIT = 500;
const lastGood = new Map<string, unknown>();
const rememberGood = (key: string, value: unknown) => {
  lastGood.delete(key);
  lastGood.set(key, value);
  if (lastGood.size > LAST_GOOD_LIMIT) lastGood.delete(lastGood.keys().next().value as string);
};

/** True while `next build` collects data or prerenders pages (never at request time). */
const isBuildPhase = () => process.env.NEXT_PHASE === "phase-production-build";

/**
 * Typed request helper used by server components (public site, through
 * `next.fetch` tags) and by client components (admin, via TanStack Query).
 * Browser calls go to the same-origin `/api/v1` path served by the runtime proxy route (src/app/api/v1).
 */
export async function apiRequest<T>(path: string, opts: RequestOptions = {}): Promise<T> {
  if (USE_MOCKS) {
    const { mockRequest } = await import("@/lib/mocks/handler");
    return mockRequest<T>(opts.method ?? "GET", path, opts.query, opts.body);
  }

  const method = opts.method ?? "GET";
  const base = isServer ? `${env.apiInternalUrl}${env.apiBasePath}` : env.apiBasePath;
  const url = `${base}${buildPath(path, opts.query)}`;
  // Only ISR-cached public reads use the last-good fallback (admin and search calls are never cached).
  const publicRead = isServer && method === "GET" && !opts.cookie && Boolean(opts.next) && opts.cache !== "no-store";

  const send = async (): Promise<Response> => {
    const headers: Record<string, string> = { Accept: "application/json" };
    if (opts.body !== undefined) headers["Content-Type"] = "application/json";
    if (UNSAFE.has(method) && !isServer) headers["X-CSRF-Token"] = readCookie(CSRF_COOKIES) ?? "";
    if (opts.cookie) headers.cookie = opts.cookie;
    const init: RequestInit & { next?: { tags?: string[]; revalidate?: number | false } } = {
      method,
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      credentials: "include",
    };
    if (isServer) {
      if (opts.next) init.next = opts.next;
      if (opts.cache) init.cache = opts.cache;
      else if (opts.cookie) init.cache = "no-store";
    } else {
      init.cache = "no-store";
    }
    return fetch(url, init);
  };

  try {
    let res = await send();
    if (res.status === 401 && !isServer && !opts.noRefresh && !path.startsWith("/auth/")) {
      if (await refreshSession()) res = await send();
    }
    if (!res.ok) throw await toApiError(res);
    if (res.status === 204) return undefined as T;
    const body = (await res.json()) as T;
    if (publicRead) rememberGood(url, body);
    return body;
  } catch (e) {
    const unreachable = !(e instanceof ApiError) || e.status >= 500;
    if (publicRead && unreachable && lastGood.has(url)) return lastGood.get(url) as T;
    // `next build` without a reachable API (the Docker image build): the route is rendered on request instead of being
    // prerendered with an error. Its data is then cached by the fetch cache and the last-good map above.
    if (publicRead && unreachable && isBuildPhase()) await connection();
    throw e;
  }
}

export { ApiError };
