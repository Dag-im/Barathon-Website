// SEO crawl of server-rendered HTML (no JS): title, description, canonical, og/twitter, h1 count, JSON-LD validity and duplicates, headers
const { WEB, API, rec } = require('./rt-lib');
const A = API + '/api/v1/public';
const j = async (p) => (await fetch(A + p)).json();
function parse(html) {
  const m = (re) => (html.match(re) || [])[1] ?? null;
  const metas = {}; for (const x of html.matchAll(/<meta\s+([^>]*?)\/?>/g)) { const at = x[1]; const k = (at.match(/(?:name|property)="([^"]+)"/) || [])[1]; const c = (at.match(/content="([^"]*)"/) || [])[1]; if (k) (metas[k] ||= []).push(c); }
  const ld = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((x) => x[1]);
  const lds = ld.map((t) => { try { const o = JSON.parse(t); return { ok: true, o, raw: t }; } catch { return { ok: false, raw: t }; } });
  const types = []; for (const l of lds) if (l.ok) { const arr = Array.isArray(l.o) ? l.o : l.o['@graph'] || [l.o]; for (const n of arr) types.push(n['@type']); }
  return { title: m(/<title>([^<]*)<\/title>/), desc: metas.description?.[0] ?? null, robots: metas.robots?.[0] ?? null, canonical: m(/<link rel="canonical" href="([^"]+)"/), ogTitle: metas['og:title']?.[0], ogDesc: metas['og:description']?.[0], ogImage: metas['og:image']?.[0], ogUrl: metas['og:url']?.[0], twCard: metas['twitter:card']?.[0], twImage: metas['twitter:image']?.[0], h1: (html.match(/<h1[\s>]/g) || []).length, ldCount: ld.length, ldValid: lds.every((l) => l.ok), types, dupTypes: types.filter((t, i) => types.indexOf(t) !== i), unescapedLt: lds.some((l) => /</.test(l.raw)), lang: m(/<html[^>]*lang="([^"]+)"/), hreflang: /hreflang/.test(html) };
}
(async () => {
  const prods = (await j('/products?pageSize=3')).data, brands = (await j('/brands')).data, svcs = (await j('/services')).data, cats = (await j('/product-categories')).data || [], posts = (await j('/posts')).data || [];
  const paths = ['/', '/about', '/products', '/brands', '/services', '/contact', '/news', '/faq', '/search?q=drill', '/thank-you', '/products?country=japan', '/products?q=air', '/products?page=2', '/does-not-exist', ...prods.map((p) => '/products/' + p.slug), ...brands.slice(0, 3).map((b) => '/brands/' + b.slug), ...svcs.map((s) => '/services/' + s.slug), ...cats.slice(0, 2).map((c) => '/products/category/' + c.slug), ...posts.slice(0, 1).map((p) => '/news/' + p.slug)];
  const res = [];
  for (const p of paths) {
    const r = await fetch(WEB + p, { redirect: 'manual' }); const html = await r.text(); const d = parse(html);
    const issues = [];
    if (r.status === 200 && d.h1 !== 1) issues.push('h1=' + d.h1);
    if (!d.title) issues.push('no title'); else if (d.title.length > 65) issues.push('title ' + d.title.length + ' chars');
    if (!d.desc) issues.push('no description'); else if (d.desc.length < 70 || d.desc.length > 170) issues.push('desc ' + d.desc.length + ' chars');
    if (!d.canonical) issues.push('no canonical'); else if (!/^https?:\/\//.test(d.canonical)) issues.push('relative canonical');
    if (!d.ogImage) issues.push('no og:image'); if (!d.ogTitle) issues.push('no og:title'); if (!d.twCard) issues.push('no twitter:card');
    if (!d.ldValid) issues.push('invalid JSON-LD'); if (d.dupTypes.length) issues.push('dup JSON-LD types ' + d.dupTypes.join()); if (d.unescapedLt) issues.push('unescaped < in JSON-LD'); if (d.hreflang) issues.push('hreflang present');
    res.push({ path: p, status: r.status, cc: r.headers.get('cache-control'), robots: d.robots, xrobots: r.headers.get('x-robots-tag'), ...d, issues });
    console.log(p.padEnd(42), r.status, 'h1=' + d.h1, 'robots=' + d.robots, 'canon=' + (d.canonical || '').replace(/^https?:\/\/[^/]+/, ''), 'ld=' + d.types.join('+'), 'desc=' + (d.desc || '').length, 'title=' + (d.title || '').length, 'og:img=' + !!d.ogImage, '|', issues.join('; '));
  }
  require('fs').writeFileSync('/tmp/rt/seo-crawl.json', JSON.stringify(res, null, 1));
})();
