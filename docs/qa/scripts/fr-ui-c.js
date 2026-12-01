const { start, rec } = require('./fr-ui-lib');
(async () => {
  const u = await start({ viewport: { width: 390, height: 844 } }); const { pg, go, shot, step } = u;
  for (const [n, r] of [['dashboard', '/'], ['products', '/products'], ['media', '/media'], ['messages', '/messages'], ['settings', '/settings'], ['homepage', '/homepage']]) {
    await step('UI.admin390.' + n, async () => { await go(r); await shot('admin-390-' + n); const o = await pg.evaluate(() => ({ ox: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1, sw: document.documentElement.scrollWidth })); return o.ox ? false : 'no horizontal overflow (scrollWidth ' + o.sw + ')'; });
  }
  await step('UI.admin390.nav-drawer', async () => { await go('/'); await pg.locator('[aria-label="Open navigation"]').click(); await pg.waitForTimeout(600); await shot('admin-390-nav'); return 'drawer opened'; });
  await u.b.close();
  const d = await start(); await d.go('/'); await d.step('UI.admin.dark-mode', async () => { await d.pg.locator('[aria-label="Dark theme"]').click(); await d.pg.waitForTimeout(600); const bg = await d.pg.evaluate(() => getComputedStyle(document.body).backgroundColor); await d.shot('admin-dark-dashboard'); await d.go('/products'); await d.shot('admin-dark-products'); return 'body bg ' + bg; }); await d.b.close();
})();
