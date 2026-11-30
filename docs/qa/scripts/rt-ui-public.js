// Public site UI checks (Playwright, Chromium). Frontend checklist A, B and design items.
const { chromium } = require('playwright');
const { WEB, rec } = require('./rt-lib');
const SH = '/home/user/Barathon-Website/docs/qa/shots/retest';
const T = (id, c, ev) => rec(id, c ? 'PASS' : 'FAIL', ev);
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const pg = await ctx.newPage();
  const reqs = [];
  pg.on('request', (r) => reqs.push(r.url()));
  const errs = [];
  pg.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 150)); });
  pg.on('pageerror', (e) => errs.push('PE ' + e.message.slice(0, 150)));
  await pg.goto(WEB + '/', { waitUntil: 'load' });
  const hdr = await pg.evaluate(() => ({
    nav: [...document.querySelectorAll('header nav a')].map((a) => a.textContent.trim()),
    cta: !!([...document.querySelectorAll('header a')].find((a) => /let.s talk/i.test(a.textContent))),
  }));
  T('F.1', hdr.nav.join('|').includes('Home') && hdr.cta, JSON.stringify(hdr));
  await pg.keyboard.press('Tab');
  const sk = await pg.evaluate(() => ({ t: document.activeElement.textContent.trim(), href: document.activeElement.getAttribute('href') }));
  await pg.keyboard.press('Enter');
  const fm = await pg.evaluate(() => document.activeElement.tagName + '#' + document.activeElement.id);
  T('F.2', /skip/i.test(sk.t), JSON.stringify(sk) + ' after Enter focus=' + fm);
  await pg.hover('header >> text=Products');
  await pg.waitForTimeout(500);
  const mega = await pg.evaluate(() => document.body.innerText.match(/Categories|Brands|Featured/g));
  await pg.screenshot({ path: SH + '/megamenu.png', clip: { x: 0, y: 0, width: 1440, height: 520 } });
  T('F.3a', mega && mega.length >= 2, 'mega-menu words ' + JSON.stringify(mega));
  await pg.keyboard.press('Escape');
  await pg.waitForTimeout(300);
  const stillOpen = await pg.evaluate(() => !!document.querySelector('[data-radix-navigation-menu-viewport][data-state=open]'));
  T('F.3b', !stillOpen, 'closed with Esc: ' + !stillOpen);
  await pg.mouse.click(700, 500);
  await pg.keyboard.press('/');
  await pg.waitForTimeout(400);
  const dlg = await pg.$('[role=dialog], [cmdk-root]');
  let sr = 'no dialog';
  if (dlg) {
    await pg.keyboard.type('mont', { delay: 40 });
    const t0 = Date.now();
    await pg.waitForFunction(() => /Montabert/.test((document.querySelector('[role=dialog]') || {}).innerText || ''), { timeout: 3000 }).catch(() => {});
    sr = (Date.now() - t0) + 'ms ' + /Montabert/.test(await pg.evaluate(() => (document.querySelector('[role=dialog]') || {}).innerText || ''));
    await pg.keyboard.press('Enter');
    await pg.waitForTimeout(1500);
    sr += ' -> ' + pg.url();
  }
  T('F.5', /true/.test(sr) && /montabert/i.test(sr), sr);
  await pg.goto(WEB + '/', { waitUntil: 'load' });
  const ft = await pg.evaluate(() => {
    const f = document.querySelector('footer');
    return { credit: /Developed by\s*Dagim Meseret/.test(f.innerText), tel: f.querySelectorAll('a[href^="tel:"]').length, mail: f.querySelectorAll('a[href^="mailto:"]').length, addr: /Bole Road, Wollo Sefer/.test(f.innerText) && /62716/.test(f.innerText), prods: f.querySelectorAll('a[href^="/products/"]').length, xy: /xyberlabs/i.test(document.documentElement.outerHTML), copy: (f.innerText.match(/©[^\n]*/) || [])[0] };
  });
  T('F.6', ft.credit && !ft.xy, JSON.stringify(ft));
  T('F.7', ft.tel === 3 && ft.mail >= 1 && ft.addr, 'tel=' + ft.tel + ' mail=' + ft.mail + ' addr=' + ft.addr);
  T('F.8', ft.prods === 5, 'footer product links ' + ft.prods);
  await pg.click('header >> text=/let.s talk/i');
  await pg.waitForLoadState();
  T('F.9', /\/contact/.test(pg.url()), pg.url());
  await pg.goto(WEB + '/products/montabert', { waitUntil: 'load' });
  const bc = await pg.evaluate(() => ({ cur: (document.querySelector('[aria-current=page]') || {}).textContent, n: document.querySelectorAll('nav[aria-label*=readcrumb i] li').length }));
  T('F.10', bc.cur && bc.n >= 3, JSON.stringify(bc));
  const mctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  const mp = await mctx.newPage();
  await mp.goto(WEB + '/', { waitUntil: 'load' });
  const hb = await mp.$('button[aria-label*="enu" i]');
  if (hb) {
    await hb.click();
    await mp.waitForTimeout(500);
    const d = await mp.evaluate(() => ({ dlg: !!document.querySelector('[role=dialog]'), txt: ((document.querySelector('[role=dialog]') || {}).innerText || '').slice(0, 160) }));
    T('F.4', d.dlg, JSON.stringify(d));
    await mp.screenshot({ path: SH + '/mobile-nav.png' });
    await mp.keyboard.press('Escape');
  } else rec('F.4', 'FAIL', 'no hamburger');
  const small = await mp.evaluate(() => [...document.querySelectorAll('a,button,input,select,textarea')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (r.height < 40 || r.width < 40) && getComputedStyle(e).visibility !== 'hidden'; }).slice(0, 12).map((e) => ((e.textContent || e.getAttribute('aria-label') || e.tagName).trim().slice(0, 24)) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height)));
  T('D.37', small.length === 0, 'home@390 targets under 40px: ' + JSON.stringify(small));
  await mctx.close();
  await pg.goto(WEB + '/', { waitUntil: 'load' });
  reqs.length = 0;
  await pg.reload({ waitUntil: 'load' }); await pg.waitForTimeout(1500);
  const hero = await pg.evaluate(() => ({ counter: /01\s*\/\s*0?8|1\/8/.test(document.body.innerText), pause: /pause/i.test(document.body.innerText), h1: (document.querySelector('h1') || {}).textContent, live: !!document.querySelector('[aria-live]') }));
  T('F.13', hero.counter && hero.pause, JSON.stringify(hero));
  const first = await pg.evaluate(() => (document.body.innerText.match(/\d\d \/ \d\d/) || [])[0]);
  const rail = await pg.$$('main >> text=Air Compressor >> visible=true');
  if (rail[0]) { await rail[0].click(); await pg.waitForTimeout(600); }
  const second = await pg.evaluate(() => (document.body.innerText.match(/\d\d \/ \d\d/) || [])[0]);
  T('F.14', first !== second, 'counter ' + first + ' -> ' + second + '; aria-live=' + hero.live);
  const marq = await pg.evaluate(() => { const m = document.querySelector('[class*=marquee]'); return m ? getComputedStyle(m).animationName : null; });
  rec('F.15', 'INFO', 'marquee animationName=' + marq);
  const bl = await pg.$('a[href^="/brands/"]');
  T('F.16', !!bl, 'brand link on home ' + (bl ? await bl.getAttribute('href') : null));
  const learn = await pg.$$eval('a', (as) => as.filter((a) => /learn more/i.test(a.textContent)).map((a) => a.getAttribute('href')));
  T('F.17', learn.includes('/about'), 'learn more -> ' + learn);
  const ytAll = reqs.filter((u) => /youtube\.com|youtube-nocookie/.test(u));
  const ytimg = reqs.filter((u) => /ytimg/.test(u));
  T('F.18a', ytAll.length === 0, 'requests to youtube.com/nocookie before click: ' + (ytAll.join() || 'none') + '; ytimg poster requests: ' + ytimg.length);
  const play = await pg.$('button[aria-label*="lay" i]');
  if (play) {
    await play.click();
    await pg.waitForTimeout(1500);
    const ifr = await pg.$$eval('iframe', (f) => f.map((x) => x.src + ' | title=' + x.title));
    T('F.18b', ifr.some((s) => /youtube-nocookie\.com\/embed\//.test(s)), 'iframes after click: ' + JSON.stringify(ifr));
  } else rec('F.18b', 'FAIL', 'no play button');
  const sv = await pg.$$eval('a[href^="/services/"]', (a) => a.map((x) => x.getAttribute('href')));
  T('F.19', sv.length >= 2, JSON.stringify([...new Set(sv)]));
  rec('F.console', errs.length ? 'FAIL' : 'PASS', 'console errors: ' + JSON.stringify(errs.slice(0, 5)));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
