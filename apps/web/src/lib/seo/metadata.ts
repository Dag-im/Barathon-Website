import type { Metadata } from "next";
import type { SeoDto } from "@/lib/api/types";
import { env } from "@/lib/env";
import { absoluteUrl } from "./urls";

type ToMetadataOptions = {
  /** Replaces the API title and the og/twitter titles (home uses the site name only, defect F4). */
  title?: string;
  /** Used when the API gives no description: the first sentence of the page content. */
  fallbackDescription?: string | null;
  /**
   * The image used when the page has none of its own: a path such as /opengraph-image (the default). `null` leaves the
   * choice to Next, which then references the nearest opengraph-image file of the route (the hashed product image route).
   */
  fallbackImagePath?: string | null;
};

const absolute = (url: string) => (/^https?:\/\//i.test(url) ? url : absoluteUrl(url.startsWith("/") ? url : `/${url}`));

/**
 * Maps the API SeoDto (already templated and absolute) onto Next.js Metadata.
 * Every page gets an og:image and a twitter:image: the page's own image, otherwise the nearest opengraph-image route
 * (defect F3). The description is the API's, else the first sentence of the content, else left to the root default.
 */
export function toMetadata(seo: SeoDto, opts: ToMetadataOptions = {}): Metadata {
  const indexable = !seo.robots.includes("noindex") && env.enableIndexing;
  const og = seo.openGraph;
  const title = opts.title ?? og.title ?? seo.title;
  const description = seo.description ?? opts.fallbackDescription ?? null;
  const ownImage = og.image?.url ? absolute(og.image.url) : null;
  const fallbackUrl = opts.fallbackImagePath === null ? null : absoluteUrl(opts.fallbackImagePath ?? "/opengraph-image");
  const imageUrl = ownImage ?? fallbackUrl;
  const imageMeta = {
    url: imageUrl ?? "",
    width: ownImage ? og.image?.width ?? 1200 : 1200,
    height: ownImage ? og.image?.height ?? 630 : 630,
    alt: (ownImage ? og.image?.alt : null) ?? og.siteName ?? title,
  };
  return {
    title: { absolute: opts.title ?? seo.title },
    ...(description ? { description } : {}),
    alternates: { canonical: seo.canonical },
    robots: indexable
      ? { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } }
      : { index: false, follow: seo.robots.includes("follow") },
    openGraph: {
      title,
      ...(description ? { description } : {}),
      url: og.url,
      siteName: og.siteName,
      locale: og.locale,
      type: og.type === "product" ? "website" : og.type,
      ...(imageUrl ? { images: [imageMeta] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      ...(description ? { description } : {}),
      ...(imageUrl ? { images: [imageUrl] } : {}),
    },
  };
}

/** Metadata for private surfaces: never indexed. */
export const noindexMetadata: Metadata = {
  title: { absolute: "Admin | Baraton Group Co." },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};
