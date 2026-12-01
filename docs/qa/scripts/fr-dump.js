const { chromium } = require('playwright'); const { WEB, EMAIL, PW } = require('./fr-lib');
(async () => {
  const b = await chromium.launch(); const pg = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await pg.goto(WEB + '/admin/login'); await pg.fill('input[type=email], input[name=email]', EMAIL); await pg.fill('input[type=password]', PW); await pg.click('button[type=submit]'); await pg.waitForURL(/\/admin(\/)?$/);
  const routes = ['/products', '/product-categories', '/brands', '/services', '/subsidiaries', '/videos', '/news', '/testimonials', '/faq', '/pages', '/seo/redirects', '/media', '/navigation', '/homepage', '/about', '/settings', '/messages', '/audit-log', '/account'];
  for (const r of routes) {
    await pg.goto(WEB + '/admin' + r); await pg.waitForTimeout(1200);
    const heads = await pg.$$eval('main h1, main h2', (e) => e.map((x) => x.textContent.trim()).slice(0, 6));
    const btns = await pg.$$eval('main button, main a[role=button]', (e) => [...new Set(e.map((x) => (x.textContent || x.getAttribute('aria-label') || '').trim()).filter((t) => t && t.length < 30))].slice(0, 25));
    console.log('\n## ' + r, JSON.stringify(heads), '\n buttons:', JSON.stringify(btns));
    const nb = await pg.$('main button:has-text("New"), main button:has-text("Add"), main a:has-text("New")');
    if (nb && !['/messages','/audit-log','/account','/settings','/homepage'].includes(r)) { await nb.click().catch(()=>{}); await pg.waitForTimeout(800); const d = await pg.$('[role=dialog]'); if (d) { const f = await d.$$eval('input,textarea,select,[role=combobox],.ProseMirror', (e) => e.map((x) => (x.name || x.getAttribute('aria-label') || x.id || x.className.slice(0,20)) + ':' + x.type)); const tabs = await d.$$eval('[role=tab]', (e) => e.map((x) => x.textContent.trim())); console.log(' dialog fields:', JSON.stringify(f), 'tabs:', JSON.stringify(tabs)); await pg.keyboard.press('Escape'); await pg.waitForTimeout(300); const dd = await pg.$('[role=alertdialog] button:has-text("Discard"), [role=alertdialog] button:has-text("Leave")'); if (dd) await dd.click(); } }
  }
  await b.close();
})();
