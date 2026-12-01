import request from 'supertest';
import { createServer, IncomingMessage, Server, ServerResponse } from 'http';
import { AddressInfo } from 'net';
import { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { createTestApp, resetDatabase, ADMIN_EMAIL, ADMIN_PASSWORD, ORIGIN, cookieValue } from './helpers';
import { PasswordService } from '../src/auth/password.service';
import { SchedulerService } from '../src/jobs/scheduler.service';

const API = '/api/v1';
const REVALIDATE_SECRET = 'defects-revalidate-secret-0123456789-abcdefgh';

/**
 * Regression suite for the retest defects that are fixed on the API side (docs/qa/retest-report.md):
 * publish workflow on every resource (N5), block revalidation (N7), sitemap noindex (N8), settings
 * validation (N2), body limit (N11), cache headers (N9), footer credit (N13), About content (N12),
 * dashboard video counts (N21), spam scoring (N22), optional slugs (D5, D7, N4) and subsidiary errors (N6).
 */
describe('Retest defects (e2e)', () => {
  let app: INestApplication;
  let db: PrismaClient;
  let csrf: string;
  let jar: string[];
  let receiver: Server;
  let receiverHits = 0;
  const savedEnv = { url: process.env.WEB_REVALIDATE_URL, secret: process.env.REVALIDATE_SECRET };

  beforeAll(async () => {
    receiver = createServer((_req: IncomingMessage, res: ServerResponse) => {
      receiverHits += 1;
      res.statusCode = 200;
      res.end('ok');
    });
    await new Promise<void>((resolve) => receiver.listen(0, '127.0.0.1', () => resolve()));
    const port = (receiver.address() as AddressInfo).port;
    process.env.WEB_REVALIDATE_URL = `http://127.0.0.1:${port}/api/revalidate`;
    process.env.REVALIDATE_SECRET = REVALIDATE_SECRET;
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
    process.env.WEB_REVALIDATE_URL = savedEnv.url;
    process.env.REVALIDATE_SECRET = savedEnv.secret;
    await db.$disconnect();
    await app.close();
    await new Promise<void>((resolve) => receiver.close(() => resolve()));
  });

  const admin = (method: 'get' | 'post' | 'patch' | 'put' | 'delete', path: string, body?: unknown) => {
    const r = request(app.getHttpServer())[method](`${API}${path}`);
    if (method === 'get') return r.set('Cookie', jar);
    r.set('Origin', ORIGIN).set('X-CSRF-Token', csrf).set('Cookie', jar);
    return body === undefined ? r : r.send(body as object);
  };
  const pub = (path: string) => request(app.getHttpServer()).get(`${API}${path}`);

  /** Creates a row and returns its id, failing with the response body when the status is not 201. */
  async function create(path: string, body: unknown): Promise<any> {
    const res = await admin('post', `/admin/${path}`, body);
    if (res.status !== 201) throw new Error(`POST ${path}: ${res.status} ${JSON.stringify(res.body)}`);
    return res.body;
  }

  // ------------------------------------------------------------------ N5 publish workflow

  const publishable: Array<{ path: string; body: unknown }> = [
    { path: 'testimonials', body: { quote: 'Reliable parts and fast delivery.', personName: 'Abebe Kebede' } },
    { path: 'faq-groups', body: { title: 'Ordering questions' } },
    { path: 'leader-messages', body: { messageHtml: '<p>A message from the CEO.</p>', name: 'Dagim Meseret', jobTitle: 'CEO' } },
    { path: 'core-values', body: { group: 'VALUE', title: 'Integrity' } },
    { path: 'pages', body: { title: 'Privacy policy', blocks: [{ type: 'RICH_TEXT', data: { html: '<p>Our privacy notice.</p>' } }] } },
    { path: 'products', body: { title: 'Rock drill RD-10', shortDescription: 'Compact rock drill.' } },
    { path: 'brands', body: { name: 'Montabert', shortDescription: 'Hydraulic breakers.' } },
    { path: 'services', body: { title: 'Maintenance', shortDescription: 'Planned maintenance.' } },
    { path: 'product-categories', body: { name: 'Rock drills' } },
    { path: 'posts', body: { title: 'New stock arrives', excerpt: 'Stock update.', bodyHtml: '<p>Stock has arrived.</p>' } },
    { path: 'subsidiaries', body: { name: 'Baraton Trade LLC', countryCode: 'ET', introHtml: '<p>Introduction.</p>' } },
  ];

  it.each(publishable.map((r) => [r.path, r.body] as const))('%s: publish, unpublish, archive and schedule answer without a server error', async (path, body) => {
    const row = await create(path, body);
    const id = row.id as string;
    const future = new Date(Date.now() + 3 * 86_400_000).toISOString();

    const published = await admin('post', `/admin/${path}/${id}/publish`, {});
    expect(published.status).toBe(200);
    expect(published.body.status).toBe('PUBLISHED');
    expect(published.body.publishedAt).toBeTruthy();

    const unpublished = await admin('post', `/admin/${path}/${id}/unpublish`, {});
    expect(unpublished.status).toBe(200);
    expect(unpublished.body.status).toBe('DRAFT');

    const archived = await admin('post', `/admin/${path}/${id}/archive`, {});
    expect(archived.status).toBe(200);
    expect(archived.body.status).toBe('ARCHIVED');

    const scheduled = await admin('post', `/admin/${path}/${id}/schedule`, { scheduledAt: future });
    expect(scheduled.status).toBe(200);
    expect(scheduled.body.status).toBe('SCHEDULED');
    expect(scheduled.body.scheduledAt).toBe(future);

    const back = await admin('post', `/admin/${path}/${id}/publish`, {});
    expect(back.status).toBe(200);
    expect(back.body.status).toBe('PUBLISHED');
  });

  it('the scheduler publishes a due testimonial and FAQ group, and they then appear publicly', async () => {
    const scheduler = app.get(SchedulerService);
    const testimonial = await create('testimonials', { quote: 'Scheduled quote text.', personName: 'Scheduled Person' });
    const group = await create('faq-groups', { title: 'Scheduled group' });
    const at = new Date(Date.now() + 120_000).toISOString();
    expect((await admin('post', `/admin/testimonials/${testimonial.id}/schedule`, { scheduledAt: at })).status).toBe(200);
    expect((await admin('post', `/admin/faq-groups/${group.id}/schedule`, { scheduledAt: at })).status).toBe(200);
    expect((await pub('/public/testimonials')).body.data).toHaveLength(0);

    await scheduler.publishDue(new Date(Date.now() + 180_000));
    const t = await admin('get', `/admin/testimonials/${testimonial.id}`);
    const g = await admin('get', `/admin/faq-groups/${group.id}`);
    expect(t.body.status).toBe('PUBLISHED');
    expect(g.body.status).toBe('PUBLISHED');
    // The scheduler sets publishedAt to the scheduled time. Public reads show a row once that time has passed,
    // so the clock is moved back here instead of waiting two minutes.
    expect(t.body.publishedAt).toBe(at);
    await db.testimonial.update({ where: { id: testimonial.id }, data: { publishedAt: new Date(Date.now() - 60_000) } });
    expect((await pub('/public/testimonials')).body.data.map((x: { personName: string }) => x.personName)).toContain('Scheduled Person');
  });

  it('a schedule in the past is a 422 with a field path, not a 500', async () => {
    const row = await create('testimonials', { quote: 'Good quality.', personName: 'Sara' });
    const res = await admin('post', `/admin/testimonials/${row.id}/schedule`, { scheduledAt: new Date(Date.now() - 60_000).toISOString() });
    expect(res.status).toBe(422);
    expect(res.body.code).toBe('VALIDATION_FAILED');
    expect(res.body.details[0].field).toBe('scheduledAt');
  });

  it('testimonials and FAQ groups are public only when published and due', async () => {
    const draft = await create('testimonials', { quote: 'Draft quote here.', personName: 'Draft' });
    const live = await create('testimonials', { quote: 'Live quote here.', personName: 'Live' });
    await admin('post', `/admin/testimonials/${live.id}/publish`, {});
    const testimonials = await pub('/public/testimonials');
    expect(testimonials.status).toBe(200);
    const names = testimonials.body.data.map((t: { personName: string }) => t.personName);
    expect(names).toContain('Live');
    expect(names).not.toContain('Draft');
    expect(draft.id).toBeTruthy();

    const group = await create('faq-groups', { title: 'Shipping' });
    await admin('post', `/admin/faq-groups/${group.id}/faqs`, { question: 'How long does shipping take?', answerHtml: '<p>Two weeks.</p>' });
    expect((await pub('/public/faqs')).body.data).toHaveLength(0);
    expect((await admin('post', `/admin/faq-groups/${group.id}/publish`, {})).status).toBe(200);
    const faqs = await pub('/public/faqs');
    expect(faqs.body.data).toHaveLength(1);
    expect(faqs.body.data[0].items[0].question).toBe('How long does shipping take?');
    expect(faqs.body.data[0].jsonLd['@type']).toBe('FAQPage');
    await admin('post', `/admin/faq-groups/${group.id}/unpublish`, {});
    expect((await pub('/public/faqs')).body.data).toHaveLength(0);
  });

  // ------------------------------------------------------------------ N7 block revalidation

  it('block writes on a page queue revalidation and write a revalidation_logs row', async () => {
    const page = await create('pages', { title: 'Home sections test', blocks: [{ type: 'RICH_TEXT', data: { html: '<p>One</p>' } }] });
    await admin('post', `/admin/pages/${page.id}/publish`, {});
    await db.revalidationLog.deleteMany({});
    const before = receiverHits;
    const blocks = await admin('get', `/admin/pages/${page.id}/blocks`);
    const block = blocks.body.data[0];
    const patched = await admin('patch', `/admin/pages/${page.id}/blocks/${block.id}`, { visible: false });
    expect(patched.status).toBe(200);

    await waitFor(() => receiverHits > before, 8000);
    const logs = await db.revalidationLog.findMany();
    expect(logs.length).toBeGreaterThan(0);
    expect(logs[0].status).toBe('OK');
    expect(logs[0].paths).toContain(`/home-sections-test`);
    expect(logs[0].tags).toEqual(expect.arrayContaining([`page:home-sections-test`]));
  });

  it('every block endpoint (create, put, reorder, duplicate, delete) revalidates the page', async () => {
    const page = await create('pages', { title: 'Block endpoints', blocks: [{ type: 'RICH_TEXT', data: { html: '<p>A</p>' } }] });
    /** Runs one block write and asserts its status and that it queued the page path. */
    const step = async (label: string, res: request.Response, status: number) => {
      if (res.status !== status) throw new Error(`${label}: expected ${status}, got ${res.status} ${JSON.stringify(res.body)}`);
      await db.revalidationLog.deleteMany({});
      await waitFor(async () => (await db.revalidationLog.count()) > 0, 8000);
      const rows = await db.revalidationLog.findMany({ select: { paths: true } });
      expect({ label, paths: rows.flatMap((r) => r.paths) }).toEqual({ label, paths: expect.arrayContaining(['/block-endpoints']) });
    };
    const added = await admin('post', `/admin/pages/${page.id}/blocks`, { type: 'RICH_TEXT', data: { html: '<p>B</p>' } });
    await step('POST block', added, 201);
    const list = (await admin('get', `/admin/pages/${page.id}/blocks`)).body.data as Array<{ id: string }>;
    await step('PATCH reorder', await admin('patch', `/admin/pages/${page.id}/blocks/reorder`, { ids: [...list].reverse().map((b) => b.id) }), 204);
    await step('POST duplicate', await admin('post', `/admin/pages/${page.id}/blocks/${list[0].id}/duplicate`), 201);
    await step('DELETE block', await admin('delete', `/admin/pages/${page.id}/blocks/${list[1].id}`), 204);
    await step('PUT blocks', await admin('put', `/admin/pages/${page.id}/blocks`, { blocks: [{ type: 'RICH_TEXT', data: { html: '<p>C</p>' } }] }), 200);
  });

  // ------------------------------------------------------------------ N8 sitemap noindex

  it('entries whose SEO panel is noindex are missing from the sitemap and the XML sitemap', async () => {
    const hidden = await create('products', { title: 'Hidden drill', shortDescription: 'Not indexed.', seo: { noindex: true } });
    const shown = await create('products', { title: 'Visible drill', shortDescription: 'Indexed.', seo: { noindex: false } });
    await admin('post', `/admin/products/${hidden.id}/publish`, {});
    await admin('post', `/admin/products/${shown.id}/publish`, {});

    const json = await pub('/public/sitemap');
    const locs = json.body.data.map((e: { loc: string }) => e.loc);
    expect(locs.some((l: string) => l.endsWith('/products/visible-drill'))).toBe(true);
    expect(locs.some((l: string) => l.endsWith('/products/hidden-drill'))).toBe(false);

    const xml = await pub('/public/sitemap.xml');
    expect(xml.text).toContain('/products/visible-drill');
    expect(xml.text).not.toContain('/products/hidden-drill');
  });

  // ------------------------------------------------------------------ N2 settings validation

  it('invalid settings group bodies are 422 VALIDATION_FAILED with field paths, never 500', async () => {
    const badHeader = await admin('patch', '/admin/settings/header', { headerCta: { enabled: 'yes', label: 'Call', hrefType: 'FAX', href: '/x', icon: 'phone' } });
    expect(badHeader.status).toBe(422);
    expect(badHeader.body.code).toBe('VALIDATION_FAILED');
    expect(badHeader.body.details.some((d: { field: string }) => d.field.startsWith('header.headerCta'))).toBe(true);

    const badColour = await admin('patch', '/admin/settings/branding', { brandColors: { primary: 'red', accent: '#000000', themeColor: '#000000' } });
    expect(badColour.status).toBe(422);
    expect(badColour.body.details[0].field).toBe('branding.brandColors.primary');
    expect(badColour.body.details[0].message).toMatch(/hex/i);

    const badPut = await admin('put', '/admin/settings', { footer: { copyrightText: '' } });
    expect(badPut.status).toBe(422);
    expect(badPut.body.code).toBe('VALIDATION_FAILED');
  });

  // ------------------------------------------------------------------ N11 body limit

  it('a body over the JSON limit is 413 PAYLOAD_TOO_LARGE with the request id', async () => {
    const big = JSON.stringify({ name: 'Abebe', email: 'a@b.et', message: 'x'.repeat(1_200_000) });
    const res = await request(app.getHttpServer())
      .post(`${API}/public/contact`)
      .set('Content-Type', 'application/json')
      .set('X-Request-Id', 'req-too-large-0001')
      .send(big);
    expect(res.status).toBe(413);
    expect(res.body.code).toBe('PAYLOAD_TOO_LARGE');
    expect(res.body.requestId).toBe('req-too-large-0001');
    expect(res.headers['x-request-id']).toBe('req-too-large-0001');
  });

  it('malformed JSON is still a 400 BAD_REQUEST with the request id', async () => {
    const res = await request(app.getHttpServer()).post(`${API}/public/contact`).set('Content-Type', 'application/json').set('X-Request-Id', 'req-bad-json-0002').send('{"name":');
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('BAD_REQUEST');
    expect(res.body.requestId).toBe('req-bad-json-0002');
  });

  // ------------------------------------------------------------------ N9 cache headers

  it('public GET responses are cacheable, admin and auth responses are not stored', async () => {
    const publicRes = await pub('/public/products');
    expect(publicRes.headers['cache-control']).toBe('public, s-maxage=60, stale-while-revalidate=300');

    const preview = await request(app.getHttpServer()).get(`${API}/public/preview/product/abc?token=x`);
    expect(preview.headers['cache-control']).not.toContain('s-maxage');

    const adminRes = await admin('get', '/admin/dashboard');
    expect(adminRes.headers['cache-control']).toBe('no-store');

    const me = await admin('get', '/auth/me');
    expect(me.headers['cache-control']).toBe('no-store');

    const notFound = await pub('/public/products/does-not-exist');
    expect(notFound.status).toBe(404);
    expect(notFound.headers['cache-control']).toBe('no-store');
  });

  // ------------------------------------------------------------------ N13 footer credit

  it('the footer credit is fixed: it cannot be edited and the public site returns the fixed text', async () => {
    const rejected = await admin('patch', '/admin/settings/footer', { copyrightText: '© {year} Baraton Group Co.', footerCredit: { enabled: true, prefix: 'Built by', name: 'Someone Else', url: null } });
    expect(rejected.status).toBe(422);
    expect(rejected.body.details[0].field).toBe('footer.footerCredit');

    const accepted = await admin('patch', '/admin/settings/footer', { copyrightText: '© {year} Baraton Group Co.' });
    expect(accepted.status).toBe(200);
    expect(accepted.body.footer.footerCredit).toBeUndefined();

    const site = await pub('/public/site');
    expect(site.body.footer.credit).toEqual({ enabled: true, prefix: 'Developed by', name: 'Dagim Meseret', url: null });
  });

  // ------------------------------------------------------------------ N12 About content

  it('About content: leader message, timeline and mission/value items are editable and reach the public page', async () => {
    const first = await create('leader-messages', { messageHtml: '<p>First message.</p>', name: 'Old CEO', isPrimary: true });
    await admin('post', `/admin/leader-messages/${first.id}/publish`, {});
    const second = await create('leader-messages', { messageHtml: '<p>Second message.</p>', name: 'Dagim Meseret', jobTitle: 'CEO', isPrimary: true });
    await admin('post', `/admin/leader-messages/${second.id}/publish`, {});
    const firstNow = await admin('get', `/admin/leader-messages/${first.id}`);
    expect(firstNow.body.isPrimary).toBe(false);
    const leadership = await pub('/public/leadership');
    expect(leadership.body.leader.name).toBe('Dagim Meseret');
    expect(leadership.body.leader.messageHtml).toContain('Second message.');

    const stale = await admin('patch', `/admin/leader-messages/${second.id}`, { jobTitle: 'Chief Executive', expectedVersion: 99 });
    expect(stale.status).toBe(409);
    expect(stale.body.code).toBe('VERSION_CONFLICT');
    const current = (await admin('get', `/admin/leader-messages/${second.id}`)).body.version as number;
    const fresh = await admin('patch', `/admin/leader-messages/${second.id}`, { jobTitle: 'Chief Executive', expectedVersion: current });
    expect(fresh.status).toBe(200);
    expect(fresh.body.version).toBe(current + 1);

    const entry = await create('timeline', { yearLabel: '2007', title: 'Company founded', description: '<p>Started trading.</p>', startYear: 2007 });
    expect((await pub('/public/timeline')).body.data.map((e: { id: string }) => e.id)).toContain(entry.id);
    const hidden = await admin('post', `/admin/timeline/${entry.id}/unpublish`, {});
    expect(hidden.status).toBe(200);
    expect(hidden.body.visible).toBe(false);
    expect((await pub('/public/timeline')).body.data).toHaveLength(0);
    expect((await admin('post', `/admin/timeline/${entry.id}/publish`, {})).body.visible).toBe(true);
    expect((await admin('post', `/admin/timeline/${entry.id}/schedule`, { scheduledAt: new Date(Date.now() + 86_400_000).toISOString() })).status).toBe(409);

    const mission = await create('core-values', { group: 'MISSION', title: 'Deliver genuine parts' });
    const value = await create('core-values', { group: 'VALUE', title: 'Integrity' });
    const missions = await admin('get', '/admin/core-values?group=MISSION');
    expect(missions.body.data.map((r: { id: string }) => r.id)).toEqual([mission.id]);
    const reorderMixed = await admin('patch', '/admin/core-values/reorder?group=MISSION', { ids: [mission.id, value.id] });
    expect(reorderMixed.status).toBe(422);
    expect((await admin('post', `/admin/core-values/${value.id}/publish`, {})).status).toBe(200);
    expect((await admin('post', `/admin/core-values/${mission.id}/publish`, {})).status).toBe(200);

    const about = await create('pages', {
      title: 'About test page',
      blocks: [
        { type: 'LEADER_MESSAGE', data: { leaderMessageId: null } },
        { type: 'TIMELINE', data: { mode: 'ALL' } },
        { type: 'MISSION_VISION', data: { visionHtml: '<p>Vision.</p>' } },
        { type: 'CORE_VALUES', data: { mode: 'ALL' } },
      ],
    });
    await admin('post', `/admin/pages/${about.id}/publish`, {});
    const page = await pub('/public/pages/about-test-page');
    expect(page.status).toBe(200);
    const byType = Object.fromEntries(page.body.blocks.map((b: { type: string }) => [b.type, b]));
    expect(byType.LEADER_MESSAGE.leader.name).toBe('Dagim Meseret');
    expect(byType.TIMELINE.entries.map((e: { title: string }) => e.title)).toEqual(['Company founded']);
    expect(byType.MISSION_VISION.missionItems.map((m: { title: string }) => m.title)).toEqual(['Deliver genuine parts']);
    expect(byType.CORE_VALUES.values.map((v: { title: string }) => v.title)).toEqual(['Integrity']);
  });

  it('About writes revalidate the about page', async () => {
    await db.revalidationLog.deleteMany({});
    const before = receiverHits;
    await create('core-values', { group: 'VALUE', title: 'Respect' });
    await waitFor(() => receiverHits > before, 8000);
    const logs = await db.revalidationLog.findMany();
    expect(logs.flatMap((l) => l.paths)).toContain('/about');
  });

  // ------------------------------------------------------------------ N21 dashboard counts

  it('dashboard video counts include published, draft and scheduled videos', async () => {
    const video = await create('videos', { title: 'Montabert demo', url: 'https://youtu.be/AJSPVh_fCoY' });
    await create('videos', { title: 'Draft demo', url: 'https://youtu.be/C8uXNLChKuo' });
    expect((await admin('post', `/admin/videos/${video.id}/publish`, {})).status).toBe(200);
    const dash = await admin('get', '/admin/dashboard');
    expect(dash.body.counts.videos).toEqual({ total: 2, published: 1, draft: 1, scheduled: 0 });
  });

  // ------------------------------------------------------------------ N22 spam scoring

  it('a message with three URLs and two spam phrases is stored as SPAM, a normal message as NEW', async () => {
    const spam = await request(app.getHttpServer())
      .post(`${API}/public/contact`)
      .send({ name: 'Spam Sender', email: 'spam@example.org', message: 'Crypto profit and casino offers at http://a.example http://b.example http://c.example', consent: true });
    expect(spam.status).toBe(201);
    const ham = await request(app.getHttpServer())
      .post(`${API}/public/contact`)
      .send({ name: 'Abebe Kebede', email: 'buyer@company.et', message: 'We would like a quote for two rock drills.', consent: true });
    expect(ham.status).toBe(201);
    const rows = await db.contactMessage.findMany({ select: { email: true, status: true, spamScore: true } });
    expect(rows.find((r) => r.email === 'spam@example.org')?.status).toBe('SPAM');
    expect(rows.find((r) => r.email === 'buyer@company.et')?.status).toBe('NEW');
  });

  // ------------------------------------------------------------------ D5 D7 N4 optional slugs

  const slugResources: Array<{ path: string; body: (extra: Record<string, unknown>) => Record<string, unknown>; expected: string }> = [
    { path: 'brands', body: (x) => ({ name: 'Furukawa', shortDescription: 'Drills.', ...x }), expected: 'furukawa' },
    { path: 'product-categories', body: (x) => ({ name: 'Air compressors', ...x }), expected: 'air-compressors' },
    { path: 'services', body: (x) => ({ title: 'Predictive maintenance', shortDescription: 'Care.', ...x }), expected: 'predictive-maintenance' },
    { path: 'faq-groups', body: (x) => ({ title: 'Payment terms', ...x }), expected: 'payment-terms' },
    { path: 'posts', body: (x) => ({ title: 'Trade fair news', excerpt: 'News.', bodyHtml: '<p>News body.</p>', ...x }), expected: 'trade-fair-news' },
    { path: 'products', body: (x) => ({ title: 'Breaker BX-5', shortDescription: 'Breaker.', ...x }), expected: 'breaker-bx-5' },
    { path: 'pages', body: (x) => ({ title: 'Terms of supply', blocks: [{ type: 'RICH_TEXT', data: { html: '<p>Terms.</p>' } }], ...x }), expected: 'terms-of-supply' },
  ];

  it.each(slugResources.map((r) => [r.path, r] as const))('%s: slug omitted, null or empty is generated from the title and suffixed on collision', async (_path, r) => {
    const omitted = await create(r.path, r.body({}));
    const nulled = await create(r.path, r.body({ slug: null }));
    const empty = await create(r.path, r.body({ slug: '' }));
    expect(omitted.slug).toBe(r.expected);
    expect(nulled.slug).toBe(`${r.expected}-2`);
    expect(empty.slug).toBe(`${r.expected}-3`);
  });

  it('post categories accept an omitted, null or empty slug', async () => {
    const omitted = await create('post-categories', { name: 'Company news' });
    const nulled = await create('post-categories', { name: 'Company news', slug: null });
    const empty = await create('post-categories', { name: 'Company news', slug: '' });
    expect([omitted.slug, nulled.slug, empty.slug]).toEqual(['company-news', 'company-news-2', 'company-news-3']);
    const patched = await admin('patch', `/admin/post-categories/${omitted.id}`, { name: 'Company updates', slug: null });
    expect(patched.status).toBe(200);
    expect(patched.body.slug).toBe('company-news');
  });

  it('a slug typed by hand that is already taken is still a 409 SLUG_TAKEN', async () => {
    await create('brands', { name: 'Walter', shortDescription: 'Drills.', slug: 'walter-brand' });
    const res = await admin('post', '/admin/brands', { name: 'Other', shortDescription: 'Drills.', slug: 'walter-brand' });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('SLUG_TAKEN');
  });

  // ------------------------------------------------------------------ N6 subsidiary field errors

  it('subsidiary errors name the field and say what is wrong', async () => {
    const missingIntro = await admin('post', '/admin/subsidiaries', { name: 'Baraton Trade PLC', countryCode: 'ET' });
    expect(missingIntro.status).toBe(422);
    expect(missingIntro.body.code).toBe('VALIDATION_FAILED');
    expect(missingIntro.body.requestId).toBeTruthy();
    expect(missingIntro.body.details).toEqual([expect.objectContaining({ field: 'introHtml', message: 'introHtml is required' })]);

    const badKind = await admin('post', '/admin/subsidiaries', { name: 'Baraton Trade PLC', countryCode: 'ET', introHtml: '<p>x</p>', kind: 'GMBH' });
    expect(badKind.status).toBe(422);
    expect(badKind.body.details[0]).toEqual(expect.objectContaining({ field: 'kind', message: 'kind must be one of LLC, PLC, OTHER' }));

    const badList = await admin('post', '/admin/subsidiaries', { name: 'Baraton Trade PLC', countryCode: 'ET', introHtml: '<p>x</p>', lists: [{ title: 'Capabilities', style: 'BULLETS', items: [''] }] });
    expect(badList.status).toBe(422);
    expect(badList.body.details[0].field).toBe('lists.0.items.0');
  });
});

async function waitFor(check: () => boolean | Promise<boolean>, timeoutMs: number): Promise<void> {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (await check()) return;
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error(`condition not met within ${timeoutMs} ms`);
}
