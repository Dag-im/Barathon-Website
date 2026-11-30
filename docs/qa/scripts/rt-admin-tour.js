const { chromium } = require('playwright'); const { WEB, EMAIL, PW } = require('./rt-lib');
const SH = '/home/user/Barathon-Website/docs/qa/shots/retest';
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }); const pg = await ctx.newPage();
  const errs = []; pg.on('pageerror', (e) => errs.push('PE ' + e.message.slice(0, 120))); pg.on('response', (r) => { if (r.status() >= 400 && /api\/v1/.test(r.url())) errs.push(r.status() + ' ' + r.request().method() + ' ' + r.url().replace(WEB, '').slice(0, 90)); });
  await pg.goto(WEB + '/admin/login'); await pg.fill('input[type=email], input[name=email]', EMAIL); await pg.fill('input[type=password]', PW); await pg.click('button[type=submit]'); await pg.waitForURL(/\/admin(\/)?$/, { timeout: 15000 });
  const routes = ['', '/homepage', '/about', '/pages', '/products', '/product-categories', '/brands', '/services', '/subsidiaries', '/testimonials', '/faq', '/news', '/videos', '/seo/redirects', '/messages', '/media', '/navigation', '/settings', '/audit-log', '/account'];
  for (const r of routes) {
    errs.length = 0;
    await pg.goto(WEB + '/admin' + r, { waitUntil: 'load' }); await pg.waitForTimeout(1200);
    const d = await pg.evaluate(() => ({ h1: (document.querySelector('h1') || {}).textContent, btns: [...document.querySelectorAll('main button, main a[role=button]')].map((x) => x.textContent.trim()).filter(Boolean).slice(0, 8), crash: /something went wrong|could not load/i.test(document.body.innerText), rows: document.querySelectorAll('main tbody tr').length }));
    await pg.screenshot({ path: `${SH}/admin${r.replace(/\//g, '-') || '-dashboard'}.png` });
    console.log(('/admin' + r).padEnd(28), JSON.stringify(d), errs.slice(0, 3).join(' ; '));
  }
  await b.close();
})();
