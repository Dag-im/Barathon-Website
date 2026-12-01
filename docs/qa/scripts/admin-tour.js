// Logs in through the real UI, visits every admin screen, records failing API calls, console errors, screenshots.
const { chromium } = require('playwright');
const WEB = 'http://localhost:3100';
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }); const p = await ctx.newPage();
  let cur = ''; const bad = {}; const errs = {};
  p.on('response', (r) => { if (r.url().includes('/api/v1/') && r.status() >= 400) (bad[cur] ||= []).push(r.request().method() + ' ' + r.url().replace(WEB, '') + ' ' + r.status()); });
  p.on('console', (m) => { if (m.type() === 'error') (errs[cur] ||= []).push(m.text().slice(0, 150)); });
  await p.goto(WEB + '/admin/login'); await p.fill('#email', 'admin@example.com'); await p.fill('#password', 'Correct-Horse-Battery-9'); await p.click('button[type=submit]'); await p.waitForURL(WEB + '/admin', { timeout: 10000 });
  const pages = ['', '/products', '/brands', '/services', '/videos', '/news', '/faq', '/testimonials', '/homepage', '/about', '/navigation', '/media', '/messages', '/seo/redirects', '/settings', '/audit-log', '/account'];
  for (const s of pages) {
    cur = s || '/'; await p.goto(WEB + '/admin' + s, { waitUntil: 'networkidle' }); await p.waitForTimeout(500);
    const h1 = await p.locator('h1').allTextContents(); const rows = await p.locator('tbody tr').count(); const alert = await p.locator('[role=alert]').allTextContents();
    console.log(`/admin${s}`.padEnd(24), 'h1=', JSON.stringify(h1), 'rows=', rows, 'alerts=', JSON.stringify(alert).slice(0, 120), 'badApi=', JSON.stringify(bad[cur] || []), 'consoleErr=', (errs[cur] || []).length);
    await p.screenshot({ path: `docs/qa/shots/admin${(s || '/home').replace(/\//g, '-')}.png` });
  }
  await b.close();
})();
