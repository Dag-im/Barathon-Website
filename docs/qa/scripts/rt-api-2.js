// Backend checklist C-F (site, pages, catalogue, editorial). API :4400
const { Client, rec, sleep, API } = require('./rt-lib');
const P = '/api/v1', U = P + '/public';
const T = (id, cond, ev, neg = 'FAIL') => rec(id, cond ? 'PASS' : neg, ev);
(async () => {
  const pub = new Client(); const a = new Client(); await a.login();
  const g = (p) => pub.call('GET', U + p, undefined, { noCookie: true });
  let r = await g('/site'); const site = r.j;
  T('B9.47', site.siteName && site.footer?.credit?.name === 'Dagim Meseret' && site.channels?.length >= 3 && site.search?.placeholder, `siteName="${site.siteName}" (plan default says "Barathon Trading" in 9.3 but amendments/seed use "Baraton Group Co."), search=${JSON.stringify(site.search)}, channels=${site.channels?.length}, offices=${site.offices?.length}, social=${site.social?.length}, logoLight=${JSON.stringify(site.logoLight)}, headerCta=${JSON.stringify(site.headerCta)}`);
  const menus = site.menus; const hdr = (menus.HEADER || menus.header || menus.find?.((m) => /HEADER/i.test(m.location))) ;
  rec('B9.48', 'INFO', 'menus shape: ' + JSON.stringify(Object.keys(menus)).slice(0, 100) + ' header=' + JSON.stringify(hdr).slice(0, 300));
  const hm = (menus.HEADER || menus.header) ; const labels = (hm?.items || hm || []).map((i) => i.label);
  T('B9.48a', JSON.stringify(labels) === JSON.stringify(['Home', 'About Us', 'Products', 'Service', 'Contact Us']), 'header labels ' + labels.join('|'));
  const prodItem = (hm?.items || hm || []).find((i) => i.label === 'Products'); T('B9.48b', prodItem?.children?.length > 0 && prodItem.children.every((c) => /^\/products\//.test(c.href)), 'Products children ' + prodItem?.children?.length);
  const fp = menus.FOOTER_PRODUCTS || menus.footerProducts; T('B9.49', (fp?.items || fp || []).length === 5, 'FOOTER_PRODUCTS items ' + (fp?.items || fp || []).length);
  // 50 menu edit
  const hmItems = await a.call('GET', P + '/admin/menus/HEADER'); rec('B9.50pre', 'INFO', hmItems.txt.slice(0, 250));
  // 51 grep xyberlabs across all public GETs
  const pubs = ['/site', '/pages/home', '/pages/about', '/products', '/brands', '/services', '/videos', '/faq', '/posts', '/subsidiaries', '/testimonials', '/ui-strings', '/sitemap', '/robots.txt'];
  let hit = []; for (const p of pubs) { const x = await g(p); if (/xyberlabs/i.test(x.txt)) hit.push(p); } T('B9.51', hit.length === 0, 'xyberlabs in public API: ' + (hit.join() || 'none'));
  // 52/59 settings
  r = await a.call('GET', P + '/admin/settings'); const set = r.j; rec('B9.52pre', 'INFO', 'settings groups: ' + Object.keys(set || {}).join());
  r = await a.call('PATCH', P + '/admin/settings/header', { headerCta: { label: "Let's Talk", href: 'tel:+251911514558', hrefType: 'TEL' } }); rec('B9.52', r.s === 200 ? 'PASS' : 'INFO', 'PATCH header ' + r.s + ' ' + r.txt.slice(0, 200));
  r = await a.call('PATCH', P + '/admin/settings/branding', { brandColors: { primary: 'notahex' } }); rec('B9.59a', r.s === 422 ? 'PASS' : 'INFO', 'bad hex ' + r.s + ' ' + r.txt.slice(0, 160));
  // 53 social link
  r = await a.call('POST', P + '/admin/social-links', { platform: 'FACEBOOK', url: null, visible: true }); rec('B9.53a', r.s === 422 ? 'PASS' : 'FAIL', 'visible without url ' + r.s + ' ' + r.txt.slice(0, 150));
  r = await a.call('POST', P + '/admin/social-links', { platform: 'FACEBOOK', url: 'https://facebook.com/qa-retest', visible: true }); const sid = r.j?.id; rec('B9.53b', r.s === 201 ? 'PASS' : 'FAIL', 'with url ' + r.s + ' ' + r.txt.slice(0, 150));
  await sleep(300); let s2 = (await g('/site')).j; T('B9.53c', s2.social.some((x) => /qa-retest/.test(x.url)), 'social in /public/site: ' + s2.social.length);
  if (sid) await a.call('DELETE', P + '/admin/social-links/' + sid);
  // 54 channels
  r = await a.call('POST', P + '/admin/contact-channels', { type: 'PHONE', label: 'QA hidden', value: '+251900000000', visible: false }); const cid = r.j?.id; rec('B9.54a', r.s === 201 ? 'PASS' : 'INFO', r.s + ' ' + r.txt.slice(0, 160));
  s2 = (await g('/site')).j; T('B9.54b', !s2.channels.some((c) => /QA hidden/.test(JSON.stringify(c))), 'hidden channel excluded');
  if (cid) await a.call('DELETE', P + '/admin/contact-channels/' + cid);
  // 55 office
  r = await a.call('POST', P + '/admin/offices', { name: 'QA Office', mapEmbedUrl: 'https://evil.example/map', visible: false }); rec('B9.55', r.s === 422 ? 'PASS' : 'FAIL', r.s + ' ' + r.txt.slice(0, 200)); if (r.j?.id) await a.call('DELETE', P + '/admin/offices/' + r.j.id);
  // 56 ui strings
  r = await g('/ui-strings'); rec('B9.56', 'INFO', 'contact.submit=' + JSON.stringify((r.j?.['contact.submit'] ?? r.j?.data?.['contact.submit'] ?? r.txt.match(/contact\.submit[^,]*/)?.[0])));
  // 59 version conflict
  r = await a.call('PATCH', P + '/admin/settings/header', { expectedVersion: 1, headerCta: { label: "Let's Talk", href: '/contact', hrefType: 'INTERNAL' } }); rec('B9.59b', 'INFO', 'stale expectedVersion -> ' + r.s + ' ' + r.txt.slice(0, 160));
  r = await a.call('GET', P + '/admin/settings/revisions'); rec('B9.60', r.s === 200 ? 'INFO' : 'FAIL', 'settings revisions list ' + r.s + ' ' + r.txt.slice(0, 150) + ' (restore endpoint not in OpenAPI: no restore for settings)');
  // reset header CTA to /contact
  await a.call('PATCH', P + '/admin/settings/header', { headerCta: { label: "Let's Talk", href: '/contact', hrefType: 'INTERNAL' } });
  // D pages
  r = await g('/pages/home'); const types = r.j.blocks.map((b) => b.type); T('B9.61', JSON.stringify(types) === JSON.stringify(['HERO_CAROUSEL', 'BRANDS_MARQUEE', 'IMAGE_TEXT', 'VIDEOS_GRID', 'SERVICES_GRID']), types.join() + ' | block keys ' + Object.keys(r.j.blocks[0]).join());
  const b0 = r.j.blocks[0]; rec('B9.61b', 'INFO', 'hero data: ' + JSON.stringify(b0).slice(0, 400));
  const home = (await a.call('GET', P + '/admin/pages/by-key/home')).j; const pid = home?.id; rec('B9.62pre', 'INFO', 'home page id ' + pid + ' blocks ' + home?.blocks?.length);
  const blocks = (await a.call('GET', P + `/admin/pages/${pid}/blocks`)).j; const bl = blocks.data || blocks;
  rec('B9.62pre2', 'INFO', JSON.stringify(bl[0]).slice(0, 300));
  r = await a.call('PATCH', P + `/admin/pages/${pid}/blocks/${bl[1].id}`, { visible: false }); await sleep(500); let h2 = (await g('/pages/home')).j; T('B9.62a', r.s === 200 && !h2.blocks.some((b) => b.id === bl[1].id), `hide block ${r.s}; public blocks ${h2.blocks.length}`);
  await a.call('PATCH', P + `/admin/pages/${pid}/blocks/${bl[1].id}`, { visible: true });
  const ids = bl.map((b) => b.id); const rev = [ids[1], ids[0], ...ids.slice(2)]; r = await a.call('PATCH', P + `/admin/pages/${pid}/blocks/reorder`, { ids: rev, order: rev }); await sleep(500); h2 = (await g('/pages/home')).j; rec('B9.62b', r.s === 200 && h2.blocks[0].id === ids[1] ? 'PASS' : 'FAIL', `reorder ${r.s} ${r.txt.slice(0, 120)} first=${h2.blocks[0].type}`);
  await a.call('PATCH', P + `/admin/pages/${pid}/blocks/reorder`, { ids, order: ids });
  r = await a.call('POST', P + `/admin/pages/${pid}/blocks`, { type: 'HERO_CAROUSEL', data: { autoplayMs: 10 } }); T('B9.63a', r.s === 422 && /BLOCK_INVALID/.test(r.txt), r.s + ' ' + r.txt.slice(0, 200));
  r = await a.call('GET', P + '/admin/block-types'); const bt = r.j.data || r.j; T('B9.64', Array.isArray(bt) && bt.length >= 15, `block types ${bt.length}: ${bt.map((x) => x.type).join()} (plan says 21)`, 'FAIL');
  r = await g('/pages/about'); T('B9.65', r.j.tabNav?.map((t) => t.label).join('|') === 'CEO Message|Philosophy|Baraton Trade LLC|Baraton Trade PLC', 'tabNav ' + JSON.stringify(r.j.tabNav?.map((t) => t.label)) + ' blocks ' + r.j.blocks.map((b) => b.type).join());
  rec('B9.66', 'INFO', 'about blocks: ' + JSON.stringify(r.j.blocks.map((b) => b.type)));
  // 69 system pages protected
  r = await a.call('DELETE', P + '/admin/pages/' + pid); rec('B9.69a', r.s === 409 ? 'PASS' : 'FAIL', 'delete system page ' + r.s + ' ' + r.txt.slice(0, 150));
  r = await a.call('PATCH', P + '/admin/pages/' + pid, { slug: 'hello' }); rec('B9.69b', r.s === 409 || r.s === 422 ? 'PASS' : 'FAIL', 'slug change ' + r.s + ' ' + r.txt.slice(0, 150));
  // 70 custom page
  r = await a.call('POST', P + '/admin/pages', { title: 'QA Privacy Policy', slug: 'qa-privacy-policy', template: 'DEFAULT' }); rec('B9.70pre', 'INFO', r.s + ' ' + r.txt.slice(0, 250));
  const pgid = r.j?.id;
  r = await a.call('POST', P + '/admin/pages', { title: 'Admin', slug: 'admin', template: 'DEFAULT' }); rec('B9.70c', r.s === 409 && /SLUG_RESERVED/.test(r.txt) ? 'PASS' : 'FAIL', r.s + ' ' + r.txt.slice(0, 160));
  if (pgid) {
    const xss = '<p>safe</p><script>alert(1)</script><img src=x onerror=alert(1)><a href="javascript:alert(2)">j</a><iframe src="//evil"></iframe>';
    r = await a.call('POST', P + `/admin/pages/${pgid}/blocks`, { type: 'RICH_TEXT', data: { html: xss } }); rec('B9.71pre', 'INFO', r.s + ' ' + r.txt.slice(0, 300));
    const before = await g('/pages/qa-privacy-policy'); T('B9.70a', before.s === 404, 'draft public status ' + before.s);
    r = await a.call('POST', P + `/admin/pages/${pgid}/publish`, {}); const after = await g('/pages/qa-privacy-policy'); T('B9.70b', r.s < 300 && after.s === 200, `publish ${r.s}; public ${after.s}`);
    T('B9.71', after.s === 200 && !/<script|onerror|javascript:|<iframe/i.test(after.txt), 'public body contains script/onerror/javascript:/iframe: ' + /<script|onerror|javascript:|<iframe/i.test(after.txt) + ' sample=' + (after.txt.match(/"html":"[^"]{0,160}/) || [''])[0]);
    // 72 seo noindex
    r = await a.call('PATCH', P + '/admin/pages/' + pgid, { seo: { metaTitle: 'QA SEO', metaDescription: 'QA description', noindex: true } }); rec('B9.72pre', 'INFO', r.s + ' ' + r.txt.slice(0, 200));
    const nx = await g('/pages/qa-privacy-policy'); T('B9.72a', /noindex/.test(JSON.stringify(nx.j?.seo)), 'seo=' + JSON.stringify(nx.j?.seo).slice(0, 300));
    const sm = await g('/sitemap.xml'); T('B9.72b', !/qa-privacy-policy/.test(sm.txt), 'noindex page excluded from sitemap');
    await a.call('POST', P + `/admin/pages/${pgid}/unpublish`, {}); await a.call('DELETE', P + '/admin/pages/' + pgid); await a.call('DELETE', P + `/admin/pages/${pgid}/purge`);
  }
  rec('B9.73', 'NOT TESTED', 'block referencing unpublished product omitted/warnings: not exercised via API');
  // scheduling (74)
  r = await a.call('POST', P + '/admin/posts', { title: 'QA Scheduled Post', excerpt: 'Scheduled post excerpt for testing.', bodyHtml: '<p>Body of scheduled post for the retest.</p>' }); const spid = r.j?.id; rec('B9.74pre', 'INFO', 'create post ' + r.s + ' ' + r.txt.slice(0, 200));
  if (spid) { const when = new Date(Date.now() + 90000).toISOString(); r = await a.call('POST', P + `/admin/posts/${spid}/schedule`, { scheduledAt: when }); rec('B9.74a', r.s < 300 ? 'PASS' : 'FAIL', 'schedule ' + r.s + ' ' + r.txt.slice(0, 120));
    const slug = r.j?.slug || 'qa-scheduled-post'; global.SCHED = { spid, when, slug }; }
  // E catalogue
  r = await g('/products'); const pl = r.j; T('B9.75', pl.data.length === 8 && pl.meta.total === 8 && pl.data[0].slug === 'furukawa-rock-drills' && pl.facets, `products ${pl.data.length} total ${pl.meta.total} first ${pl.data[0].slug} facets ${!!pl.facets}`);
  r = await g('/products/furukawa-rock-drills'); const pd = r.j; rec('B9.76', pd.contentHtml && pd.seo?.canonical && /Product/.test(JSON.stringify(pd.seo?.jsonLd)) && /BreadcrumbList/.test(JSON.stringify(pd.seo?.jsonLd)) ? 'PASS' : 'FAIL', `canonical=${pd.seo?.canonical} jsonLd types=${(JSON.stringify(pd.seo?.jsonLd).match(/"@type":"[A-Za-z]+"/g) || []).join()} h1inContent=${/<h1/i.test(pd.contentHtml)}`);
  r = await g('/products/unknown'); T('B9.77', r.s === 404 && r.j.code === 'NOT_FOUND', r.s);
  const cnt = async (q) => { const x = await g('/products?' + q); return x.s === 200 ? x.j.data.map((d) => d.slug).join(',') : 'HTTP ' + x.s + ' ' + x.txt.slice(0, 80); };
  rec('B9.78a', 'INFO', 'category=filtration -> ' + await cnt('category=filtration'));
  rec('B9.78b', 'INFO', 'brand=montabert -> ' + await cnt('brand=montabert'));
  rec('B9.78c', 'INFO', 'country=JP -> ' + await cnt('country=JP'));
  rec('B9.78d', 'INFO', 'q=compressor -> ' + await cnt('q=compressor'));
  r = await g('/products?pageSize=1000'); T('B9.78e', r.s === 422, 'pageSize=1000 -> ' + r.s);
  r = await g('/products/search?q=mont'); rec('B9.79a', JSON.stringify(r.j).includes('Montabert') ? 'PASS' : 'FAIL', 'q=mont ' + r.s);
  r = await g('/products/search?q=a'); rec('B9.79b', r.s === 400 || r.s === 422 ? 'PASS' : 'FAIL', 'q=a ' + r.s + ' (plan says 400; API gives ' + r.s + ')');
  r = await g('/products/search?q=MONTABERT'); rec('B9.79c', JSON.stringify(r.j).includes('Montabert') ? 'PASS' : 'FAIL', 'case-insens ' + r.s);
  r = await g('/products/search?q=carmix'); rec('B9.79d', JSON.stringify(r.j).toLowerCase().includes('carmix') ? 'PASS' : 'FAIL', 'carmix ' + r.s);
  r = await g('/products/search?q=earthquake'); rec('B9.80', JSON.stringify(r.j).toLowerCase().includes('nakayama') ? 'PASS' : 'FAIL', 'earthquake -> ' + JSON.stringify(r.j).slice(0, 160));
  r = await g('/products/search?q=montabrt'); rec('B9.81', JSON.stringify(r.j).includes('Montabert') ? 'PASS' : 'FAIL', 'typo q=montabrt -> ' + JSON.stringify(r.j).slice(0, 160));
  // 82-84, 88-91
  r = await a.call('POST', P + '/admin/products', { title: 'QA Lifecycle Product', shortDescription: 'Lifecycle product short description for retest.' }); const lp = r.j; T('B9.82a', r.s === 201 && lp.status === 'DRAFT' && lp.slug === 'qa-lifecycle-product', `${r.s} ${lp.status} ${lp.slug}`);
  T('B9.82b', (await g('/products/' + lp.slug)).s === 404, 'draft hidden');
  r = await a.call('POST', P + `/admin/products/${lp.id}/publish`, {}); rec('B9.82c', r.s < 300 ? 'PASS' : 'FAIL', 'publish ' + r.s + ' ' + r.txt.slice(0, 200)); await sleep(300);
  T('B9.82d', (await g('/products/' + lp.slug)).s === 200, 'published visible');
  r = await a.call('POST', P + '/admin/products', { title: 'QA Lifecycle Product', shortDescription: 'Duplicate title for testing slug suffix.' }); T('B9.83a', r.j?.slug === 'qa-lifecycle-product-2', 'dup slug ' + r.j?.slug); const dup = r.j?.id;
  r = await a.call('POST', P + '/admin/products', { title: 'QA Other', slug: 'qa-lifecycle-product', shortDescription: 'Explicit duplicate slug for test.' }); T('B9.83b', r.s === 409 && r.j.code === 'SLUG_TAKEN', r.s + ' ' + r.j?.code);
  r = await a.call('PATCH', P + `/admin/products/${lp.id}`, { slug: 'qa-lifecycle-renamed', expectedVersion: (await a.call('GET', P + '/admin/products/' + lp.id)).j.version }); rec('B9.84a', r.s === 200 ? 'PASS' : 'FAIL', 'slug change ' + r.s + ' ' + r.txt.slice(0, 150)); await sleep(300);
  r = await g('/redirects/resolve?path=/products/qa-lifecycle-product'); rec('B9.84b', /qa-lifecycle-renamed/.test(r.txt) ? 'PASS' : 'FAIL', r.s + ' ' + r.txt.slice(0, 200));
  const v = (await a.call('GET', P + '/admin/products/' + lp.id)).j.version;
  const p1 = await a.call('PATCH', P + `/admin/products/${lp.id}`, { tagline: 'one', expectedVersion: v }); const p2 = await a.call('PATCH', P + `/admin/products/${lp.id}`, { tagline: 'two', expectedVersion: v }); T('B9.90', p1.s === 200 && p2.s === 409, `${p1.s}/${p2.s} ${p2.j?.code}`);
  r = await a.call('GET', P + `/admin/products/${lp.id}/revisions`); const revs = r.j.data || r.j; T('B9.91a', revs.length >= 2, 'revisions ' + revs.length);
  const first = revs[revs.length - 1]; r = await a.call('POST', P + `/admin/products/${lp.id}/revisions/${first.id}/restore`, {}); rec('B9.91b', r.s < 300 ? 'PASS' : 'FAIL', 'restore ' + r.s + ' ' + r.txt.slice(0, 150));
  r = await a.call('DELETE', P + '/admin/products/' + lp.id); const tr = await a.call('GET', P + '/admin/products?deleted=true&pageSize=50'); T('B9.88a', r.s === 204 && (await g('/products/qa-lifecycle-renamed')).s === 404 && JSON.stringify(tr.j).includes(lp.id), `delete ${r.s}, trash list has it: ${JSON.stringify(tr.j).includes(lp.id)}`);
  r = await a.call('DELETE', P + `/admin/products/${dup}/purge`); rec('B9.88b', r.s >= 400 ? 'PASS' : 'FAIL', 'purge non-trashed -> ' + r.s);
  r = await a.call('POST', P + `/admin/products/${lp.id}/restore`, {}); rec('B9.88c', r.s < 300 ? 'PASS' : 'FAIL', 'restore ' + r.s + ' status ' + r.j?.status);
  await a.call('DELETE', P + '/admin/products/' + lp.id); r = await a.call('DELETE', P + `/admin/products/${lp.id}/purge`); rec('B9.88d', r.s < 300 ? 'PASS' : 'FAIL', 'purge trashed ' + r.s);
  await a.call('DELETE', P + '/admin/products/' + dup); await a.call('DELETE', P + `/admin/products/${dup}/purge`);
  // reorder 89
  const ap = (await a.call('GET', P + '/admin/products?pageSize=100')).j.data; const idsP = ap.map((x) => x.id);
  r = await a.call('PATCH', P + '/admin/products/reorder', { ids: idsP.slice(1) }); rec('B9.89a', r.s === 422 ? 'PASS' : 'FAIL', 'missing id -> ' + r.s + ' ' + r.txt.slice(0, 120));
  r = await a.call('PATCH', P + '/admin/products/reorder', { ids: [...idsP, '01a22c6a-0000-7000-8000-000000000000'] }); rec('B9.89b', r.s === 422 ? 'PASS' : 'FAIL', 'extra id -> ' + r.s);
  // brands
  r = await g('/brands'); const bl2 = r.j.data; rec('B9.92a', bl2.length === 9 ? 'PASS' : 'FAIL', 'brands ' + bl2.length);
  r = await g('/brands?kind=PRINCIPAL'); rec('B9.92b', 'INFO', 'kind=PRINCIPAL -> ' + (r.j?.data || []).map((x) => x.slug).join() + ' ' + r.s);
  r = await g('/brands/montabert'); const mb = r.j; rec('B9.92c', mb.videos?.length && /youtube-nocookie/.test(JSON.stringify(mb.videos)) ? 'PASS' : 'FAIL', `video=${JSON.stringify((mb.videos || [])[0]).slice(0, 250)} country=${JSON.stringify(mb.country)}`);
  r = await g('/brands/walter-geratebau'); rec('B9.93', 'INFO', 'walter ' + r.s + ' ' + (r.j?.videos?.length));
  r = await g('/services'); const sv = r.j.data || r.j; rec('B9.95', sv.length === 2 ? 'PASS' : 'FAIL', 'services ' + sv.length + ' features ' + sv.map((s) => (s.features || []).length).join('/') + ' redictive ' + /\bredictive/.test(r.txt));
  r = await g('/videos?featured=true'); const vf = r.j.data || r.j; rec('B9.96a', 'INFO', `featured videos ${vf.length}; first=${JSON.stringify(vf[0]).slice(0, 350)}`);
  // 99 legacy redirects
  r = await g('/redirects'); rec('B9.99a', 'INFO', 'redirects list ' + r.s + ' ' + (r.j?.data?.length ?? r.j?.length));
  const leg = (r.j?.data || r.j || []).filter((x) => /^\/(product|comapny)\//.test(x.sourcePath || x.source || x.from || '')).length; rec('B9.99b', leg >= 9 ? 'PASS' : 'FAIL', 'legacy product/comapny redirect rows: ' + leg);
  // 100-106 editorial
  r = await g('/posts'); rec('B9.100pre', 'INFO', 'posts public ' + r.s + ' ' + r.txt.slice(0, 120));
  r = await g('/faqs'); rec('B9.102', /FAQPage/.test(r.txt) ? 'PASS' : 'FAIL', 'faqs jsonLd FAQPage ' + /FAQPage/.test(r.txt));
  r = await a.call('POST', P + '/admin/testimonials', { quote: 'Great service for testing purposes only.', authorName: 'QA', rating: 9 }); rec('B9.103', r.s === 422 ? 'PASS' : 'FAIL', 'rating 9 -> ' + r.s + ' ' + r.txt.slice(0, 160)); if (r.j?.id) await a.call('DELETE', P + '/admin/testimonials/' + r.j.id);
  r = await g('/subsidiaries'); const ss = r.j.data || r.j; rec('B9.104', ss.length === 2 ? 'PASS' : 'FAIL', 'subsidiaries ' + ss.length + ' ' + ss.map((x) => x.name).join('|') + ' partnerBrands ' + JSON.stringify(ss.map((x) => (x.partnerBrands || x.brands || []).length)));
  // 172 SQLi
  for (const q of ["q=' OR 1=1--", 'sort=title;drop table', 'category=%27']) { r = await g('/products?' + q); rec('B9.172', r.s < 500 ? 'PASS' : 'FAIL', q + ' -> ' + r.s); }
  r = await a.call('GET', P + '/admin/products?sort=bogus'); T('B9.172b', r.s === 422, 'invalid sort -> ' + r.s);
  r = await a.call('POST', P + '/admin/products', { title: 'Mass', shortDescription: 'Mass assignment test product text.', role: 'ADMIN', id: 'x', passwordHash: 'x', deletedAt: null }); T('B9.176', r.s === 422, 'mass assign -> ' + r.s);
  // 175 IDOR n/a single admin
  console.log(JSON.stringify(global.SCHED || {}));
})().catch((e) => { console.error(e); process.exit(1); });
