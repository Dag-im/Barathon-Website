const { chromium } = require('playwright'); const { WEB, EMAIL, PW } = require('./fr-lib');
(async () => {
  const b = await chromium.launch(); const pg = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await pg.goto(WEB + '/admin/login'); await pg.fill('input[type=email]', EMAIL); await pg.fill('input[type=password]', PW); await pg.click('button[type=submit]'); await pg.waitForURL(/\/admin(\/)?$/);
  for (const [r, btn] of [['/products', 'Edit Montabert'], ['/brands', 'Edit Montabert'], ['/videos', 'Edit QA Upload Video'], ['/pages', 'Edit sections']]) {
    await pg.goto(WEB + '/admin' + r); await pg.waitForTimeout(1200);
    await pg.click(`[aria-label="${btn}"], a:has-text("${btn}"), button:has-text("${btn}")`).catch((e) => console.log('click fail', btn)); await pg.waitForTimeout(1200);
    const d = await pg.$('[role=dialog]'); const root = d || (await pg.$('main'));
    const t = await root.evaluate((e) => [...e.querySelectorAll('label, h2, h3, legend, button')].map((x) => x.textContent.trim().replace(/\s+/g, ' ')).filter((x) => x && x.length < 50).join(' | '));
    console.log('\n## ' + r + ' ' + btn + '\n' + t.slice(0, 1800));
    await pg.screenshot({ path: `/home/user/Barathon-Website/docs/qa/shots/final/admin-dlg${r.replace(/\//g, '-')}.png` });
    await pg.keyboard.press('Escape');
  }
  await b.close();
})();
