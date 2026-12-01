const { chromium } = require('playwright'); const { Client, rec, WEB, API, ORIGIN, sleep } = require('./fr-lib');
(async () => {
  const a = new Client(); await a.login(); const P = '/api/v1';
  const X = '"><img src=x onerror="window.__xss=1"><script>window.__xss=2</script>';
  let r = await a.call('POST', P + '/admin/products', { title: 'XSS Prod ' + X, slug: 'xss-prod', shortDescription: 'Short ' + X, tagline: X, features: [X], contentHtml: '<p>ok</p><script>window.__xss=3</script><img src=x onerror="window.__xss=4"><a href="javascript:window.__xss=5">js</a><svg onload="window.__xss=6"></svg>', seo: { metaTitle: X, metaDescription: X } });
  rec('XSS.create', r.s === 201 ? 'PASS' : 'FAIL', r.s + ' ' + r.txt.slice(0, 160)); const id = r.j.id;
  await a.call('POST', P + `/admin/products/${id}/publish`, {});
  const post = await fetch(API + P + '/public/contact', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Xss Name', email: 'xss2@example.com', subject: X, message: 'Message ' + X + ' padding padding', consent: true, formStartedAt: Date.now() - 9000, sourcePath: '/contact' }) });
  rec('XSS.contact-post', 'INFO', 'contact with payload in subject/message -> ' + post.status);
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const pg = await ctx.newPage();
  const dialogs = []; pg.on('dialog', (d) => { dialogs.push(d.message()); d.dismiss(); });
  await sleep(2500);
  await pg.goto(WEB + '/products/xss-prod', { waitUntil: 'load' }); await pg.waitForTimeout(1200);
  const pubFlags = await pg.evaluate(() => ({ x: window.__xss, injectedImg: !!document.querySelector('main img[src="x"]'), scripts: [...document.querySelectorAll('main script')].filter((s) => /__xss/.test(s.textContent)).length, jsHref: [...document.querySelectorAll('main a')].filter((x) => /^javascript:/i.test(x.getAttribute('href') || '')).length, svgOnload: !!document.querySelector('main svg[onload]'), titleText: document.querySelector('h1').textContent }));
  rec('XSS.public-product', !pubFlags.x && !pubFlags.injectedImg && !pubFlags.scripts && !pubFlags.jsHref && !pubFlags.svgOnload && !dialogs.length ? 'PASS' : 'FAIL', JSON.stringify(pubFlags));
  const raw = await (await fetch(WEB + '/products/xss-prod')).text();
  rec('XSS.public-head', !/<img src=x onerror/.test(raw) && !/<script>window\.__xss/.test(raw) ? 'PASS' : 'FAIL', 'meta title/description/JSON-LD escaped: raw contains unescaped payload ' + /<img src=x onerror/.test(raw));
  for (const p of ['/products?q=' + encodeURIComponent(X), '/search?q=' + encodeURIComponent(X), '/contact?product=' + encodeURIComponent(X), '/news/tag/' + encodeURIComponent(X)]) { await pg.goto(WEB + p, { waitUntil: 'load' }); await pg.waitForTimeout(500); const f = await pg.evaluate(() => ({ x: window.__xss, img: !!document.querySelector('main img[src="x"]') })); rec('XSS.reflect' + p.slice(0, 14), !f.x && !f.img ? 'PASS' : 'FAIL', JSON.stringify(f)); }
  // admin render
  await pg.goto(WEB + '/admin/login'); await pg.fill('input[type=email]', 'admin@example.com'); await pg.fill('input[type=password]', 'Correct-Horse-Battery-9'); await pg.click('button[type=submit]'); await pg.waitForURL(/\/admin(\/)?$/);
  for (const p of ['/products', '/messages', '/']) { await pg.goto(WEB + '/admin' + p); await pg.waitForTimeout(1500); if (p === '/messages') { const btn = pg.locator('main button', { hasText: 'xss2@example.com' }).first(); if (await btn.count()) { await btn.click(); await pg.waitForTimeout(800); } } if (p === '/products') { await pg.click('main [aria-label^="Edit XSS Prod"]'); await pg.waitForTimeout(1000); } const f = await pg.evaluate(() => ({ x: window.__xss, img: !!document.querySelector('img[src="x"]') })); rec('XSS.admin' + p, !f.x && !f.img ? 'PASS' : 'FAIL', JSON.stringify(f) + ' dialogs=' + dialogs.length); }
  rec('XSS.alerts', dialogs.length === 0 ? 'PASS' : 'FAIL', 'JS dialogs fired: ' + dialogs.length);
  // svg upload served
  await b.close();
  await a.call('DELETE', P + '/admin/products/' + id); await a.call('DELETE', P + `/admin/products/${id}/purge`);
})().catch((e) => { console.error(e); process.exit(1); });
