import type { Metadata } from "next";
import { absoluteUrl } from "./urls";
import { COMPANY_FALLBACK_NAME } from "@/lib/site-contact";

/**
 * Metadata for list and filtered pages (plan 5.8). Filtered URLs are noindex,follow
 * with the canonical pointing at the unfiltered base; page N>1 is self-canonical.
 */
export function listMetadata({
  title, description, path, page = 1, filtered = false, siteName = COMPANY_FALLBACK_NAME,
}: { title: string; description?: string | null; path: string; page?: number; filtered?: boolean; siteName?: string }): Metadata {
  // The title is relative: the root layout's title template (site settings) adds the company name.
  const fullTitle = page > 1 ? `${title} - Page ${page}` : title;
  const canonical = filtered ? absoluteUrl(path) : page > 1 ? absoluteUrl(`${path}?page=${page}`) : absoluteUrl(path);
  return {
    title: fullTitle,
    description: description ?? undefined,
    alternates: { canonical },
    robots: filtered ? { index: false, follow: true } : { index: true, follow: true },
    openGraph: { title: fullTitle, description: description ?? undefined, url: canonical, siteName, type: "website" },
  };
}
