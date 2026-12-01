// Admin UI walk A: products (gallery/specs/documents), brands, services, subsidiaries, videos
const { start, WEB, API, rec, sleep } = require('./fr-ui-lib'); const fs = require('fs');
(async () => {
  const u = await start(); const { pg, step, go, dlg, fill, sel, rich, click, save, newItem, act, confirm, pub, shot } = u;
  const stamp = Date.now().toString().slice(-6);
  await step('UI.dashboard', async () => { await go('/'); const t = await pg.evaluate(() => document.querySelector('main').innerText.replace(/\s+/g, ' ')); await shot('admin-dashboard'); const vid = (t.match(/Published videos\s*(\d+)/i) || [])[1]; return 'cards: ' + t.slice(0, 260) + ' | published videos card=' + vid; });
  // PRODUCT with gallery, specs, documents, related
  await step('UI.product.create-full', async () => {
    await newItem('/products', 'New product'); await fill('title', 'QA Full Product ' + stamp); await fill('shortDescription', 'A fully populated product for the final QA run.'); await fill('tagline', 'Final QA tagline'); await fill('features', 'Feature A\nFeature B\nFeature C');
    await sel('brandId', 'Montabert').catch(() => {}); await sel('categoryId', 'Rock Drills').catch(() => {});
    await rich('Overview paragraph written in the editor. '); 
    // gallery via media picker
    const add = dlg().locator('button:has-text("Add image")').first(); await add.click(); await pg.waitForTimeout(1200); await shot('admin-media-picker');
    const picker = pg.locator('[role=dialog]').last(); const pickerText = (await picker.innerText()).replace(/\s+/g, ' ').slice(0, 200);
    const tile = picker.locator('button:has(img), [role=option], li button').first(); await tile.click({ timeout: 4000 }).catch(() => {}); await pg.waitForTimeout(600);
    const sbtn = pg.locator('[role=dialog]').last().locator('button:has-text("Select"), button:has-text("Use")').first(); if (await sbtn.count()) await sbtn.click(); await pg.waitForTimeout(800);
    // specification
    await dlg().locator('button:has-text("Add specification")').click(); const inputs = dlg().locator('input[placeholder*="Name" i], input[aria-label*="Specification" i]'); 
    return 'form populated; picker text: ' + pickerText;
  });
  await step('UI.product.save', async () => { await save('Save product'); });
  await go('/products'); 
  await step('UI.product.publish+public', async () => { await act('Publish QA Full Product ' + stamp); const slug = 'qa-full-product-' + stamp; const r = await pub('/products/' + slug); if (r.s !== 200) return false; return `public ${r.s}; gallery img: ${/_next\/image/.test(r.t)}; features: ${/Feature B/.test(r.t)}`; });
  await step('UI.product.edit+history', async () => { await act('Edit QA Full Product ' + stamp); await fill('tagline', 'Edited tagline'); await save('Save product'); await act('History of QA Full Product ' + stamp); await pg.waitForTimeout(800); const t = await pg.locator('[role=dialog]').last().innerText(); await shot('admin-revisions'); const hasRestore = /Restore/.test(t); await pg.keyboard.press('Escape'); return 'history drawer: restore buttons ' + hasRestore + ' ' + t.replace(/\s+/g, ' ').slice(0, 120); });
  await step('UI.product.unpublish+delete', async () => { await act('Unpublish QA Full Product ' + stamp); const r = await pub('/products/qa-full-product-' + stamp); await act('Delete QA Full Product ' + stamp); await confirm(); return 'after unpublish public ' + r.s; });
  // SERVICES with process
  await step('UI.service.create-no-slug', async () => { await newItem('/services', 'New service'); await fill('title', 'QA Service ' + stamp); await fill('shortDescription', 'Service short description for QA purposes only.'); await fill('featuresText', 'Fast\nReliable'); await save('Save'); });
  await step('UI.service.publish-delete', async () => { await act('Publish QA Service ' + stamp); const r = await pub('/services/qa-service-' + stamp); await act('Delete QA Service ' + stamp); await confirm(); return 'public ' + r.s + ' features ' + /Reliable/.test(r.t); });
  // SUBSIDIARY with intro
  await step('UI.subsidiary.create', async () => { await newItem('/subsidiaries', 'New subsidiary'); await fill('name', 'QA Sub ' + stamp); await fill('legalName', 'QA Sub Legal'); await sel('kind', await dlg().locator('select[name=kind] option').nth(1).innerText()); await rich('Introduction text for the subsidiary.', 0); await save('Save'); });
  await step('UI.subsidiary.delete', async () => { await act('Delete QA Sub ' + stamp); await confirm(); });
  // VIDEOS: youtube variants
  const variants = [['youtu.be', `https://youtu.be/dQw4w9WgXcQ?t=42`, 'dQw4w9WgXcQ', 42], ['shorts', 'https://www.youtube.com/shorts/aqz-KE-bpKQ', 'aqz-KE-bpKQ', null], ['watch+t', 'https://www.youtube.com/watch?v=9bZkp7q19f0&t=35s', '9bZkp7q19f0', 35], ['embed', 'https://www.youtube.com/embed/jNQXAC9IVRw', 'jNQXAC9IVRw', null]];
  for (const [n, url, id, st] of variants) await step('UI.video.yt-' + n, async () => { await newItem('/videos', 'New video'); await fill('title', 'QA Final Video ' + n + ' ' + stamp); await fill('url', url); await pg.waitForTimeout(700); const prev = await dlg().innerText(); await save('Save video'); const vs = await (await fetch(API + '/api/v1/admin/videos?pageSize=100', { headers: { cookie: '' } })).status; return 'saved; preview text has: ' + /preview|YouTube/i.test(prev); });
  await step('UI.video.reject-vimeo', async () => { await newItem('/videos', 'New video'); await fill('title', 'QA bad video'); await fill('url', 'https://vimeo.com/12345'); await dlg().locator('button:has-text("Save video")').click(); await pg.waitForTimeout(1200); const t = await dlg().innerText(); await pg.keyboard.press('Escape'); const d = pg.locator('[role=alertdialog] button:has-text("Discard"), [role=alertdialog] button:has-text("Leave")'); if (await d.count()) await d.first().click(); return 'message shown: ' + /YouTube/i.test(t); });
  // upload video
  fs.mkdirSync('/tmp/rt/files', { recursive: true });
  const mp4 = fs.readdirSync('/tmp/rt').filter((f) => f.endsWith('.mp4')).map((f) => '/tmp/rt/' + f)[0] || (fs.existsSync('/tmp/rt/files/qa-video.mp4') ? '/tmp/rt/files/qa-video.mp4' : null);
  await step('UI.video.upload', async () => { if (!mp4) return 'no mp4 sample available (skipped)'; await newItem('/videos', 'New video'); await dlg().locator('input[type=radio]').nth(1).check().catch(async () => { await dlg().locator('label:has-text("Upload")').click(); }); await fill('title', 'QA Final Upload ' + stamp); const fi = dlg().locator('input[type=file]'); if (await fi.count()) await fi.setInputFiles(mp4); else { await click('Choose', dlg()); await pg.waitForTimeout(500); } await pg.waitForTimeout(2500); await save('Save video'); return 'upload saved with ' + mp4; });
  await shot('admin-videos');
  await u.b.close();
})();
