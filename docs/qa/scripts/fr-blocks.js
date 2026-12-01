const { chromium } = require('playwright'); const { WEB, API, EMAIL, PW, rec, sleep } = require('./fr-lib');
(async () => {
  const b = await chromium.launch(); const pg = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const errs = []; pg.on('response', (r) => { if (r.status() >= 400 && /api\/v1/.test(r.url())) errs.push(r.status() + ' ' + r.request().method() + ' ' + r.url().slice(-50)); });
  await pg.goto(WEB + '/admin/login'); await pg.fill('input[type=email]', EMAIL); await pg.fill('input[type=password]', PW); await pg.click('button[type=submit]'); await pg.waitForURL(/\/admin(\/)?$/);
  const home = async () => (await (await fetch(WEB + '/')).text());
  await pg.goto(WEB + '/admin/homepage'); await pg.waitForTimeout(1200);
  const before = await home(); const hadMarquee = /Brands We Work With/.test(before);
  await pg.click('main >> text=2. Brands marquee'); await pg.waitForTimeout(500);
  await pg.locator('label:has-text("Visible on the site") input, label:has-text("Visible on the site")').first().click(); await pg.waitForTimeout(300);
  await pg.click('button:has-text("Save blocks")'); await pg.waitForTimeout(2500);
  const after = await home(); rec('F.133a', hadMarquee && !/Brands We Work With/.test(after) ? 'PASS' : 'FAIL', `marquee before ${hadMarquee}, after hide+save ${/Brands We Work With/.test(after)}; api errors ${errs.join(';')}`);
  // restore: re-enable
  await pg.reload(); await pg.waitForTimeout(1200); await pg.click('main >> text=2. Brands marquee'); await pg.waitForTimeout(400); await pg.locator('label:has-text("Visible on the site")').first().click(); await pg.click('button:has-text("Save blocks")'); await pg.waitForTimeout(2500);
  rec('F.133b', /Brands We Work With/.test(await home()) ? 'PASS' : 'FAIL', 're-enabled block shows again');
  // reorder by arrow: move block 5 up
  await pg.reload(); await pg.waitForTimeout(1200); const order0 = await pg.$$eval('main li, main [role=listitem], main >> text=/^\\d\\. /', (e) => e.length);
  await pg.click('main [aria-label*="up" i] >> nth=3').catch(() => {}); 
  const btns = await pg.$$eval('main button', (e) => e.map((x) => x.getAttribute('aria-label')).filter(Boolean).slice(0, 12)); rec('F.133c', 'INFO', 'reorder buttons aria-labels ' + JSON.stringify(btns));
  await pg.click('main >> text=1. Hero carousel'); const heroAlt = await pg.$$eval('main input, main textarea', (e) => e.map((x) => x.name).filter(Boolean)); rec('F.134', 'INFO', 'hero block fields ' + heroAlt.join(',') + ' (slides come from featured products; no per-slide alt field in homepage editor)');
  // about edit
  await pg.goto(WEB + '/admin/about'); await pg.waitForTimeout(1200); await pg.click('main >> text=1. Leader message'); await pg.waitForTimeout(500);
  const fields = await pg.$$eval('main input, main textarea', (e) => e.map((x) => x.name || x.id).filter(Boolean)); rec('F.136pre', 'INFO', 'leader fields ' + fields.join(','));
  const name = await pg.$('main [name*=name i], main [name*=authorName i]'); if (name) { await name.fill('QA CEO Name'); await pg.click('button:has-text("Save blocks")'); await pg.waitForTimeout(2500); const ab = await (await fetch(WEB + '/about')).text(); rec('F.136', /QA CEO Name/.test(ab) ? 'PASS' : 'FAIL', 'CEO name edit visible on /about: ' + /QA CEO Name/.test(ab) + ' errs ' + errs.join(';')); await name.fill(''); await pg.click('button:has-text("Save blocks")'); await pg.waitForTimeout(1500); } else rec('F.136', 'FAIL', 'no name field');
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
