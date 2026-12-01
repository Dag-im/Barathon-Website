const { chromium } = require('playwright');
const { WEB, API, EMAIL, PW, rec, sleep } = require('./rt-lib');
const SH = '/home/user/Barathon-Website/docs/qa/shots/retest';
(async () => {
  const b = await chromium.launch();
  const pg = await (await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })).newPage();
  const apiErrs = []; pg.on('response', (r) => { if (r.status() >= 400 && /api\/v1/.test(r.url())) apiErrs.push(r.status() + ' ' + r.request().method() + ' ' + r.url().replace(WEB, '').slice(0, 80)); });
  await pg.goto(WEB + '/admin/login'); await pg.fill('input[type=email]', EMAIL); await pg.fill('input[type=password]', PW); await pg.click('button[type=submit]'); await pg.waitForURL(/\/admin(\/)?$/);
  const step = async (id, fn) => { apiErrs.length = 0; try { const r = await fn(); rec(id, r === false || String(r).startsWith('FAIL:') ? 'FAIL' : 'PASS', (typeof r === 'string' ? r : 'ok') + (apiErrs.length ? ' | api errors: ' + apiErrs.join('; ') : '')); } catch (e) { rec(id, 'FAIL', 'exception ' + e.message.split('\n')[0].slice(0, 220) + (apiErrs.length ? ' | api errors: ' + apiErrs.join('; ') : '')); } };
  const go = async (r) => { await pg.goto(WEB + '/admin' + r); await pg.waitForTimeout(1200); };
  const txt = (sel = 'main') => pg.evaluate((s) => (document.querySelector(s) || document.body).innerText.replace(/\s+/g, ' '), sel);
  const badge = () => pg.evaluate(() => (document.querySelector('nav a[href="/admin/messages"], aside a[href="/admin/messages"]') || {}).innerText);
  await step('ADM.messages.actions', async () => {
    const mk = (n) => fetch(API + '/api/v1/public/contact', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: n, email: n.replace(/ /g, '.').toLowerCase() + '@example.com', message: 'Message from ' + n + ' for the inbox actions test.', consent: true, formStartedAt: Date.now() - 9000 }) });
    await mk('Inbox Alpha'); await mk('Inbox Beta');
    await go('/messages');
    const b0 = await badge(); const tabs0 = (await txt()).match(/New \d+ Read \d+ Replied \d+ Archived \d+ Spam \d+/)?.[0];
    await pg.locator('main button', { hasText: 'inbox.alpha@example.com' }).first().click(); await pg.waitForTimeout(1000);
    await pg.click('[role=dialog] button:has-text("Star")'); await pg.waitForTimeout(600);
    await pg.fill('[role=dialog] textarea', 'QA note from admin UI'); await pg.click('[role=dialog] button:has-text("Add note")'); await pg.waitForTimeout(900);
    const noteShown = /QA note from admin UI/.test(await txt('[role=dialog]'));
    await pg.click('[role=dialog] button:has-text("Mark as read")'); await pg.waitForTimeout(900);
    await pg.click('[role=dialog] button:has-text("Mark as replied")'); await pg.waitForTimeout(900);
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(500);
    await go('/messages'); const tabs1 = (await txt()).match(/New \d+ Read \d+ Replied \d+ Archived \d+ Spam \d+/)?.[0]; const b1 = await badge();
    await pg.locator('main button', { hasText: 'inbox.beta@example.com' }).first().click(); await pg.waitForTimeout(1000); await pg.click('[role=dialog] button:has-text("Archive")'); await pg.waitForTimeout(900);
    return `tabs ${tabs0} -> ${tabs1}; sidebar badge ${JSON.stringify(b0)} -> ${JSON.stringify(b1)}; note shown ${noteShown}; beta archived`;
  });
  await step('ADM.messages.spam+archive', async () => {
    await go('/messages'); await pg.locator('main button', { hasText: 'nojs@example.com' }).first().click(); await pg.waitForTimeout(900);
    await pg.click('[role=dialog] button:has-text("Mark as spam")'); await pg.waitForTimeout(1000); await pg.keyboard.press('Escape');
    await go('/messages'); const t = (await txt()).match(/New \d+ Read \d+ Replied \d+ Archived \d+ Spam \d+/)?.[0];
    await pg.click('main [role=tab]:has-text("Spam"), main button:has-text("Spam")'); await pg.waitForTimeout(1000); const sp = /NoJS Visitor/.test(await txt());
    return `tabs ${t}; moved to Spam tab: ${sp}`;
  });
  await step('ADM.dashboard.counts', async () => { await go(''); const t = await txt(); await pg.screenshot({ path: SH + '/admin-dashboard.png' }); return t.slice(0, 350); });
  // SEO panel
  await step('ADM.seo-panel.counters', async () => {
    await go('/products'); await pg.click('button:has-text("New product")'); await pg.waitForSelector('[role=dialog]');
    await pg.fill('[role=dialog] [name="seo.metaTitle"]', 'x'.repeat(80)); await pg.waitForTimeout(500);
    const t = await txt('[role=dialog]'); await pg.screenshot({ path: SH + '/admin-seo-panel.png' });
    const m = t.match(/Search and social.{0,500}/)?.[0];
    return (/80\/60|80 \/ 60|80 characters|Too long|over/i.test(t) ? 'counter warns at 80 chars: ' : 'FAIL: no warning at 80 chars: ') + (m || '').slice(0, 300);
  });
  await step('ADM.seo-panel.focus-keyword', async () => { const t = await txt('[role=dialog]'); return /focus keyword|keyphrase/i.test(t) ? 'focus keyword field present' : 'FAIL: no focus keyword field (checklist 158)'; });
  await step('ADM.unsaved-guard', async () => {
    await pg.fill('[role=dialog] [name=title]', 'Unsaved QA'); await pg.keyboard.press('Escape'); await pg.waitForTimeout(600);
    const d = await pg.evaluate(() => [...document.querySelectorAll('[role=alertdialog],[role=dialog]')].map((x) => x.innerText.replace(/\s+/g, ' ').slice(0, 120)));
    return d.length > 1 || /discard|unsaved/i.test(d.join()) ? 'discard prompt: ' + d.join(' || ') : 'FAIL: dialog closed without unsaved-changes prompt: ' + JSON.stringify(d);
  });
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
