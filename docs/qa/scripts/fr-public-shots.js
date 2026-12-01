// Responsive screenshots + a11y (axe-core from /tmp/rt/axe) + layout metrics for every public page type at 1440 and 390
const { chromium } = require('playwright'); const fs = require('fs'); const { WEB, rec } = require('./fr-lib');
const SH = '/home/user/Barathon-Website/docs/qa/shots/final'; const axeSrc = fs.readFileSync('/tmp/rt/axe/node_modules/axe-core/axe.min.js', 'utf8');
const pages = { home: '/', about: '/about', products: '/products', 'product-detail': '/products/furukawa-rock-drills', category: '/products/category/rock-drills', brands: '/brands', 'brand-detail': '/brands/montabert', services: '/services', 'service-detail': '/services/parts-and-accessories', contact: '/contact', news: '/news', 'news-article': '/news/qa-scheduled-post', faq: '/faq', search: '/search?q=drill', 'not-found': '/does-not-exist', 'thank-you': '/thank-you' };
(async () => {
  const b = await chromium.launch(); const out = {};
  for (const [vw, w, h] of [['1440', 1440, 900], ['390', 390, 844]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 }); const pg = await ctx.newPage();
    for (const [name, path] of Object.entries(pages)) {
      const errs = [], bad = []; const onc = (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 100)); }; const onr = (r) => { if (r.status() >= 400 && !/youtube|ytimg/.test(r.url())) bad.push(r.status() + ' ' + r.url().replace(WEB, '').slice(0, 80)); };
      pg.on('console', onc); pg.on('response', onr);
      await pg.goto(WEB + path, { waitUntil: 'networkidle' }).catch(() => {}); await pg.waitForTimeout(900);
      const m = await pg.evaluate(() => {
        const de = document.documentElement; const hs = [...document.querySelectorAll('h1,h2,h3,h4,h5,h6')].map((h) => +h.tagName[1]); let skip = 0; for (let i = 1; i < hs.length; i++) if (hs[i] > hs[i - 1] + 1) skip++;
        const small = [...document.querySelectorAll('a,button,input,select,textarea,[role=button]')].filter((e) => { const r = e.getBoundingClientRect(); const cs = getComputedStyle(e); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && (r.height < 44 || r.width < 44) && !(e.closest('p,li') && e.tagName === 'A' && getComputedStyle(e).display === 'inline') && r.width > 2; }).map((e) => (e.getAttribute('aria-label') || e.textContent.trim() || e.tagName).slice(0, 25) + ' ' + Math.round(e.getBoundingClientRect().width) + 'x' + Math.round(e.getBoundingClientRect().height));
        return { overflowX: de.scrollWidth > de.clientWidth + 1, scrollW: de.scrollWidth, h1: document.querySelectorAll('h1').length, headingSkips: skip, noAlt: [...document.querySelectorAll('img')].filter((i) => !i.hasAttribute('alt')).length, smallTargets: small.length, smallSample: small.slice(0, 5), title: document.title };
      });
      await pg.addScriptTag({ content: axeSrc }); const ax = await pg.evaluate(async () => { const r = await window.axe.run(document, { resultTypes: ['violations'] }); return r.violations.map((v) => v.id + '(' + v.impact + ',' + v.nodes.length + ')'); });
      await pg.screenshot({ path: `${SH}/pub-${vw}-${name}.png`, fullPage: true });
      pg.off('console', onc); pg.off('response', onr);
      out[vw + ' ' + name] = { ...m, axe: ax, consoleErrors: errs, failed: bad };
      console.log(vw, name.padEnd(15), 'overflowX=' + m.overflowX, 'h1=' + m.h1, 'skips=' + m.headingSkips, 'noAlt=' + m.noAlt, 'small=' + m.smallTargets, 'axe=' + ax.join(','), 'errs=' + errs.length, 'failed=' + bad.join(';'));
    }
    await ctx.close();
  }
  fs.writeFileSync('/home/user/Barathon-Website/docs/qa/final/public-metrics.json', JSON.stringify(out, null, 1)); await b.close();
})();
