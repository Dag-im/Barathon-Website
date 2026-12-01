import request from 'supertest';
import { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import sharp from 'sharp';
import { createTestApp, resetDatabase, ADMIN_EMAIL, ADMIN_PASSWORD, ORIGIN, cookieValue } from './helpers';
import { PasswordService } from '../src/auth/password.service';

const API = '/api/v1';

/**
 * Walks every admin resource through create, read, update, publish or unpublish, reorder,
 * soft delete, trash listing, restore and purge. Each step asserts the expected status, so any
 * 5xx (or an unexpected 4xx) fails the suite with the endpoint named in the message.
 */
describe('Admin resources: full CRUD lifecycle (e2e)', () => {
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

  const send = (method: 'get' | 'post' | 'patch' | 'put' | 'delete', path: string, body?: unknown) => {
    const r = request(app.getHttpServer())[method](`${API}${path}`);
    if (method === 'get') return r.set('Cookie', jar);
    r.set('Origin', ORIGIN).set('X-CSRF-Token', csrf).set('Cookie', jar);
    return body === undefined ? r : r.send(body as object);
  };

  /** Expects a status and fails with the request that did not match, including 5xx bodies. */
  async function expectStatus(label: string, promise: Promise<request.Response>, status: number) {
    const res = await promise;
    if (res.status !== status) {
      throw new Error(`${label}: expected ${status}, got ${res.status} ${JSON.stringify(res.body)}`);
    }
    return res;
  }

  const idsOf = (list: { body: { data: Array<{ id: string }> } }) => list.body.data.map((r) => r.id);

  /** Lifecycle for hard-delete resources (no trash, restore or GET by id). */
  async function hardDeleteLifecycle(path: string, create: unknown, patch: unknown, reorder?: { method: 'put' | 'patch'; path: string }) {
    const created = await expectStatus(`POST ${path}`, send('post', `/admin/${path}`, create), 201);
    const id = created.body.id as string;
    const list = await expectStatus(`GET ${path}`, send('get', `/admin/${path}`), 200);
    expect(idsOf(list)).toContain(id);
    await expectStatus(`PATCH ${path}/:id`, send('patch', `/admin/${path}/${id}`, patch), 200);
    if (reorder) {
      const all = idsOf(await expectStatus(`GET ${path} for reorder`, send('get', `/admin/${path}`), 200)) as string[];
      await expectStatus(`${reorder.method.toUpperCase()} ${reorder.path}`, send(reorder.method, `/admin/${reorder.path}`, { ids: [...all].reverse() }), 200);
    }
    await expectStatus(`DELETE ${path}/:id`, send('delete', `/admin/${path}/${id}`), 204);
    const after = await expectStatus(`GET ${path} after delete`, send('get', `/admin/${path}`), 200);
    expect(idsOf(after)).not.toContain(id);
    return id;
  }

  /** Generic lifecycle for a resource mounted at /admin/<path>. */
  async function lifecycle(path: string, create: unknown, patch: unknown, opts: { publish?: boolean; reorder?: boolean } = {}) {
    const created = await expectStatus(`POST ${path}`, send('post', `/admin/${path}`, create), 201);
    const id = created.body.id as string;
    expect(id).toBeTruthy();
    await expectStatus(`GET ${path}/:id`, send('get', `/admin/${path}/${id}`), 200);
    const list = await expectStatus(`GET ${path}`, send('get', `/admin/${path}?pageSize=100`), 200);
    expect(idsOf(list)).toContain(id);
    await expectStatus(`PATCH ${path}/:id`, send('patch', `/admin/${path}/${id}`, patch), 200);
    if (opts.publish) {
      await expectStatus(`POST ${path}/:id/publish`, send('post', `/admin/${path}/${id}/publish`), 200);
      await expectStatus(`POST ${path}/:id/unpublish`, send('post', `/admin/${path}/${id}/unpublish`), 200);
    }
    if (opts.reorder) {
      const all = idsOf(await expectStatus(`GET ${path} for reorder`, send('get', `/admin/${path}?pageSize=100`), 200)) as string[];
      await expectStatus(`PATCH ${path}/reorder`, send('patch', `/admin/${path}/reorder`, { ids: [...all].reverse() }), 200);
    }
    await expectStatus(`DELETE ${path}/:id`, send('delete', `/admin/${path}/${id}`), 204);
    const trash = await expectStatus(`GET ${path}?deleted=true`, send('get', `/admin/${path}?deleted=true`), 200);
    expect(idsOf(trash)).toContain(id);
    await expectStatus(`POST ${path}/:id/restore`, send('post', `/admin/${path}/${id}/restore`), 201);
    await expectStatus(`DELETE ${path}/:id (again)`, send('delete', `/admin/${path}/${id}`), 204);
    await expectStatus(`DELETE ${path}/:id/purge`, send('delete', `/admin/${path}/${id}/purge`), 204);
    await expectStatus(`GET ${path}/:id after purge`, send('get', `/admin/${path}/${id}`), 404);
    return id;
  }

  async function uploadPng(): Promise<string> {
    const png = await sharp({ create: { width: 640, height: 480, channels: 3, background: '#2F3E7E' } }).png().toBuffer();
    const res = await expectStatus('POST /admin/media', send('post', '/admin/media').attach('file', png, { filename: 'sample.png', contentType: 'image/png' }), 201);
    return res.body.data[0].media.id as string;
  }

  it('product, brand, category, service, subsidiary lifecycles', async () => {
    const brand = await expectStatus('POST brands', send('post', '/admin/brands', { name: 'Acme Brand', kind: 'PARTNER', shortDescription: 'Partner brand for the lifecycle test.', countryCode: 'DE', countryName: 'Germany' }), 201);
    const brandId = brand.body.id as string;
    await expectStatus('PATCH brands/:id', send('patch', `/admin/brands/${brandId}`, { shortDescription: 'Updated partner brand description.' }), 200);
    await expectStatus('POST brands/:id/publish', send('post', `/admin/brands/${brandId}/publish`), 200);
    await lifecycle('brands', { name: 'Temporary Brand', kind: 'PARTNER', shortDescription: 'Removed again.' }, { shortDescription: 'Still temporary.' }, { publish: true, reorder: true });
    const categoryId = (await expectStatus('POST product-categories', send('post', '/admin/product-categories', { name: 'Pumps' }), 201)).body.id as string;
    await lifecycle('product-categories', { name: 'Temporary category' }, { description: 'Pumping equipment.' }, { reorder: true });
    await lifecycle('products', { title: 'Temporary pump', shortDescription: 'Removed again.', brandId, categoryId }, { shortDescription: 'Still temporary.' }, { publish: true, reorder: true });
    const productId = (await expectStatus('POST products', send('post', '/admin/products', { title: 'Pump Alpha', shortDescription: 'A compact pump.', brandId, categoryId, specs: [{ label: 'Power', value: '5', unit: 'kW' }] }), 201)).body.id as string;
    await expectStatus('PATCH products/:id', send('patch', `/admin/products/${productId}`, { shortDescription: 'A compact high pressure pump.', isFeatured: true }), 200);
    await expectStatus('POST products/:id/publish', send('post', `/admin/products/${productId}/publish`), 200);
    await expectStatus('POST /admin/products/:id/duplicate', send('post', `/admin/products/${productId}/duplicate`), 201);
    await expectStatus('PUT /admin/products/:id/specs', send('put', `/admin/products/${productId}/specs`, { specs: [{ label: 'Flow', value: '12', unit: 'L/min' }] }), 200);
    await expectStatus('PATCH /admin/products/:id/feature', send('patch', `/admin/products/${productId}/feature`, { isFeatured: false }), 200);
    await lifecycle('services', { title: 'Temporary service', shortDescription: 'Removed again.' }, { shortDescription: 'Still temporary.' }, { publish: true, reorder: true });
    const serviceId = (await expectStatus('POST services', send('post', '/admin/services', { title: 'Installation', shortDescription: 'Installation service.', features: [{ title: 'On site', description: 'Crew visits the site.' }] }), 201)).body.id as string;
    await expectStatus('POST services/:id/publish', send('post', `/admin/services/${serviceId}/publish`), 200);
    const edited = await expectStatus('GET service for round trip', send('get', `/admin/services/${serviceId}`), 200);
    await expectStatus('PATCH service with its own admin DTO', send('patch', `/admin/services/${serviceId}`, { process: edited.body.process, faqs: edited.body.faqs, relatedBrandIds: edited.body.relatedBrandIds, relatedProductIds: edited.body.relatedProductIds }), 200);
    await expectStatus('PUT /admin/services/:id/features', send('put', `/admin/services/${serviceId}/features`, { features: [{ title: 'Training', description: 'Operator training.' }] }), 200);
    await lifecycle(
      'subsidiaries',
      { name: 'Baraton Logistics', countryCode: 'ET', introHtml: '<p>Logistics subsidiary.</p>', brandLinks: [{ brandId, relation: 'OFFICIAL_AGENT' }] },
      { introHtml: '<p>Updated subsidiary.</p>' },
      { publish: true, reorder: true },
    );
  });

  it('video (YouTube) and testimonial lifecycles', async () => {
    await lifecycle(
      'videos',
      { title: 'Plant tour', url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', startSeconds: 5 },
      { title: 'Plant tour (updated)' },
      { publish: true, reorder: true },
    );
    await lifecycle(
      'testimonials',
      { quote: 'Excellent service.', personName: 'Abebe K.', personRole: 'Engineer', companyName: 'Client Ltd', rating: 5 },
      { quote: 'Excellent service and support.' },
      { reorder: true },
    );
  });

  it('faq group and item lifecycles', async () => {
    await lifecycle('faq-groups', { title: 'Temporary group' }, { title: 'Temporary group renamed' }, { reorder: true });
    const groupId = (await expectStatus('POST /admin/faq-groups', send('post', '/admin/faq-groups', { title: 'Ordering' }), 201)).body.id as string;
    await expectStatus('PATCH /admin/faq-groups/:id', send('patch', `/admin/faq-groups/${groupId}`, { title: 'Ordering and delivery' }), 200);
    await expectStatus('POST /admin/faq-groups (second)', send('post', '/admin/faq-groups', { title: 'Shipping' }), 201);
    const item = await expectStatus('POST faq item', send('post', `/admin/faq-groups/${groupId}/faqs`, { question: 'How long is delivery?', answerHtml: '<p>Two weeks.</p>' }), 201);
    const item2 = await expectStatus('POST faq item 2', send('post', `/admin/faq-groups/${groupId}/faqs`, { question: 'Is training included?', answerHtml: '<p>Yes.</p>' }), 201);
    await expectStatus('PATCH faq item', send('patch', `/admin/faq-groups/${groupId}/faqs/${item.body.id}`, { answerHtml: '<p>Two to three weeks.</p>' }), 200);
    await expectStatus('PATCH faq reorder', send('patch', `/admin/faq-groups/${groupId}/faqs/reorder`, { ids: [item2.body.id, item.body.id] }), 204);
    await expectStatus('DELETE faq item', send('delete', `/admin/faq-groups/${groupId}/faqs/${item.body.id}`), 204);
    const detail = await expectStatus('GET faq group', send('get', `/admin/faq-groups/${groupId}`), 200);
    expect(detail.body.faqs).toHaveLength(1);
    await expectStatus('DELETE faq group', send('delete', `/admin/faq-groups/${groupId}`), 204);
  });

  it('post and post-category lifecycles, including revisions and restore', async () => {
    const category = await expectStatus('POST /admin/post-categories', send('post', '/admin/post-categories', { name: 'Company news' }), 201);
    await expectStatus('PATCH /admin/post-categories/:id', send('patch', `/admin/post-categories/${category.body.id}`, { description: 'News about us.' }), 200);
    const postId = await lifecycle(
      'posts',
      { title: 'Opening day', excerpt: 'We opened the new depot.', bodyHtml: '<p>The depot opened on Monday.</p>', categoryId: category.body.id, tags: ['depot'] },
      { excerpt: 'We opened the new depot in Addis.' },
      { publish: true },
    );
    expect(postId).toBeTruthy();
    const post = await expectStatus('POST post (revision source)', send('post', '/admin/posts', { title: 'Restore me', excerpt: 'Original excerpt.', bodyHtml: '<p>Original body.</p>', tags: ['alpha'] }), 201);
    await expectStatus('PATCH post v2', send('patch', `/admin/posts/${post.body.id}`, { excerpt: 'Changed excerpt.', tags: ['beta'] }), 200);
    const revs = await expectStatus('GET post revisions', send('get', `/admin/posts/${post.body.id}/revisions`), 200);
    expect(revs.body.data.length).toBeGreaterThanOrEqual(2);
    const original = revs.body.data[revs.body.data.length - 1];
    const restored = await expectStatus('POST post restore', send('post', `/admin/posts/${post.body.id}/revisions/${original.id}/restore`), 201);
    expect(restored.body.excerpt).toBe('Original excerpt.');
    expect(restored.body.tags.map((t: { name: string }) => t.name)).toEqual(['alpha']);
    await expectStatus('DELETE /admin/post-categories/:id', send('delete', `/admin/post-categories/${category.body.id}`), 204);
    await expectStatus('GET /admin/faq-groups/not-a-uuid', send('get', '/admin/faq-groups/not-a-uuid'), 404);
  });

  it('page lifecycle with blocks, reorder-free ordering, revisions and restore', async () => {
    const page = await expectStatus('POST /admin/pages', send('post', '/admin/pages', { title: 'Sustainability', blocks: [{ type: 'RICH_TEXT', data: { html: '<p>Our commitment.</p>' } }] }), 201);
    const pageId = page.body.id as string;
    expect(pageId).toBeTruthy();
    await expectStatus('PATCH /admin/pages/:id', send('patch', `/admin/pages/${pageId}`, { heroTitle: 'Sustainability at Baraton' }), 200);
    await expectStatus('PATCH /admin/pages/:id (blocks reorder not applicable)', send('patch', `/admin/pages/${pageId}`, { title: 'Sustainability and ESG' }), 200);
    const blocks = await expectStatus('GET page blocks', send('get', `/admin/pages/${pageId}/blocks`), 200);
    expect(blocks.body.data.length).toBeGreaterThan(0);
    const block = await expectStatus('POST page block', send('post', `/admin/pages/${pageId}/blocks`, { type: 'CTA_BANNER', data: { heading: 'Talk to us', text: 'We reply within a day.', buttons: [] } }), 201);
    await expectStatus('PATCH page block', send('patch', `/admin/pages/${pageId}/blocks/${block.body.id}`, { navLabel: 'Action' }), 200);
    await expectStatus('POST page block duplicate', send('post', `/admin/pages/${pageId}/blocks/${block.body.id}/duplicate`), 201);
    const all = await expectStatus('GET page blocks (2)', send('get', `/admin/pages/${pageId}/blocks`), 200);
    await expectStatus('PATCH page blocks reorder', send('patch', `/admin/pages/${pageId}/blocks/reorder`, { ids: all.body.data.map((b: { id: string }) => b.id).reverse() }), 204);
    await expectStatus('DELETE page block', send('delete', `/admin/pages/${pageId}/blocks/${block.body.id}`), 204);
    await expectStatus('POST /admin/pages/:id/publish', send('post', `/admin/pages/${pageId}/publish`), 200);
    const revs = await expectStatus('GET page revisions', send('get', `/admin/pages/${pageId}/revisions`), 200);
    expect(revs.body.data.length).toBeGreaterThanOrEqual(2);
    const restore = await expectStatus('POST page restore', send('post', `/admin/pages/${pageId}/revisions/${revs.body.data[revs.body.data.length - 1].id}/restore`), 201);
    expect(restore.body.title).toBe('Sustainability');
    await expectStatus('DELETE page', send('delete', `/admin/pages/${pageId}`), 204);
    await expectStatus('DELETE page purge', send('delete', `/admin/pages/${pageId}/purge`), 204);
  });

  it('menus, redirects, contact channels, offices and social links', async () => {
    const menu = await expectStatus('GET /admin/menus', send('get', '/admin/menus'), 200);
    expect(menu.body).toBeTruthy();
    await expectStatus('GET /admin/menus/HEADER', send('get', '/admin/menus/HEADER'), 200);
    await expectStatus('PUT /admin/menus/HEADER/items', send('put', '/admin/menus/HEADER/items', { items: [{ label: 'Products', type: 'CUSTOM', href: '/products', target: 'SELF' }] }), 200);

    await hardDeleteLifecycle('redirects', { sourcePath: '/old-page', targetPath: '/new-page', type: 'MOVED_301', matchType: 'EXACT' }, { targetPath: '/newer-page' });
    await hardDeleteLifecycle('contact-channels', { type: 'PHONE', value: '+251 11 000 0000', label: 'Head office' }, { label: 'Main line' }, { method: 'put', path: 'contact-channels/reorder' });
    await hardDeleteLifecycle('offices', { name: 'Addis HQ', addressLine1: 'Bole Road 1', city: 'Addis Ababa', countryCode: 'ET', countryName: 'Ethiopia' }, { name: 'Addis head office' });
    await hardDeleteLifecycle('social-links', { platform: 'LINKEDIN', url: 'https://www.linkedin.com/company/example' }, { label: 'LinkedIn' });
  });

  it('ui strings, settings and tags', async () => {
    await expectStatus('PUT /admin/ui-strings', send('put', '/admin/ui-strings', { items: [{ key: 'nav.home', value: 'Start' }] }), 200);
    const strings = await expectStatus('GET /admin/ui-strings', send('get', '/admin/ui-strings'), 200);
    const overridden = strings.body.data.find((s: { key: string; overridden: boolean }) => s.key === 'nav.home' && s.overridden);
    expect(overridden).toBeTruthy();
    await expectStatus('DELETE /admin/ui-strings/:id (revert)', send('delete', `/admin/ui-strings/${overridden.id}`), 204);

    await expectStatus('PATCH /admin/settings/branding', send('patch', '/admin/settings/branding', { siteName: 'Baraton Group Co.' }), 200);
    await expectStatus('PATCH /admin/settings/footer', send('patch', '/admin/settings/footer', { copyrightText: '© Baraton Group Co.' }), 200);
    await expectStatus('PUT /admin/settings', send('put', '/admin/settings', { branding: { siteName: 'Baraton Group Co.' } }), 200);
    await expectStatus('GET /admin/settings/revisions', send('get', '/admin/settings/revisions'), 200);
    const tagPost = await expectStatus('POST post with tag', send('post', '/admin/posts', { title: 'Tagged', excerpt: 'Tagged post.', bodyHtml: '<p>Tagged.</p>', tags: ['field-notes'] }), 201);
    const tags = await expectStatus('GET /admin/tags', send('get', '/admin/tags'), 200);
    const tag = tags.body.data.find((t: { slug: string }) => t.slug === 'field-notes');
    expect(tag).toBeTruthy();
    await expectStatus('DELETE /admin/tags/:id', send('delete', `/admin/tags/${tag.id}`), 204);
    await expectStatus('GET post after tag delete', send('get', `/admin/posts/${tagPost.body.id}`), 200);
  });

  it('media folders, media metadata, download and delete', async () => {
    const folder = await expectStatus('POST /admin/media-folders', send('post', '/admin/media-folders', { name: 'Hero images' }), 201);
    await expectStatus('PATCH /admin/media-folders/:id', send('patch', `/admin/media-folders/${folder.body.id}`, { name: 'Hero shots' }), 200);
    const mediaId = await uploadPng();
    await expectStatus('GET /admin/media/:id', send('get', `/admin/media/${mediaId}`), 200);
    await expectStatus('PATCH /admin/media/:id', send('patch', `/admin/media/${mediaId}`, { alt: 'Blue hero' }), 200);
    await expectStatus('GET /admin/media/:id/download', send('get', `/admin/media/${mediaId}/download`), 200);
    const second = await uploadPng();
    await expectStatus('POST /admin/media/bulk (move)', send('post', '/admin/media/bulk', { ids: [mediaId, second], action: 'move', folderId: folder.body.id }), 200);
    await expectStatus('DELETE /admin/media/:id', send('delete', `/admin/media/${second}`), 204);
    await expectStatus('POST /admin/media/bulk (delete)', send('post', '/admin/media/bulk', { ids: [mediaId], action: 'delete' }), 200);
    await expectStatus('DELETE /admin/media-folders/:id', send('delete', `/admin/media-folders/${folder.body.id}`), 204);
  });

  it('messages inbox: status, notes, bulk and delete', async () => {
    const inbound = await request(app.getHttpServer()).post(`${API}/public/contact`).send({ name: 'Abebe Kebede', email: 'abebe@example.com', message: 'Please send a quote for two pumps.', formStartedAt: Date.now() - 10_000 });
    expect(inbound.status).toBe(201);
    const id = inbound.body.id as string;
    await expectStatus('GET /admin/messages/unread-count', send('get', '/admin/messages/unread-count'), 200);
    await expectStatus('PATCH /admin/messages/:id', send('patch', `/admin/messages/${id}`, { status: 'READ' }), 200);
    await expectStatus('POST /admin/messages/:id/notes', send('post', `/admin/messages/${id}/notes`, { body: 'Called back on Monday.' }), 201);
    await expectStatus('POST /admin/messages/bulk', send('post', '/admin/messages/bulk', { ids: [id], action: 'archive' }), 200);
    await expectStatus('DELETE /admin/messages/:id', send('delete', `/admin/messages/${id}`), 204);
  });
});
