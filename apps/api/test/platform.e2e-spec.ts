import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import sharp from 'sharp';
import { createTestApp, resetDatabase, ADMIN_EMAIL, ADMIN_PASSWORD, ORIGIN, cookieValue } from './helpers';
import { PasswordService } from '../src/auth/password.service';
import { SchedulerService } from '../src/jobs/scheduler.service';

const API = '/api/v1';
const DAY = 86_400_000;

describe('Platform: public DTOs, SEO, revisions, sorting, media route, retention and system (e2e)', () => {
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

  const admin = () => request(app.getHttpServer());
  const write = (r: request.Test) => r.set('Origin', ORIGIN).set('X-CSRF-Token', csrf).set('Cookie', jar);
  const publicGet = (path: string) => request(app.getHttpServer()).get(`${API}${path}`);

  async function publishedProduct(body: Record<string, unknown>) {
    const created = await write(admin().post(`${API}/admin/products`)).send(body);
    expect(created.status).toBe(201);
    const published = await write(admin().post(`${API}/admin/products/${created.body.id}/publish`)).send({});
    expect(published.status).toBe(200);
    return created.body as { id: string; slug: string };
  }

  it('returns features and every array key on the product detail, empty when unset', async () => {
    const product = await publishedProduct({ title: 'Pump Beta', shortDescription: 'A pump for tests.', features: ['Low noise', 'Corrosion-resistant casing'] });
    const detail = await publicGet(`/public/products/${product.slug}`);
    expect(detail.status).toBe(200);
    expect(detail.body.features).toEqual(['Low noise', 'Corrosion-resistant casing']);
    for (const key of ['gallery', 'specs', 'documents', 'related', 'videos']) expect(Array.isArray(detail.body[key])).toBe(true);

    const bare = await publishedProduct({ title: 'Pump Gamma', shortDescription: 'No features yet.' });
    const bareDetail = await publicGet(`/public/products/${bare.slug}`);
    expect(bareDetail.body.features).toEqual([]);
  });

  it('returns process, faqs, relatedBrands and relatedProducts on the service detail, as arrays', async () => {
    const service = await write(admin().post(`${API}/admin/services`)).send({ title: 'Plant Maintenance', shortDescription: 'Keep the fleet running.' });
    expect(service.status).toBe(201);
    await write(admin().post(`${API}/admin/services/${service.body.id}/publish`)).send({});
    const bare = await publicGet(`/public/services/plant-maintenance`);
    expect(bare.status).toBe(200);
    expect(bare.body.process).toEqual([]);
    expect(bare.body.faqs).toEqual([]);
    expect(bare.body.relatedBrands).toEqual([]);
    expect(bare.body.relatedProducts).toEqual([]);
    expect(bare.body.features).toEqual([]);

    const brand = await write(admin().post(`${API}/admin/brands`)).send({ name: 'Acme Drills', kind: 'PARTNER', shortDescription: 'Partner brand.' });
    await write(admin().post(`${API}/admin/brands/${brand.body.id}/publish`)).send({});
    const product = await publishedProduct({ title: 'Drill One', shortDescription: 'Drill for the service test.', brandId: brand.body.id });

    const updated = await write(admin().patch(`${API}/admin/services/${service.body.id}`)).send({
      process: [
        { title: 'Inspect', text: 'We inspect the fleet.' },
        { title: 'Service', text: 'We service every unit.' },
      ],
      faqs: [{ question: 'How often?', answerHtml: '<p>Every 500 hours.</p>' }],
      relatedBrandIds: [brand.body.id],
      relatedProductIds: [product.id],
    });
    expect(updated.status).toBe(200);
    expect(updated.body.relatedBrandIds).toEqual([brand.body.id]);
    expect(updated.body.process).toEqual([
      { title: 'Inspect', text: 'We inspect the fleet.' },
      { title: 'Service', text: 'We service every unit.' },
    ]);
    const roundTrip = await write(admin().patch(`${API}/admin/services/${service.body.id}`)).send({ process: updated.body.process, faqs: updated.body.faqs });
    expect(roundTrip.status).toBe(200);

    const detail = await publicGet(`/public/services/plant-maintenance`);
    expect(detail.body.process).toEqual([
      { step: 1, title: 'Inspect', text: 'We inspect the fleet.' },
      { step: 2, title: 'Service', text: 'We service every unit.' },
    ]);
    expect(detail.body.faqs).toEqual([{ question: 'How often?', answerHtml: '<p>Every 500 hours.</p>' }]);
    expect(detail.body.relatedBrands.map((b: { slug: string }) => b.slug)).toEqual(['acme-drills']);
    expect(detail.body.relatedProducts.map((p: { slug: string }) => p.slug)).toEqual(['drill-one']);
  });

  it('gives every public SEO object an image fallback, a description, one breadcrumb and robots', async () => {
    const png = await sharp({ create: { width: 800, height: 600, channels: 3, background: '#2F3E7E' } }).png().toBuffer();
    const upload = await write(admin().post(`${API}/admin/media`)).attach('file', png, { filename: 'og.png', contentType: 'image/png' });
    const ogId = upload.body.data[0].media.id as string;
    expect((await write(admin().patch(`${API}/admin/settings/branding`)).send({ defaultOgImageMediaId: ogId })).status).toBe(200);

    const product = await publishedProduct({ title: 'Seo Pump', shortDescription: 'Describes the pump for search engines.' });
    const detail = await publicGet(`/public/products/${product.slug}`);
    expect(detail.body.seo.openGraph.image.id ?? detail.body.seo.openGraph.image.url).toBeTruthy();
    expect(detail.body.seo.openGraph.image.url).toContain('/media/');
    expect(detail.body.seo.twitter.image).toBe(detail.body.seo.openGraph.image.url);
    expect(detail.body.seo.description).toBe('Describes the pump for search engines.');
    expect(detail.body.seo.robots).toBe('index,follow');
    const crumbs = detail.body.seo.jsonLd.filter((x: { '@type': string }) => x['@type'] === 'BreadcrumbList');
    expect(crumbs).toHaveLength(1);
    expect(detail.body.seo.jsonLd.some((x: { '@type': string }) => x['@type'] === 'Product')).toBe(true);

    const contact = await publicGet('/public/contact');
    expect(contact.status).toBe(200);
    expect(contact.body.seo.robots).toBe('index,follow');
    expect(contact.body.seo.description).toBeTruthy();
    expect(contact.body.seo.canonical).toMatch(/\/contact$/);
    expect(contact.body.seo.jsonLd.filter((x: { '@type': string }) => x['@type'] === 'BreadcrumbList')).toHaveLength(1);

    const category = await write(admin().post(`${API}/admin/product-categories`)).send({ name: 'Rock Drills' });
    await write(admin().post(`${API}/admin/product-categories/${category.body.id}/publish`)).send({});
    const categoryDetail = await publicGet('/public/product-categories/rock-drills');
    expect(categoryDetail.body.seo.description).toBeTruthy();
    expect(categoryDetail.body.seo.robots).toBe('index,follow');
  });

  it('keeps the last 20 revisions of a product and restores an earlier version', async () => {
    const created = await write(admin().post(`${API}/admin/products`)).send({ title: 'Revision 1', shortDescription: 'Versioned product.' });
    const id = created.body.id as string;
    for (let i = 2; i <= 25; i += 1) {
      const patched = await write(admin().patch(`${API}/admin/products/${id}`)).send({ title: `Revision ${i}` });
      expect(patched.status).toBe(200);
    }
    const revisions = await admin().get(`${API}/admin/products/${id}/revisions`).set('Cookie', jar);
    expect(revisions.body.data).toHaveLength(20);
    const target = revisions.body.data.find((r: { versionNo: number }) => r.versionNo === 10);
    const restored = await write(admin().post(`${API}/admin/products/${id}/revisions/${target.id}/restore`)).send({});
    expect(restored.status).toBe(201);
    expect(restored.body.title).toBe('Revision 10');
  });

  it('rejects unknown sort fields with 422 and accepts real ones', async () => {
    const bad = await admin().get(`${API}/admin/posts?sort=nonexistent`).set('Cookie', jar);
    expect(bad.status).toBe(422);
    expect(bad.body.details[0].field).toBe('sort');
    const ok = await admin().get(`${API}/admin/products?sort=-title`).set('Cookie', jar);
    expect(ok.status).toBe(200);
    expect(await write(admin().patch(`${API}/admin/posts/reorder`)).send({ ids: [] }).then((r) => r.status)).toBe(422);
  });

  it('answers every admin list endpoint without a server error', async () => {
    const lists = [
      'products', 'brands', 'product-categories', 'services', 'videos', 'pages', 'posts', 'post-categories', 'subsidiaries',
      'testimonials', 'faq-groups', 'media', 'media-folders', 'menus', 'redirects', 'messages', 'contact-channels',
      'offices', 'social-links', 'audit-logs', 'dashboard', 'block-types', 'settings', 'ui-strings', 'tags',
    ];
    for (const path of lists) {
      const res = await admin().get(`${API}/admin/${path}`).set('Cookie', jar);
      expect({ path, status: res.status }).toEqual({ path, status: 200 });
    }
  });

  it('scopes FAQ item reordering to its group and rejects foreign item ids', async () => {
    const a = (await write(admin().post(`${API}/admin/faq-groups`)).send({ title: 'Group A' })).body.id as string;
    const b = (await write(admin().post(`${API}/admin/faq-groups`)).send({ title: 'Group B' })).body.id as string;
    const a1 = (await write(admin().post(`${API}/admin/faq-groups/${a}/faqs`)).send({ question: 'A one?', answerHtml: '<p>1</p>' })).body.id as string;
    const a2 = (await write(admin().post(`${API}/admin/faq-groups/${a}/faqs`)).send({ question: 'A two?', answerHtml: '<p>2</p>' })).body.id as string;
    const b1 = (await write(admin().post(`${API}/admin/faq-groups/${b}/faqs`)).send({ question: 'B one?', answerHtml: '<p>3</p>' })).body.id as string;
    const foreign = await write(admin().patch(`${API}/admin/faq-groups/${a}/faqs/reorder`)).send({ ids: [a1, b1] });
    expect(foreign.status).toBe(422);
    const ok = await write(admin().patch(`${API}/admin/faq-groups/${a}/faqs/reorder`)).send({ ids: [a2, a1] });
    expect(ok.status).toBe(204);
    const missing = await write(admin().patch(`${API}/admin/faq-groups/${a}/faqs/${b1}`)).send({ question: 'Hijack?' });
    expect(missing.status).toBe(404);
  });

  it('serves public media under /media with byte ranges and immutable caching', async () => {
    const png = await sharp({ create: { width: 320, height: 200, channels: 3, background: '#8B3A47' } }).png().toBuffer();
    const upload = await write(admin().post(`${API}/admin/media`)).attach('file', png, { filename: 'range.png', contentType: 'image/png' });
    const url = new URL(upload.body.data[0].media.url as string);
    expect(url.pathname).toMatch(/^\/media\//);

    const full = await request(app.getHttpServer()).get(url.pathname);
    expect(full.status).toBe(200);
    expect(full.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(full.headers['x-content-type-options']).toBe('nosniff');
    expect(full.headers['accept-ranges']).toBe('bytes');

    const total = Number(full.headers['content-length']);
    const partial = await request(app.getHttpServer()).get(url.pathname).set('Range', 'bytes=0-9');
    expect(partial.status).toBe(206);
    expect(partial.headers['content-range']).toBe(`bytes 0-9/${total}`);
    expect(partial.headers['content-length']).toBe('10');

    const suffix = await request(app.getHttpServer()).get(url.pathname).set('Range', 'bytes=-4');
    expect(suffix.status).toBe(206);
    expect(suffix.headers['content-length']).toBe('4');

    const unsatisfiable = await request(app.getHttpServer()).get(url.pathname).set('Range', `bytes=${total + 10}-`);
    expect(unsatisfiable.status).toBe(416);

    expect((await request(app.getHttpServer()).get('/media/2026/01/none/v1/missing.png')).status).toBe(404);
    expect((await request(app.getHttpServer()).get('/media/../secrets.txt')).status).toBe(404);
  });

  it('purges contact messages older than the retention window and audits the purge', async () => {
    const inbound = await request(app.getHttpServer()).post(`${API}/public/contact`).send({ name: 'Old Message', email: 'old@example.com', message: 'Please call me back about pumps.', formStartedAt: Date.now() - 10_000 });
    expect(inbound.status).toBe(201);
    const recent = await request(app.getHttpServer()).post(`${API}/public/contact`).send({ name: 'New Message', email: 'new@example.com', message: 'Recent question about drills.', formStartedAt: Date.now() - 10_000 });
    expect(recent.status).toBe(201);
    await db.contactMessage.update({ where: { id: inbound.body.id }, data: { createdAt: new Date(Date.now() - 400 * DAY) } });

    const removed = await app.get(SchedulerService).purgeMessages();
    expect(removed).toBe(1);
    const inbox = await admin().get(`${API}/admin/messages`).set('Cookie', jar);
    const ids = inbox.body.data.map((m: { id: string }) => m.id);
    expect(ids).toContain(recent.body.id);
    expect(ids).not.toContain(inbound.body.id);
    const audit = await db.auditLog.findFirst({ where: { action: 'PURGE', entityType: 'contact-message' } });
    expect(audit?.summary).toContain('1 contact messages');
  });

  it('reports system health, storage, jobs and retention to administrators only', async () => {
    const unauthenticated = await admin().get(`${API}/admin/system`);
    expect(unauthenticated.status).toBe(401);
    const res = await admin().get(`${API}/admin/system`).set('Cookie', jar);
    expect(res.status).toBe(200);
    expect(res.body.database.ok).toBe(true);
    expect(res.body.retention.messageDays).toBe(365);
    expect(res.body.storage.driver).toBeDefined();
    expect(JSON.stringify(res.body)).not.toMatch(/postgresql:\/\//);
  });
});

describe('Rate limit responses carry Retry-After (e2e)', () => {
  it('sends Retry-After with every 429', async () => {
    const previous = process.env.RATE_LIMITS_ENABLED;
    process.env.RATE_LIMITS_ENABLED = 'true';
    const { app } = await createTestApp();
    try {
      let limited: request.Response | undefined;
      for (let i = 0; i < 8 && !limited; i += 1) {
        const res = await request(app.getHttpServer()).post(`${API}/auth/login`).set('Origin', ORIGIN).send({ email: 'nobody@example.com', password: 'wrong-password-1' });
        if (res.status === 429) limited = res;
      }
      expect(limited).toBeDefined();
      expect(limited?.body.code).toBe('RATE_LIMITED');
      expect(limited?.body.message).toBe('Too many requests. Try again later.');
      expect(Number(limited?.headers['retry-after'])).toBeGreaterThan(0);
    } finally {
      process.env.RATE_LIMITS_ENABLED = previous ?? 'false';
      await app.close();
    }
  });
});
