import { Controller, Get, HttpCode, HttpStatus, Injectable, Param, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { CoreValueGroup, EntityType } from '@prisma/client';
import { Public } from '../common/decorators/access.decorators';
import { AuthUser, CurrentUser } from '../common/decorators/current-user.decorator';
import { CrudAdminController, crudContext } from '../common/content/crud.controller';
import { PublishableCrud, CrudContext } from '../common/content/content-crud';
import { assertMedia, LIVE } from '../common/content/refs';
import { plainText, sanitizeRichText } from '../common/utils/sanitize';
import { ApiError } from '../common/utils/errors';
import { TagSet } from '../common/constants/revalidation-map';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { RevalidationService } from '../revalidation/revalidation.service';
import { SeoService } from '../seo/seo.service';
import { MediaRefService } from '../media/media.refs';
import { RedirectsService } from '../redirects/redirects.service';
import { MediaService } from '../media/media.service';
import { mediaOf } from '../catalogue/shared';

/** Tags and paths that show the About page. Every About write revalidates them. */
const ABOUT_TAGS: TagSet = { tags: ['pages', 'page:about', 'leadership', 'timeline'], paths: ['/about'] };

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();
const html = (max: number) => z.string().min(1).max(max);

// ---------------------------------------------------------------- leader messages (CEO message)

export const leaderMessageInput = z
  .object({
    heading: z.string().trim().min(1).max(120).optional(),
    name: optionalText(120),
    jobTitle: optionalText(120),
    photoMediaId: z.string().uuid().nullable().optional(),
    signatureMediaId: z.string().uuid().nullable().optional(),
    messageHtml: html(50_000),
    isPrimary: z.boolean().optional(),
    sortOrder: z.number().int().optional(),
  })
  .strict();
export const leaderMessageUpdate = leaderMessageInput.partial().extend({ expectedVersion: z.number().int().optional() }).strict();

@Injectable()
export class LeaderMessagesService extends PublishableCrud<any> {
  protected readonly delegate = 'leaderMessage';
  protected readonly entityName = 'leader-message';
  protected readonly seoType: EntityType | null = null;
  protected readonly hasSlug = false;
  protected readonly searchFields = ['name', 'heading'];

  constructor(prisma: PrismaService, audit: AuditService, revalidation: RevalidationService, seo: SeoService, refs: MediaRefService, redirects: RedirectsService, private readonly media: MediaService) {
    super(prisma, audit, revalidation, seo, refs, redirects);
  }

  protected tags(): TagSet {
    return ABOUT_TAGS;
  }

  protected async mediaIndex(row: any) {
    return { refs: [{ field: 'photoMediaId', mediaId: row.photoMediaId }, { field: 'signatureMediaId', mediaId: row.signatureMediaId }], html: [] };
  }

  protected async prepare(input: Record<string, unknown>, existing: any) {
    const i = input as any;
    await assertMedia(this.prisma, [i.photoMediaId, i.signatureMediaId], ['IMAGE', 'SVG'], 'photoMediaId');
    // The database allows one primary message (partial unique index), so the others are cleared before this write.
    if (i.isPrimary === true) {
      await this.prisma.client.leaderMessage.updateMany({ where: { isPrimary: true, ...(existing ? { NOT: { id: existing.id } } : {}) }, data: { isPrimary: false } });
    }
    const data: Record<string, unknown> = {};
    for (const k of ['heading', 'name', 'jobTitle', 'photoMediaId', 'signatureMediaId', 'isPrimary', 'sortOrder']) if (i[k] !== undefined) data[k] = i[k] === '' ? null : i[k];
    if (i.messageHtml !== undefined) {
      data.messageHtml = sanitizeRichText(i.messageHtml);
      if (!String(data.messageHtml).replace(/<[^>]+>/g, '').trim()) throw new ApiError(422, 'HTML_REJECTED', 'The message is empty after cleanup');
    }
    return data;
  }

  protected async dto(row: any) {
    const media = await this.media.resolveMany([row.photoMediaId, row.signatureMediaId]);
    return {
      id: row.id,
      heading: row.heading,
      name: row.name,
      jobTitle: row.jobTitle,
      photoMediaId: row.photoMediaId,
      signatureMediaId: row.signatureMediaId,
      photo: mediaOf(media, row.photoMediaId),
      signature: mediaOf(media, row.signatureMediaId),
      messageHtml: row.messageHtml,
      isPrimary: row.isPrimary,
      status: row.status,
      publishedAt: row.publishedAt?.toISOString() ?? null,
      scheduledAt: row.scheduledAt?.toISOString() ?? null,
      sortOrder: row.sortOrder,
      version: row.version,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      deletedAt: row.deletedAt?.toISOString() ?? null,
      warnings: row.status === 'PUBLISHED' && !row.photoMediaId ? [{ code: 'MISSING_IMAGE', message: 'The leader message has no photo' }] : [],
    };
  }
}

@ApiTags('admin-leader-messages')
@Controller('admin/leader-messages')
export class LeaderMessagesAdminController extends CrudAdminController {
  protected readonly createSchema = leaderMessageInput;
  protected readonly updateSchema = leaderMessageUpdate;
  constructor(readonly crud: LeaderMessagesService) {
    super();
  }
}

// ---------------------------------------------------------------- core values (mission and value items)

export const coreValueInput = z
  .object({
    group: z.nativeEnum(CoreValueGroup),
    title: z.string().trim().min(1).max(160),
    description: optionalText(2000),
    icon: z.string().trim().max(40).nullable().optional(),
    sortOrder: z.number().int().optional(),
  })
  .strict();
export const coreValueUpdate = coreValueInput.partial().extend({ expectedVersion: z.number().int().optional() }).strict();

@Injectable()
export class CoreValuesService extends PublishableCrud<any> {
  protected readonly delegate = 'coreValue';
  protected readonly entityName = 'core-value';
  protected readonly seoType: EntityType | null = null;
  protected readonly hasSlug = false;
  protected readonly searchFields = ['title'];

  constructor(prisma: PrismaService, audit: AuditService, revalidation: RevalidationService, seo: SeoService, refs: MediaRefService, redirects: RedirectsService) {
    super(prisma, audit, revalidation, seo, refs, redirects);
  }

  protected tags(): TagSet {
    return ABOUT_TAGS;
  }

  protected async prepare(input: Record<string, unknown>) {
    const i = input as any;
    const data: Record<string, unknown> = {};
    for (const k of ['group', 'icon', 'sortOrder']) if (i[k] !== undefined) data[k] = i[k] === '' ? null : i[k];
    if (i.title !== undefined) data.title = plainText(i.title);
    if (i.description !== undefined) data.description = i.description ? plainText(i.description) : null;
    return data;
  }

  protected async dto(row: any) {
    return {
      id: row.id,
      group: row.group,
      title: row.title,
      description: row.description,
      icon: row.icon,
      status: row.status,
      publishedAt: row.publishedAt?.toISOString() ?? null,
      scheduledAt: row.scheduledAt?.toISOString() ?? null,
      sortOrder: row.sortOrder,
      version: row.version,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      deletedAt: row.deletedAt?.toISOString() ?? null,
      warnings: [],
    };
  }
}

@ApiTags('admin-core-values')
@Controller('admin/core-values')
export class CoreValuesAdminController extends CrudAdminController {
  protected readonly createSchema = coreValueInput;
  protected readonly updateSchema = coreValueUpdate;
  /** `group=MISSION` or `group=VALUE` narrows the list and the reorder; without it both groups are included. */
  protected readonly scopeShape = { group: z.nativeEnum(CoreValueGroup).optional() };
  constructor(readonly crud: CoreValuesService) {
    super();
  }

  protected scopeOf(parsed: Record<string, unknown>): Record<string, unknown> {
    return parsed.group ? { group: parsed.group } : {};
  }
}

// ---------------------------------------------------------------- timeline entries

export const timelineInput = z
  .object({
    yearLabel: z.string().trim().min(1).max(30),
    startYear: z.number().int().min(1800).max(3000).nullable().optional(),
    title: z.string().trim().min(1).max(160),
    description: optionalText(20_000),
    imageMediaId: z.string().uuid().nullable().optional(),
    icon: z.string().trim().max(40).nullable().optional(),
    visible: z.boolean().optional(),
    sortOrder: z.number().int().optional(),
  })
  .strict();
export const timelineUpdate = timelineInput.partial().extend({ expectedVersion: z.number().int().optional() }).strict();

/**
 * Timeline entries have a visibility flag instead of a publish workflow (backend-plan 6.3.0). The admin
 * publish and unpublish routes set that flag, so the web can use the same verbs as other resources.
 */
@Injectable()
export class TimelineService extends PublishableCrud<any> {
  protected readonly delegate = 'timelineEntry';
  protected readonly entityName = 'timeline-entry';
  protected readonly seoType: EntityType | null = null;
  protected readonly publishable = false;
  protected readonly hasSlug = false;
  protected readonly searchFields = ['title', 'yearLabel'];

  constructor(prisma: PrismaService, audit: AuditService, revalidation: RevalidationService, seo: SeoService, refs: MediaRefService, redirects: RedirectsService, private readonly media: MediaService) {
    super(prisma, audit, revalidation, seo, refs, redirects);
  }

  protected tags(): TagSet {
    return ABOUT_TAGS;
  }

  protected defaultOrder() {
    return [{ sortOrder: 'asc' as const }, { startYear: 'asc' as const }];
  }

  protected async mediaIndex(row: any) {
    return { refs: [{ field: 'imageMediaId', mediaId: row.imageMediaId }], html: [] };
  }

  protected async prepare(input: Record<string, unknown>) {
    const i = input as any;
    await assertMedia(this.prisma, [i.imageMediaId], ['IMAGE', 'SVG'], 'imageMediaId');
    const data: Record<string, unknown> = {};
    for (const k of ['startYear', 'imageMediaId', 'icon', 'visible', 'sortOrder']) if (i[k] !== undefined) data[k] = i[k] === '' ? null : i[k];
    if (i.yearLabel !== undefined) data.yearLabel = plainText(i.yearLabel);
    if (i.title !== undefined) data.title = plainText(i.title);
    if (i.description !== undefined) data.description = i.description ? sanitizeRichText(i.description) : null;
    return data;
  }

  /** Sets the visibility flag as a revisioned, audited update. */
  setVisible(id: string, visible: boolean, ctx: CrudContext) {
    return this.update(id, { visible }, ctx);
  }

  protected async dto(row: any) {
    const media = await this.media.resolveMany([row.imageMediaId]);
    return {
      id: row.id,
      yearLabel: row.yearLabel,
      startYear: row.startYear,
      title: row.title,
      description: row.description,
      imageMediaId: row.imageMediaId,
      image: mediaOf(media, row.imageMediaId),
      icon: row.icon,
      visible: row.visible,
      sortOrder: row.sortOrder,
      version: row.version,
      createdAt: row.createdAt.toISOString(),
      updatedAt: row.updatedAt.toISOString(),
      deletedAt: row.deletedAt?.toISOString() ?? null,
      warnings: [],
    };
  }
}

@ApiTags('admin-timeline')
@Controller('admin/timeline')
export class TimelineAdminController extends CrudAdminController {
  protected readonly createSchema = timelineInput;
  protected readonly updateSchema = timelineUpdate;
  constructor(readonly crud: TimelineService) {
    super();
  }

  @Post(':id/publish')
  @HttpCode(HttpStatus.OK)
  publish(@Param('id') id: string, @CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.crud.setVisible(id, true, crudContext(req, user));
  }

  @Post(':id/unpublish')
  @HttpCode(HttpStatus.OK)
  unpublish(@Param('id') id: string, @CurrentUser() user: AuthUser, @Req() req: Request) {
    return this.crud.setVisible(id, false, crudContext(req, user));
  }
}

// ---------------------------------------------------------------- public reads

@ApiTags('public-about')
@Controller('public')
export class AboutPublicController {
  constructor(private readonly prisma: PrismaService, private readonly media: MediaService) {}

  /** Primary leader message (published and due) and the published team (backend-plan 6.2.1). */
  @Public()
  @Get('leadership')
  async leadership() {
    const now = new Date();
    const row = await this.prisma.client.leaderMessage.findFirst({ where: { isPrimary: true, ...LIVE(now) }, orderBy: { updatedAt: 'desc' } });
    const teamRows = await this.prisma.client.teamMember.findMany({ where: { status: 'PUBLISHED' }, orderBy: { sortOrder: 'asc' } });
    const media = await this.media.resolveMany([row?.photoMediaId, row?.signatureMediaId, ...teamRows.map((t) => t.photoMediaId)]);
    return {
      leader: row
        ? { id: row.id, heading: row.heading, name: row.name, jobTitle: row.jobTitle, photo: mediaOf(media, row.photoMediaId), signature: mediaOf(media, row.signatureMediaId), messageHtml: row.messageHtml }
        : null,
      team: teamRows.map((t) => ({ id: t.id, name: t.name, jobTitle: t.jobTitle, bioHtml: t.bioHtml, photo: mediaOf(media, t.photoMediaId), linkedinUrl: t.linkedinUrl })),
    };
  }

  /** Visible timeline entries in order. */
  @Public()
  @Get('timeline')
  async timeline() {
    const rows = await this.prisma.client.timelineEntry.findMany({ where: { visible: true }, orderBy: [{ sortOrder: 'asc' }, { startYear: 'asc' }] });
    const media = await this.media.resolveMany(rows.map((r) => r.imageMediaId));
    return {
      data: rows.map((r) => ({ id: r.id, yearLabel: r.yearLabel, startYear: r.startYear, title: r.title, descriptionHtml: r.description ?? '', image: mediaOf(media, r.imageMediaId), icon: r.icon })),
    };
  }
}

export { ABOUT_TAGS };
