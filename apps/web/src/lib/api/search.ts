import type { MediaDto, SearchHitDto, SearchPageHitDto, SearchProductHitDto, SearchResultsDto } from "./types";

/**
 * Defensive read of the /public/search payload. The palette and the search page never trust the shape:
 * a missing array becomes empty and an entry without an href or title is dropped, so one odd row can not
 * break the header or the results page.
 */
const list = <T>(v: unknown, keep: (x: Record<string, unknown>) => T | null): T[] => {
  if (!Array.isArray(v)) return [];
  const out: T[] = [];
  for (const item of v) {
    if (!item || typeof item !== "object") continue;
    const kept = keep(item as Record<string, unknown>);
    if (kept) out.push(kept);
  }
  return out;
};

const text = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);
const href = (v: unknown): string | null => (typeof v === "string" && v.startsWith("/") && !v.startsWith("//") ? v : null);

const hit = (x: Record<string, unknown>): SearchHitDto | null => {
  const title = text(x.title);
  const h = href(x.href);
  if (!title || !h) return null;
  return { id: String(x.id ?? h), title, href: h, excerpt: text(x.excerpt) };
};

export function normalizeSearch(raw: unknown): SearchResultsDto {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    products: list<SearchProductHitDto>(r.products, (x) => {
      const title = text(x.title);
      const h = href(x.href);
      if (!title || !h) return null;
      const brand = x.brand && typeof x.brand === "object" ? (x.brand as Record<string, unknown>) : null;
      const brandName = brand ? text(brand.name) : null;
      return {
        id: String(x.id ?? h),
        slug: String(x.slug ?? ""),
        title,
        shortDescription: text(x.shortDescription),
        image: x.image && typeof x.image === "object" && typeof (x.image as Record<string, unknown>).url === "string" ? (x.image as MediaDto) : null,
        brand: brandName ? { slug: String(brand?.slug ?? ""), name: brandName } : null,
        href: h,
      };
    }),
    brands: list(r.brands, hit),
    services: list(r.services, hit),
    posts: list(r.posts, hit),
    pages: list<SearchPageHitDto>(r.pages, (x) => {
      const title = text(x.title);
      const h = href(x.href);
      return title && h ? { id: String(x.id ?? h), title, href: h } : null;
    }),
  };
}

export function searchCount(r: SearchResultsDto): number {
  return r.products.length + r.brands.length + r.services.length + r.posts.length + r.pages.length;
}
