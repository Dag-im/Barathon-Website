// Backend checklist I-M (SEO, redirects, sitemap, revalidation, dashboard, audit, seed, security)
const { Client, rec, sleep, API, ORIGIN } = require('./fr-lib');
const crypto = require('crypto');
const P = '/api/v1', U = P + '/public';
const T = (id, cond, ev, neg = 'FAIL') => rec(id, cond ? 'PASS' : neg, ev);
(async () => {
  const a = new Client(); await a.login(); const pub = new Client(); const g = (p) => pub.call('GET', U + p, undefined, { noCookie: true });
  let r = await g('/products/montabert'); const seo = r.j.seo; 
  rec('B9.140', /\| Baraton Group Co\.|\| Barathon Trading/.test(seo.title) ? 'PASS' : 'FAIL', `title="${seo.title}" canonical=${seo.canonical} og.image=${JSON.stringify(seo.openGraph?.image)}`);
  const home = (await g('/pages/home')).j.seo; rec('B9.141a', /Organization/.test(JSON.stringify(home.jsonLd)) && /WebSite/.test(JSON.stringify(home.jsonLd)) ? 'PASS' : 'FAIL', 'home jsonLd types ' + (JSON.stringify(home.jsonLd).match(/"@type":"[A-Za-z]+"/g) || []).join());
  r = await a.call('POST', P + '/admin/posts', { title: 'QA Article', excerpt: 'QA article excerpt long enough for the test.', bodyHtml: '<h2>One</h2><p>' + 'word '.repeat(450) + '</p>' }); const post = r.j;
  await a.call('POST', P + `/admin/posts/${post.id}/publish`, {}); r = await g('/posts/' + post.slug); rec('B9.141b', /Article/.test(JSON.stringify(r.j?.seo?.jsonLd)) ? 'PASS' : 'FAIL', 'post jsonLd ' + (JSON.stringify(r.j?.seo?.jsonLd).match(/"@type":"[A-Za-z]+"/g) || []).join() + ' readingMinutes=' + r.j?.readingMinutes + ' prev/next=' + JSON.stringify([!!r.j?.prev, !!r.j?.next]));
  rec('B9.101', r.j?.readingMinutes === 3 || r.j?.readingMinutes === 2 ? 'PASS' : 'FAIL', 'readingMinutes ' + r.j?.readingMinutes + ' for ~452 words at 200wpm (expect 3)');
  r = await g('/posts?sort=-publishedAt'); rec('B9.100a', r.j.data.length >= 1 ? 'PASS' : 'FAIL', 'published post listed ' + r.j.data.length);
  // product noindex excluded from sitemap
  const np = (await a.call('POST', P + '/admin/products', { title: 'QA Noindex Product', shortDescription: 'Noindex product used for sitemap exclusion.' })).j; await a.call('POST', P + `/admin/products/${np.id}/publish`, {});
  await a.call('PATCH', P + '/admin/products/' + np.id, { seo: { noindex: true } }); await sleep(500); r = await g('/sitemap.xml'); rec('B9.142', !r.txt.includes('qa-noindex-product') ? 'PASS' : 'FAIL', 'noindex product in sitemap.xml: ' + r.txt.includes('qa-noindex-product'));
  await a.call('PATCH', P + '/admin/products/' + np.id, { seo: { noindex: false } }); await sleep(300); r = await g('/sitemap.xml'); rec('B9.143a', r.txt.includes('qa-noindex-product') ? 'PASS' : 'FAIL', 'indexable published product appears: ' + r.txt.includes('qa-noindex-product'));
  const urls = (r.txt.match(/<loc>/g) || []).length; rec('B9.143b', 'INFO', `sitemap url count ${urls}; has /about ${/\/about</.test(r.txt)}, /contact ${/\/contact</.test(r.txt)}, brands ${(r.txt.match(/\/brands\//g) || []).length}, services ${(r.txt.match(/\/services\//g) || []).length}, lastmod ${/<lastmod>/.test(r.txt)}`);
  await a.call('DELETE', P + '/admin/products/' + np.id); await a.call('DELETE', P + `/admin/products/${np.id}/purge`);
  r = await g('/robots.txt'); rec('B9.144', /Disallow: \/admin/.test(r.txt) && /Disallow: \/api/.test(r.txt) && /Sitemap:/.test(r.txt) ? 'PASS' : 'FAIL', r.txt.replace(/\n/g, ' | ').slice(0, 300));
  // redirects
  r = await a.call('POST', P + '/admin/redirects', { sourcePath: '/qa-old', targetPath: '/about', type: 'MOVED_301' }); const rd = r.j; rec('B9.145a', r.s === 201 ? 'PASS' : 'FAIL', 'create ' + r.s + ' ' + r.txt.slice(0, 150));
  r = await g('/redirects/resolve?path=/qa-old'); rec('B9.145b', r.j?.match && r.j.target === '/about' ? 'PASS' : 'FAIL', r.txt.slice(0, 150));
  await a.call('POST', P + '/admin/redirects', { sourcePath: '/qa-a', targetPath: '/qa-b', type: 'MOVED_301' }); r = await a.call('POST', P + '/admin/redirects', { sourcePath: '/qa-b', targetPath: '/qa-a', type: 'MOVED_301' }); rec('B9.145c', r.s === 409 && /REDIRECT_LOOP/.test(r.txt) ? 'PASS' : 'FAIL', 'loop ' + r.s + ' ' + r.txt.slice(0, 120));
  for (const t of ['//evil.com', 'javascript:alert(1)', 'https://evil.example/x']) { r = await a.call('POST', P + '/admin/redirects', { sourcePath: '/qa-x', targetPath: t, type: 'MOVED_301' }); rec('B9.145d', r.s === 422 ? 'PASS' : 'FAIL', `target ${t} -> ${r.s}`); if (r.j?.id) await a.call('DELETE', P + '/admin/redirects/' + r.j.id); }
  r = await a.call('POST', P + '/admin/redirects/test', { path: '/qa-old' }); rec('B9.147', r.s === 200 ? 'PASS' : 'FAIL', r.s + ' ' + r.txt.slice(0, 200));
  r = await a.call('POST', P + '/admin/redirects/import', { dryRun: true, rows: [{ sourcePath: '/qa-imp1', targetPath: '/about', type: 'MOVED_301' }, { sourcePath: 'bad', targetPath: '/x', type: 'MOVED_301' }] }); rec('B9.146a', 'INFO', 'import dry-run ' + r.s + ' ' + r.txt.slice(0, 300));
  r = await a.call('GET', P + '/admin/redirects/export.csv'); rec('B9.146b', r.s === 200 ? 'PASS' : 'FAIL', 'export ' + r.s + ' ' + r.txt.slice(0, 100).replace(/\n/g, '|'));
  const all = (await a.call('GET', P + '/admin/redirects?pageSize=100')).j.data; for (const x of all.filter((y) => /^\/qa-/.test(y.sourcePath))) await a.call('DELETE', P + '/admin/redirects/' + x.id);
  r = await g('/slugs/products'); rec('B9.148a', r.s === 200 && (r.j.data || r.j).length >= 8 ? 'PASS' : 'FAIL', 'slugs ' + r.s + ' ' + (r.j.data || r.j).length); r = await g('/slugs/unknown'); rec('B9.148b', r.s === 404 ? 'PASS' : 'FAIL', 'unknown ' + r.s);
  r = await g('/redirects/resolve?path=/product/67e8f5735d8bb94eec4cdf33'); rec('B9.99', /furukawa-rock-drills/.test(r.txt) ? 'PASS' : 'FAIL', r.txt.slice(0, 160));
  // J caching: ETag & cache-control
  r = await g('/products'); const et = r.h.get('etag'); const r2 = await pub.call('GET', U + '/products', undefined, { headers: { 'if-none-match': et } }); rec('B9.152a', et && r2.s === 304 ? 'PASS' : 'FAIL', `etag=${et} 304=${r2.s}`);
  rec('B9.152b', /s-maxage=60, stale-while-revalidate=300/.test(r.h.get('cache-control') || '') ? 'PASS' : 'FAIL', 'public cache-control: ' + r.h.get('cache-control'));
  r = await a.call('GET', P + '/admin/products'); rec('B9.152c', /no-store/.test(r.h.get('cache-control') || '') ? 'PASS' : 'FAIL', 'admin cc: ' + r.h.get('cache-control')); r = await a.call('GET', P + '/auth/me'); rec('B9.152d', /no-store/.test(r.h.get('cache-control') || '') ? 'PASS' : 'FAIL', 'auth cc: ' + r.h.get('cache-control'));
  const t = (await a.call('POST', P + '/admin/products', { title: 'QA Cache Probe', shortDescription: 'Cache probe product for read-after-write.' })).j; await a.call('POST', P + `/admin/products/${t.id}/publish`, {}); const rr = await g('/products/qa-cache-probe'); rec('B9.153a', rr.s === 200 ? 'PASS' : 'FAIL', 'read after publish ' + rr.s);
  await a.call('PATCH', P + '/admin/products/' + t.id, { title: 'QA Cache Probe Changed' }); const rr2 = await g('/products/qa-cache-probe'); rec('B9.153b', rr2.j?.title === 'QA Cache Probe Changed' ? 'PASS' : 'FAIL', 'immediate read after edit: ' + rr2.j?.title);
  await a.call('DELETE', P + '/admin/products/' + t.id); await a.call('DELETE', P + `/admin/products/${t.id}/purge`);
  rec('B9.151', 'NOT IMPLEMENTED', 'POST /admin/revalidate not in OpenAPI/routes'); 
  rec('B9.150', 'NOT TESTED', 'covered partly: revalidation_logs table inspected in rt-web; web-down retry not exercised'); 
  rec('B9.155', 'NOT IMPLEMENTED', 'no email queue; in-process scheduler, jobs do not survive restart (README known difference)');
  // K
  r = await a.call('GET', P + '/admin/dashboard'); rec('B9.157', r.j.counts && r.j.messages && r.j.recentActivity?.length <= 10 ? 'PASS' : 'FAIL', 'keys ' + Object.keys(r.j).join() + ' ; warnings/missingImages present: ' + JSON.stringify(r.j.warnings)?.slice(0, 120));
  const unread = (await a.call('GET', P + '/admin/messages/unread-count')).j; rec('B9.134b', r.j.messages.new === (unread.count ?? unread.unread ?? unread.total) ? 'PASS' : 'FAIL', `dashboard new=${r.j.messages.new} unread-count=${JSON.stringify(unread)}`);
  r = await a.call('GET', P + '/admin/audit-logs?pageSize=5&action=PUBLISH'); rec('B9.158', r.s === 200 && r.j.data.length ? 'PASS' : 'FAIL', 'audit filter ' + r.s + ' ' + JSON.stringify(r.j.data?.[0]).slice(0, 250));
  r = await a.call('GET', P + '/admin/audit-logs?pageSize=200'); const bad = JSON.stringify(r.j).match(/passwordHash|\$argon2|bt_rt|eyJ[A-Za-z0-9]{10}/g); rec('B9.158b', !bad ? 'PASS' : 'FAIL', 'secrets in audit-logs payload: ' + (bad || 'none'));
  for (const [n, e] of [[160, 'export'], [161, 'import'], [162, 'preview token'], [163, 'trash'], [164, 'test-email']]) rec('B9.' + n, 'NOT IMPLEMENTED', `no /admin/${e} route in OpenAPI`);
  // L seed
  const { execSync } = require('child_process'); const sql = (q) => execSync(`PGPASSWORD=barathon psql -h localhost -U barathon -d barathon -t -A -c "${q}"`).toString().trim();
  rec('B9.167', 'INFO', 'typo scan: ' + sql(`select count(*) from products where \\"contentHtml\\" ~* 'Bussiness|FURKAWA|redictive|has resented|is was formed|Geratebou' or title ~* 'FURKAWA'`) + ' product rows; brands ' + sql(`select count(*) from brands where name ~* 'Geratebou|FURKAWA'`));
  rec('B9.165', 'INFO', 'counts: ' + sql(`select 'products', count(*) from products union all select 'categories', count(*) from product_categories union all select 'brands', count(*) from brands union all select 'videos', count(*) from videos union all select 'services', count(*) from services union all select 'subsidiaries', count(*) from subsidiaries`).replace(/\n/g, ' ; '));
  r = await g('/products/nakayama-crushers'); rec('B9.169', /<h[23]|<ul|<strong/.test(r.j.contentHtml) ? 'PASS' : 'FAIL', 'nakayama contentHtml len ' + r.j.contentHtml.length + ' has structure ' + /<h[23]|<ul|<strong/.test(r.j.contentHtml) + '; literal ** left: ' + /\*\*/.test(r.j.contentHtml));
  rec('B9.168', 'INFO', 'monark country: ' + JSON.stringify((await g('/products/monark')).j.country) + ' brand furukawa: ' + JSON.stringify((await g('/brands/furukawa-rock-drill-co-ltd')).j.country));
  // M
  rec('B9.173', 'SEE', 'stored XSS probes: see rt-ui xss results (pages RICH_TEXT, contact, SVG covered above)');
  rec('B9.174', 'NOT TESTED', 'SSRF: code review only. API never fetches admin-supplied URLs except seed:assets (allow-listed host)');
  r = await a.call('POST', P + '/admin/videos', { title: 'bad', url: 'https://example.com/watch?v=dQw4w9WgXcQ' }); rec('B9.96b', r.s === 422 && /INVALID_YOUTUBE_URL/.test(r.txt) ? 'PASS' : 'FAIL', r.s + ' ' + r.txt.slice(0, 150));
  r = await a.call('POST', P + '/admin/videos', { title: 'QA yt', url: 'https://youtu.be/dQw4w9WgXcQ?t=42' }); rec('B9.96c', r.j?.youtubeId === 'dQw4w9WgXcQ' && r.j?.startSeconds === 42 ? 'PASS' : 'FAIL', `${r.s} id=${r.j?.youtubeId} start=${r.j?.startSeconds}`); if (r.j?.id) { await a.call('DELETE', P + '/admin/videos/' + r.j.id); await a.call('DELETE', P + `/admin/videos/${r.j.id}/purge`); }
  // cleanup post
  await a.call('DELETE', P + '/admin/posts/' + post.id); await a.call('DELETE', P + `/admin/posts/${post.id}/purge`);
})().catch((e) => { console.error(e); process.exit(1); });
