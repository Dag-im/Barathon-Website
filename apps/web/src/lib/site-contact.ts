import type { SiteDto } from "@/lib/api/types";

/**
 * Contact details come from the site channels and offices managed in the admin (never hard-coded).
 * Returns null when the editor has not configured the channel, so callers can hide the element.
 */
export type ContactChannel = { value: string; displayValue: string; href: string; label: string | null };

export function primaryChannel(site: SiteDto | null | undefined, type: "PHONE" | "EMAIL" | "WHATSAPP", pref?: (c: SiteDto["channels"][number]) => boolean): ContactChannel | null {
  const list = (site?.channels ?? []).filter((c) => c.type === type);
  const hit = (pref ? list.find(pref) : undefined) ?? list[0];
  return hit ? { value: hit.value, displayValue: hit.displayValue || hit.value, href: hit.href, label: hit.label } : null;
}

export const primaryPhone = (site: SiteDto | null | undefined) => primaryChannel(site, "PHONE", (c) => c.showOnContactPage || c.showInFooter);
export const primaryEmail = (site: SiteDto | null | undefined) => primaryChannel(site, "EMAIL", (c) => c.showOnContactPage || c.showInFooter);

/** The brand name shown in titles, headings and the footer. Falls back to the agreed company name. */
export const COMPANY_FALLBACK_NAME = "Baraton Group Co.";
export const siteDisplayName = (site: SiteDto | null | undefined) => site?.legalName || site?.siteName || COMPANY_FALLBACK_NAME;
