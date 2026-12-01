const { chromium } = require('playwright'); const { WEB, rec, sleep } = require('./rt-lib');
(async () => {
  const b = await chromium.launch(); const pg = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  const reqs = []; pg.on('request', (r) => reqs.push(r.url()));
  await sleep(2500);
  await pg.goto(WEB + '/', { waitUntil: 'load' }); await pg.waitForTimeout(1500);
  const hasItem = await pg.evaluate(() => /QA Upload Video/.test(document.body.innerText));
  rec('VID.home-lists-upload', hasItem ? 'PASS' : 'FAIL', 'upload video appears in home Featured Videos after publish/revalidate: ' + hasItem);
  if (hasItem) {
    await pg.locator('button, a', { hasText: 'QA Upload Video' }).first().click(); await pg.waitForTimeout(1500);
    const v = await pg.evaluate(() => { const e = document.querySelector('video'); return e && { controls: e.controls, preload: e.preload, poster: e.poster, src: e.currentSrc || e.src, ready: e.readyState, err: e.error && e.error.code }; });
    rec('VID.upload-native-markup', v && v.controls && v.preload === 'metadata' && v.poster ? 'PASS' : 'FAIL', JSON.stringify(v));
    await pg.screenshot({ path: '/home/user/Barathon-Website/docs/qa/shots/retest/video-upload-player.png', clip: { x: 0, y: 700, width: 1440, height: 800 } }).catch(() => {});
    const t = await pg.evaluate(async () => { const e = document.querySelector('video'); if (!e) return null; e.muted = true; try { await e.play(); } catch (x) { return 'play rejected ' + x.message; } await new Promise((r) => setTimeout(r, 1200)); return { current: e.currentTime, paused: e.paused, dur: e.duration }; });
    rec('VID.upload-plays', t && t.current > 0 ? 'PASS' : 'FAIL', JSON.stringify(t) + ' (Chromium headless without h264: ' + 'may fail codec)');
    rec('VID.no-youtube-for-upload', reqs.filter((u) => /youtube\.com|youtube-nocookie/.test(u)).length === 0 ? 'PASS' : 'FAIL', 'youtube requests: ' + reqs.filter((u) => /youtube\.com|youtube-nocookie/.test(u)).length);
  }
  const sm = await (await fetch(WEB + '/video-sitemap.xml')).text();
  rec('VID.video-sitemap', /<video:video>/.test(sm) ? 'PASS' : 'FAIL', `len ${sm.length}; video entries ${(sm.match(/<video:video>/g) || []).length}; has upload ${/QA Upload Video/.test(sm)}; sample ${sm.replace(/\n/g, '').slice(0, 500)}`);
  rec('VID.sitemap-index', 'INFO', 'sitemap.xml mentions video-sitemap: ' + /video-sitemap/.test(await (await fetch(WEB + '/sitemap.xml')).text()) + '; robots mentions: ' + /video-sitemap/.test(await (await fetch(WEB + '/robots.txt')).text()));
  // VideoObject JSON-LD on brand page & product page & home
  for (const p of ['/', '/brands/montabert', '/products/montabert']) { const h = await (await fetch(WEB + p)).text(); const lds = [...h.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => { try { return JSON.parse(m[1]); } catch { return null; } }).filter(Boolean); const vo = lds.flatMap((x) => (Array.isArray(x) ? x : x['@graph'] || [x])).filter((x) => x['@type'] === 'VideoObject'); rec('VID.jsonld' + p, vo.length ? 'PASS' : 'FAIL', `VideoObject count ${vo.length}; fields ${vo[0] ? Object.keys(vo[0]).join(',') : ''}; embedUrl ${vo[0]?.embedUrl}`); }
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
