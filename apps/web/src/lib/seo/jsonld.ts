import { absoluteUrl } from "./urls";
import { env } from "@/lib/env";
import type { SiteDto, VideoDto, ProductDto } from "@/lib/api/types";
import type { OfficeLike } from "./types-local";

type Node = Record<string, unknown>;

/** Organization + WebSite (site-wide, root layout). Only visible facts are emitted. */
export function siteGraph(site: SiteDto): Node[] {
  const origin = env.siteUrl;
  const sameAs = site.social.map((s) => s.url);
  const org: Node = {
    "@type": "Organization",
    "@id": `${origin}/#organization`,
    name: site.siteName,
    legalName: site.legalName ?? site.siteName,
    url: origin,
    logo: site.logoLight ? { "@type": "ImageObject", url: site.logoLight.url } : undefined,
    foundingDate: "2007",
    description: site.footer.blurb ?? undefined,
    sameAs: sameAs.length ? sameAs : undefined,
    contactPoint: site.channels.filter((c) => c.type === "PHONE").map((c) => ({
      "@type": "ContactPoint", telephone: c.value, contactType: "sales", areaServed: "ET", availableLanguage: ["English"],
    })),
  };
  const website: Node = {
    "@type": "WebSite",
    "@id": `${origin}/#website`,
    url: origin,
    name: site.siteName,
    inLanguage: site.locale,
    publisher: { "@id": `${origin}/#organization` },
    potentialAction: { "@type": "SearchAction", target: { "@type": "EntryPoint", urlTemplate: `${origin}/search?q={search_term_string}` }, "query-input": "required name=search_term_string" },
  };
  return [org, website];
}

export function localBusiness(office: OfficeLike, site: SiteDto): Node {
  return {
    "@type": "LocalBusiness",
    "@id": `${env.siteUrl}/#office-${office.id}`,
    name: office.name,
    parentOrganization: { "@id": `${env.siteUrl}/#organization` },
    address: { "@type": "PostalAddress", streetAddress: office.lines.slice(0, 2).join(", "), addressLocality: office.city, addressCountry: office.countryName, postOfficeBoxNumber: office.lines.find((l) => /P\.?O\.?\s?Box/i.test(l)) },
    telephone: site.channels.find((c) => c.type === "PHONE")?.value,
    email: site.channels.find((c) => c.type === "EMAIL")?.value,
    ...(office.latitude && office.longitude ? { geo: { "@type": "GeoCoordinates", latitude: office.latitude, longitude: office.longitude } } : {}),
  };
}

export function breadcrumbList(items: { label: string; href?: string }[]): Node {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.label,
      ...(it.href ? { item: absoluteUrl(it.href) } : {}),
    })),
  };
}

/**
 * Types the root layout already emits once per page (site graph) or the visible Breadcrumbs component emits. The page
 * level never repeats them (defect N19: one Organization node per page, one BreadcrumbList).
 */
const ROOT_OWNED_TYPES = ["BreadcrumbList", "Organization", "WebSite"];

/**
 * Page-level JSON-LD from the API seo.jsonLd. Root-owned types are dropped (see ROOT_OWNED_TYPES). Duplicate @type nodes
 * are removed, keeping the first, except VideoObject which may repeat once per video.
 */
export function seoJsonLd(nodes: Node[] | null | undefined, skipTypes: string[] = ROOT_OWNED_TYPES): Node[] {
  const seen = new Set<string>();
  const out: Node[] = [];
  for (const n of nodes ?? []) {
    const type = String(n["@type"] ?? "");
    if (!type || skipTypes.includes(type)) continue;
    if (seen.has(type) && type !== "VideoObject") continue;
    seen.add(type);
    out.push(n);
  }
  return out;
}

export function productNode(p: ProductDto): Node {
  return {
    "@type": "Product",
    name: p.title,
    description: p.shortDescription,
    image: p.image ? [p.image.url] : undefined,
    brand: p.brand ? { "@type": "Brand", name: p.brand.name } : undefined,
    category: p.category?.name,
    countryOfOrigin: p.country?.name ?? undefined,
    additionalProperty: p.specs.map((s) => ({ "@type": "PropertyValue", name: s.label, value: s.unit ? `${s.value} ${s.unit}` : s.value })),
    url: absoluteUrl(`/products/${p.slug}`),
  };
}

/**
 * VideoObject for a video shown on a page. uploadDate is required by Google: it comes from the publication date
 * (or the API's own VideoObject uploadDate). A video without a date is left out rather than given an invented one.
 */
export function videoObject(v: VideoDto, pageUrl: string): Node | null {
  const thumb = v.thumbnailUrl ?? v.posterUrl;
  if (v.sourceType === "YOUTUBE" && !v.youtubeId) return null;
  if (v.sourceType === "UPLOAD" && !v.mediaUrl) return null;
  const apiUpload = typeof v.jsonLd?.uploadDate === "string" ? v.jsonLd.uploadDate : null;
  const uploadDate = v.publishedAt ?? apiUpload ?? v.updatedAt ?? null;
  if (!uploadDate) return null;
  return {
    "@type": "VideoObject",
    name: v.title,
    description: v.description ?? v.title,
    thumbnailUrl: thumb ? [thumb] : undefined,
    uploadDate,
    contentUrl: v.sourceType === "UPLOAD" && v.mediaUrl ? absoluteUrl(v.mediaUrl) : undefined,
    embedUrl: v.sourceType === "YOUTUBE" && v.youtubeId ? `https://www.youtube-nocookie.com/embed/${v.youtubeId}` : undefined,
    duration: v.durationSeconds ? `PT${v.durationSeconds}S` : undefined,
    url: pageUrl,
  };
}

export function faqPage(items: { question: string; answer: string }[]): Node {
  return {
    "@type": "FAQPage",
    mainEntity: items.map((i) => ({ "@type": "Question", name: i.question, acceptedAnswer: { "@type": "Answer", text: i.answer } })),
  };
}

/** AboutPage for the about route, pointing at the organization node of the site graph. */
export function aboutPage(input: { name: string; description: string | null; url: string }): Node {
  return {
    "@type": "AboutPage",
    "@id": `${input.url}#aboutpage`,
    url: input.url,
    name: input.name,
    description: input.description ?? undefined,
    isPartOf: { "@id": `${env.siteUrl}/#website` },
    about: { "@id": `${env.siteUrl}/#organization` },
  };
}
