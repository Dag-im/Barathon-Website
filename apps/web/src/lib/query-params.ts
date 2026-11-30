/**
 * Query-string helpers for public list pages (defect N10). Invalid values are ignored or clamped so that a bad
 * filter shows the normal page with an empty result, never an error boundary. The rules mirror the API's
 * validation (products: q 2 to 80 chars, country exactly 2 letters, sort from a fixed list).
 */
export type SearchParams = Record<string, string | string[] | undefined>;

export const firstParam = (v: string | string[] | undefined): string => (Array.isArray(v) ? v[0] : v) ?? "";

/** Positive integer page number, clamped to 1..maxPage. Anything else is page 1. */
export function pageParam(v: string | string[] | undefined, maxPage = 500): number {
  const raw = firstParam(v);
  if (!/^\d{1,6}$/.test(raw)) return 1;
  return Math.min(maxPage, Math.max(1, Number(raw)));
}

/** Free text: trimmed, at most 80 characters, and only when it has at least two characters (API minimum). */
export function textParam(v: string | string[] | undefined, max = 80): string {
  const t = firstParam(v).trim().slice(0, max);
  return t.length >= 2 ? t : "";
}

/** ISO 3166 alpha-2 country code in upper case, or empty. */
export function countryParam(v: string | string[] | undefined): string {
  const raw = firstParam(v).trim();
  return /^[A-Za-z]{2}$/.test(raw) ? raw.toUpperCase() : "";
}

/** A slug-like filter (category, brand): lower-case letters, digits and dashes, or empty. */
export function slugParam(v: string | string[] | undefined): string {
  const raw = firstParam(v).trim().toLowerCase();
  return /^[a-z0-9][a-z0-9-]{0,95}$/.test(raw) ? raw : "";
}

/** One of an allowed list, otherwise the fallback. */
export function oneOfParam<T extends string>(v: string | string[] | undefined, allowed: readonly T[], fallback: T): T {
  const raw = firstParam(v) as T;
  return allowed.includes(raw) ? raw : fallback;
}
