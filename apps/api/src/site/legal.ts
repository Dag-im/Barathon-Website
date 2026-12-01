/** Legal pages linked from the consent text and the footer legal row, in display order (F5). */
export const LEGAL_SLUGS = ['privacy-policy', 'terms-of-service'] as const;

export function isLegalSlug(slug: string | null | undefined): boolean {
  return !!slug && (LEGAL_SLUGS as readonly string[]).includes(slug);
}
