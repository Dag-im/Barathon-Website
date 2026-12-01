import type { MetadataRoute } from "next";
import { getBrands, getProducts, getSitemapEntries } from "@/lib/api/public";
import { env } from "@/lib/env";
import { fallbackAtBuild, rethrowAtBuild } from "@/lib/api/build";
import type { MediaDto } from "@/lib/api/types";

/**
 * Image entries for product and brand URLs (defect N19). The image of each card is listed with its page, taken from
 * the same list data the site shows. Pages are read in batches so the sitemap stays cheap to build.
 */
async function imageIndex(): Promise<Map<string, string[]>> {
  const out = new Map<string, string[]>();
  const add = (path: string, media: MediaDto | null | undefined) => {
    if (!media?.url) return;
    out.set(path, [...(out.get(path) ?? []), media.url]);
  };
  for (let page = 1; page <= 20; page++) {
    const res = await getProducts({ page, pageSize: 48 }).catch(fallbackAtBuild(null));
    if (!res) break;
    for (const p of res.data) add(p.href, p.image);
    if (page >= res.meta.totalPages) break;
  }
  const brands = await getBrands({ pageSize: 100 }).catch(fallbackAtBuild(null));
  for (const b of brands?.data ?? []) add(b.href, b.logo);
  return out;
}

/** sitemap.xml from the API composition (backend 6.2.5), with image entries. Excludes admin, search and noindex entities. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // A sitemap is never empty because the API could not be read: the error propagates (or the route is deferred at build).
  const { data } = await getSitemapEntries().catch(rethrowAtBuild);
  if (!env.enableIndexing) return [];
  const images = await imageIndex();
  const base = env.siteUrl.replace(/\/+$/, "");
  return data.map((e) => {
    const path = e.loc.startsWith(base) ? e.loc.slice(base.length) : e.loc;
    const extra = images.get(path) ?? [];
    const all = [...new Set([...(e.images ?? []), ...extra])];
    return {
      url: e.loc,
      lastModified: e.lastmod,
      changeFrequency: e.changefreq,
      priority: e.priority,
      ...(all.length ? { images: all } : {}),
    };
  });
}
