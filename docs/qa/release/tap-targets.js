// Tap-target measurement on the public page types at a 390 px mobile viewport (and 1440 px for comparison).
// Usage: node tap-targets.js <web origin> <api origin> [out.json]
// Lists every visible interactive element whose box is smaller than 44 px in height (WCAG 2.2 target size 2.5.8 asks
// 24 px; the 44 px goal is the design target). Elements are reported with their tag, text, box and whether they sit in
// running text (inline links), so inline links and controls can be told apart. Read-only: it creates no content.
const fs = require('fs');
const path = require('path');
const { chromium } = require(path.join(__dirname, '..', '..', '..', 'apps', 'web', 'node_modules', '@playwright', 'test'));

const WEB = process.argv[2] || 'http://localhost:5400';
const API = process.argv[3] || 'http://localhost:5300';
const OUT = process.argv[4];

async function apiJson(p) {
  const res = await fetch(`${API}/api/v1${p}`);
  if (!res.ok) throw new Error(`${p} -> ${res.status}`);
  return res.json();
}
const list = (x) => (Array.isArray(x) ? x : x.data);

(async () => {
  const [products, categories, brands, services, posts, faqs] = await Promise.all([
    apiJson('/public/products?pageSize=1').then(list),
    apiJson('/public/product-categories').then(list),
    apiJson('/public/brands?pageSize=1').then(list),
    apiJson('/public/services').then(list),
    apiJson('/public/posts?pageSize=1').then(list).catch(() => []),
    apiJson('/public/faqs').then(list).catch(() => []),
  ]);
  const pages = [
    '/',
    '/about',
    '/products',
    `/products/${products[0].slug}`,
    `/products/category/${categories[0].slug}`,
    '/brands',
    `/brands/${brands[0].slug}`,
    '/services',
    `/services/${services[0].slug}`,
    '/news',
    ...(posts[0] ? [`/news/${posts[0].slug}`] : []),
    '/faq',
    '/contact',
    '/search?q=drill',
    '/privacy-policy',
  ];

  const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome' });
  const rows = [];
  try {
    for (const vp of [{ name: 'mobile', width: 390, height: 844 }, { name: 'desktop', width: 1440, height: 900 }]) {
      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, isMobile: vp.name === 'mobile', hasTouch: vp.name === 'mobile' });
      const page = await context.newPage();
      for (const p of pages) {
        const response = await page.goto(WEB + p, { waitUntil: 'networkidle' }).catch(() => null);
        const status = response ? response.status() : 0;
        const found = await page.evaluate(() => {
          const selector = 'a[href], button, input:not([type=hidden]), select, textarea, summary, [role=button], [role=link], [role=tab], [role=menuitem], [role=checkbox]';
          const out = [];
          for (const el of document.querySelectorAll(selector)) {
            const style = getComputedStyle(el);
            if (style.display === 'none' || style.visibility === 'hidden') continue;
            const own = el.getBoundingClientRect();
            if (own.width === 0 || own.height === 0) continue;
            // Off-screen fields (the contact form's honeypot sits at left: -9999px) are not visible, so they are not targets.
            if (own.right <= 0 || own.left >= window.innerWidth) continue;
            // Skip visually hidden helpers (sr-only).
            if (own.width <= 1 && own.height <= 1) continue;
            // A stretched link (after:absolute after:inset-0, used by cards) is tapped over its containing block.
            let box = own;
            if (getComputedStyle(el, '::after').position === 'absolute') {
              let anc = el.parentElement;
              while (anc && getComputedStyle(anc).position === 'static') anc = anc.parentElement;
              if (anc) box = anc.getBoundingClientRect();
            }
            const label = (el.getAttribute('aria-label') || el.innerText || el.getAttribute('value') || el.getAttribute('title') || el.getAttribute('href') || el.name || '').trim().replace(/\s+/g, ' ').slice(0, 60);
            // Inline link: an <a> whose parent is running text (a paragraph, list item or heading), not a control row.
            const parent = el.parentElement;
            const inProse = el.tagName === 'A' && !!parent && ['P', 'LI', 'TD', 'DD', 'BLOCKQUOTE', 'H1', 'H2', 'H3', 'H4'].includes(parent.tagName) && parent.closest('[class*="prose"], article, main') !== null;
            // The label of a checkbox or radio is its tap target as well.
            const wrapper = el.closest('label');
            const wrapperBox = wrapper ? wrapper.getBoundingClientRect() : null;
            out.push({
              tag: el.tagName.toLowerCase(),
              type: el.getAttribute('type') || '',
              label,
              w: Math.round(box.width * 10) / 10,
              h: Math.round(box.height * 10) / 10,
              inProse,
              wrapperH: wrapperBox ? Math.round(wrapperBox.height * 10) / 10 : null,
              classes: (el.getAttribute('class') || '').slice(0, 80),
            });
          }
          return out;
        });
        const small = found.filter((e) => e.h < 44 && !(e.wrapperH !== null && e.wrapperH >= 44));
        rows.push({ viewport: vp.name, page: p, status, total: found.length, under44: small.length, under24: small.filter((e) => e.h < 24).length, items: small });
      }
      await context.close();
    }
  } finally {
    await browser.close();
  }

  for (const r of rows) {
    const flag = r.under44 ? `${r.under44} under 44px` : 'all 44px+';
    console.log(`${r.viewport.padEnd(7)} ${String(r.status).padEnd(4)} ${r.page.padEnd(42)} total ${String(r.total).padStart(3)}  ${flag}${r.under24 ? `  (${r.under24} under 24px)` : ''}`);
  }
  const mobile = rows.filter((r) => r.viewport === 'mobile');
  const worst = mobile.flatMap((r) => r.items.map((i) => ({ page: r.page, ...i })));
  const controls = worst.filter((i) => !i.inProse);
  console.log(`\nmobile 390 px: ${worst.length} elements under 44px in total, ${controls.length} controls (not inline prose links), ${worst.length - controls.length} inline prose links`);
  const seen = new Map();
  for (const i of worst) {
    const key = `${i.tag} ${i.type} ${i.label} ${i.w}x${i.h} inProse=${i.inProse}`;
    if (!seen.has(key)) seen.set(key, { ...i, pages: [] });
    seen.get(key).pages.push(i.page);
  }
  for (const [key, v] of seen) console.log(`  ${key}  [${v.pages.length} page(s): ${v.pages.slice(0, 3).join(', ')}${v.pages.length > 3 ? ', ...' : ''}]`);
  if (OUT) fs.writeFileSync(OUT, JSON.stringify(rows, null, 2));
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
