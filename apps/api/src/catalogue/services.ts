import { slugInput } from '../common/utils/slug';
import { Body, Controller, Get, Injectable, Param, Put, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { EntityType } from '@prisma/client';
import type { Request } from 'express';
import { Public } from '../common/decorators/access.decorators';
import { CrudAdminController, parse, crudContext } from '../common/content/crud.controller';
import { PublishableCrud } from '../common/content/content-crud';
import { assertMedia, LIVE } from '../common/content/refs';
import { plainText, sanitizeRichText } from '../common/utils/sanitize';
import { ApiError } from '../common/utils/errors';
import { TagSet } from '../common/constants/revalidation-map';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { RevalidationService } from '../revalidation/revalidation.service';
import { SeoService } from '../seo/seo.service';
import { MediaRefService } from '../media/media.refs';
import { RedirectsService } from '../redirects/redirects.service';
import { MediaService } from '../media/media.service';
import { mediaOf, trimText } from './shared';
import { buildSeo } from './seo-public';
import { BrandsService } from './brands';
import { ProductsReadService } from './products.read';
import { assertLive } from '../common/content/refs';

const feature = z.object({ title: z.string().min(1).max(200), description: z.string().max(500).nullable().optional() }).strict();
const processStep = z.object({ title: z.string().trim().min(1).max(120), text: z.string().trim().min(1).max(500) }).strict();
const serviceFaq = z.object({ question: z.string().trim().min(1).max(300), answerHtml: z.string().min(1).max(20_000) }).strict();
export const serviceInput = z
  .object({
    title: z.string().trim().min(1).max(160),
    slug: slugInput,
    shortDescription: z.string().trim().min(1).max(600),
    bodyHtml: z.string().max(100_000).nullable().optional(),
    imageMediaId: z.string().uuid().nullable().optional(),
    iconName: z.string().max(40).nullable().optional(),
    ctaLabel: z.string().max(60).nullable().optional(),
    ctaHref: z.string().max(300).nullable().optional(),
    sortOrder: z.number().int().optional(),
    features: z.array(feature).max(50).optional(),
    process: z.array(processStep).max(12).optional(),
    faqs: z.array(serviceFaq).max(30).optional(),
    relatedBrandIds: z.array(z.string().uuid()).max(12).optional(),
    relatedProductIds: z.array(z.string().uuid()).max(12).optional(),
    seo: z.any().optional(),
  })
  .strict();
export const serviceUpdate = serviceInput.partial().extend({ expectedVersion: z.number().int().optional() }).strict();

@Injectable()
export class ServicesService extends PublishableCrud<any> {
  protected readonly delegate = 'service';
  protected readonly entityName = 'service';
  protected readonly seoType: EntityType = EntityType.SERVICE;
  protected readonly searchFields = ['title', 'shortDescription'];

  constructor(
    prisma: PrismaService,
    audit: AuditService,
    revalidation: RevalidationService,
    seo: SeoService,
    refs: MediaRefService,
    redirects: RedirectsService,
    private readonly media: MediaService,
    private readonly brands: BrandsService,
    private readonly productsRead: ProductsReadService,
  ) {
    super(prisma, audit, revalidation, seo, refs, redirects);
  }

  protected publicPath(slug: string): string {
    return `/services/${slug}`;
  }

  protected tags(row: any): TagSet {
    return { tags: ['services', 'sitemap', 'page:home', ...(row.slug ? [`service:${row.slug}`] : [])], paths: ['/services', ...(row.slug ? [`/services/${row.slug}`] : [])] };
  }

  protected async mediaIndex(row: any) {
    return { refs: [{ field: 'imageMediaId', mediaId: row.imageMediaId }], html: [{ field: 'bodyHtml', html: row.bodyHtml }] };
  }

  protected async prepare(input: Record<string, unknown>) {
    const i = input as any;
    await assertMedia(this.prisma, [i.imageMediaId], ['IMAGE', 'SVG', 'ICON'], 'imageMediaId');
    const data: Record<string, unknown> = {};
    for (const k of ['slug', 'imageMediaId', 'iconName', 'ctaHref', 'sortOrder']) if (i[k] !== undefined) data[k] = i[k];
    if (i.title !== undefined) data.title = plainText(i.title);
    if (i.shortDescription !== undefined) data.shortDescription = plainText(i.shortDescription);
    if (i.ctaLabel !== undefined) data.ctaLabel = i.ctaLabel ? plainText(i.ctaLabel) : null;
    if (i.bodyHtml !== undefined) data.bodyHtml = i.bodyHtml ? sanitizeRichText(i.bodyHtml) : null;
    if (i.process !== undefined) data.process = (i.process as Array<{ title: string; text: string }>).map((s) => ({ title: plainText(s.title), text: plainText(s.text) }));
    if (i.faqs !== undefined) data.faqs = (i.faqs as Array<{ question: string; answerHtml: string }>).map((f) => ({ question: plainText(f.question), answerHtml: sanitizeRichText(f.answerHtml) }));
    for (const id of (i.relatedBrandIds ?? []) as string[]) await assertLive(this.prisma, 'brand', id, 'relatedBrandIds');
    for (const id of (i.relatedProductIds ?? []) as string[]) await assertLive(this.prisma, 'product', id, 'relatedProductIds');
    return data;
  }

  protected async afterWrite(row: any, input: Record<string, unknown> | null): Promise<void> {
    const i = (input ?? {}) as any;
    const db = this.prisma.client;
    if (i.features !== undefined) {
      const features: any[] = i.features;
      await db.$transaction([
        db.serviceFeature.deleteMany({ where: { serviceId: row.id } }),
        db.serviceFeature.createMany({ data: features.map((f: any, n: number) => ({ serviceId: row.id, title: plainText(f.title), description: f.description ? plainText(f.description) : null, sortOrder: n })) }),
      ]);
    }
    if (i.relatedBrandIds !== undefined) {
      const ids: string[] = [...new Set<string>(i.relatedBrandIds)];
      await db.$transaction([
        db.serviceBrand.deleteMany({ where: { serviceId: row.id } }),
        db.serviceBrand.createMany({ data: ids.map((brandId, n) => ({ serviceId: row.id, brandId, sortOrder: n })) }),
      ]);
    }
    if (i.relatedProductIds !== undefined) {
      const ids: string[] = [...new Set<string>(i.relatedProductIds)];
      await db.$transaction([
        db.serviceProduct.deleteMany({ where: { serviceId: row.id } }),
        db.serviceProduct.createMany({ data: ids.map((productId, n) => ({ serviceId: row.id, productId, sortOrder: n })) }),
      ]);
    }
  }

  protected async validatePublish(row: any): Promise<void> {
    if (!row.title || !row.shortDescription) throw ApiError.validation([{ field: 'title', message: 'Title and short description are required' }]);
  }

  protected async dto(row: any) {
    const [features, seo, brandLinks, productLinks] = await Promise.all([
      this.prisma.client.serviceFeature.findMany({ where: { serviceId: row.id }, orderBy: { sortOrder: 'asc' } }),
      this.seo.forEntity(EntityType.SERVICE, row.id),
      this.prisma.client.serviceBrand.findMany({ where: { serviceId: row.id }, orderBy: { sortOrder: 'asc' } }),
      this.prisma.client.serviceProduct.findMany({ where: { serviceId: row.id }, orderBy: { sortOrder: 'asc' } }),
    ]);
    const media = await this.media.resolveMany([row.imageMediaId]);
    return {
      id: row.id,
      title: row.title,
      slug: row.slug,
      shortDescription: row.shortDescription,
      bodyHtml: row.bodyHtml,
      imageMediaId: row.imageMediaId,
      image: mediaOf(media, row.imageMediaId),
      iconName: row.iconName,
      ctaLabel: row.ctaLabel,
      ctaHref: row.ctaHref,
      sortOrder: row.sortOrder,
      status: row.status,
      publishedAt: row.publishedAt?.toISOString() ?? null,
      scheduledAt: row.scheduledAt?.toISOString() ?? null,
      version: row.version,
      features: features.map((f) => ({ title: f.title, description: f.description })),
      process: Array.isArray(row.process) ? (row.process as Array<{ title: string; text: string }>).map((s) => ({ title: s.title, text: s.text })) : [],
      faqs: serviceFaqs(row.faqs),
      relatedBrandIds: brandLinks.map((l) => l.brandId),
      relatedProductIds: productLinks.map((l) => l.productId),
      seo: seo ?? null,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      deletedAt: row.deletedAt?.toISOString() ?? null,
      warnings: row.status === 'PUBLISHED' && !row.imageMediaId ? [{ code: 'MISSING_IMAGE', message: 'Service has no image' }] : [],
    };
  }

  private card(row: any, features: any[], media: Map<string, any>) {
    return {
      id: row.id,
      slug: row.slug,
      title: row.title,
      shortDescription: row.shortDescription,
      image: mediaOf(media, row.imageMediaId),
      iconName: row.iconName,
      features: features.map((f) => ({ title: f.title, description: f.description })),
      href: `/services/${row.slug}`,
    };
  }

  async listPublic() {
    const rows = await this.prisma.client.service.findMany({ where: LIVE(), orderBy: [{ sortOrder: 'asc' }, { title: 'asc' }] });
    return this.cardsFor(rows);
  }

  private async cardsFor(rows: any[]) {
    const ids = rows.map((r) => r.id);
    const features = ids.length ? await this.prisma.client.serviceFeature.findMany({ where: { serviceId: { in: ids } }, orderBy: { sortOrder: 'asc' } }) : [];
    const media = await this.media.resolveMany(rows.map((r) => r.imageMediaId));
    return { data: rows.map((r) => this.card(r, features.filter((f) => f.serviceId === r.id), media)) };
  }

  async servicesByIds(ids: string[]) {
    const rows = await this.prisma.client.service.findMany({ where: { ...LIVE(), id: { in: ids } } });
    const { data } = await this.cardsFor(rows);
    return ids.map((id) => data.find((d) => d.id === id)).filter(Boolean) as typeof data;
  }

  async detailPublic(slug: string) {
    const row = await this.prisma.client.service.findFirst({ where: { slug: slug.toLowerCase(), ...LIVE() } });
    if (!row) throw ApiError.notFound('Service');
    const features = await this.prisma.client.serviceFeature.findMany({ where: { serviceId: row.id }, orderBy: { sortOrder: 'asc' } });
    const [brandLinks, productLinks] = await Promise.all([
      this.prisma.client.serviceBrand.findMany({ where: { serviceId: row.id, brand: LIVE() }, orderBy: { sortOrder: 'asc' }, include: { brand: true } }),
      this.prisma.client.serviceProduct.findMany({
        where: { serviceId: row.id, product: LIVE() },
        orderBy: { sortOrder: 'asc' },
        include: { product: { include: { brand: { select: { id: true, name: true, slug: true, logoMediaId: true } }, category: { select: { id: true, name: true, slug: true } } } } },
      }),
    ]);
    const brandRows = brandLinks.map((l) => l.brand);
    const productRows = productLinks.map((l) => l.product);
    const media = await this.media.resolveMany([row.imageMediaId, ...brandRows.flatMap((b) => [b.logoMediaId, b.logoDarkMediaId]), ...productRows.map((p) => p.heroImageMediaId), ...productRows.map((p) => p.brand?.logoMediaId)]);
    const relatedBrands = brandRows.map((b) => this.brands.card(b, media));
    const relatedProducts = await this.productsRead.cards(productRows);
    const seoRow = await this.seo.forEntity(EntityType.SERVICE, row.id);
    const seo = await buildSeo(this.prisma, this.media, {
      seo: seoRow as any,
      fallbackTitle: row.title,
      fallbackDescription: trimText(row.shortDescription, 160),
      path: `/services/${row.slug}`,
      type: 'article',
      image: mediaOf(media, row.imageMediaId),
      jsonLd: [{ '@context': 'https://schema.org', '@type': 'Service', name: row.title, description: row.shortDescription }],
    });
    return {
      ...this.card(row, features, media),
      bodyHtml: row.bodyHtml,
      ctaLabel: row.ctaLabel,
      ctaHref: row.ctaHref,
      process: processSteps(row.process),
      faqs: serviceFaqs(row.faqs),
      relatedBrands,
      relatedProducts,
      seo,
    };
  }

}

/** Process steps are stored as { title, text }; the public shape adds a 1-based step number. */
export function processSteps(raw: unknown): Array<{ step: number; title: string; text: string }> {
  const list = Array.isArray(raw) ? (raw as Array<{ title: string; text: string }>) : [];
  return list.map((s, n) => ({ step: n + 1, title: s.title, text: s.text }));
}

export function serviceFaqs(raw: unknown): Array<{ question: string; answerHtml: string }> {
  const list = Array.isArray(raw) ? (raw as Array<{ question: string; answerHtml: string }>) : [];
  return list.map((f) => ({ question: f.question, answerHtml: f.answerHtml }));
}

@ApiTags('admin-services')
@Controller('admin/services')
export class ServicesAdminController extends CrudAdminController {
  protected readonly createSchema = serviceInput;
  protected readonly updateSchema = serviceUpdate;
  constructor(readonly crud: ServicesService) {
    super();
  }

  @Put(':id/features')
  features(@Param('id') id: string, @Body() body: unknown, @CurrentUser() user: AuthUser, @Req() req: Request) {
    const { features } = parse(z.object({ features: z.array(feature).max(50) }).strict(), body);
    return this.crud.update(id, { features }, crudContext(req, user));
  }
}

@ApiTags('public-services')
@Controller('public/services')
export class ServicesPublicController {
  constructor(private readonly services: ServicesService) {}

  @Public()
  @Get()
  list() {
    return this.services.listPublic();
  }

  @Public()
  @Get(':slug')
  detail(@Param('slug') slug: string) {
    return this.services.detailPublic(slug);
  }
}

