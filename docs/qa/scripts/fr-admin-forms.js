const { chromium } = require('playwright'); const { WEB, EMAIL, PW } = require('./fr-lib');
(async () => {
  const b = await chromium.launch(); const pg = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await pg.goto(WEB + '/admin/login'); await pg.fill('input[type=email], input[name=email]', EMAIL); await pg.fill('input[type=password]', PW); await pg.click('button[type=submit]'); await pg.waitForURL(/\/admin(\/)?$/);
  for (const [r, btn] of [['/products', 'New product'], ['/product-categories', 'New category'], ['/brands', 'New brand'], ['/services', 'New service'], ['/subsidiaries', 'New subsidiary'], ['/testimonials', 'New testimonial'], ['/faq', 'New FAQ group'], ['/news', 'New article'], ['/videos', 'New video'], ['/seo/redirects', 'New redirect']]) {
    await pg.goto(WEB + '/admin' + r); await pg.waitForTimeout(800); await pg.click(`button:has-text("${btn}"), a:has-text("${btn}")`); await pg.waitForTimeout(900);
    const f = await pg.evaluate(() => { const root = document.querySelector('[role=dialog]') || document.querySelector('main'); return { dialog: !!document.querySelector('[role=dialog]'), url: location.pathname, fields: [...root.querySelectorAll('input,textarea,select,[role=combobox],[role=switch],[contenteditable=true]')].map((e) => { const l = e.labels?.[0]?.textContent || e.getAttribute('aria-label') || e.getAttribute('placeholder') || ''; return (e.name || e.id || e.getAttribute('role') || e.tagName.toLowerCase()) + '{' + l.trim().slice(0, 22) + '}'; }), buttons: [...root.querySelectorAll('button')].map((x) => x.textContent.trim()).filter(Boolean).slice(0, 14) }; });
    console.log(r, JSON.stringify(f)); await pg.keyboard.press('Escape');
  }
  await b.close();
})();
