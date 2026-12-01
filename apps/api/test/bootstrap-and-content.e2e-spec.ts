import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { createTestApp, resetDatabase, ADMIN_EMAIL, ADMIN_PASSWORD, ORIGIN, cookieValue } from './helpers';
import { PasswordService } from '../src/auth/password.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { AuditService } from '../src/audit/audit.service';
import { SettingsService } from '../src/settings/settings.service';
import { NavigationService } from '../src/navigation/navigation.service';
import { StorageService } from '../src/storage/storage.service';
import { APP_CONFIG, AppConfig } from '../src/config/config';
import { runBootstrap, generatePassword } from '../src/bootstrap/bootstrap';
import { cleanTestData } from '../src/maintenance/clean-test-data';
import { ensureLegalPages, restoreLeaderPrimary, CEO_HEADING, LEGAL_TEMPLATE_NOTICE } from '../src/seed/leader-and-legal';

const API = '/api/v1';
const LONG_CEO = 'Since our company was founded in 2007, we have worked to build a prosperous society in Ethiopia. Our products serve the construction and mining sector.';

/**
 * Regression suite for the QA items fixed on the API side (docs/qa/final-report.md F1, F4, F5, F6, F10, F11) and the
 * start-up hooks used by the Docker local mode (bootstrap, buckets, cookie and origin settings).
 */
describe('Final QA fixes and start-up hooks (e2e)', () => {
  let app: INestApplication;
  let db: PrismaClient;
  let csrf: string;
  let jar: string[];

  beforeAll(async () => {
    ({ app } = await createTestApp());
    db = new PrismaClient();
  });

  beforeEach(async () => {
    await resetDatabase();
    await db.user.create({ data: { email: ADMIN_EMAIL, name: 'Admin', passwordHash: await app.get(PasswordService).hash(ADMIN_PASSWORD) } });
    const res = await request(app.getHttpServer()).post(`${API}/auth/login`).set('Origin', ORIGIN).send({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD });
    const cookies = res.headers['set-cookie'] as unknown as string[];
    csrf = cookieValue(cookies, 'bt_csrf') as string;
    jar = [`bt_at=${cookieValue(cookies, 'bt_at')}`, `bt_csrf=${csrf}`];
  });

  afterAll(async () => {
    await db.$disconnect();
    await app.close();
  });

  const admin = (method: 'get' | 'post' | 'patch' | 'put' | 'delete', path: string, body?: unknown) => {
    const r = request(app.getHttpServer())[method](`${API}${path}`);
    if (method === 'get') return r.set('Cookie', jar);
    r.set('Origin', ORIGIN).set('X-CSRF-Token', csrf).set('Cookie', jar);
    return body === undefined ? r : r.send(body as object);
  };
  const pub = (path: string) => request(app.getHttpServer()).get(`${API}${path}`);

  async function create(path: string, body: unknown): Promise<any> {
    const res = await admin('post', `/admin/${path}`, body);
    if (res.status !== 201) throw new Error(`POST ${path}: ${res.status} ${JSON.stringify(res.body)}`);
    return res.body;
  }

  // ------------------------------------------------------------------ F1 leader message

  it('F1: the About leader falls back to the first published message by sortOrder when no primary is live', async () => {
    const later = await create('leader-messages', { messageHtml: '<p>Later message.</p>', name: 'Later', sortOrder: 5 });
    const first = await create('leader-messages', { messageHtml: '<p>First message.</p>', name: 'First', sortOrder: 1 });
    await admin('post', `/admin/leader-messages/${later.id}/publish`, {});
    await admin('post', `/admin/leader-messages/${first.id}/publish`, {});
    const leadership = await pub('/public/leadership');
    expect(leadership.body.leader.name).toBe('First');
    expect(leadership.body.leader.messageHtml).toContain('First message.');
  });

  it('F1: a page with a LEADER_MESSAGE block uses the same fallback as /public/leadership', async () => {
    const ceo = await create('leader-messages', { messageHtml: `<p>${LONG_CEO}</p>`, name: 'Chief', sortOrder: 0 });
    await admin('post', `/admin/leader-messages/${ceo.id}/publish`, {});
    const page = await create('pages', { title: 'Leadership', blocks: [{ type: 'LEADER_MESSAGE', data: { leaderMessageId: null } }] });
    await admin('post', `/admin/pages/${page.id}/publish`, {});
    const live = await pub('/public/pages/leadership');
    expect(live.status).toBe(200);
    expect(live.body.blocks[0].leader.name).toBe('Chief');
  });

  it('F1: restoring the primary flag moves only the flag and keeps the administrator edits', async () => {
    const prisma = app.get(PrismaService);
    const edited = await db.leaderMessage.create({ data: { heading: CEO_HEADING, name: 'Edited by admin', messageHtml: '<p>Admin text.</p>', isPrimary: false, status: 'PUBLISHED', publishedAt: new Date() } });
    const restored = await restoreLeaderPrimary(prisma);
    expect(restored).toBe(edited.id);
    const after = await db.leaderMessage.findUniqueOrThrow({ where: { id: edited.id } });
    expect(after.isPrimary).toBe(true);
    expect(after.name).toBe('Edited by admin');
    expect(after.messageHtml).toBe('<p>Admin text.</p>');
    expect(await restoreLeaderPrimary(prisma)).toBeNull();
  });

  // ------------------------------------------------------------------ F4 SEO descriptions and home title

  it('F4: the home page title is the site name alone, and og:title matches it', async () => {
    const home = await db.page.create({
      data: {
        key: 'home', slug: 'home', title: 'Home', isSystem: true, status: 'PUBLISHED', publishedAt: new Date(),
        blocks: { create: [{ type: 'RICH_TEXT', sortOrder: 0, data: { html: '<p>Welcome to the group.</p>' } }] },
      },
    });
    expect(home.id).toBeTruthy();
    const res = await pub('/public/pages/home');
    expect(res.status).toBe(200);
    expect(res.body.seo.title).toBe('Baraton Group Co.');
    expect(res.body.seo.openGraph.title).toBe('Baraton Group Co.');
    expect(res.body.seo.twitter.title).toBe('Baraton Group Co.');
  });

  it('F4: an inner page keeps the title template', async () => {
    const page = await create('pages', { title: 'Sustainability', blocks: [{ type: 'RICH_TEXT', data: { html: '<p>Our commitment.</p>' } }] });
    await admin('post', `/admin/pages/${page.id}/publish`, {});
    const res = await pub('/public/pages/sustainability');
    expect(res.body.seo.title).toBe('Sustainability | Baraton Group Co.');
  });

  it('F4: the About page gets a description from its leader message, never the generic tagline', async () => {
    const ceo = await create('leader-messages', { messageHtml: `<p>${LONG_CEO}</p>`, name: 'Chief', sortOrder: 0 });
    await admin('post', `/admin/leader-messages/${ceo.id}/publish`, {});
    await db.page.create({
      data: {
        key: 'about', slug: 'about', title: 'About Us', isSystem: true, status: 'PUBLISHED', publishedAt: new Date(),
        blocks: { create: [{ type: 'LEADER_MESSAGE', sortOrder: 0, anchorId: 'ceo-message', navLabel: 'CEO', showInTabNav: true, data: { leaderMessageId: null } }] },
      },
    });
    const res = await pub('/public/pages/about');
    expect(res.body.seo.description).not.toBe('Baraton Group Co.');
    expect(res.body.seo.description.length).toBeLessThanOrEqual(155);
    expect(res.body.seo.description.startsWith('Since our company was founded in 2007')).toBe(true);
  });

  it('F4: a category without a description gets a page-specific description', async () => {
    const category = await create('product-categories', { name: 'Rock Drills', slug: 'rock-drills' });
    await admin('post', `/admin/product-categories/${category.id}/publish`, {});
    const res = await pub('/public/product-categories/rock-drills');
    expect(res.status).toBe(200);
    expect(res.body.seo.description).toBe('Browse our Rock Drills range from Baraton Group Co.');
  });

  it('F4: a news post uses the first sentence of its excerpt, trimmed to 155 characters', async () => {
    const post = await create('posts', {
      title: 'New rig launch',
      slug: 'new-rig-launch',
      excerpt: 'Our new drilling range reached the Ethiopian market this spring. It includes three new rigs for quarry work.',
      bodyHtml: '<p>Body text.</p>',
    });
    await admin('post', `/admin/posts/${post.id}/publish`, {});
    const res = await pub('/public/posts/new-rig-launch');
    expect(res.status).toBe(200);
    expect(res.body.seo.description).toBe('Our new drilling range reached the Ethiopian market this spring.');
  });

  // ------------------------------------------------------------------ F5 legal pages

  it('F5: /public/site lists only published legal pages in legalLinks', async () => {
    await create('pages', { title: 'Privacy Policy', slug: 'privacy-policy', blocks: [{ type: 'RICH_TEXT', data: { html: '<p>Draft.</p>' } }] });
    expect((await pub('/public/site')).body.legalLinks).toEqual([]);

    const privacy = (await db.page.findFirstOrThrow({ where: { slug: 'privacy-policy' } })).id;
    await admin('post', `/admin/pages/${privacy}/publish`, {});
    const terms = await create('pages', { title: 'Terms of Service', slug: 'terms-of-service', blocks: [{ type: 'RICH_TEXT', data: { html: '<p>Draft.</p>' } }] });
    expect((await pub('/public/site')).body.legalLinks).toEqual([{ label: 'Privacy Policy', href: '/privacy-policy' }]);

    await admin('post', `/admin/pages/${terms.id}/publish`, {});
    expect((await pub('/public/site')).body.legalLinks).toEqual([
      { label: 'Privacy Policy', href: '/privacy-policy' },
      { label: 'Terms of Service', href: '/terms-of-service' },
    ]);
  });

  it('F5: with the demo flag the legal templates are published and listed in the footer legal menu', async () => {
    const prisma = app.get(PrismaService);
    const nav = app.get(NavigationService);
    await ensureLegalPages(prisma, nav, false);
    expect((await db.page.findFirstOrThrow({ where: { slug: 'privacy-policy' } })).status).toBe('DRAFT');
    expect((await db.menuItem.count({ where: { menu: { location: 'FOOTER_LEGAL' } } }))).toBe(0);

    await ensureLegalPages(prisma, nav, true);
    const privacy = await db.page.findFirstOrThrow({ where: { slug: 'privacy-policy' }, include: { blocks: true } });
    expect(privacy.status).toBe('PUBLISHED');
    expect(JSON.stringify(privacy.blocks)).toContain(LEGAL_TEMPLATE_NOTICE);
    const site = await pub('/public/site');
    expect(site.body.legalLinks.map((l: { href: string }) => l.href)).toEqual(['/privacy-policy', '/terms-of-service']);
    expect(site.body.menus.FOOTER_LEGAL.map((i: { label: string }) => i.label)).toEqual(['Privacy Policy', 'Terms of Service']);
  });

  // ------------------------------------------------------------------ F10 empty page publish

  it('F10: publishing a page with no visible section is a 422 PAGE_EMPTY with a field-level detail', async () => {
    const page = await create('pages', { title: 'Empty page' });
    const res = await admin('post', `/admin/pages/${page.id}/publish`, {});
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('PAGE_EMPTY');
    expect(res.body.message).toBe('Add at least one visible section before publishing');
    expect(res.body.details[0]).toMatchObject({ field: 'blocks', code: 'PAGE_EMPTY' });
  });

  // ------------------------------------------------------------------ F6 slug conflicts

  it('F6: a slug held by a live item is 409 SLUG_TAKEN', async () => {
    await create('product-categories', { name: 'Pumps', slug: 'pumps' });
    const res = await admin('post', '/admin/product-categories', { name: 'Pumps again', slug: 'pumps' });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('SLUG_TAKEN');
    expect(res.body.message).toBe('The slug "pumps" is already in use');
  });

  it('F6: a slug held by a trashed item is 409 SLUG_TAKEN and says it may be in the trash', async () => {
    const trashed = await create('product-categories', { name: 'Filters', slug: 'filters' });
    expect((await admin('delete', `/admin/product-categories/${trashed.id}`)).status).toBeLessThan(300);
    const res = await admin('post', '/admin/product-categories', { name: 'Filters again', slug: 'filters' });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('SLUG_TAKEN');
    expect(res.body.message).toBe('This slug is already used by another item (possibly in the trash)');
  });

  // ------------------------------------------------------------------ F11 test data cleanup

  it('F11: the cleanup removes only E2E, QA, e2e- and qa- rows and never the last administrator', async () => {
    const prisma = app.get(PrismaService);
    await admin('post', '/admin/brands', { name: 'E2E Brand', slug: 'e2e-brand', shortDescription: 'Test row.' });
    await admin('post', '/admin/brands', { name: 'Qatar Logistics', slug: 'qatar-logistics', shortDescription: 'Real partner.' });
    await db.user.create({ data: { email: 'qa-lock@example.com', name: 'QA Lock', passwordHash: await app.get(PasswordService).hash('Qa-Lock-Password-1') } });

    const dry = await cleanTestData(prisma, { dryRun: true, nodeEnv: 'test' });
    expect(dry.dryRun).toBe(true);
    expect(dry.deleted.brand).toBe(1);
    expect(dry.deleted.user).toBe(1);
    expect(await db.brand.count({ where: { slug: 'e2e-brand' } })).toBe(1);

    const real = await cleanTestData(prisma, { dryRun: false, nodeEnv: 'test' });
    expect(real.deleted.brand).toBe(1);
    expect(await db.brand.count({ where: { slug: 'e2e-brand' } })).toBe(0);
    expect(await db.brand.count({ where: { slug: 'qatar-logistics' } })).toBe(1);
    expect(await db.user.findFirst({ where: { email: ADMIN_EMAIL } })).not.toBeNull();
    expect(await db.user.findFirst({ where: { email: 'qa-lock@example.com' } })).toBeNull();
  });

  it('F11: the cleanup refuses NODE_ENV=production', async () => {
    await expect(cleanTestData(app.get(PrismaService), { dryRun: true, nodeEnv: 'production' })).rejects.toThrow(/production/);
  });

  // ------------------------------------------------------------------ Docker hooks: bootstrap

  it('bootstrap creates the first administrator once, prints a generated password, and never overwrites an existing one', async () => {
    await db.user.deleteMany({});
    const config = app.get<AppConfig>(APP_CONFIG);
    const cfg: AppConfig = { ...config, env: { ...config.env, STORAGE_DRIVER: 'memory', ADMIN_EMAIL: 'owner@barathon.test', ADMIN_PASSWORD: '' } };
    const lines: string[] = [];
    const deps = {
      prisma: app.get(PrismaService),
      passwords: app.get(PasswordService),
      audit: app.get(AuditService),
      settings: app.get(SettingsService),
      nav: app.get(NavigationService),
      storage: app.get(StorageService),
      config: cfg,
      log: (line: string) => lines.push(line),
    };

    const first = await runBootstrap(deps, { migrate: false });
    expect(first.admin).toBe('created');
    expect(first.seeded).toBe(true);
    const created = await db.user.findFirstOrThrow({ where: { email: 'owner@barathon.test' } });
    expect(created.mustChangePassword).toBe(true);
    const printed = lines.join('\n').match(/Generated password \(shown ONCE[^:]*: (\S+)/);
    expect(printed).not.toBeNull();
    const password = printed?.[1] as string;
    expect(password.length).toBe(24);
    expect(await app.get(PasswordService).verify(created.passwordHash, password)).toBe(true);

    const second = await runBootstrap(deps, { migrate: false });
    expect(second.admin).toBe('exists');
    expect(second.seeded).toBe(false);
    expect(await db.user.count()).toBe(1);
    expect((await db.user.findFirstOrThrow({ where: { email: 'owner@barathon.test' } })).passwordHash).toBe(created.passwordHash);
  });

  it('bootstrap skips the first administrator when ADMIN_EMAIL is unset and an administrator exists', async () => {
    const config = app.get<AppConfig>(APP_CONFIG);
    const cfg: AppConfig = { ...config, env: { ...config.env, STORAGE_DRIVER: 'memory', ADMIN_EMAIL: '' } };
    const summary = await runBootstrap({ prisma: app.get(PrismaService), passwords: app.get(PasswordService), audit: app.get(AuditService), settings: app.get(SettingsService), nav: app.get(NavigationService), storage: app.get(StorageService), config: cfg, log: () => undefined }, { migrate: false });
    expect(summary.admin).toBe('exists');
    expect(summary.seeded).toBe(true);
  });

  it('generated passwords are long, mixed and differ on every call', () => {
    const a = generatePassword();
    const b = generatePassword();
    expect(a).not.toBe(b);
    expect(a).toMatch(/[a-z]/);
    expect(a).toMatch(/[A-Z]/);
    expect(a).toMatch(/[0-9]/);
    expect(a).toMatch(/[!@#$%^&*\-_=+?]/);
    expect(a.length).toBe(24);
  });
});
