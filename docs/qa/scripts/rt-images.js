const { chromium } = require('playwright'); const sharp = require('/home/user/Barathon-Website/apps/api/node_modules/sharp'); const fs = require('fs');
const { Client, rec, sleep, WEB, API, ORIGIN } = require('./rt-lib');
(async () => {
  const a = new Client(); await a.login(); const P = '/api/v1';
  const up = async (buf, name, type) => { const fd = new FormData(); fd.append('file', new Blob([buf], { type }), name); const r = await fetch(API + P + '/admin/media', { method: 'POST', headers: { origin: ORIGIN, cookie: a.cookie(), 'x-csrf-token': decodeURIComponent(a.jar.bt_csrf) }, body: fd }); const j = await r.json(); return j.data[0].media; };
  const svg = (t, c) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1200"><rect width="1600" height="1200" fill="${c}"/><circle cx="800" cy="600" r="300" fill="none" stroke="#fff" stroke-width="40"/><text x="800" y="1050" font-size="90" text-anchor="middle" fill="#fff" font-family="Arial">${t}</text></svg>`);
  const imgA = await up(await sharp(svg('QA Hero', '#2F447D')).jpeg({ quality: 85 }).toBuffer(), 'qa-hero.jpg', 'image/jpeg');
  const imgB = await up(await sharp(svg('QA Gallery 2', '#843C40')).jpeg({ quality: 85 }).toBuffer(), 'qa-gal2.jpg', 'image/jpeg');
  const logo = await up(await sharp({ create: { width: 600, height: 300, channels: 4, background: '#ffffff' } }).png().toBuffer(), 'qa-logo.png', 'image/png');
  await a.call('PATCH', P + '/admin/media/' + imgA.id, { alt: 'QA hero alt' }); await a.call('PATCH', P + '/admin/media/' + imgB.id, { alt: 'QA gallery alt' });
  const prods = (await a.call('GET', P + '/admin/products?pageSize=50')).j.data; const mont = prods.find((p) => p.slug === 'montabert');
  let r = await a.call('PATCH', P + '/admin/products/' + mont.id, { heroImageMediaId: imgA.id }); rec('IMG.set-hero', r.s === 200 ? 'PASS' : 'FAIL', 'PATCH hero ' + r.s + ' ' + (r.s === 200 ? '' : r.txt.slice(0, 160)));
  r = await a.call('PUT', P + `/admin/products/${mont.id}/images`, { images: [{ mediaId: imgA.id }, { mediaId: imgB.id }] }); rec('IMG.gallery', r.s === 200 ? 'PASS' : 'FAIL', 'PUT images ' + r.s + ' ' + r.txt.slice(0, 140));
  const brand = (await a.call('GET', P + '/admin/brands')).j.data.find((b) => b.slug === 'montabert'); r = await a.call('PATCH', P + '/admin/brands/' + brand.id, { logoMediaId: logo.id }); rec('IMG.brand-logo', r.s === 200 ? 'PASS' : 'FAIL', 'PATCH brand logo ' + r.s + ' ' + r.txt.slice(0, 120));
  // pagination: create 6 extra published products
  const extra = []; for (let i = 1; i <= 6; i++) { const x = await a.call('POST', P + '/admin/products', { title: 'QA Page Product ' + i, slug: 'qa-page-product-' + i, shortDescription: 'Pagination filler product number ' + i + ' for tests.', sortOrder: 100 + i }); await a.call('POST', P + `/admin/products/${x.j.id}/publish`, {}); extra.push(x.j.id); }
  await sleep(3500);
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }); const pg = await ctx.newPage();
  const imgReqs = []; pg.on('response', (res) => { if (/_next\/image|\/media\//.test(res.url())) imgReqs.push(res.status() + ' ' + (res.headers()['content-type'] || '') + ' ' + (res.headers()['content-length'] || '?') + ' ' + res.url().replace(WEB, '').slice(0, 90)); });
  await pg.goto(WEB + '/products/montabert', { waitUntil: 'load' }); await pg.waitForTimeout(2500);
  const imgs = await pg.$$eval('main img', (i) => i.map((x) => ({ src: x.currentSrc.replace(location.origin, '').slice(0, 80), w: x.naturalWidth, alt: x.alt, loading: x.loading, sizes: x.sizes?.slice(0, 40), broken: x.complete && x.naturalWidth === 0 })));
  rec('IMG.detail-render', imgs.length >= 1 && imgs.every((i) => !i.broken && i.w > 0 && i.alt) ? 'PASS' : 'FAIL', JSON.stringify(imgs).slice(0, 500));
  rec('IMG.requests', imgReqs.every((x) => /^200/.test(x)) ? 'PASS' : 'FAIL', imgReqs.slice(0, 6).join(' ; '));
  await pg.screenshot({ path: '/home/user/Barathon-Website/docs/qa/shots/retest/product-detail-with-image.png' });
  // lightbox
  const gal = await pg.$('main img'); await gal.click(); await pg.waitForTimeout(700); const lb = await pg.evaluate(() => ({ dialog: !!document.querySelector('[role=dialog]') })); await pg.keyboard.press('ArrowRight'); await pg.keyboard.press('Escape'); await pg.waitForTimeout(400);
  rec('F.38', lb.dialog ? 'PASS' : 'FAIL', 'lightbox opens on click: ' + lb.dialog + '; focus after close on ' + (await pg.evaluate(() => document.activeElement.tagName)));
  // list pagination
  await pg.goto(WEB + '/products', { waitUntil: 'load' }); await pg.waitForTimeout(800);
  const pag = await pg.$$eval('nav[aria-label*=agination i] a, a[href*="page=2"]', (a) => a.map((x) => x.getAttribute('href')));
  rec('F.33a', pag.some((h) => /page=2/.test(h)) ? 'PASS' : 'FAIL', 'pagination anchors ' + JSON.stringify(pag));
  const raw2 = await (await fetch(WEB + '/products?page=2')).text(); rec('F.33b', /<title>[^<]*Page 2/.test(raw2) && /rel="canonical" href="[^"]*page=2/.test(raw2) ? 'PASS' : 'FAIL', 'title ' + raw2.match(/<title>([^<]*)/)[1] + ' canonical ' + (raw2.match(/rel="canonical" href="([^"]*)"/) || [])[1]);
  await pg.goto(WEB + '/products', { waitUntil: 'load' }); await pg.waitForTimeout(800); await pg.screenshot({ path: '/home/user/Barathon-Website/docs/qa/shots/retest/products-with-image-1440.png', fullPage: false });
  // brand page and home hero
  await pg.goto(WEB + '/', { waitUntil: 'load' }); await pg.waitForTimeout(2000); await pg.screenshot({ path: '/home/user/Barathon-Website/docs/qa/shots/retest/home-with-image-1440.png', clip: { x: 0, y: 0, width: 1440, height: 800 } });
  // perf: page weight
  const w = {}; for (const p of ['/', '/products', '/products/montabert', '/about', '/contact']) { const pg2 = await ctx.newPage(); let bytes = 0; const types = {}; pg2.on('response', async (r) => { try { const buf = await r.body(); bytes += buf.length; const t = (r.headers()['content-type'] || 'other').split(';')[0]; types[t] = (types[t] || 0) + buf.length; } catch {} }); await pg2.goto(WEB + p, { waitUntil: 'networkidle' }).catch(() => {}); await pg2.waitForTimeout(800); const lcp = await pg2.evaluate(() => new Promise((res) => { new PerformanceObserver((l) => { const e = l.getEntries(); res(Math.round(e[e.length - 1].startTime)); }).observe({ type: 'largest-contentful-paint', buffered: true }); setTimeout(() => res(null), 1500); })); const cls = await pg2.evaluate(() => new Promise((res) => { let s = 0; new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) s += e.value; res(s); }).observe({ type: 'layout-shift', buffered: true }); setTimeout(() => res(s), 800); })); w[p] = { kb: Math.round(bytes / 1024), lcpMs: lcp, cls: +cls.toFixed(3), top: Object.entries(types).sort((x, y) => y[1] - x[1]).slice(0, 3).map(([k, v]) => k + ' ' + Math.round(v / 1024) + 'KB').join(', ') }; await pg2.close(); }
  rec('PERF.weight', Object.values(w).every((x) => x.kb < 1500) ? 'PASS' : 'FAIL', JSON.stringify(w));
  await b.close();
  for (const id of extra) { await a.call('DELETE', P + '/admin/products/' + id); await a.call('DELETE', P + `/admin/products/${id}/purge`); }
  console.log('ids', imgA.id, imgB.id, logo.id);
})().catch((e) => { console.error(e); process.exit(1); });
