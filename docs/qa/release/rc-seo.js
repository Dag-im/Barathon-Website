// F3 og/twitter image, F4 titles/descriptions, F5 consent link + footer legal row, F8 cache headers + noindex on filtered views.
const { rec, Client, sleep, get, meta, title, canonical, WEB, API } = require('./rc-lib');
const J = (p) => fetch(API + '/api/v1' + p).then((r) => r.json());
const first = (x) => (x.data ?? x.items ?? x)[0];
(async () => {
  const c = new Client(); await c.login();
  const site = (await J('/public/site')); const S = site.data ?? site;
  const created = [];
  // scratch post so a news detail page exists
  const slug = 'qa-rc-post-' + Date.now();
  const post = await c.call('POST', '/api/v1/admin/posts', { title: 'QA RC post', slug, excerpt: 'QA release check post excerpt that is long enough to be a description for the page.', bodyHtml: '<p>QA release check body text for the post.</p>' });
  let postId = (post.j.data ?? post.j).id; created.push(['posts', postId]);
  const pub = await c.call('POST', `/api/v1/admin/posts/${postId}/publish`); rec('F3.setup.post', pub.s === 200 || pub.s === 201 ? 'PASS' : 'FAIL', `create=${post.s} publish=${pub.s}`);
  await sleep(3500);
  const prod = await J('/public/products?pageSize=20'); const cats = await J('/public/product-categories'); const brands = await J('/public/brands?pageSize=20'); const svcs = await J('/public/services');
  const arr = (x) => x.data ?? x.items ?? x;
  const noLogoBrand = arr(brands).find((b) => !b.logo && !b.logoMediaId) || arr(brands)[0];
  const paths = ['/', '/about', '/products', '/products/' + arr(prod)[0].slug, '/products/category/' + arr(cats)[0].slug, '/brands', '/brands/' + noLogoBrand.slug, '/brands/' + arr(brands)[1].slug, '/services', '/services/' + arr(svcs)[0].slug, '/services/' + arr(svcs)[1].slug, '/news', '/news/' + slug, '/faq', '/contact', '/search?q=mont', '/thank-you'];
  const rows = [];
  for (const p of paths) {
    const r = await get(p); const h = r.t;
    const og = meta(h, 'property', 'og:image'), tw = meta(h, 'name', 'twitter:image'), ogt = meta(h, 'property', 'og:title'), d = meta(h, 'name', 'description'), t = title(h);
    let imgOk = false, imgType = '';
    if (og) { const u = og.startsWith('http') ? og.replace(/^https?:\/\/[^/]+/, WEB) : WEB + og; const ir = await fetch(u); imgType = ir.headers.get('content-type'); imgOk = ir.status === 200 && /^image\//.test(imgType); await ir.arrayBuffer(); }
    rows.push({ p, s: r.s, t, ogt, d, og, tw, imgOk, imgType });
  }
  const f3bad = rows.filter((r) => r.s === 200 && !(r.og && r.tw && r.imgOk));
  rec('F3', f3bad.length === 0 ? 'PASS' : 'FAIL', `${rows.length} page types, ${rows.filter((r) => r.og && r.tw && r.imgOk).length} with working og:image+twitter:image; bad=${JSON.stringify(f3bad.map((r) => r.p))}`);
  // F4
  const tagline = S.tagline; const homeRow = rows[0];
  const descs = rows.filter((r) => r.s === 200 && r.p !== '/thank-you').map((r) => r.d);
  const generic = rows.filter((r) => r.s === 200 && (!r.d || r.d.length < 50 || r.d === tagline) && r.p !== '/thank-you');
  const dup = descs.filter((d, i) => d && descs.indexOf(d) !== i);
  rec('F4.home', homeRow.t === S.siteName && homeRow.ogt && !/^Home\b/.test(homeRow.t) && homeRow.ogt !== 'Home' ? 'PASS' : 'FAIL', `title="${homeRow.t}" og:title="${homeRow.ogt}" siteName="${S.siteName}"`);
  rec('F4.descriptions', generic.length === 0 ? 'PASS' : 'FAIL', `short/generic/missing: ${JSON.stringify(generic.map((r) => [r.p, (r.d || '').length, r.d && r.d.slice(0, 60)]))}; duplicates=${dup.length}`);
  for (const r of rows) console.log('   ', r.s, r.p.padEnd(40), JSON.stringify(r.t), (r.d || '').length, JSON.stringify((r.d || '').slice(0, 70)));
  // F8
  const hub = [];
  for (const p of ['/products', '/brands', '/news', '/contact']) { const r = await get(p); hub.push([p, r.s, r.h.get('cache-control')]); }
  const f8a = hub.every(([, s, cc]) => s === 200 && /s-maxage=600/.test(cc || '') && !/no-store|private/.test(cc || ''));
  rec('F8.cache', f8a ? 'PASS' : 'FAIL', JSON.stringify(hub));
  const filt = [];
  for (const p of ['/products?q=mont', '/products?country=jp', '/brands?q=a', '/news?page=2', '/contact?product=' + arr(prod)[0].slug, '/products/category/' + arr(cats)[0].slug + '?page=2']) {
    const r = await get(p); const rb = meta(r.t, 'name', 'robots'); filt.push([p, r.s, rb, r.h.get('x-robots-tag'), canonical(r.t)]);
  }
  const f8b = filt.every(([, s, rb, xr]) => s === 200 && (/noindex/.test(rb || '') || /noindex/.test(xr || '')));
  rec('F8.noindex', f8b ? 'PASS' : 'FAIL', JSON.stringify(filt));
  const unfilt = await get('/products'); rec('F8.baseIndexable', !/noindex/.test(meta(unfilt.t, 'name', 'robots') || '') ? 'PASS' : 'FAIL', 'robots=' + meta(unfilt.t, 'name', 'robots'));
  // cleanup scratch post
  for (const [res, id] of created) { const d = await c.call('DELETE', `/api/v1/admin/${res}/${id}`); const pg = await c.call('DELETE', `/api/v1/admin/${res}/${id}/purge`); console.log('cleanup', res, d.s, pg.s); }
})();
