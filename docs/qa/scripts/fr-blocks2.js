const { chromium } = require('playwright'); const { WEB, API, EMAIL, PW, rec, sleep, Client } = require('./fr-lib');
(async () => {
  const a = new Client(); await a.login(); const home = (await a.call('GET', '/api/v1/admin/pages/by-key/home')).j;
  const vis = async () => ((await a.call('GET', `/api/v1/admin/pages/${home.id}/blocks`)).j.data || []).map((x) => x.type + ':' + x.visible).join(' ');
  const b = await chromium.launch(); const pg = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const reqs = []; pg.on('request', (r) => { if (r.method() !== 'GET' && /api\/v1/.test(r.url())) reqs.push(r.method() + ' ' + r.url().slice(-45)); });
  await pg.goto(WEB + '/admin/login'); await pg.fill('input[type=email]', EMAIL); await pg.fill('input[type=password]', PW); await pg.click('button[type=submit]'); await pg.waitForURL(/\/admin(\/)?$/);
  await pg.goto(WEB + '/admin/homepage'); await pg.waitForTimeout(1200);
  console.log('before', await vis());
  await pg.click('main >> text=2. Brands marquee'); await pg.waitForTimeout(500);
  const cb = pg.getByLabel('Visible on the site'); console.log('checkbox checked before', await cb.isChecked()); await cb.uncheck(); console.log('after uncheck', await cb.isChecked());
  const sv = pg.locator('button:has-text("Save blocks")'); console.log('save enabled', await sv.isEnabled()); await sv.click(); await pg.waitForTimeout(3000);
  console.log('after save', await vis(), reqs);
  const h = await (await fetch(WEB + '/')).text(); console.log('public marquee heading', /Brands We Work With/.test(h));
  await sleep(2000); console.log('public marquee heading after 2s', /Brands We Work With/.test(await (await fetch(WEB + '/')).text()));
  // restore
  await pg.reload(); await pg.waitForTimeout(1000); await pg.click('main >> text=2. Brands marquee'); await pg.getByLabel('Visible on the site').check(); await pg.click('button:has-text("Save blocks")'); await pg.waitForTimeout(2500); console.log('restored', await vis());
  await b.close();
})();
