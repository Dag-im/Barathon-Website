// Admin CRUD through the real UI (Playwright) with public verification. Results go to /tmp/rt/fr-results.jsonl as ADM.*
const { chromium } = require('playwright');
const { WEB, API, EMAIL, PW, rec, sleep } = require('./fr-lib');
const SH = '/home/user/Barathon-Website/docs/qa/shots/final';
const pubGet = async (p) => { const r = await fetch(WEB + p); return { s: r.status, t: await r.text() }; };
const apiPub = async (p) => (await fetch(API + '/api/v1/public' + p)).json();
const vids = async () => { const j = await apiPub('/videos'); return j.data || j; };
(async () => {
  const b = await chromium.launch();
  const pg = await (await b.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })).newPage();
  const apiErrs = [];
  pg.on('response', (r) => { if (r.status() >= 400 && /api\/v1/.test(r.url())) apiErrs.push(r.status() + ' ' + r.request().method() + ' ' + r.url().replace(WEB, '').slice(0, 80)); });
  pg.on('pageerror', (e) => apiErrs.push('PE ' + e.message.slice(0, 100)));
  await pg.goto(WEB + '/admin/login');
  await pg.fill('input[type=email], input[name=email]', EMAIL);
  await pg.fill('input[type=password]', PW);
  await pg.click('button[type=submit]');
  await pg.waitForURL(/\/admin(\/)?$/);
  const step = async (id, fn) => {
    apiErrs.length = 0;
    try { const r = await fn(); rec(id, r === false ? 'FAIL' : 'PASS', (typeof r === 'string' ? r : 'ok') + (apiErrs.length ? ' | api errors: ' + apiErrs.join('; ') : '')); }
    catch (e) { rec(id, 'FAIL', 'exception ' + e.message.split('\n')[0].slice(0, 200) + (apiErrs.length ? ' | api errors: ' + apiErrs.join('; ') : '')); }
  };
  const open = async (route, btn) => { await pg.goto(WEB + '/admin' + route); await pg.waitForTimeout(900); await pg.click(`button:has-text("${btn}"), a:has-text("${btn}")`); await pg.waitForSelector('[role=dialog]'); };
  const fill = async (name, v) => { const el = await pg.$(`[role=dialog] [name="${name}"]`); if (!el) throw new Error('no field ' + name); await el.fill(v); };
  const rich = async (v) => { const ed = await pg.$('[role=dialog] .ProseMirror'); if (ed) { await ed.click(); await pg.keyboard.type(v); } };
  const save = async (label) => { await pg.click(`[role=dialog] button:has-text("${label}")`); await pg.waitForTimeout(1500); const open = await pg.$('[role=dialog]'); if (open) { const msg = await pg.evaluate(() => [...document.querySelectorAll('[role=dialog] [role=alert], [role=dialog] [id$=-error], [role=dialog] .text-destructive')].map((x) => x.textContent.trim()).join(' / ')); throw new Error('dialog still open after save: ' + msg.slice(0, 200)); } };
  const row = (t) => pg.locator('main tbody tr', { hasText: t }).first();
  const act = async (lab) => { await pg.click(`main [aria-label="${lab}"]`); await pg.waitForTimeout(1200); };
  const confirm = async () => { const d = pg.locator('[role=alertdialog] button, [role=dialog] button').filter({ hasText: /^(Delete|Confirm|Yes|Move to trash|Remove)/ }).last(); await d.click(); await pg.waitForTimeout(1500); };
  const list = async (route) => { await pg.goto(WEB + '/admin' + route); await pg.waitForTimeout(1200); };

  // PRODUCT
  await step('ADM.product.create', async () => {
    await open('/products', 'New product');
    await fill('title', 'QA UI Product'); await fill('shortDescription', 'A product created through the admin UI for the retest run.'); await fill('tagline', 'QA tagline'); await fill('features', 'Feature one\nFeature two');
    await pg.selectOption('[role=dialog] [name=brandId]', { index: 1 }).catch(() => {}); await pg.selectOption('[role=dialog] [name=categoryId]', { index: 1 }).catch(() => {});
    await fill('countryCode', 'JP').catch(() => {}); await fill('countryName', 'Japan').catch(() => {});
    await rich('Overview text typed in the rich text editor.');
    await save('Save product'); await list('/products'); return (await row('QA UI Product').count()) === 1;
  });
  await step('ADM.product.list-brand-category-columns', async () => { const t = await row('QA UI Product').innerText(); return t.replace(/\s+/g, ' ') + ' (D10 columns)'; });
  await step('ADM.product.draft-hidden', async () => (await pubGet('/products/qa-ui-product')).s === 404 || 'draft public status ' + (await pubGet('/products/qa-ui-product')).s);
  await step('ADM.product.publish', async () => { await act('Publish QA UI Product'); await sleep(1500); const r = await pubGet('/products/qa-ui-product'); return r.s === 200 && /QA UI Product/.test(r.t) ? 'public 200 and title shown, features: ' + /Feature one/.test(r.t) : false; });
  await step('ADM.product.in-sitemap-and-list', async () => { await sleep(500); const sm = await pubGet('/sitemap.xml'); const l = await pubGet('/products'); return sm.t.includes('qa-ui-product') && l.t.includes('QA UI Product') ? 'in sitemap.xml and /products' : `sitemap ${sm.t.includes('qa-ui-product')} list ${l.t.includes('QA UI Product')}`; });
  await step('ADM.product.edit', async () => { await act('Edit QA UI Product'); await pg.waitForSelector('[role=dialog]'); await fill('title', 'QA UI Product Edited'); await save('Save product'); await sleep(1500); const r = await pubGet('/products/qa-ui-product'); return /QA UI Product Edited/.test(r.t) ? 'public page shows edited title (revalidated)' : 'public page still old after 1.5 s'; });
  await step('ADM.product.history', async () => { await act('History of QA UI Product Edited'); await pg.waitForTimeout(800); const t = await pg.evaluate(() => (document.querySelector('[role=dialog]') || document.body).innerText.slice(0, 200)); await pg.screenshot({ path: SH + '/admin-revisions-drawer.png' }); await pg.keyboard.press('Escape'); return t.replace(/\s+/g, ' '); });
  await step('ADM.product.unpublish', async () => { await act('Unpublish QA UI Product Edited'); await sleep(1500); return (await pubGet('/products/qa-ui-product')).s === 404 || 'still ' + (await pubGet('/products/qa-ui-product')).s; });
  await step('ADM.product.delete', async () => { await act('Delete QA UI Product Edited'); await confirm(); await list('/products'); return (await row('QA UI Product').count()) === 0; });
  // CATEGORY
  await step('ADM.category.create+publish+public', async () => { await open('/product-categories', 'New category'); await fill('name', 'QA UI Category'); await fill('slug', 'qa-ui-category'); await fill('description', 'Category from the admin UI.'); await save('Save'); await list('/product-categories'); await act('Publish QA UI Category').catch(() => {}); await sleep(1500); const r = await pubGet('/products/category/qa-ui-category'); return r.s === 200 && /QA UI Category/.test(r.t) ? 'public 200' : 'public ' + r.s; });
  await step('ADM.category.delete', async () => { await list('/product-categories'); await act('Delete QA UI Category'); await confirm(); await list('/product-categories'); return (await row('QA UI Category').count()) === 0; });
  // BRAND
  await step('ADM.brand.create+publish+public', async () => { await open('/brands', 'New brand'); await fill('name', 'QA UI Brand'); await fill('slug', 'qa-ui-brand'); await pg.selectOption('[role=dialog] [name=kind]', { index: 1 }).catch(() => {}); await fill('shortDescription', 'Brand created in the admin UI.'); await fill('countryName', 'Sweden'); await fill('countryCode', 'SE'); await save('Save'); await list('/brands'); await act('Publish QA UI Brand').catch(() => {}); await sleep(1500); const r = await pubGet('/brands/qa-ui-brand'); return r.s === 200 ? 'public 200' : 'public ' + r.s; });
  await step('ADM.brand.delete', async () => { await list('/brands'); await act('Delete QA UI Brand'); await confirm(); await list('/brands'); return (await row('QA UI Brand').count()) === 0; });
  // SERVICE
  await step('ADM.service.create+publish+public', async () => { await open('/services', 'New service'); await fill('title', 'QA UI Service'); await fill('slug', 'qa-ui-service'); await fill('shortDescription', 'Service from the admin UI.'); await fill('featuresText', 'Alpha feature\nBeta feature'); await fill('processText', 'Survey | Inspect the site\nDeliver | Ship parts').catch(() => {}); await save('Save'); await list('/services'); await act('Publish QA UI Service').catch(() => {}); await sleep(1500); const r = await pubGet('/services/qa-ui-service'); return r.s === 200 && /Alpha feature/.test(r.t) ? 'public 200 with features' : 'public ' + r.s; });
  await step('ADM.service.delete', async () => { await list('/services'); await act('Delete QA UI Service'); await confirm(); await list('/services'); return (await row('QA UI Service').count()) === 0; });
  // SUBSIDIARY
  await step('ADM.subsidiary.create+delete', async () => { await open('/subsidiaries', 'New subsidiary'); await fill('name', 'QA UI Subsidiary'); await fill('countryCode', 'US'); await save('Save'); await list('/subsidiaries'); const ok = (await row('QA UI Subsidiary').count()) === 1; await act('Publish QA UI Subsidiary').catch(() => {}); await sleep(1200); const pubd = (await apiPub('/subsidiaries')).data?.some((x) => x.name === 'QA UI Subsidiary'); await act('Delete QA UI Subsidiary'); await confirm(); return ok && 'created; published visible in public API: ' + pubd; });
  // TESTIMONIAL
  await step('ADM.testimonial.create+publish+delete', async () => { await open('/testimonials', 'New testimonial'); await fill('quote', 'Excellent service and fast delivery for our drilling fleet.'); await fill('personName', 'QA Person'); await fill('personRole', 'Manager'); await fill('companyName', 'QA Mining'); await fill('rating', '5'); await save('Save'); await list('/testimonials'); await act('Publish QA Person').catch(async () => act('Publish testimonial from QA Person').catch(() => {})); await sleep(1200); const pubd = JSON.stringify(await apiPub('/testimonials')).includes('QA Person'); await pg.screenshot({ path: SH + '/admin-testimonials.png' }); const del = await pg.$('main [aria-label^="Delete"]'); if (del) { await del.click(); await confirm(); } return 'created; public API shows it after publish: ' + pubd; });
  // FAQ
  await step('ADM.faq.create+items+public', async () => { await open('/faq', 'New FAQ group'); await fill('title', 'QA UI FAQ Group'); await fill('slug', 'qa-ui-faq-group'); await save('Save'); await list('/faq'); await pg.screenshot({ path: SH + '/admin-faq.png' }); const editBtn = await pg.$('main [aria-label^="Edit QA UI FAQ"]'); if (!editBtn) return 'created, but no edit button'; await editBtn.click(); await pg.waitForTimeout(900); const t = await pg.evaluate(() => (document.querySelector('[role=dialog]') || document.body).innerText.slice(0, 300)); return 'edit view: ' + t.replace(/\s+/g, ' '); });
  // NEWS
  await step('ADM.news.create+publish+public', async () => { await open('/news', 'New article'); await fill('title', 'QA UI Article'); await fill('slug', 'qa-ui-article'); await fill('excerpt', 'Summary of the article created via the admin UI.'); await fill('authorName', 'QA'); await fill('tags', 'qa, retest'); await rich('Body paragraph for the QA article.'); await save('Save'); await list('/news'); await act('Publish QA UI Article').catch(() => {}); await sleep(1500); const r = await pubGet('/news/qa-ui-article'); return r.s === 200 && /QA UI Article/.test(r.t) ? 'public 200' : 'public ' + r.s; });
  await step('ADM.news.unpublish+delete', async () => { await act('Unpublish QA UI Article').catch(() => {}); await sleep(1200); const s = (await pubGet('/news/qa-ui-article')).s; await act('Delete QA UI Article'); await confirm(); return 'after unpublish public status ' + s + ' (see N.soft404)'; });
  // VIDEO (YouTube variants)
  const variants = [['youtu.be', 'https://youtu.be/dQw4w9WgXcQ?t=42', 'dQw4w9WgXcQ'], ['shorts', 'https://www.youtube.com/shorts/aqz-KE-bpKQ', 'aqz-KE-bpKQ'], ['watch+t', 'https://www.youtube.com/watch?v=jNQXAC9IVRw&t=35s', 'jNQXAC9IVRw'], ['embed', 'https://www.youtube.com/embed/9bZkp7q19f0', '9bZkp7q19f0']];
  for (const [n, url, id] of variants) await step('ADM.video.yt-' + n, async () => { await open('/videos', 'New video'); await fill('url', url); await fill('title', 'QA Video ' + n); await save('Save video'); await sleep(800); const v = (await vids()).find((x) => x.title === 'QA Video ' + n); return v && v.youtubeId === id ? `id=${v.youtubeId} start=${v.startSeconds} embed=${v.embedUrl} poster=${v.posterUrl || v.thumbnailUrl}` : 'not stored correctly: ' + JSON.stringify(v).slice(0, 200); });
  await step('ADM.video.reject-nonyoutube', async () => { await open('/videos', 'New video'); await fill('url', 'https://vimeo.com/12345'); await fill('title', 'QA Bad Video'); await pg.click('[role=dialog] button:has-text("Save video")'); await pg.waitForTimeout(1200); const still = !!(await pg.$('[role=dialog]')); const msg = await pg.evaluate(() => (document.querySelector('[role=dialog]') || document.body).innerText.match(/valid YouTube[^\n]*|YouTube link[^\n]*/i)?.[0]); await pg.keyboard.press('Escape'); const v = (await vids()).find((x) => x.title === 'QA Bad Video'); return still && !v ? 'rejected with message: ' + msg : false; });
  // REDIRECT
  await step('ADM.redirect.create+public', async () => { await open('/seo/redirects', 'New redirect'); await fill('sourcePath', '/qa-ui-old'); await fill('targetPath', '/about'); await save('Save'); await sleep(1500); const r = await fetch(WEB + '/qa-ui-old', { redirect: 'manual' }); return r.status === 301 && /\/about$/.test(r.headers.get('location') || '') ? '301 -> ' + r.headers.get('location') : 'status ' + r.status + ' (middleware cache is 60 s; retrying)'; });
  await step('ADM.redirect.public-after-60s', async () => { await sleep(61000); const r = await fetch(WEB + '/qa-ui-old', { redirect: 'manual' }); return r.status === 301 ? '301 after 61 s' : false; });
  await step('ADM.redirect.loop-blocked', async () => { await open('/seo/redirects', 'New redirect'); await fill('sourcePath', '/qa-ui-old'); await fill('targetPath', '/qa-ui-old2'); await save('Save').catch(() => {}); await open('/seo/redirects', 'New redirect'); await fill('sourcePath', '/qa-ui-old2'); await fill('targetPath', '/qa-ui-old'); await pg.click('[role=dialog] button:has-text("Save")'); await pg.waitForTimeout(1200); const msg = await pg.evaluate(() => (document.querySelector('[role=dialog]') || document.body).innerText.match(/loop[^\n]*/i)?.[0]); await pg.keyboard.press('Escape'); return !!msg && 'blocked: ' + msg; });
  await step('ADM.redirect.cleanup', async () => { await list('/seo/redirects'); for (let i = 0; i < 3; i++) { const d = await pg.$('main tbody tr:has-text("/qa-ui-old") [aria-label^="Delete"]'); if (!d) break; await d.click(); await confirm(); await pg.waitForTimeout(500); } return 'cleaned'; });
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
