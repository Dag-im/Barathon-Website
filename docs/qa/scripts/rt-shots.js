const { chromium } = require('playwright'); const { WEB, API } = require('./rt-lib');
const out = process.env.OUT || '/home/user/Barathon-Website/docs/qa/shots/retest';
(async () => {
  const A = API + '/api/v1/public'; const j = async (p) => (await fetch(A + p)).json();
  const prods = (await j('/products')).data, brands = (await j('/brands')).data, svcs = (await j('/services')).data;
  const pages = { home: '/', about: '/about', products: '/products', 'product-detail': '/products/' + prods[0].slug, brands: '/brands', 'brand-detail': '/brands/' + brands[0].slug, services: '/services', 'service-detail': '/services/' + svcs[0].slug, contact: '/contact', news: '/news', faq: '/faq', search: '/search?q=drill', '404': '/does-not-exist' };
  const b = await chromium.launch();
  const overflow = {};
  for (const [w, h, tag] of [[1440, 900, 'd'], [390, 844, 'm']]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 }); const pg = await ctx.newPage();
    for (const [n, p] of Object.entries(pages)) {
      await pg.goto(WEB + p, { waitUntil: 'networkidle' }); await pg.waitForTimeout(600);
      await pg.screenshot({ path: `${out}/${n}-${tag}.png`, fullPage: true });
      overflow[n + '-' + tag] = await pg.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, h: document.documentElement.scrollHeight }));
    }
    await ctx.close();
  }
  await b.close(); console.log(JSON.stringify(overflow));
})();
