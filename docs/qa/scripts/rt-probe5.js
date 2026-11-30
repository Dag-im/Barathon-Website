const { chromium } = require('playwright'); const { WEB, EMAIL, PW } = require('./rt-lib');
(async () => {
  const b = await chromium.launch(); const pg = await (await b.newContext({ viewport: { width: 1440, height: 1100 } })).newPage();
  pg.on('response', async (r) => { if (r.status() >= 400 && /api\/v1/.test(r.url())) console.log(r.status(), r.url().slice(-30), (await r.text()).slice(0, 300)); });
  await pg.goto(WEB + '/admin/login'); await pg.fill('input[type=email]', EMAIL); await pg.fill('input[type=password]', PW); await pg.click('button[type=submit]'); await pg.waitForURL(/\/admin(\/)?$/);
  await pg.goto(WEB + '/admin/subsidiaries'); await pg.waitForTimeout(800); await pg.click('button:has-text("New subsidiary")'); await pg.waitForSelector('[role=dialog]');
  await pg.fill('[role=dialog] [name=name]', 'QA UI Sub'); await pg.fill('[role=dialog] [name=slug]', 'qa-ui-sub'); await pg.fill('[role=dialog] [name=countryCode]', 'US');
  await pg.click('[role=dialog] button:has-text("Save")'); await pg.waitForTimeout(1500);
  console.log(await pg.evaluate(() => (document.querySelector('[role=dialog]') || {}).innerText?.replace(/\s+/g, ' ').slice(0, 700)));
  await pg.screenshot({ path: '/home/user/Barathon-Website/docs/qa/shots/retest/admin-subsidiary-save.png' });
  await pg.keyboard.press('Escape');
  await pg.goto(WEB + '/admin/faq'); await pg.waitForTimeout(1000); console.log(await pg.evaluate(() => document.querySelector('main').innerText.replace(/\s+/g, ' ').slice(0, 400)));
  await b.close();
})();
