// Revalidation after admin edits: edit through the admin API, poll the PUBLIC WEB page until the change shows (max 75 s)
const { Client, rec, sleep, WEB } = require('./fr-lib');
const P = '/api/v1';
async function poll(path, test, max = 75) { const t0 = Date.now(); for (;;) { const r = await fetch(WEB + path); const t = await r.text(); if (test(t)) return Math.round((Date.now() - t0) / 1000); if ((Date.now() - t0) / 1000 > max) return -1; await sleep(1500); } }
const rep = (id, s, ev) => rec(id, s, ev);
(async () => {
  const a = new Client(); await a.login(); const stamp = Date.now().toString().slice(-6);
  // 1 settings: tagline
  let s = await a.call('GET', P + '/admin/settings'); const old = s.j.branding.tagline; const nt = 'QA tagline ' + stamp;
  let r = await a.call('PATCH', P + '/admin/settings/branding', { expectedVersion: s.j.version, branding: { ...s.j.branding, tagline: nt } }); 
  if (r.s >= 300) { r = await a.call('PATCH', P + '/admin/settings/branding', { expectedVersion: s.j.version, tagline: nt }); }
  const t1 = await poll('/contact', (t) => t.includes(nt)); rep('REVAL.settings', t1 >= 0 ? 'PASS' : 'FAIL', `PATCH ${r.s}; tagline on /contact after ${t1}s`);
  s = await a.call('GET', P + '/admin/settings'); await a.call('PATCH', P + '/admin/settings/branding', { expectedVersion: s.j.version, branding: { ...s.j.branding, tagline: old } });
  // 2 product edit
  r = await a.call('POST', P + '/admin/products', { title: 'QA Reval Product ' + stamp, shortDescription: 'Reval product short description text.' }); const pid = r.j?.id, slug = r.j?.slug;
  await a.call('POST', P + `/admin/products/${pid}/publish`, {});
  const t2a = await poll('/products/' + slug, (t) => t.includes('QA Reval Product')); rep('REVAL.product.publish', t2a >= 0 ? 'PASS' : 'FAIL', `new product page live after ${t2a}s`);
  r = await a.call('PATCH', P + '/admin/products/' + pid, { shortDescription: 'EDITED-' + stamp + ' short description for revalidation.', expectedVersion: r.j.version });
  const t2 = await poll('/products/' + slug, (t) => t.includes('EDITED-' + stamp)); rep('REVAL.product.edit', t2 >= 0 ? 'PASS' : 'FAIL', `PATCH ${r.s}; edit visible after ${t2}s`);
  const t2b = await poll('/sitemap.xml', (t) => t.includes('/products/' + slug)); rep('REVAL.sitemap.product', t2b >= 0 ? 'PASS' : 'FAIL', `sitemap has product after ${t2b}s`);
  await a.call('POST', P + `/admin/products/${pid}/unpublish`, {}); const t2c = await poll('/products/' + slug, (t) => !t.includes('QA Reval Product'), 75); // 404 body
  const st = (await fetch(WEB + '/products/' + slug)).status; rep('REVAL.product.unpublish', st === 404 ? 'PASS' : 'FAIL', `after unpublish status ${st} (waited ${t2c}s)`);
  await a.call('DELETE', P + '/admin/products/' + pid);
  // 3 FAQ
  r = await a.call('POST', P + '/admin/faq-groups', { title: 'QA FAQ ' + stamp }); const gid = r.j?.id;
  r = await a.call('POST', P + `/admin/faq-groups/${gid}/faqs`, { question: 'QA question ' + stamp + '?', answerHtml: '<p>QA answer ' + stamp + '</p>' }); const fq = r.s;
  const pubr = await a.call('POST', P + `/admin/faq-groups/${gid}/publish`, {});
  const t3 = await poll('/faq', (t) => t.includes('QA question ' + stamp)); rep('REVAL.faq', t3 >= 0 ? 'PASS' : 'FAIL', `faq create ${fq} publish ${pubr.s}; visible after ${t3}s`);
  const ld = (await (await fetch(WEB + '/faq')).text()).includes('FAQPage'); rep('SEO.faq-jsonld', ld ? 'PASS' : 'FAIL', 'FAQPage JSON-LD on /faq: ' + ld);
  await a.call('POST', P + `/admin/faq-groups/${gid}/unpublish`, {}); const t3b = await poll('/faq', (t) => !t.includes('QA question ' + stamp)); rep('REVAL.faq.unpublish', t3b >= 0 ? 'PASS' : 'FAIL', `hidden after ${t3b}s`); await a.call('DELETE', P + '/admin/faq-groups/' + gid);
  // 4 homepage blocks: hide brands marquee
  const home = (await a.call('GET', P + '/admin/pages?pageSize=50')).j.data.find((p) => p.key === 'home'); const hb = (await a.call('GET', P + '/admin/pages/' + home.id + '/blocks')).j; const blocks = hb.data || hb;
  const mq = blocks.find((b) => b.type === 'BRANDS_MARQUEE'); const marker = (await (await fetch(WEB + '/')).text());
  r = await a.call('PATCH', P + `/admin/pages/${home.id}/blocks/${mq.id}`, { visible: false }); const hasBefore = /brands-marquee|Our Brands|Brands we work/i.test(marker);
  const aBefore = (await (await fetch(WEB + '/')).text()).length;
  const t4 = await poll('/', (t) => t.length !== aBefore && t.length < aBefore - 200, 75); rep('REVAL.homepage.block-hide', t4 >= 0 ? 'PASS' : 'FAIL', `PATCH ${r.s}; home html changed (shorter) after ${t4}s (len ${aBefore})`);
  r = await a.call('PATCH', P + `/admin/pages/${home.id}/blocks/${mq.id}`, { visible: true }); const t4b = await poll('/', (t) => t.length > aBefore - 200, 75); rep('REVAL.homepage.block-show', t4b >= 0 ? 'PASS' : 'FAIL', `restored after ${t4b}s`);
  // 5 About: leader message and timeline
  const lm = (await a.call('GET', P + '/admin/leader-messages')).j.data[0]; const nm = 'QA Leader ' + stamp;
  r = await a.call('PATCH', P + '/admin/leader-messages/' + lm.id, { name: nm, expectedVersion: lm.version }); const ls = r.s;
  const t5 = await poll('/about', (t) => t.includes(nm)); rep('REVAL.about.leader', t5 >= 0 ? 'PASS' : 'FAIL', `PATCH ${ls}; leader name on /about after ${t5}s`);
  r = await a.call('PATCH', P + '/admin/leader-messages/' + lm.id, { name: lm.name, expectedVersion: (await a.call('GET', P + '/admin/leader-messages/' + lm.id)).j.version });
  const tl = (await a.call('GET', P + '/admin/timeline')).j.data[0]; const ttl = 'QA Timeline ' + stamp;
  r = await a.call('PATCH', P + '/admin/timeline/' + tl.id, { title: ttl, expectedVersion: tl.version }); const ts = r.s;
  const t6 = await poll('/about', (t) => t.includes(ttl)); rep('REVAL.about.timeline', t6 >= 0 ? 'PASS' : 'FAIL', `PATCH ${ts}; timeline title on /about after ${t6}s`);
  await a.call('PATCH', P + '/admin/timeline/' + tl.id, { title: tl.title, expectedVersion: (await a.call('GET', P + '/admin/timeline/' + tl.id)).j.version });
  // 6 menu and redirect
  const hd = (await a.call('GET', P + '/admin/menus/HEADER')).j; rep('REVAL.menu.info', 'INFO', 'header menu items ' + (hd.items?.length));
})().catch((e) => { console.error(e); process.exit(1); });
