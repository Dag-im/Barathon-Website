import type { Metadata } from "next";
import type { SeoDto } from "@/lib/api/types";
import { env } from "@/lib/env";
import { absoluteUrl } from "./urls";

/**
 * Maps the API SeoDto (already templated and absolute) onto Next.js Metadata.
 * Every page gets one og:image: its own image, or the site default image served by the dynamic /opengraph-image route.
 * When the API has no description the key is left out so the root layout's site description applies (defect D12).
 */
export function toMetadata(seo: SeoDto): Metadata {
  const indexable = !seo.robots.includes("noindex") && env.enableIndexing;
  const og = seo.openGraph;
  // With no image from the API, the image is left to Next: the nearest opengraph-image route (the per-product
  // card on product pages, the site default elsewhere) is then referenced automatically (defect N14).
  const imageUrl = og.image?.url;
  const images = imageUrl ? [{ url: imageUrl, width: og.image?.width ?? 1200, height: og.image?.height ?? 630, alt: og.image?.alt ?? og.title }] : undefined;
  return {
    title: { absolute: seo.title },
    ...(seo.description ? { description: seo.description } : {}),
    alternates: { canonical: seo.canonical },
    robots: indexable
      ? { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } }
      : { index: false, follow: seo.robots.includes("follow") },
    openGraph: {
      title: og.title,
      ...(og.description || seo.description ? { description: og.description ?? seo.description ?? undefined } : {}),
      url: og.url,
      siteName: og.siteName,
      locale: og.locale,
      type: og.type === "product" ? "website" : og.type,
      ...(images ? { images } : {}),
    },
    twitter: {
      card: seo.twitter.card,
      title: seo.twitter.title,
      ...(seo.twitter.description || seo.description ? { description: seo.twitter.description ?? seo.description ?? undefined } : {}),
      ...(imageUrl ? { images: [imageUrl] } : {}),
    },
  };
}

/** Metadata for private surfaces: never indexed. */
export const noindexMetadata: Metadata = {
  title: { absolute: "Admin | Baraton Group Co." },
  robots: { index: false, follow: false, nocache: true, googleBot: { index: false, follow: false } },
};
