import request from 'supertest';
import { createServer, IncomingMessage, Server, ServerResponse } from 'http';
import { AddressInfo } from 'net';
import { INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { createTestApp, resetDatabase, ADMIN_EMAIL, ADMIN_PASSWORD, ORIGIN, cookieValue } from './helpers';
import { PasswordService } from '../src/auth/password.service';

const API = '/api/v1';
const REVALIDATE_SECRET = 'legal-revalidate-secret-0123456789-abcdefgh';

/**
 * Legal pages and the footer legal menu feed `/public/site` (legalLinks), which the web caches under the `site` tag.
 * Every change must queue `site` (and the page path), and the public site must show the new state at once.
 */
describe('Legal page revalidation (e2e)', () => {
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

  const admin = (method: 'get' | 'post' | 'patch' | 'put', path: string, body?: unknown) => {
    const r = request(app.getHttpServer())[method](`${API}${path}`);
    if (method === 'get') return r.set('Cookie', jar);
    r.set('Origin', ORIGIN).set('X-CSRF-Token', csrf).set('Cookie', jar);
    return body === undefined ? r : r.send(body as object);
  };
  const pub = (path: string) => request(app.getHttpServer()).get(`${API}${path}`);

  async function createPage(title: string, slug: string): Promise<any> {
    const res = await admin('post', '/admin/pages', { title, slug, blocks: [{ type: 'RICH_TEXT', data: { html: `<p>${title} text.</p>` } }] });
    if (res.status !== 201) throw new Error(`POST pages: ${res.status} ${JSON.stringify(res.body)}`);
    return res.body;
  }

  /** Clears the log, runs one write, and returns the revalidation_logs rows it produced (after the 2 s debounce). */
  async function logsFor(write: () => Promise<unknown>): Promise<Array<{ tags: string[]; paths: string[]; status: string }>> {
    await db.revalidationLog.deleteMany({});
    const before = receiverHits;
    await write();
    await waitFor(() => receiverHits > before, 8000);
    return db.revalidationLog.findMany({ select: { tags: true, paths: true, status: true } });
  }

  it('publishing privacy-policy queues site, menus and the page path, and the log row is OK', async () => {
    const page = await createPage('Privacy Policy', 'privacy-policy');
    const logs = await logsFor(async () => {
      expect((await admin('post', `/admin/pages/${page.id}/publish`, {})).status).toBe(200);
    });
    const tags = logs.flatMap((l) => l.tags);
    expect(tags).toEqual(expect.arrayContaining(['site', 'menus', 'pages', 'page:privacy-policy']));
    expect(logs.flatMap((l) => l.paths)).toContain('/privacy-policy');
    expect(logs.every((l) => l.status === 'OK')).toBe(true);
  });

  it('unpublishing terms-of-service queues site and removes the consent and footer link on the next read', async () => {
    const page = await createPage('Terms of Service', 'terms-of-service');
    await admin('post', `/admin/pages/${page.id}/publish`, {});
    expect((await pub('/public/site')).body.legalLinks).toEqual([{ label: 'Terms of Service', href: '/terms-of-service' }]);
    const logs = await logsFor(async () => {
      expect((await admin('post', `/admin/pages/${page.id}/unpublish`, {})).status).toBe(200);
    });
    expect(logs.flatMap((l) => l.tags)).toEqual(expect.arrayContaining(['site']));
    expect(logs.flatMap((l) => l.paths)).toContain('/terms-of-service');
    expect((await pub('/public/site')).body.legalLinks).toEqual([]);
  });

  it('editing the title of a published legal page queues site', async () => {
    const page = await createPage('Privacy Policy', 'privacy-policy');
    await admin('post', `/admin/pages/${page.id}/publish`, {});
    const logs = await logsFor(async () => {
      expect((await admin('patch', `/admin/pages/${page.id}`, { title: 'Privacy notice' })).status).toBe(200);
    });
    expect(logs.flatMap((l) => l.tags)).toEqual(expect.arrayContaining(['site']));
    expect((await pub('/public/site')).body.legalLinks).toEqual([{ label: 'Privacy notice', href: '/privacy-policy' }]);
  });

  it('saving the footer legal menu queues site', async () => {
    const page = await createPage('Privacy Policy', 'privacy-policy');
    await admin('post', `/admin/pages/${page.id}/publish`, {});
    const logs = await logsFor(async () => {
      const res = await admin('put', '/admin/menus/FOOTER_LEGAL/items', {
        items: [{ type: 'PAGE', label: 'Privacy', pageId: page.id, target: 'SELF', visible: true }],
      });
      expect(res.status).toBe(200);
    });
    expect(logs.flatMap((l) => l.tags)).toEqual(expect.arrayContaining(['site', 'menus']));
  });

  it('an ordinary page does not queue the site tag', async () => {
    const page = await createPage('About the team', 'about-the-team');
    const logs = await logsFor(async () => {
      expect((await admin('post', `/admin/pages/${page.id}/publish`, {})).status).toBe(200);
    });
    expect(logs.flatMap((l) => l.tags)).not.toContain('site');
    expect(logs.flatMap((l) => l.paths)).toContain('/about-the-team');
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
