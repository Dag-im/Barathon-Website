// Real-UI CRUD for each resource screen. Reports request body/response for each save.
const { chromium } = require('playwright');
const WEB = 'http://localhost:3100';
const res = [];
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }); const p = await ctx.newPage();
  const calls = [];
  p.on('response', async (r) => { const q = r.request(); if (r.url().includes('/api/v1/admin') && q.method() !== 'GET') { let t = ''; try { t = (await r.text()).slice(0, 260); } catch {} calls.push(`${q.method()} ${r.url().replace(WEB, '')} ${r.status()} req=${(q.postData() || '').slice(0, 200)} res=${t}`); } });
  await p.goto(WEB + '/admin/login'); await p.fill('#email', 'admin@example.com'); await p.fill('#password', 'Correct-Horse-Battery-9'); await p.click('button[type=submit]'); await p.waitForURL(WEB + '/admin');
  async function create(path, label, fill, extra) {
    calls.length = 0; await p.goto(WEB + '/admin' + path, { waitUntil: 'networkidle' });
    await p.getByRole('button', { name: new RegExp('^New ', 'i') }).first().click(); await p.waitForSelector('#resource-form');
    for (const [id, v] of Object.entries(fill)) { const el = p.locator('#' + id); const tag = await el.evaluate((e) => e.tagName + ':' + e.type); if (tag.includes('checkbox')) await el.check(); else if (tag.startsWith('SELECT')) await el.selectOption(v); else await el.fill(v); }
    await p.click('button[type=submit][form=resource-form]'); await p.waitForTimeout(1800);
    const toast = await p.locator('[data-sonner-toast]').allTextContents(); const errs = await p.locator('#resource-form [role=alert]').allTextContents();
    console.log(`\n## CREATE ${label}: toast=${JSON.stringify(toast)} fieldErr=${JSON.stringify(errs)}`); calls.forEach((c) => console.log('   ' + c));
    await p.screenshot({ path: `docs/qa/shots/crud-${label.replace(/\W/g, '')}.png` });
    if (await p.locator('#resource-form').count()) await p.keyboard.press('Escape');
  }
  await create('/products', 'product', { 'f-title': 'QA Hydraulic Pump', 'f-shortDescription': 'QA short description for the pump product.', 'f-contentHtml': '<p>Body <b>bold</b></p><script>window.__xss=1</script><img src=x onerror="window.__xss=2"><a href="javascript:alert(1)">bad</a>', 'f-categorySlug': 'rock-drilling', 'f-brandSlug': 'airman', 'f-countryName': 'Japan' });
  await create('/brands', 'brand', { 'f-name': 'QA Brand', 'f-shortDescription': 'QA brand short description.', 'f-countryName': 'Germany', 'f-websiteUrl': 'https://example.org' });
  await create('/services', 'service', { 'f-title': 'QA Service', 'f-shortDescription': 'QA service short description.', 'f-featuresText': 'Fast – very fast\nCheap' });
  await create('/news', 'news', { 'f-title': 'QA News Post', 'f-excerpt': 'QA excerpt that is long enough to pass the fifty character minimum rule.', 'f-bodyHtml': '<p>Hello news</p>' });
  await create('/faq', 'faq', { 'f-title': 'QA FAQ group' });
  await create('/testimonials', 'testimonial', {});
  await create('/seo/redirects', 'redirect', { 'f-source': '/qa-old', 'f-target': '/about' });
  await b.close();
})();
