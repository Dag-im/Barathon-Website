import { ContentStatus, MenuItemType, MenuLocation } from '@prisma/client';
import { LIVE } from '../common/content/refs';
import { PrismaService } from '../prisma/prisma.service';
import { NavigationService } from '../navigation/navigation.service';
import { escapeHtml } from './text';

/** Heading the seeded CEO message carries. Used to recognise it when the flag has to be restored. */
export const CEO_HEADING = "CEO's Message";

/**
 * Restores a primary leader message when no published primary exists (F1). The seeded CEO message is
 * preferred, otherwise the first published message by sort order. Only the flag moves: the text, name and
 * photo that an administrator edited are never overwritten. Returns the id that was flagged, or null when a
 * live primary already exists or nothing is published.
 */
export async function restoreLeaderPrimary(prisma: PrismaService): Promise<string | null> {
  const db = prisma.client;
  if (await db.leaderMessage.findFirst({ where: { isPrimary: true, ...LIVE() }, select: { id: true } })) return null;
  const order = [{ sortOrder: 'asc' as const }, { createdAt: 'asc' as const }];
  const candidate =
    (await db.leaderMessage.findFirst({ where: { heading: CEO_HEADING, ...LIVE() }, orderBy: order, select: { id: true } })) ??
    (await db.leaderMessage.findFirst({ where: { ...LIVE() }, orderBy: order, select: { id: true } }));
  if (!candidate) return null;
  // The partial unique index covers draft flags too, so every other primary is cleared before the flag moves.
  await db.leaderMessage.updateMany({ where: { isPrimary: true, NOT: { id: candidate.id } }, data: { isPrimary: false } });
  await db.leaderMessage.update({ where: { id: candidate.id }, data: { isPrimary: true } });
  return candidate.id;
}

export const LEGAL_TEMPLATE_NOTICE = 'Template: have this reviewed by your legal adviser before launch';
const LEGAL_PLACEHOLDER_HTML = '<p>Placeholder text. Replace with the approved wording before publishing.</p>';

export const LEGAL_PAGES = [
  {
    slug: 'privacy-policy',
    title: 'Privacy Policy',
    paragraphs: [
      'This page is a generic template. It describes, in general terms, how this website may collect and use the details that visitors send through its contact form, such as a name, an email address, a phone number and a message.',
      'Submitted details are used only to answer the enquiry. They are kept for a limited period and are removed when no longer needed. Visitors may ask the site owner to see, correct or delete the details they have sent.',
      'The site may use cookies that are needed for the administrator sign-in. Replace this text with the approved privacy statement, including the data controller, the legal basis and the retention periods, before the site goes live.',
    ],
  },
  {
    slug: 'terms-of-service',
    title: 'Terms of Service',
    paragraphs: [
      'This page is a generic template. It sets out, in general terms, the conditions for using this website, including the information it provides about products and services.',
      'Information on the site is provided for general guidance. Product details, availability and prices may change, and the site owner does not guarantee that the content is complete or current.',
      'Replace this text with the approved terms, including the governing law, the limits of liability and the contact details for disputes, before the site goes live.',
    ],
  },
] as const;

/** Body of a legal template page: a notice heading followed by the generic paragraphs. */
export function legalTemplateHtml(paragraphs: readonly string[]): string {
  return `<h2>${escapeHtml(LEGAL_TEMPLATE_NOTICE)}</h2>${paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}`;
}

/**
 * Creates the legal pages. Without `demo` they are drafts holding the placeholder text, as before. With `demo`
 * they are published with the template text and listed in the footer legal menu, so a local demo is complete.
 * A draft that still holds only the seed placeholder is upgraded in place when `demo` is set. Any other draft
 * is left alone, so an administrator's wording is never replaced.
 */
export async function ensureLegalPages(prisma: PrismaService, navigation: NavigationService, demo: boolean): Promise<{ created: number; published: string[] }> {
  const db = prisma.client;
  let created = 0;
  const published: string[] = [];
  for (const legal of LEGAL_PAGES) {
    const body = demo ? legalTemplateHtml(legal.paragraphs) : LEGAL_PLACEHOLDER_HTML;
    const page = await db.page.findFirst({ where: { slug: legal.slug }, include: { blocks: true } });
    if (!page) {
      await db.page.create({
        data: {
          slug: legal.slug,
          title: legal.title,
          status: demo ? ContentStatus.PUBLISHED : ContentStatus.DRAFT,
          publishedAt: demo ? new Date() : null,
          blocks: { create: [{ type: 'RICH_TEXT', sortOrder: 0, data: { html: body } }] },
        },
      });
      created += 1;
    } else if (demo && page.status === ContentStatus.DRAFT && page.blocks.length === 1 && (page.blocks[0].data as { html?: string }).html === LEGAL_PLACEHOLDER_HTML) {
      await db.pageBlock.update({ where: { id: page.blocks[0].id }, data: { data: { html: body } } });
      await db.page.update({ where: { id: page.id }, data: { status: ContentStatus.PUBLISHED, publishedAt: new Date() } });
    }
    if (demo) published.push(legal.slug);
  }
  if (demo) {
    const menuEmpty = (await db.menuItem.count({ where: { menu: { location: MenuLocation.FOOTER_LEGAL } } })) === 0;
    if (menuEmpty) {
      const pages = await db.page.findMany({ where: { slug: { in: [...published] }, ...LIVE() } });
      const items = LEGAL_PAGES.filter((l) => pages.some((p: { slug: string }) => p.slug === l.slug)).map((l) => ({
        type: MenuItemType.PAGE,
        label: l.title,
        pageId: pages.find((p: { slug: string; id: string }) => p.slug === l.slug)?.id ?? null,
      }));
      if (items.length) await navigation.replace(MenuLocation.FOOTER_LEGAL, items);
    }
  }
  return { created, published };
}
