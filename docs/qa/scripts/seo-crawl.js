// Crawl public pages with Chromium; report head metadata, JSON-LD validity, h1 count, console errors, external requests.
const { chromium } = require('playwright');
const BASE = process.env.WEB || 'http://localhost:3100';
const API = process.env.API || 'http://localhost:4010/api/v1';
(async () => {
  const prods = (await (await fetch(`${API}/public/products?pageSize=2`)).json()).data;
  const brands = (await (await fetch(`${API}/public/brands?pageSize=2`)).json()).data;
  const svcs = (await (await fetch(`${API}/public/services`)).json()).data;
  const posts = (await (await fetch(`${API}/public/posts`)).json()).data || [];
  const cats = (await (await fetch(`${API}/public/product-categories`)).json()).data || [];
  const paths = ['/', '/about', '/products', '/brands', '/services', '/contact', '/news', '/faq', '/search?q=pump', '/thank-you', '/does-not-exist',
    `/products/${prods[0].slug}`, `/products/${prods[1].slug}`, `/brands/${brands[0].slug}`, `/services/${svcs[0].slug}`,
    ...(cats[0] ? [`/products/category/${cats[0].slug}`] : []), ...(posts[0] ? [`/news/${posts[0].slug}`] : []), '/products?category=rock-drills&page=2'];
  const browser = await chromium.launch();
  const out = [];
  for (const p of paths) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const errors = [], external = new Set(), failed = [];
    let bytes = 0;
    page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) errors.push(m.type() + ': ' + m.text().slice(0, 200)); });
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message.slice(0, 200)));
    page.on('requestfailed', (r) => failed.push(r.url().slice(0, 120)));
    page.on('response', async (r) => { try { const l = r.headers()['content-length']; if (l) bytes += +l; } catch {} const u = new URL(r.url()); if (u.origin !== BASE) external.add(u.origin); if (r.status() >= 400) failed.push(r.status() + ' ' + r.url().slice(0, 120)); });
    const resp = await page.goto(BASE + p, { waitUntil: 'networkidle' });
    const d = await page.evaluate(() => {
      const q = (s) => document.querySelector(s);
      const meta = (n) => q(`meta[name="${n}"]`)?.content ?? null;
      const prop = (n) => q(`meta[property="${n}"]`)?.content ?? null;
      const ld = [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => { try { const j = JSON.parse(s.textContent); return j['@type'] || (j['@graph'] || []).map((x) => x['@type']).join('+'); } catch (e) { return 'INVALID_JSON'; } });
      return { title: document.title, desc: meta('description'), robots: meta('robots'), canonical: q('link[rel=canonical]')?.href ?? null, ogTitle: prop('og:title'), ogImage: prop('og:image'), ogType: prop('og:type'), twitter: meta('twitter:card'), h1: [...document.querySelectorAll('h1')].map((h) => h.textContent.trim().slice(0, 60)), ld, lang: document.documentElement.lang, imgsNoAlt: [...document.images].filter((i) => !i.hasAttribute('alt')).length, imgs: document.images.length, hasXyber: /xyberlabs/i.test(document.documentElement.outerHTML), credit: /Developed by Dagim Meseret/.test(document.body.innerText), brokenImgs: [...document.images].filter((i) => i.complete && i.naturalWidth === 0).length, scrollW: document.documentElement.scrollWidth, vw: innerWidth };
    });
    out.push({ path: p, status: resp.status(), bytes, ...d, errors: errors.slice(0, 5), external: [...external], failed: failed.slice(0, 5) });
    await ctx.close();
  }
  await browser.close();
  console.log(JSON.stringify(out, null, 1));
})();
