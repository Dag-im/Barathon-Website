// UI checks with Playwright against the production web: F6 slug conflict message, F9 theme persistence + favicon, F10 empty page publish message.
const { chromium } = require('/home/user/Barathon-Website/apps/web/node_modules/@playwright/test');
const { rec, Client, sleep, WEB, EMAIL, PW } = require('./rc-lib');
const SH = '/home/user/Barathon-Website/docs/qa/release';
(async () => {
  const api = new Client(); await api.login();
  const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome' }); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }); const pg = await ctx.newPage();
  const created = [];
  try {
    await pg.goto(WEB + '/admin/login'); await pg.fill('input[type=email], input[name=email]', EMAIL); await pg.fill('input[type=password]', PW); await pg.click('button[type=submit]'); await pg.waitForURL(/\/admin(\/)?$/);
    // ---- F6
    const slug = 'qa-rc-slug-' + Date.now();
    const cat = await api.call('POST', '/api/v1/admin/product-categories', { name: 'QA RC first', slug }); const cid = (cat.j.data ?? cat.j).id; created.push(['product-categories', cid]);
    const del = await api.call('DELETE', `/api/v1/admin/product-categories/${cid}`);
    const dup = await api.call('POST', '/api/v1/admin/product-categories', { name: 'QA RC second', slug });
    rec('F6.api', dup.s === 409 && dup.j.code === 'SLUG_TAKEN' ? 'PASS' : 'FAIL', `soft-delete=${del.s} duplicate create=${dup.s} ${dup.j.code} "${dup.j.message}"`);
    await pg.goto(WEB + '/admin/product-categories'); await pg.waitForTimeout(1500);
    await pg.locator('main button, main a').filter({ hasText: /^(New|Add|Create)/ }).first().click(); await pg.waitForSelector('[role=dialog]');
    const dlg = pg.locator('[role=dialog]').last();
    await dlg.locator('[name="name"]').first().fill('QA RC second'); const sl = dlg.locator('[name="slug"]').first(); if (await sl.count()) await sl.fill(slug);
    await dlg.locator('button').filter({ hasText: /^(Create|Save)/ }).last().click(); await pg.waitForTimeout(2000);
    const txt = (await pg.locator('[role=dialog], [role=status], [role=alert], [data-sonner-toast], li[data-sonner-toast]').allInnerTexts()).join(' | ');
    await pg.screenshot({ path: SH + '/f6-slug-conflict.png' });
    rec('F6.ui', /slug is already used|already used|in the trash/i.test(txt) && !/changed elsewhere/i.test(txt) ? 'PASS' : 'FAIL', 'visible text: ' + txt.replace(/\s+/g, ' ').slice(0, 300));
    await pg.keyboard.press('Escape');
    // ---- F9
    await pg.goto(WEB + '/admin'); await pg.getByRole('button', { name: 'Dark theme' }).first().click(); await pg.waitForTimeout(300);
    const dark1 = await pg.evaluate(() => document.documentElement.classList.contains('dark')); await pg.reload(); await pg.waitForTimeout(800);
    const dark2 = await pg.evaluate(() => document.documentElement.classList.contains('dark'));
    await pg.goto(WEB + '/'); const pubDark = await pg.evaluate(() => document.documentElement.classList.contains('dark'));
    await pg.goto(WEB + '/admin'); await pg.getByRole('button', { name: 'Light theme' }).first().click(); await pg.reload(); await pg.waitForTimeout(500);
    const light = await pg.evaluate(() => !document.documentElement.classList.contains('dark'));
    const fav = await fetch(WEB + '/favicon.ico'); const favb = await fav.arrayBuffer();
    const home = await (await fetch(WEB + '/')).text(); const iconLinks = (home.match(/<link[^>]+rel="[^"]*icon[^"]*"[^>]*>/g) || []).join(' ');
    rec('F9.theme', dark1 && dark2 && !pubDark && light ? 'PASS' : 'FAIL', `dark after click=${dark1}, after reload=${dark2}, public site dark=${pubDark}, light restored after reload=${light}`);
    rec('F9.favicon', fav.status === 200 && /icon|octet-stream/.test(fav.headers.get('content-type') || '') && favb.byteLength > 100 ? 'PASS' : 'FAIL', `GET /favicon.ico ${fav.status} ${fav.headers.get('content-type')} ${favb.byteLength} bytes; head links: ${iconLinks.slice(0, 200)}`);
    // ---- F10
    const pgd = await api.call('POST', '/api/v1/admin/pages', { title: 'QA RC empty page', slug: 'qa-rc-empty-' + Date.now() }); const pid = (pgd.j.data ?? pgd.j).id; created.push(['pages', pid]);
    const apiPub = await api.call('POST', `/api/v1/admin/pages/${pid}/publish`);
    rec('F10.api', apiPub.s === 422 && apiPub.j.code === 'PAGE_EMPTY' ? 'PASS' : 'FAIL', `${apiPub.s} ${apiPub.j.code} "${apiPub.j.message}"`);
    await pg.goto(WEB + '/admin/pages'); await pg.waitForTimeout(1500);
    await pg.locator('tr, li, [role=row]').filter({ hasText: 'QA RC empty page' }).first().waitFor();
    const row = pg.locator('tr, [role=row]').filter({ hasText: 'QA RC empty page' }).first();
    const pubBtn = row.getByRole('button', { name: /publish/i }).first();
    let clicked = false;
    if (await pubBtn.count()) { await pubBtn.click(); clicked = true; } else { await row.locator('button').last().click(); await pg.getByRole('menuitem', { name: /^publish/i }).click(); clicked = true; }
    await pg.waitForTimeout(1200);
    const alertTxt = (await pg.locator('[role=status], [role=alert], [data-sonner-toast], [role=alertdialog], [role=dialog]').allInnerTexts()).join(' | ');
    await pg.screenshot({ path: SH + '/f10-empty-publish.png' });
    rec('F10.ui', /at least one visible section/i.test(alertTxt) ? 'PASS' : 'FAIL', `clicked=${clicked} visible text: ${alertTxt.replace(/\s+/g, ' ').slice(0, 300)}`);
  } catch (e) { rec('UI.exception', 'FAIL', e.message.split('\n')[0]); await pg.screenshot({ path: SH + '/ui-exception.png' }).catch(() => {}); }
  finally {
    for (const [res, id] of created) { const d = await api.call('DELETE', `/api/v1/admin/${res}/${id}`); const p = await api.call('DELETE', `/api/v1/admin/${res}/${id}/purge`); console.log('cleanup', res, d.s, p.s); }
    await b.close();
  }
})();
