const { chromium } = require('playwright'); const { WEB, EMAIL, PW } = require('./rt-lib');
(async () => {
  const b = await chromium.launch(); const pg = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  pg.on('response', async (r) => { if (r.status() >= 400 && /api\/v1/.test(r.url())) console.log(r.status(), r.url().slice(-40), (await r.text()).slice(0, 400), '\nREQ', (r.request().postData() || '').slice(0, 500)); });
  await pg.goto(WEB + '/admin/login'); await pg.fill('input[type=email]', EMAIL); await pg.fill('input[type=password]', PW); await pg.click('button[type=submit]'); await pg.waitForURL(/\/admin(\/)?$/);
  for (const [r, btn, f] of [['/product-categories', 'New category', { name: 'QA UI Category' }], ['/news', 'New article', { title: 'QA UI Article', excerpt: 'Summary of the article created via UI.' }], ['/faq', 'New FAQ group', { title: 'QA UI FAQ Group' }], ['/subsidiaries', 'New subsidiary', { name: 'QA UI Sub', countryCode: 'US' }]]) {
    await pg.goto(WEB + '/admin' + r); await pg.waitForTimeout(800); await pg.click(`button:has-text("${btn}")`); await pg.waitForSelector('[role=dialog]');
    for (const [k, v] of Object.entries(f)) await pg.fill(`[role=dialog] [name="${k}"]`, v);
    await pg.click('[role=dialog] button:has-text("Save")'); await pg.waitForTimeout(1500);
    console.log(r, 'dialog open after save:', !!(await pg.$('[role=dialog]')), (await pg.evaluate(() => [...document.querySelectorAll('[role=dialog] [id$=-error],[role=dialog] .text-destructive,[role=dialog] [role=alert]')].map((x) => x.textContent.trim()).join(' / '))));
    await pg.keyboard.press('Escape');
  }
  await b.close();
})();
