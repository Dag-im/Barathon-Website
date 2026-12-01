// F7: axe-core on public page types (desktop 1440 and mobile 390) plus tap-target and landmark measurements.
const fs = require('fs');
const { chromium } = require('/home/user/Barathon-Website/apps/web/node_modules/@playwright/test');
const { rec, Client, sleep, WEB, API } = require('./rc-lib');
const AXE = fs.readFileSync('/tmp/rt/axe/node_modules/axe-core/axe.min.js', 'utf8');
const J = (p) => fetch(API + '/api/v1' + p).then((r) => r.json());
(async () => {
  const c = new Client(); await c.login();
  const slug = 'qa-rc-a11y-' + Date.now();
  const post = await c.call('POST', '/api/v1/admin/posts', { title: 'QA RC a11y post', slug, excerpt: 'QA release check excerpt long enough for a card description in the list.', bodyHtml: '<h2>Heading</h2><p>Body text.</p>' });
  const pid = (post.j.data ?? post.j).id; await c.call('POST', `/api/v1/admin/posts/${pid}/publish`);
  const pp = (await c.call('GET', '/api/v1/admin/pages?pageSize=50')).j.data.find((p) => p.slug === 'privacy-policy');
  await sleep(4000);
  const arr = (x) => x.data ?? x;
  const prod = arr(await J('/public/products?pageSize=5'))[0], cat = arr(await J('/public/product-categories'))[0], brands = arr(await J('/public/brands?pageSize=5')), svcs = arr(await J('/public/services'));
  const pages = ['/', '/about', '/products', '/products/' + prod.slug, '/products/category/' + cat.slug, '/brands', '/brands/' + brands[0].slug, '/services', '/services/' + svcs[0].slug, '/news', '/news/' + slug, '/faq', '/contact', '/search?q=mont', '/thank-you', '/zz-not-found'];
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' });
  const results = []; const small = {};
  try {
    for (const vp of [{ w: 1440, h: 900, n: 'desktop' }, { w: 390, h: 844, n: 'mobile' }]) {
      const ctx = await b.newContext({ viewport: { width: vp.w, height: vp.h }, deviceScaleFactor: 1 }); const pg = await ctx.newPage();
      for (const p of pages) {
        const resp = await pg.goto(WEB + p, { waitUntil: 'networkidle' }).catch(() => null); await pg.waitForTimeout(500);
        await pg.evaluate(AXE);
        const r = await pg.evaluate(async () => { const x = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] } }); return x.violations.map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, sample: v.nodes[0].target.join(' ').slice(0, 80) })); });
        const m = await pg.evaluate(() => {
          const els = [...document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, [role=button], [role=tab]')].filter((e) => { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return s.visibility !== 'hidden' && s.display !== 'none' && r.width > 0 && r.height > 0 && !e.closest('[aria-hidden=true]'); });
          const bad = els.filter((e) => { const r = e.getBoundingClientRect(); return r.width < 24 || r.height < 24; }).map((e) => `${e.tagName.toLowerCase()} "${(e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 25)}" ${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`);
          const under44 = els.filter((e) => e.getBoundingClientRect().height < 44 && e.getBoundingClientRect().width < 44 || e.getBoundingClientRect().height < 40).length;
          return { total: els.length, under24: bad, under44, hasMain: !!document.querySelector('main, [role=main]'), h1: document.querySelectorAll('h1').length };
        });
        results.push({ vp: vp.n, p, status: resp && resp.status(), violations: r, tap: m });
      }
      await ctx.close();
    }
  } finally { await b.close(); await c.call('DELETE', `/api/v1/admin/posts/${pid}`); await c.call('DELETE', `/api/v1/admin/posts/${pid}/purge`); }
  fs.writeFileSync(__dirname + '/a11y-results.json', JSON.stringify(results, null, 1));
  const viol = results.filter((r) => r.violations.length);
  for (const r of viol) console.log('  viol', r.vp, r.p, JSON.stringify(r.violations));
  const serious = results.flatMap((r) => r.violations.filter((v) => ['serious', 'critical'].includes(v.impact)).map((v) => `${r.vp}${r.p}:${v.id}`));
  const moderate = results.flatMap((r) => r.violations.filter((v) => v.impact === 'moderate').map((v) => `${r.vp}${r.p}:${v.id}`));
  rec('F7.axe', serious.length === 0 ? 'PASS' : 'FAIL', `${results.length} page/viewport runs (16 pages x 2); serious/critical=${JSON.stringify(serious)}; moderate=${JSON.stringify(moderate)}; minor=${results.flatMap((r) => r.violations.filter((v) => v.impact === 'minor').map((v) => r.vp + r.p + ':' + v.id)).length}`);
  const nf = results.filter((r) => r.p === '/zz-not-found'); rec('F7.404main', nf.every((r) => r.status === 404 && r.tap.hasMain && r.tap.h1 === 1) ? 'PASS' : 'FAIL', JSON.stringify(nf.map((r) => [r.vp, r.status, r.tap.hasMain, r.tap.h1])));
  const news = results.filter((r) => r.p === '/news'); rec('F7.newsHeading', news.every((r) => !r.violations.some((v) => v.id === 'heading-order')) ? 'PASS' : 'FAIL', JSON.stringify(news.map((r) => [r.vp, r.violations.map((v) => v.id)])));
  const home = results.filter((r) => r.p === '/'); rec('F7.homeContrast', home.every((r) => !r.violations.some((v) => v.id === 'color-contrast')) ? 'PASS' : 'FAIL', JSON.stringify(home.map((r) => [r.vp, r.violations.map((v) => v.id)])));
  const tiny = results.filter((r) => r.tap.under24.length); rec('F7.targets24', tiny.length === 0 ? 'PASS' : 'FAIL', 'interactive elements under 24x24 (WCAG 2.2 AA 2.5.8): ' + (tiny.length ? JSON.stringify(tiny.map((r) => [r.vp, r.p, r.tap.under24.slice(0, 4)])) : 'none'));
  const t44 = results.map((r) => `${r.vp}${r.p}=${r.tap.under44}/${r.tap.total}`); console.log('under44 (h<40 or both<44):', t44.join(' '));
})();
