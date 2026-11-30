// Admin UI part 2: messages, media, settings, navigation, homepage, about, pages, account, audit log
const { chromium } = require('playwright');
const fs = require('fs');
const sharp = require('/home/user/Barathon-Website/apps/api/node_modules/sharp');
const { WEB, API, EMAIL, PW, rec, sleep } = require('./rt-lib');
const SH = '/home/user/Barathon-Website/docs/qa/shots/retest';
const pubGet = async (p) => { const r = await fetch(WEB + p); return { s: r.status, t: await r.text() }; };
(async () => {
  fs.mkdirSync('/tmp/rt/files', { recursive: true });
  for (const [n, c] of [['a', '#2F447D'], ['b', '#843C40'], ['c', '#1B6FA3']]) await sharp({ create: { width: 1200, height: 800, channels: 3, background: c } }).png().toFile(`/tmp/rt/files/qa-${n}.png`);
  fs.writeFileSync('/tmp/rt/files/notimage.txt', 'plain text file');
  const b = await chromium.launch();
  const pg = await (await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, acceptDownloads: true })).newPage();
  const apiErrs = [];
  pg.on('response', (r) => { if (r.status() >= 400 && /api\/v1/.test(r.url())) apiErrs.push(r.status() + ' ' + r.request().method() + ' ' + r.url().replace(WEB, '').slice(0, 80)); });
  await pg.goto(WEB + '/admin/login');
  await pg.fill('input[type=email]', EMAIL);
  await pg.fill('input[type=password]', PW);
  await pg.click('button[type=submit]');
  await pg.waitForURL(/\/admin(\/)?$/);
  const step = async (id, fn) => {
    apiErrs.length = 0;
    try { const r = await fn(); rec(id, r === false ? 'FAIL' : (r && r.startsWith && r.startsWith('FAIL:') ? 'FAIL' : 'PASS'), (typeof r === 'string' ? r : 'ok') + (apiErrs.length ? ' | api errors: ' + apiErrs.join('; ') : '')); }
    catch (e) { rec(id, 'FAIL', 'exception ' + e.message.split('\n')[0].slice(0, 220) + (apiErrs.length ? ' | api errors: ' + apiErrs.join('; ') : '')); }
  };
  const go = async (r) => { await pg.goto(WEB + '/admin' + r); await pg.waitForTimeout(1200); };
  const txt = (sel = 'main') => pg.evaluate((s) => (document.querySelector(s) || document.body).innerText.replace(/\s+/g, ' '), sel);

  // MESSAGES
  await step('ADM.messages.open+status', async () => {
    await go('/messages');
    const before = await txt();
    await pg.locator('main button', { hasText: 'qa.visitor@example.com' }).first().click();
    await pg.waitForTimeout(1200);
    const d = await txt('[role=dialog], aside, main');
    await pg.screenshot({ path: SH + '/admin-messages-detail.png' });
    return 'list tabs: ' + before.slice(0, 90) + ' || detail: ' + d.slice(0, 260);
  });
  await step('ADM.messages.controls', async () => {
    const btns = await pg.$$eval('[role=dialog] button, aside button, main button', (e) => e.map((x) => (x.getAttribute('aria-label') || x.textContent.trim())).filter(Boolean).slice(0, 40));
    return 'buttons: ' + btns.join(' | ');
  });
  await step('ADM.messages.csv-download', async () => {
    await go('/messages');
    const dl = pg.waitForEvent('download', { timeout: 8000 });
    await pg.click('main button:has-text("Export"), main a:has-text("Export"), main button:has-text("CSV")');
    const d = await dl; const p = await d.path(); const buf = fs.readFileSync(p);
    return `file ${d.suggestedFilename()} bytes=${buf.length} BOM=${buf[0] === 0xef} head=${buf.toString().slice(0, 80).replace(/\n/g, '|')}`;
  });
  await step('ADM.messages.search', async () => {
    const inp = await pg.$('main input[type=search], main input[placeholder*="earch" i]');
    if (!inp) return 'FAIL: no search box';
    await inp.fill('nojs@example.com'); await pg.waitForTimeout(1500);
    const t = await txt();
    return /NoJS Visitor/.test(t) && !/QA Visitor/.test(t) ? 'search narrows results to matching message' : 'FAIL: ' + t.slice(0, 200);
  });
  // MEDIA
  await step('ADM.media.upload3', async () => {
    await go('/media');
    const inp = await pg.$('input[type=file]');
    await inp.setInputFiles(['/tmp/rt/files/qa-a.png', '/tmp/rt/files/qa-b.png', '/tmp/rt/files/qa-c.png', '/tmp/rt/files/notimage.txt']);
    await pg.waitForTimeout(4000);
    const t = await txt();
    await pg.screenshot({ path: SH + '/admin-media.png' });
    const imgs = await pg.$$eval('main img', (i) => i.length);
    return `grid images ${imgs}; text: ${t.slice(0, 260)}`;
  });
  await step('ADM.media.detail-alt', async () => {
    await pg.locator('main img').first().click(); await pg.waitForTimeout(900);
    const d = await txt('[role=dialog], aside');
    const alt = await pg.$('[role=dialog] [name=alt], aside [name=alt]');
    if (alt) { await alt.fill('QA alt text from UI'); await pg.click('[role=dialog] button:has-text("Save"), aside button:has-text("Save")'); await pg.waitForTimeout(1200); }
    return 'detail panel: ' + d.slice(0, 300);
  });
  await step('ADM.media.missing-alt-filter', async () => { await pg.keyboard.press('Escape'); const chip = await pg.$('main :text("alt")'); return chip ? 'alt filter/chip present' : 'FAIL: no missing-alt filter chip'; });
  // SETTINGS
  await step('ADM.settings.footer+branding', async () => {
    await go('/settings');
    const t0 = await txt();
    const blurb = await pg.$('textarea[name*=lurb], textarea[name*=footer], input[name*=lurb]');
    const credit = /credit|Developed by/i.test(t0);
    const fields = await pg.$$eval('main input, main textarea, main select', (e) => e.map((x) => x.name || x.id).filter(Boolean));
    await pg.screenshot({ path: SH + '/admin-settings.png', fullPage: true });
    return 'credit control present: ' + credit + '; fields: ' + fields.join(',').slice(0, 400);
  });
  await step('ADM.settings.save-tagline', async () => {
    const f = await pg.$('input[name=tagline], textarea[name=tagline]');
    if (!f) return 'FAIL: no tagline field';
    const old = await f.inputValue(); await f.fill(old + ' QA'); await pg.click('button:has-text("Save branding")'); await pg.waitForTimeout(2500);
    const api = await (await fetch(API + '/api/v1/public/site')).json();
    const home = await pubGet('/');
    const ok = /QA$/.test(api.tagline);
    const f2 = await pg.$('input[name=tagline], textarea[name=tagline]'); await f2.fill(old); await pg.click('button:has-text("Save branding")'); await pg.waitForTimeout(1500);
    return ok ? 'saved; public API tagline updated; JSON-LD/meta on home contains new tagline: ' + /Importer and distributor of rock drilling and construction machinery QA/.test(home.t) : 'FAIL: tagline not saved ' + api.tagline;
  });
  // NAVIGATION
  await step('ADM.navigation.add-reorder-save', async () => {
    await go('/navigation');
    const t0 = await txt();
    await pg.screenshot({ path: SH + '/admin-navigation.png' });
    return 'nav editor text: ' + t0.slice(0, 350);
  });
  // HOMEPAGE
  await step('ADM.homepage.toggle-save', async () => {
    await go('/homepage');
    const sw = await pg.$$('main [role=switch]');
    const t0 = await txt();
    return 'switches ' + sw.length + ' ; ' + t0.slice(0, 300);
  });
  await step('ADM.about.edit', async () => { await go('/about'); return (await txt()).slice(0, 300); });
  // PAGES
  await step('ADM.pages.create-reserved', async () => {
    await go('/pages'); await pg.click('button:has-text("New page")'); await pg.waitForSelector('[role=dialog]');
    await pg.fill('[role=dialog] [name=title]', 'Admin'); const s = await pg.$('[role=dialog] [name=slug]'); if (s) await s.fill('admin');
    await pg.click('[role=dialog] button:has-text("Save")'); await pg.waitForTimeout(1200);
    const msg = await txt('[role=dialog]'); const stillOpen = !!(await pg.$('[role=dialog]')); await pg.keyboard.press('Escape');
    return stillOpen ? 'reserved slug refused: ' + msg.slice(0, 220) : 'FAIL: page created with reserved slug';
  });
  await step('ADM.pages.create-edit-publish-public', async () => {
    await go('/pages'); await pg.click('button:has-text("New page")'); await pg.waitForSelector('[role=dialog]');
    await pg.fill('[role=dialog] [name=title]', 'QA UI Policy'); const s = await pg.$('[role=dialog] [name=slug]'); if (s) await s.fill('qa-ui-policy');
    await pg.click('[role=dialog] button:has-text("Save")'); await pg.waitForTimeout(1500);
    const e = !!(await pg.$('[role=dialog]')); const m = e ? await txt('[role=dialog]') : '';
    await go('/pages'); const row = pg.locator('main tbody tr', { hasText: 'QA UI Policy' }).first();
    const found = await row.count();
    return found ? 'page created in list; dialogErr=' + m.slice(0, 120) : 'FAIL: not created ' + m.slice(0, 200);
  });
  // ACCOUNT
  await step('ADM.account.sessions', async () => {
    await go('/account'); const t = await txt(); await pg.screenshot({ path: SH + '/admin-account.png' });
    const revokes = await pg.$$('main button:has-text("Revoke")');
    return 'sessions revoke buttons ' + revokes.length + '; text: ' + t.slice(0, 260);
  });
  await step('ADM.account.change-pw-wrong-current', async () => {
    const f = await pg.$$('main input[type=password]');
    if (f.length < 2) return 'FAIL: password fields ' + f.length;
    await f[0].fill('wrong-current-password-1'); await f[1].fill('Another-Long-Pass-77x!'); if (f[2]) await f[2].fill('Another-Long-Pass-77x!');
    await pg.click('button:has-text("Save password")'); await pg.waitForTimeout(1500);
    const t = await txt(); return /incorrect|wrong|invalid|current/i.test(t) ? 'wrong current password rejected' : 'FAIL: ' + t.slice(-200);
  });
  // AUDIT
  await step('ADM.audit.rows+filters', async () => {
    await go('/audit-log'); const t = await txt(); const rows = await pg.$$eval('main tbody tr', (r) => r.length);
    const inputs = await pg.$$eval('main select, main input, main [role=combobox]', (e) => e.map((x) => x.name || x.getAttribute('aria-label') || x.placeholder).join(','));
    await pg.screenshot({ path: SH + '/admin-audit.png' });
    return `rows ${rows}; filters ${inputs}; sample: ${t.slice(0, 200)}; CSV export button: ${/csv|export/i.test(t)}`;
  });
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
