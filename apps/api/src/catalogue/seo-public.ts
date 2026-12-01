import { PrismaService } from '../prisma/prisma.service';
import { MediaDto } from '../media/media.dto';
import { MediaService } from '../media/media.service';
import { mediaOf } from './shared';

export interface SeoDtoPublic {
  title: string;
  description: string | null;
  canonical: string;
  robots: string;
  openGraph: { title: string; description: string | null; type: 'website' | 'article' | 'product'; url: string; image: MediaDto | null; siteName: string; locale: string };
  twitter: { card: 'summary' | 'summary_large_image'; title: string; description: string | null; image: string | null; site: string | null };
  jsonLd: object[];
}

interface SeoRow {
  metaTitle: string | null;
  metaDescription: string | null;
  ogTitle: string | null;
  ogDescription: string | null;
  twitterCard: string;
  canonicalUrl: string | null;
  noindex: boolean;
  nofollow: boolean;
  jsonLd: unknown;
}

type JsonLdObject = Record<string, unknown>;

/** Longest meta description the public SEO object returns. */
export const META_DESCRIPTION_MAX = 155;

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&nbsp;': ' ' };

/** Plain text of an HTML or plain string: tags removed, entities decoded, whitespace collapsed. */
export function plainTextOf(input: string | null | undefined): string {
  return (input ?? '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (m) => ENTITIES[m] ?? m)
    .replace(/\s+/g, ' ')
    .trim();
}

/** Trims text to `max` characters at a word boundary. The result, ellipsis included, never exceeds `max`. */
export function fitDescription(text: string, max = META_DESCRIPTION_MAX): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const at = cut.lastIndexOf(' ');
  const kept = at > (max - 1) * 0.6 ? cut.slice(0, at) : cut;
  return `${kept.replace(/[\s,;:-]+$/, '')}…`;
}

/**
 * Meta description from the first sentence of a text, trimmed to 155 characters. A first sentence shorter
 * than 50 characters takes the next sentences too. Null when the text has no words.
 */
export function metaDescriptionFrom(input: string | null | undefined): string | null {
  const text = plainTextOf(input);
  if (!text) return null;
  const sentences = text.match(/[^.!?]*[.!?]+(?=\s|$)/g) ?? [text];
  let picked = '';
  for (const sentence of sentences) {
    picked = `${picked} ${sentence.trim()}`.trim();
    if (picked.length >= 50) break;
  }
  return fitDescription(picked.length >= 50 || picked === text ? picked : text);
}

/** First non-empty meta description among the candidates, each reduced to a page-specific summary. */
export function descriptionFromCandidates(...candidates: Array<string | null | undefined>): string | null {
  for (const candidate of candidates) {
    const described = metaDescriptionFrom(candidate);
    if (described) return described;
  }
  return null;
}

/** Keeps the first BreadcrumbList only. Entities supply theirs; a missing one is generated from the path. */
function singleBreadcrumb(jsonLd: object[], base: string, path: string, title: string): object[] {
  const kept: object[] = [];
  let hasCrumbs = false;
  for (const item of jsonLd) {
    if ((item as JsonLdObject)['@type'] === 'BreadcrumbList') {
      if (hasCrumbs) continue;
      hasCrumbs = true;
    }
    kept.push(item);
  }
  if (hasCrumbs) return kept;
  const segments = path.split('/').filter(Boolean);
  const crumbs: Array<{ '@type': 'ListItem'; position: number; name: string; item: string }> = [{ '@type': 'ListItem', position: 1, name: 'Home', item: `${base}/` }];
  segments.forEach((seg, i) => {
    const last = i === segments.length - 1;
    const href = `/${segments.slice(0, i + 1).join('/')}`;
    const name = last ? title : seg.replace(/-/g, ' ').replace(/^\w/, (c) => c.toUpperCase());
    crumbs.push({ '@type': 'ListItem', position: i + 2, name, item: `${base}${href}` });
  });
  return [...kept, { '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: crumbs }];
}

/** Builds the public SEO object with site defaults applied (backend-plan 6.2.0). */
export async function buildSeo(
  prisma: PrismaService,
  media: MediaService,
  input: {
    seo: SeoRow | null;
    fallbackTitle: string;
    fallbackDescription: string | null;
    path: string;
    type: 'website' | 'article' | 'product';
    image: MediaDto | null;
    jsonLd: object[];
    /** The home page is titled with the site name alone, without the title template. */
    siteTitle?: boolean;
  },
): Promise<SeoDtoPublic> {
  const settings = await prisma.client.siteSettings.findUnique({ where: { id: 'singleton' } });
  const defaults = (settings?.seoDefaults ?? {}) as { titleTemplate?: string; defaultDescription?: string | null; twitterHandle?: string; siteNoindex?: boolean };
  const siteName = settings?.siteName ?? 'Baraton Group Co.';
  const template = defaults.titleTemplate ?? '%s | Baraton Group Co.';
  const explicitTitle = input.seo?.metaTitle;
  const title = (explicitTitle ?? (input.siteTitle ? siteName : input.fallbackTitle)).slice(0, 200);
  const finalTitle = explicitTitle || input.siteTitle ? title : template.replace('%s', title);
  // Description chain: explicit meta, entity summary, site default, site tagline, site name. Never empty.
  const description = input.seo?.metaDescription || input.fallbackDescription || defaults.defaultDescription || settings?.tagline || siteName;
  // Image chain: entity image, then the site default Open Graph image.
  const defaultOg = settings?.defaultOgImageMediaId ? mediaOf(await media.resolveMany([settings.defaultOgImageMediaId]), settings.defaultOgImageMediaId) : null;
  const image = input.image ?? defaultOg;
  const base = (process.env.PUBLIC_SITE_URL ?? 'http://localhost:3000').replace(/\/$/, '');
  const canonical = input.seo?.canonicalUrl
    ? input.seo.canonicalUrl.startsWith('/')
      ? `${base}${input.seo.canonicalUrl}`
      : input.seo.canonicalUrl
    : `${base}${input.path}`;
  const noindex = !!input.seo?.noindex || !!defaults.siteNoindex;
  const nofollow = !!input.seo?.nofollow;
  const overrideLd = Array.isArray(input.seo?.jsonLd) ? (input.seo?.jsonLd as object[]) : input.seo?.jsonLd ? [input.seo.jsonLd as object] : null;
  const twitterCard = input.seo?.twitterCard === 'SUMMARY' ? 'summary' : 'summary_large_image';
  return {
    title: finalTitle,
    description,
    canonical,
    robots: `${noindex ? 'noindex' : 'index'},${nofollow ? 'nofollow' : 'follow'}`,
    openGraph: {
      title: input.seo?.ogTitle ?? title,
      description: input.seo?.ogDescription ?? description,
      type: input.type,
      url: canonical,
      image,
      siteName,
      locale: 'en_US',
    },
    twitter: {
      card: twitterCard,
      title: input.seo?.ogTitle ?? title,
      description: input.seo?.ogDescription ?? description,
      image: image?.url ?? null,
      site: defaults.twitterHandle ?? null,
    },
    jsonLd: singleBreadcrumb(overrideLd ?? input.jsonLd, base, input.path, input.fallbackTitle),
  };
}
