const { start, WEB, rec } = require('./fr-ui-lib'); const { Client } = require('./fr-lib');
(async () => {
  const a = new Client(); await a.login(); const st = Date.now(); const r = await a.call('POST', '/api/v1/admin/pages', { title: 'QA Blocks Page ' + st, slug: 'qa-blocks-' + st, template: 'DEFAULT' }); const id = r.j.id;
  const u = await start(); const { pg, step, go, shot, act, confirm, pub } = u;
  await step('UI.page.blocks-add-rich-save', async () => {
    await go('/pages/' + id); const s = pg.locator('[aria-label="Block type to add"]'); const tag = await s.evaluate((e) => e.tagName);
    if (tag === 'SELECT') await s.selectOption({ label: 'Rich text' }); else { await s.click(); await pg.locator('[role=option]:has-text("Rich text")').click(); }
    await pg.locator('main button:has-text("Add")').first().click(); await pg.waitForTimeout(800);
    await pg.locator('.ProseMirror').first().click(); await pg.keyboard.type('Block body text ' + st); await pg.locator('main button:has-text("Save blocks")').click(); await pg.waitForTimeout(1500); await shot('admin-page-blocks'); return 'saved';
  });
  await step('UI.page.publish-with-block+public', async () => { await go('/pages'); await act('Publish QA Blocks Page ' + st); await u.sleep(2500); const q = await pub('/qa-blocks-' + st); return q.s === 200 && q.t.includes('Block body text ' + st) ? 'public 200 with block text' : `public ${q.s} has=${q.t.includes('Block body text ' + st)}`; });
  await step('UI.page.unpublish-delete', async () => { await go('/pages'); await act('Unpublish QA Blocks Page ' + st); await act('Delete QA Blocks Page ' + st); await confirm(); return 'ok'; });
  await step('UI.signout', async () => { await go('/'); await pg.locator('[aria-label="Sign out"]').click(); await pg.waitForTimeout(1500); const u1 = pg.url(); await pg.goto(WEB + '/admin/products'); await pg.waitForTimeout(800); return /login/.test(u1) && /login/.test(pg.url()) ? 'signed out -> ' + u1 + '; /admin/products redirects to login' : 'urls ' + u1 + ' ' + pg.url(); });
  await u.b.close();
})();
