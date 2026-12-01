import type { SiteDto } from "@/lib/api/types";

/** Published legal pages from `/public/site` legalLinks. Missing or malformed input yields an empty list. */
export function legalLinksOf(site: Pick<SiteDto, "legalLinks"> | null | undefined): { label: string; href: string }[] {
  const list: unknown = site?.legalLinks;
  if (!Array.isArray(list)) return [];
  return list.filter((l): l is { label: string; href: string } => {
    const item = l as { label?: unknown; href?: unknown } | null;
    return Boolean(item && typeof item.label === "string" && item.label.trim() && typeof item.href === "string" && item.href.trim());
  });
}

/** The privacy page link, only when the API lists that page as a published legal link (defect F5). */
export function privacyHrefOf(site: Pick<SiteDto, "legalLinks"> | null | undefined): string | null {
  const hit = legalLinksOf(site).find((l) => /privacy/i.test(l.href) || /privacy/i.test(l.label));
  return hit ? hit.href : null;
}
