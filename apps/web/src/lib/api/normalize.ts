import type { BlockDto, BrandDto, PageDto, ProductDto, ServiceDto, SiteDto, BrandCardDto, ProductCardDto, VideoDto, MenuDto, SeoDto } from "./types";

/**
 * Defensive normalisation for public API responses (defect D1, D2).
 * The API may omit newly added arrays or send null for optional objects. Every public fetcher passes its
 * payload through here so the pages and block renderers can iterate without guards that could be forgotten.
 */

const arr = <T>(v: T[] | null | undefined): T[] => (Array.isArray(v) ? v : []);
const obj = <T extends object>(v: T | null | undefined): Partial<T> => (v && typeof v === "object" ? v : {});

export function normalizeProduct(p: ProductDto): ProductDto {
  return {
    ...p,
    brand: p.brand ?? null,
    category: p.category ?? null,
    country: { code: null, name: null, city: null, ...obj(p.country) },
    features: arr(p.features),
    gallery: arr(p.gallery),
    specs: arr(p.specs),
    documents: arr(p.documents),
    related: arr(p.related),
    videos: arr(p.videos).map(normalizeVideo),
    seo: normalizeSeo(p.seo),
  };
}

export function normalizeService(s: ServiceDto): ServiceDto {
  return {
    ...s,
    features: arr(s.features),
    process: arr(s.process),
    relatedBrands: arr(s.relatedBrands),
    relatedProducts: arr(s.relatedProducts),
    faqs: arr(s.faqs),
    seo: normalizeSeo(s.seo),
  };
}

export function normalizeBrand(b: BrandDto): BrandDto {
  return {
    ...b,
    country: { code: null, name: null, city: null, ...obj(b.country) },
    videos: arr(b.videos).map(normalizeVideo),
    products: arr(b.products),
    seo: normalizeSeo(b.seo),
  };
}

export function normalizeVideo(v: VideoDto): VideoDto {
  return { ...v, brand: v.brand ?? null, product: v.product ?? null, poster: v.poster ?? null };
}

export function normalizeSeo(seo: Partial<SeoDto> | null | undefined): SeoDto {
  const s = (seo ?? {}) as Partial<SeoDto>;
  return {
    title: s.title ?? "",
    description: s.description ?? null,
    canonical: s.canonical ?? "",
    robots: s.robots ?? "index,follow",
    openGraph: { title: s.title ?? "", description: null, type: "website", url: s.canonical ?? "", image: null, siteName: "", locale: "en_US", ...obj(s.openGraph) } as SeoDto["openGraph"],
    twitter: { card: "summary_large_image", title: s.title ?? "", description: null, image: null, site: null, ...obj(s.twitter) } as SeoDto["twitter"],
    jsonLd: Array.isArray(s.jsonLd) ? s.jsonLd : [],
  };
}

export function normalizeSite(site: SiteDto): SiteDto {
  return {
    ...site,
    channels: arr(site.channels),
    offices: arr(site.offices),
    social: arr(site.social),
    menus: {
      HEADER: arr(site.menus?.HEADER),
      FOOTER_QUICK: arr(site.menus?.FOOTER_QUICK),
      FOOTER_PRODUCTS: arr(site.menus?.FOOTER_PRODUCTS),
      FOOTER_LEGAL: arr(site.menus?.FOOTER_LEGAL),
    },
    uiStrings: obj(site.uiStrings) as Record<string, string>,
    footer: { blurb: null, copyright: "", ...obj(site.footer), credit: { enabled: false, prefix: "", name: "", url: null, ...obj(site.footer?.credit) } } as SiteDto["footer"],
    seoDefaults: { titleTemplate: "%s", defaultTitle: site.siteName ?? "", defaultDescription: null, twitterHandle: null, siteNoindex: false, ...obj(site.seoDefaults) } as SiteDto["seoDefaults"],
  };
}

export function normalizePage(p: PageDto): PageDto {
  return {
    ...p,
    blocks: arr(p.blocks).map(normalizeBlock),
    tabNav: arr(p.tabNav),
    seo: normalizeSeo(p.seo),
  };
}

/** Fills missing block arrays with empty arrays so a block renderer never throws on partial data. */
export function normalizeBlock(b: BlockDto): BlockDto {
  const base = { ...b } as Record<string, unknown>;
  for (const key of ["slides", "brands", "videos", "services", "products", "testimonials", "posts", "stats", "entries", "values", "subsidiaries", "groups", "missionItems", "buttons", "lists", "partnerBrands", "channels", "offices", "relatedBrands"]) {
    if (key in base && base[key] == null) base[key] = [];
  }
  return base as unknown as BlockDto;
}

export function normalizeMenus(menus: MenuDto[] | null | undefined): MenuDto[] {
  return arr(menus).map((m) => ({ ...m, items: arr(m.items) }));
}

export function normalizeCards<T extends ProductCardDto | BrandCardDto>(list: T[] | null | undefined): T[] {
  return arr(list);
}
