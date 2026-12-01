const { chromium } = require('playwright'); const { WEB, rec } = require('./rt-lib');
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }); const pg = await ctx.newPage();
  await pg.goto(WEB + '/products/montabert', { waitUntil: 'load' }); await pg.waitForTimeout(1500);
  const ex = await pg.$('button[aria-label*="xpand" i], button[aria-label*="ullscreen" i], button[aria-label*="ightbox" i], button[aria-label*="enlarge" i]');
  if (ex) { await ex.click(); await pg.waitForTimeout(600); const open = !!(await pg.$('[role=dialog]')); await pg.keyboard.press('ArrowRight'); await pg.keyboard.press('Escape'); await pg.waitForTimeout(400); rec('F.38', open ? 'PASS' : 'FAIL', 'lightbox via expand button: ' + open + '; click on the image itself does not open it; focus after Esc: ' + (await pg.evaluate(() => (document.activeElement.getAttribute('aria-label') || document.activeElement.tagName)))); } else rec('F.38', 'FAIL', 'no expand button');
  const audit = async (path, w) => {
    const c2 = await b.newContext({ viewport: { width: w, height: 900 }, deviceScaleFactor: 1 }); const p = await c2.newPage(); await p.goto(WEB + path, { waitUntil: 'load' }); await p.waitForTimeout(1200);
    const d = await p.evaluate(() => {
      const root = getComputedStyle(document.documentElement); const body = getComputedStyle(document.body);
      const h1 = document.querySelector('h1'); const h1s = h1 && getComputedStyle(h1);
      const fam = (e) => e && getComputedStyle(e).fontFamily.split(',')[0].replace(/"/g, '');
      const radii = new Set(); let big = []; document.querySelectorAll('*').forEach((e) => { const r = parseFloat(getComputedStyle(e).borderTopLeftRadius); if (r > 6 && r < 999 && !/avatar|rounded-full/.test(e.className?.toString())) big.push((e.tagName + '.' + (e.className?.toString() || '').slice(0, 30)) + ':' + r); });
      const grads = [...document.querySelectorAll('*')].filter((e) => /gradient/.test(getComputedStyle(e).backgroundImage)).map((e) => (e.className?.toString() || e.tagName).slice(0, 40));
      const bdf = [...document.querySelectorAll('*')].filter((e) => { const s = getComputedStyle(e); return (s.backdropFilter && s.backdropFilter !== 'none'); }).map((e) => e.tagName + '.' + (e.className?.toString() || '').slice(0, 30));
      return { primary: root.getPropertyValue('--primary').trim(), bg: body.backgroundColor, color: body.color, bodyFont: fam(document.body), h1Font: fam(h1), h1Size: h1s && h1s.fontSize + '/' + h1s.lineHeight + ' w' + h1s.fontWeight, btnFont: fam(document.querySelector('button, a[class*=btn]')), hScroll: document.documentElement.scrollWidth > document.documentElement.clientWidth, bigRadius: big.slice(0, 5), grads: grads.slice(0, 6), bdf: bdf.slice(0, 4), container: (() => { const c = document.querySelector('.container-site, main > div'); return c && Math.round(c.getBoundingClientRect().width) + 'px'; })(), footerBg: getComputedStyle(document.querySelector('footer')).backgroundColor };
    });
    await c2.close(); return d;
  };
  rec('D.1-4-tokens-fonts-1440', 'INFO', '/ @1440: ' + JSON.stringify(await audit('/', 1440)));
  rec('D.4-390', 'INFO', '/about @390: ' + JSON.stringify(await audit('/about', 390)));
  rec('D.4-1440-about', 'INFO', '/about @1440: ' + JSON.stringify(await audit('/about', 1440)));
  // css grep for hues
  const css = await (async () => { const h = await (await fetch(WEB + '/')).text(); const links = [...h.matchAll(/href="(\/_next\/static\/css\/[^"]+)"/g)].map((m) => m[1]); let all = ''; for (const l of links) all += await (await fetch(WEB + l)).text(); return all; })();
  const purple = css.match(/#(?:[89a-f][0-9a-f]){1}(?:[0-9a-f]{2}){0}[0-9a-f]{4}/gi); const grad = (css.match(/gradient\([^)]{0,80}/g) || []).slice(0, 5);
  rec('D.6-css', 'INFO', 'gradient strings in built CSS: ' + JSON.stringify(grad) + '; css bytes ' + css.length + '; contains --color-primary ' + /2f447d/i.test(css) + '; fonts families in CSS: ' + JSON.stringify([...new Set((css.match(/font-family:\s*[^;}{]{0,50}/g) || []))].slice(0, 6)));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
