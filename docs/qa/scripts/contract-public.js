// Compares live public API responses with the keys the web DTO types (apps/web/src/lib/api/types.ts) require.
const API = process.env.API || 'http://localhost:4010/api/v1';
const j = async (p) => { const r = await fetch(API + p); return { s: r.status, j: await r.json().catch(() => null) }; };
const miss = (obj, keys, path = '') => keys.filter((k) => !(obj && k in obj)).map((k) => path + k);
const rows = [];
const chk = (name, obj, keys) => { const m = miss(obj, keys); rows.push(`${m.length ? 'MISMATCH' : 'ok      '} ${name}${m.length ? ' missing: ' + m.join(', ') : ''}`); };
(async () => {
  const site = (await j('/public/site')).j;
  chk('/public/site', site, ['siteName','legalName','tagline','locale','logoLight','logoDark','favicon','appleTouchIcon','defaultOgImage','brandColors','headerCta','search','footer','announcement','maintenance','analytics','seoDefaults','contactForm','social','channels','offices','menus','uiStrings']);
  chk('/public/site .footer', site.footer, ['blurb','copyright','credit']);
  chk('/public/site .menus', site.menus, ['HEADER','FOOTER_QUICK','FOOTER_PRODUCTS','FOOTER_LEGAL']);
  if (site.channels?.[0]) chk('/public/site .channels[0]', site.channels[0], ['id','type','label','value','displayValue','href','showOnContactPage','showInFooter','showInHeader']);
  if (site.offices?.[0]) chk('/public/site .offices[0]', site.offices[0], ['id','name','isPrimary','lines','city','countryName','latitude','longitude','mapEmbedUrl','openingHours']);
  const pl = (await j('/public/products?pageSize=2')).j;
  chk('/public/products', pl, ['data','meta','facets']); chk('/public/products .meta', pl.meta, ['page','pageSize','total','totalPages']); chk('/public/products .facets', pl.facets, ['categories','brands','countries']);
  chk('product card', pl.data[0], ['id','slug','title','shortDescription','image','brand','category','country','isFeatured','href']);
  const p = (await j('/public/products/' + pl.data[0].slug)).j;
  chk('product detail', p, ['contentHtml','tagline','partNumber','inquiryEnabled','gallery','specs','documents','features','related','videos','publishedAt','updatedAt','seo']);
  const cats = (await j('/public/product-categories')).j; chk('/public/product-categories', cats, ['data']); if (cats.data?.[0]) chk('category[0]', cats.data[0], ['id','slug','name','description','image','parentSlug','productCount']);
  const bl = (await j('/public/brands?pageSize=2')).j; chk('/public/brands', bl, ['data','meta']); chk('brand card', bl.data[0], ['id','slug','name','kind','shortDescription','logo','logoDark','country','href','isExclusiveAgent']);
  const b = (await j('/public/brands/' + bl.data[0].slug)).j; chk('brand detail', b, ['descriptionHtml','heroImage','websiteUrl','videos','products','seo']);
  const sv = (await j('/public/services')).j; chk('/public/services', sv, ['data']); chk('service card', sv.data[0], ['id','slug','title','shortDescription','image','iconName','features','href']);
  const s = (await j('/public/services/' + sv.data[0].slug)).j; chk('service detail', s, ['bodyHtml','ctaLabel','ctaHref','process','relatedBrands','relatedProducts','faqs','seo']);
  const vd = (await j('/public/videos')).j; chk('/public/videos', vd, ['data','meta']); chk('video', vd.data[0], ['id','title','description','sourceType','youtubeId','startSeconds','mediaUrl','posterUrl','thumbnailUrl','poster','brand','product','isFeatured','published','sortOrder','durationSeconds','updatedAt']);
  const ps = (await j('/public/posts')).j; chk('/public/posts', ps, ['data','meta']); if (ps.data?.[0]) { chk('post card', ps.data[0], ['id','slug','title','excerpt','cover','category','authorName','publishedAt','readingMinutes','href']); const po = (await j('/public/posts/' + ps.data[0].slug)).j; chk('post detail', po, ['bodyHtml','tags','prev','next','related','updatedAt','seo']); } else rows.push('note    no published posts in DB');
  const t = (await j('/public/testimonials')).j; chk('/public/testimonials', t, ['data']); if (t.data?.[0]) chk('testimonial', t.data[0], ['id','quote','personName','personRole','companyName','photo','rating']);
  const f = (await j('/public/faqs')).j; chk('/public/faqs', f, ['data']); if (f.data?.[0]) { chk('faq group', f.data[0], ['id','slug','title','items','jsonLd']); }
  for (const slug of ['home', 'about']) {
    const pg = (await j('/public/pages/' + slug)).j; chk(`/public/pages/${slug}`, pg, ['id','slug','key','title','template','heroTitle','heroSubtitle','heroImage','blocks','tabNav','updatedAt','seo']);
    for (const bk of pg.blocks || []) rows.push(`block   ${slug}: ${bk.type} keys=${Object.keys(bk).join(',')}`);
  }
  const se = (await j('/public/search?q=pump&limit=10')).j; chk('/public/search', se, ['products','brands','services','posts','pages']);
  const rd = await j('/public/redirects'); chk('/public/redirects', rd.j, ['data']);
  const rr = await j('/public/redirects/resolve?path=/product/1'); rows.push('info    redirects/resolve ' + JSON.stringify(rr.j));
  const sm = (await j('/public/sitemap')).j; chk('/public/sitemap', sm, ['data']); if (sm.data?.[0]) chk('sitemap[0]', sm.data[0], ['loc','lastmod','changefreq','priority']);
  for (const ty of ['products','brands','services','posts','pages','categories']) { const r = await j('/public/slugs/' + ty); rows.push(`${r.s === 200 && r.j?.data ? 'ok      ' : 'MISMATCH'} /public/slugs/${ty} status ${r.s}`); }
  const mn = (await j('/public/menus')).j; chk('/public/menus', mn, ['data']);
  const pgs = (await j('/public/pages')).j; chk('/public/pages', pgs, ['data']);
  console.log(rows.join('\n'));
})();
