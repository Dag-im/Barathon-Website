const { chromium } = require('playwright'); const { WEB, EMAIL, PW } = require('./fr-lib');
(async () => {
  const b = await chromium.launch(); const pg = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await pg.goto(WEB + '/admin/login'); await pg.fill('input[type=email], input[name=email]', EMAIL); await pg.fill('input[type=password]', PW); await pg.click('button[type=submit]'); await pg.waitForURL(/\/admin(\/)?$/);
  await pg.goto(WEB + '/admin/products'); await pg.waitForTimeout(1000);
  console.log(await pg.evaluate(() => document.querySelector('main tbody tr').outerHTML.replace(/class="[^"]*"/g, '').slice(0, 1800)));
  console.log(await pg.evaluate(() => [...document.querySelectorAll('main thead th')].map((t) => t.textContent.trim()).join('|')));
  console.log(await pg.evaluate(() => [...document.querySelectorAll('main input, main select, main [role=combobox]')].map((t) => (t.name || t.id) + '{' + (t.getAttribute('placeholder') || t.getAttribute('aria-label') || '') + '}').join(' ')));
  await pg.click('main tbody tr button[aria-label*="ction" i], main tbody tr td:last-child button'); await pg.waitForTimeout(500);
  console.log('menu:', await pg.$$eval('[role=menuitem]', (e) => e.map((x) => x.textContent.trim())));
  await b.close();
})();
