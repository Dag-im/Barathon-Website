// UI: forgot password -> constant reset -> forced change -> restore. Requires ADMIN_RESET_PASSWORD from apps/api/.env
const { chromium } = require('playwright');
const fs = require('fs');
const WEB = 'http://localhost:3100';
const env = fs.readFileSync(__dirname + '/../../../apps/api/.env', 'utf8');
const RESET = env.match(/^ADMIN_RESET_PASSWORD=(.*)$/m)[1].trim();
const NEWPW = 'Correct-Horse-Battery-9';
const log = (k, v) => console.log(k + ' => ' + v);
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }); const p = await ctx.newPage();
  const net = []; p.on('response', (r) => { if (r.url().includes('/api/v1/')) net.push(r.request().method() + ' ' + r.url().replace(WEB, '') + ' ' + r.status()); });
  await p.goto(WEB + '/admin'); log('anon /admin ->', p.url());
  await p.goto(WEB + '/admin/forgot-password');
  await p.fill('#identifier', 'admin@example.com'); await p.click('button[type=submit]'); await p.waitForSelector('[role=status]');
  log('forgot msg', await p.textContent('[role=status]'));
  await p.screenshot({ path: 'docs/qa/shots/admin-forgot.png' });
  await p.goto(WEB + '/admin/login'); await p.fill('#email', 'admin@example.com'); await p.fill('#password', RESET); await p.click('button[type=submit]');
  await p.waitForURL(/change-password-required/, { timeout: 10000 }).catch(() => {}); log('after login with constant ->', p.url());
  for (const path of ['/admin', '/admin/products', '/admin/settings']) { await p.goto(WEB + path); log(`goto ${path} ->`, p.url()); }
  // API restricted session
  const apiRes = await p.evaluate(async () => { const c = document.cookie.match(/bt_csrf=([^;]+)/)?.[1]; const o = {}; for (const u of ['/api/v1/admin/products', '/api/v1/admin/dashboard', '/api/v1/auth/me']) { const r = await fetch(u); o[u] = r.status + ' ' + ((await r.json().catch(() => ({}))).code || ''); } return o; });
  log('restricted API calls', JSON.stringify(apiRes));
  await p.goto(WEB + '/admin/change-password-required'); await p.screenshot({ path: 'docs/qa/shots/admin-forced-change.png' });
  // try the constant as new password
  await p.fill('#newPassword', RESET); await p.fill('#confirm', RESET); await p.click('button[type=submit]'); await p.waitForTimeout(1500);
  log('set new pw = constant', (await p.locator('[role=alert],[id*=error],.text-\\[\\#B91C1C\\]').allTextContents()).join(' | ') || 'no error shown; url ' + p.url());
  await p.fill('#newPassword', 'short'); await p.fill('#confirm', 'short'); await p.click('button[type=submit]'); await p.waitForTimeout(1000);
  log('weak pw', (await p.locator('[role=alert],.text-\\[\\#B91C1C\\]').allTextContents()).join(' | '));
  await p.fill('#newPassword', NEWPW); await p.fill('#confirm', NEWPW); await p.click('button[type=submit]'); await p.waitForTimeout(2500);
  log('after valid change ->', p.url());
  await p.goto(WEB + '/admin'); log('admin dashboard after change ->', p.url(), await p.title());
  console.log(net.filter((x) => /auth|dashboard/.test(x)).join('\n'));
  await b.close();
})();
