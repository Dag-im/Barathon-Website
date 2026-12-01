const { start, WEB, API, rec } = require('./fr-ui-lib');
(async () => {
  const u = await start(); const { pg, step, go, dlg, fill, sel, rich, click, save, newItem, act, confirm, pub, shot } = u; const stamp = Date.now().toString().slice(-6);
  await step('UI.subsidiary.create', async () => { await newItem('/subsidiaries', 'New subsidiary'); await fill('name', 'QA Sub ' + stamp); await fill('legalName', 'QA Sub Legal'); await fill('countryCode', 'ET'); await sel('kind', await dlg().locator('select[name=kind] option').nth(1).innerText()); await rich('Introduction text for the subsidiary.', 0); await save('Save'); });
  await step('UI.subsidiary.delete', async () => { await act('Delete QA Sub ' + stamp); await confirm(); });
  await step('UI.video.upload', async () => {
    await newItem('/videos', 'New video'); await dlg().locator('label:has-text("Upload a file")').click(); await fill('title', 'QA Final Upload ' + stamp); await pg.waitForTimeout(500);
    await dlg().locator('button:has-text("Choose")').first().click(); await pg.waitForTimeout(1000);
    const picker = pg.locator('[role=dialog]').last(); const fi = picker.locator('input[type=file]'); const n = await fi.count();
    if (n) { await fi.first().setInputFiles('/tmp/rt/files/qa-video.mp4'); await pg.waitForTimeout(5000); }
    const t = (await picker.innerText()).replace(/\s+/g, ' ').slice(0, 300); await shot('admin-video-upload-picker');
    return 'picker inputs ' + n + ': ' + t;
  });
  await u.b.close();
})();
