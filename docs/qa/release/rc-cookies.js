// Production cookie names (COOKIE_SECURE=true: __Host-/__Secure- prefixes) through the real web and API, in Chromium on localhost.
const { chromium } = require('/home/user/Barathon-Website/apps/web/node_modules/@playwright/test');
const { rec, WEB, EMAIL, PW } = require('./rc-lib');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome' }); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } }); const pg = await ctx.newPage();
  const errs = []; pg.on('response', (r) => { if (r.status() >= 400 && /api\/v1/.test(r.url())) errs.push(r.status() + ' ' + r.request().method() + ' ' + r.url().replace(WEB, '').slice(0, 80)); });
  try {
    await pg.goto(WEB + '/admin/login'); await pg.fill('input[type=email], input[name=email]', EMAIL); await pg.fill('input[type=password]', PW); await pg.click('button[type=submit]'); await pg.waitForURL(/\/admin(\/)?$/, { timeout: 15000 });
    const names = (await ctx.cookies()).map((c) => `${c.name}[secure=${c.secure},httpOnly=${c.httpOnly},path=${c.path},sameSite=${c.sameSite}]`);
    await pg.goto(WEB + '/admin/messages'); await pg.waitForTimeout(1500);
    const row = pg.locator('main tr, main [role=row], main li').filter({ hasText: /@/ }).first(); let mutation = 'no message row';
    if (await row.count()) { await row.click(); await pg.waitForTimeout(1500); mutation = 'opened a message (PATCH with CSRF) errors=' + JSON.stringify(errs); }
    await pg.reload(); await pg.waitForTimeout(1000); const stillIn = !/login/.test(pg.url());
    await pg.goto(WEB + '/admin/settings'); await pg.waitForTimeout(1500); const settingsOk = !/login/.test(pg.url());
    rec('COOKIES.prefixed', names.some((n) => n.startsWith('__Host-bt_at')) && stillIn && settingsOk && !errs.some((e) => /^40[13]/.test(e)) ? 'PASS' : 'FAIL', `cookies: ${names.join(' ')}; ${mutation}; reload keeps session=${stillIn}; settings=${settingsOk}; api errors=${JSON.stringify(errs)}`);
  } catch (e) { rec('COOKIES.prefixed', 'FAIL', e.message.split('\n')[0] + ' errs=' + JSON.stringify(errs)); await pg.screenshot({ path: __dirname + '/cookies-fail.png' }); }
  await b.close();
})();
