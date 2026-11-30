// Public UI checks part 2: products, brands, services, contact, news, faq, search, redirects, a11y spot checks
const { chromium } = require('playwright');
const { WEB, rec } = require('./rt-lib');
const SH = '/home/user/Barathon-Website/docs/qa/shots/retest';
const T = (id, c, ev) => rec(id, c ? 'PASS' : 'FAIL', ev);
const txt = (pg) => pg.evaluate(() => document.body.innerText);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const pg = await ctx.newPage();
  const errs = [];
  pg.on('pageerror', (e) => errs.push('PE ' + e.message.slice(0, 120)));
  const go = async (p) => { const r = await pg.goto(WEB + p, { waitUntil: 'load' }); await pg.waitForTimeout(700); return r; };
  // header CTA
  await go('/');
  T('F.9', await pg.$eval('header a:has-text("Let")', (a) => a.getAttribute('href')) === '/contact', 'header CTA href');
  const failed = [];
  pg.on('response', (r) => { if (r.status() >= 400) failed.push(r.status() + ' ' + r.url().slice(0, 100)); });
  await go('/');
  rec('F.home-failed', failed.length ? 'FAIL' : 'PASS', 'failed responses on home: ' + JSON.stringify(failed));
  // products list
  await go('/products');
  const cards = await pg.$$eval('[data-testid^=product-card], article a[href^="/products/"]', (e) => e.length);
  const t = await txt(pg);
  rec('F.28', 'INFO', 'products cards ' + cards + ' filters: ' + (/Country/i.test(t)) + ' search: ' + (!!(await pg.$('input[type=search], input[name=q]'))));
  await go('/products?q=air');
  T('F.29', /Air Compressor/.test(await txt(pg)) && !/Montabert/.test((await pg.$eval('main', (m) => m.innerText))), 'q=air main text mentions Montabert: ' + /Montabert/.test(await pg.$eval('main', (m) => m.innerText)) + ' robots=' + (await pg.$eval('meta[name=robots]', (m) => m.content)));
  await go('/products?country=japan');
  const jp = await pg.$eval('main', (m) => m.innerText);
  rec('F.30', /Furukawa|FURUKAWA/i.test(jp) && !/Montabert/.test(jp) ? 'PASS' : 'FAIL', 'country=japan main has Montabert ' + /Montabert/.test(jp) + '; h1 count ' + (await pg.$$('h1')).length);
  await go('/products?country=zzz');
  const empty = await pg.$eval('main', (m) => m.innerText);
  T('F.32', /no products found/i.test(empty), 'empty state: ' + empty.replace(/\s+/g, ' ').slice(0, 120) + ' h1=' + (await pg.$$('h1')).length);
  const r404 = await fetch(WEB + '/products?country=zzz');
  rec('F.32b', r404.status === 200 ? 'PASS' : 'FAIL', 'HTTP ' + r404.status);
  // mobile filters
  const mctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const mp = await mctx.newPage();
  await mp.goto(WEB + '/products', { waitUntil: 'load' });
  await mp.waitForTimeout(600);
  const fbtn = await mp.$('button:has-text("Filters")');
  rec('F.35', fbtn ? 'PASS' : 'FAIL', 'mobile Filters button ' + !!fbtn);
  if (fbtn) { await fbtn.click(); await mp.waitForTimeout(500); rec('F.35b', (await mp.$('[role=dialog]')) ? 'PASS' : 'FAIL', 'filters drawer opens'); }
  await mctx.close();
  // category
  await go('/products/category/rock-drills');
  T('F.36', (await pg.$$('h1')).length === 1, 'category h1=' + (await pg.$eval('h1', (h) => h.textContent)));
  // product detail
  await go('/products/furukawa-rock-drills');
  const pd = await pg.evaluate(() => ({ h1: document.querySelector('h1').textContent, brandLink: !!document.querySelector('a[href^="/brands/"]'), badge: /Japan/i.test(document.body.innerText), quote: [...document.querySelectorAll('a')].find((a) => /request a quote/i.test(a.textContent))?.getAttribute('href'), imgs: document.querySelectorAll('main img').length, placeholder: !!document.querySelector('[data-placeholder], svg[class*=ring], [aria-label*=placeholder i]'), related: /Related/i.test(document.body.innerText) }));
  rec('F.37', pd.h1 && pd.brandLink && pd.badge ? 'PASS' : 'FAIL', JSON.stringify(pd));
  rec('F.41', /\/contact\?product=furukawa-rock-drills/.test(pd.quote || '') ? 'PASS' : 'FAIL', 'quote href ' + pd.quote);
  rec('F.47', pd.imgs > 0 || pd.placeholder ? 'PASS' : 'FAIL', 'product without cover image: main imgs=' + pd.imgs + ' placeholder=' + pd.placeholder + ' (screenshot shows empty gallery area)');
  await pg.click('main >> text=Share');
  await pg.waitForTimeout(400);
  rec('F.42', 'INFO', 'share dialog/menu: ' + (await pg.evaluate(() => (document.querySelector('[role=menu],[role=dialog]') || {}).innerText || 'none')).replace(/\s+/g, ' ').slice(0, 100));
  await go('/contact?product=furukawa-rock-drills&subject=quote');
  const chip = await pg.evaluate(() => document.body.innerText.match(/Inquiry about[^\n]*/i));
  T('F.41b', !!chip, 'chip ' + chip);
  await go('/contact?product=unknown');
  T('F.69', (await pg.$$('form')).length >= 1 && !/Inquiry about/i.test(await txt(pg)), 'unknown product ignored');
  // product unknown handled earlier
  // brands
  await go('/brands');
  const bt = await pg.$eval('main', (m) => m.innerText);
  rec('F.48', (await pg.$$('main a[href^="/brands/"]')).length >= 9 && /Official/i.test(bt) ? 'PASS' : 'FAIL', 'brand links ' + (await pg.$$('main a[href^="/brands/"]')).length + ' official badge ' + /Official/i.test(bt));
  await go('/brands/montabert');
  const bd = await pg.evaluate(() => ({ h1: document.querySelector('h1').textContent, video: !!document.querySelector('button[aria-label*="lay" i]'), prods: /Products/i.test(document.body.innerText), cta: [...document.querySelectorAll('a')].map((a) => a.getAttribute('href')).filter((h) => /partnership/.test(h || ''))[0] }));
  rec('F.50', bd.video ? 'PASS' : 'FAIL', JSON.stringify(bd));
  rec('F.53', /subject=partnership&brand=montabert/.test(bd.cta || '') ? 'PASS' : 'FAIL', 'brand CTA ' + bd.cta);
  await go('/brands/walter-geratebau');
  rec('F.51', (await pg.$('button[aria-label*="lay" i]')) ? 'FAIL' : 'PASS', 'brand with no video renders no player; status ' + (await pg.evaluate(() => document.title)));
  // services
  await go('/services');
  rec('F.54', (await pg.$$('main a[href^="/services/"]')).length >= 2 ? 'PASS' : 'FAIL', 'service links');
  await go('/services/parts-and-accessories');
  const sd = await pg.evaluate(() => ({ h1: document.querySelector('h1').textContent, li: document.querySelectorAll('main li').length, cta: [...document.querySelectorAll('a')].map((a) => a.getAttribute('href')).find((h) => /contact\?service/.test(h || '')) }));
  rec('F.55', sd.cta ? 'PASS' : 'FAIL', JSON.stringify(sd));
  await go('/services/maintenance-and-service');
  T('F.56', /Predictive Maintenance/.test(await txt(pg)), 'typo corrected');
  // contact (JS)
  await go('/contact');
  const cf = await pg.evaluate(() => ({ fields: [...document.querySelectorAll('form input, form textarea, form select')].map((i) => i.name || i.id), map: /load map/i.test(document.body.innerText), iframe: document.querySelectorAll('iframe').length, tel: document.querySelectorAll('a[href^="tel:"]').length }));
  rec('F.57', cf.fields.includes('email') && cf.fields.includes('message') ? 'PASS' : 'FAIL', JSON.stringify(cf));
  await pg.click('form button[type=submit]');
  await pg.waitForTimeout(600);
  const inv = await pg.$$eval('[aria-invalid=true]', (e) => e.map((x) => x.name || x.id));
  const focused = await pg.evaluate(() => document.activeElement.name || document.activeElement.id);
  rec('F.58', inv.length >= 3 ? 'PASS' : 'FAIL', 'invalid ' + JSON.stringify(inv) + ' focus ' + focused + ' describedby ' + (await pg.$eval('[aria-invalid=true]', (e) => e.getAttribute('aria-describedby'))));
  await pg.fill('input[name=name]', 'QA Visitor');
  await pg.fill('input[name=email]', 'a@b');
  await pg.fill('textarea[name=message]', 'short');
  await pg.click('form button[type=submit]');
  await pg.waitForTimeout(500);
  const tt = await txt(pg);
  rec('F.59', /valid email/i.test(tt) ? 'PASS' : 'FAIL', 'email error shown ' + /valid email/i.test(tt));
  rec('F.60', /at least 10/i.test(tt) ? 'PASS' : 'FAIL', 'message error shown ' + /at least 10/i.test(tt));
  await pg.fill('input[name=email]', 'qa.visitor@example.com');
  await pg.fill('input[name=phone]', '+251911000111');
  await pg.fill('textarea[name=message]', 'Hello, this is a retest message sent through the public contact form.');
  const cons = await pg.$('input[name=consent], [role=checkbox]');
  if (cons) await cons.click();
  const company = await pg.$('input[name=company]');
  if (company) await company.fill('QA Co');
  await pg.waitForTimeout(3200);
  const apiResp = [];
  pg.on('response', async (r) => { if (/contact/.test(r.url()) && r.request().method() === 'POST') apiResp.push(r.status() + ' ' + (await r.text()).slice(0, 200)); });
  await pg.click('form button[type=submit]');
  await pg.waitForTimeout(2500);
  const after = await txt(pg);
  rec('F.61', /thank|received|sent|reference/i.test(after) && !/went wrong|could not/i.test(after) ? 'PASS' : 'FAIL', 'after submit: ' + after.replace(/\s+/g, ' ').match(/(thank[^.]*\.|reference[^.]*|could not[^.]*|went wrong[^.]*)/i)?.[0] + ' | api ' + JSON.stringify(apiResp));
  await pg.screenshot({ path: SH + '/contact-after-submit.png' });
  // honeypot via script
  await go('/contact');
  await pg.evaluate(() => { const h = document.querySelector('input[name=website]'); if (h) { h.value = 'http://spam.example'; h.dispatchEvent(new Event('input', { bubbles: true })); } });
  rec('F.62pre', 'INFO', 'honeypot field present: ' + !!(await pg.$('input[name=website]')));
  // no-JS contact
  const nctx = await b.newContext({ javaScriptEnabled: false, viewport: { width: 1440, height: 900 } });
  const np = await nctx.newPage();
  await np.goto(WEB + '/contact', { waitUntil: 'load' });
  const nform = await np.evaluate(() => { const f = document.querySelector('form'); return { action: f && f.getAttribute('action'), method: f && f.method, names: f ? [...f.elements].map((e) => e.name).filter(Boolean) : [] }; });
  rec('F.67pre', 'INFO', JSON.stringify(nform));
  await np.fill('input[name=name]', 'NoJS Visitor');
  await np.fill('input[name=email]', 'nojs@example.com');
  await np.fill('textarea[name=message]', 'No JavaScript submission test message for the retest.');
  const nc = await np.$('input[name=consent]');
  if (nc) await nc.check();
  await np.waitForTimeout(3200);
  await Promise.all([np.waitForLoadState('load').catch(() => {}), np.click('form button[type=submit]')]);
  await np.waitForTimeout(1500);
  const nt = (await np.evaluate(() => document.body.innerText)).replace(/\s+/g, ' ');
  rec('F.67', /thank|received|sent|reference/i.test(nt) ? 'PASS' : 'FAIL', np.url() + ' :: ' + nt.slice(0, 200));
  await nctx.close();
  // map facade
  await go('/contact');
  const mapBtn = await pg.$('button:has-text("Load map")');
  const gReq = [];
  pg.on('request', (r) => { if (/google|openstreetmap/.test(r.url())) gReq.push(r.url()); });
  rec('F.66a', gReq.length === 0 ? 'PASS' : 'FAIL', 'map requests before click: ' + gReq.length + ' button=' + !!mapBtn);
  if (mapBtn) { await mapBtn.click(); await pg.waitForTimeout(1200); rec('F.66b', (await pg.$$('iframe')).length ? 'PASS' : 'FAIL', 'iframe after click, title=' + (await pg.$$eval('iframe', (f) => f.map((x) => x.title + '|' + x.src.slice(0, 60))))); }
  // news, faq, search
  await go('/news');
  rec('F.70', 'INFO', 'news: ' + (await txt(pg)).replace(/\s+/g, ' ').slice(120, 260));
  await go('/faq');
  const faq = await txt(pg);
  rec('F.74', 'INFO', 'faq page text: ' + faq.replace(/\s+/g, ' ').slice(100, 330) + ' | accordions ' + (await pg.$$('[data-state][role=region], button[aria-expanded]')).length);
  await go('/search?q=drill');
  rec('F.77', /Search/i.test(await txt(pg)) && (await pg.$eval('input[type=search], input[name=q]', (i) => i.value)) === 'drill' ? 'PASS' : 'FAIL', 'query preserved');
  await go('/search?q=');
  rec('F.78', !/went wrong/i.test(await txt(pg)) ? 'PASS' : 'FAIL', 'empty search: ' + (await txt(pg)).replace(/\s+/g, ' ').slice(100, 200));
  await go('/search?q=zzzzzz');
  rec('F.79', /no results/i.test(await txt(pg)) ? 'PASS' : 'FAIL', 'zzzzzz');
  const nf = await go('/does-not-exist');
  rec('F.80', nf.status() === 404 && !!(await pg.$('input[type=search], input[name=q]')) ? 'PASS' : 'FAIL', 'status ' + nf.status() + ' search box ' + !!(await pg.$('input[type=search], input[name=q]')));
  // redirects
  for (const [from, to] of [['/service', '/services'], ['/about-us', '/about'], ['/contact-us', '/contact'], ['/About/', '/about']]) { const r = await fetch(WEB + from, { redirect: 'manual' }); rec('F.83/85 ' + from, [301, 308].includes(r.status) && (r.headers.get('location') || '').endsWith(to) ? 'PASS' : 'FAIL', r.status + ' -> ' + r.headers.get('location')); }
  const { execSync } = require('child_process');
  const legacy = execSync(`PGPASSWORD=barathon psql -h localhost -U barathon -d barathon -t -A -c "select \\"sourcePath\\", \\"targetPath\\" from redirects where \\"sourcePath\\" ~ '^/(product|comapny|company)/' order by 1 limit 4"`).toString().trim().split('\n');
  for (const l of legacy) { const [s, t2] = l.split('|'); const r = await fetch(WEB + s, { redirect: 'manual' }); rec('F.81/82 ' + s.slice(0, 22), r.status === 301 && (r.headers.get('location') || '').endsWith(t2) ? 'PASS' : 'FAIL', r.status + ' -> ' + r.headers.get('location') + ' expected ' + t2); }
  const typo = execSync(`PGPASSWORD=barathon psql -h localhost -U barathon -d barathon -t -A -c "select count(*) from redirects where \\"sourcePath\\" ~ '^/comapny/'"`).toString().trim();
  rec('F.82b', 'INFO', 'rows with /comapny/ typo source: ' + typo);
  // a11y spot checks
  const a11y = {};
  for (const p of ['/', '/about', '/products', '/brands', '/services', '/contact', '/news', '/faq', '/search?q=drill', '/products/montabert', '/brands/montabert']) {
    await go(p);
    a11y[p] = await pg.evaluate(() => {
      const hs = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) => +h.tagName[1]);
      let skip = 0; for (let i = 1; i < hs.length; i++) if (hs[i] - hs[i - 1] > 1) skip++;
      const unl = [...document.querySelectorAll('input:not([type=hidden]),select,textarea')].filter((i) => !i.labels?.length && !i.getAttribute('aria-label') && !i.getAttribute('aria-labelledby')).map((i) => i.name || i.type);
      const noalt = [...document.images].filter((i) => !i.hasAttribute('alt')).length;
      const btnNoName = [...document.querySelectorAll('button,a')].filter((e) => !(e.textContent || '').trim() && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby') && !e.querySelector('img[alt]')).length;
      return { h1: hs.filter((h) => h === 1).length, skipped: skip, unlabeled: unl, noalt, noName: btnNoName, lang: document.documentElement.lang, main: !!document.querySelector('main') };
    });
  }
  rec('A11Y.spot', Object.values(a11y).every((v) => v.skipped === 0 && !v.unlabeled.length && v.noName === 0) ? 'PASS' : 'FAIL', JSON.stringify(a11y));
  // reduced motion
  const rctx = await b.newContext({ reducedMotion: 'reduce', viewport: { width: 1440, height: 900 } });
  const rp = await rctx.newPage();
  await rp.goto(WEB + '/', { waitUntil: 'load' });
  await rp.waitForTimeout(8000);
  const rm = await rp.evaluate(() => ({ counter: (document.body.innerText.match(/\d\d \/ \d\d/) || [])[0], anims: document.getAnimations().filter((a) => a.playState === 'running').map((a) => a.animationName || a.constructor.name).slice(0, 6) }));
  rec('D.35', rm.counter === '01 / 08' && rm.anims.length === 0 ? 'PASS' : 'FAIL', 'after 8s with reduced motion: ' + JSON.stringify(rm));
  await rctx.close();
  // keyboard focus visibility sample
  await go('/');
  const seq = [];
  for (let i = 0; i < 14; i++) { await pg.keyboard.press('Tab'); seq.push(await pg.evaluate(() => { const e = document.activeElement; const cs = getComputedStyle(e); return (e.textContent || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 18) + (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0 ? ' [ring]' : ' [NO-RING ' + cs.boxShadow.slice(0, 20) + ']'); })); }
  rec('F.12', seq.every((s) => /\[ring\]/.test(s)) ? 'PASS' : 'FAIL', seq.join(' > '));
  rec('F.errors', errs.length ? 'FAIL' : 'PASS', JSON.stringify(errs));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
