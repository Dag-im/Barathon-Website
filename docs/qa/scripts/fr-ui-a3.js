const { start, WEB, API, rec } = require('./fr-ui-lib');
(async () => {
  const u = await start(); const { pg, step, go, dlg, fill, save, newItem, pub, shot } = u; const stamp = Date.now().toString().slice(-6);
  await step('UI.video.upload-save', async () => {
    await newItem('/videos', 'New video'); await dlg().locator('label:has-text("Upload a file")').click(); await fill('title', 'QA Final Upload ' + stamp);
    await dlg().locator('input#video-file').setInputFiles('/tmp/rt/files/qa-video.mp4'); await pg.waitForTimeout(800); await shot('admin-video-form-upload'); await save('Upload and save'); return 'saved';
  });
  await go('/videos'); await pg.waitForTimeout(500);
  await step('UI.video.upload-public', async () => { await pg.locator('main [aria-label="Publish QA Final Upload ' + stamp + '"]').click().catch(() => {}); await pg.waitForTimeout(1500); const j = await (await fetch('http://localhost:4800/api/v1/public/videos?pageSize=50')).json(); const v = j.data.find((x) => x.title === 'QA Final Upload ' + stamp); return v ? `public video sourceType=${v.sourceType} media=${v.mediaUrl} poster=${v.posterUrl}` : false; });
  await shot('admin-videos');
  await u.b.close();
})();
