const { chromium } = require('playwright');
const { WEB, API, EMAIL, PW, rec, sleep } = require('./fr-lib');
const SH = '/home/user/Barathon-Website/docs/qa/shots/final';
async function start(opts = {}) {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: opts.viewport || { width: 1440, height: 900 }, deviceScaleFactor: 1 }); const pg = await ctx.newPage();
  const apiErrs = []; pg.on('response', (r) => { if (r.status() >= 400 && /api\/v1/.test(r.url())) apiErrs.push(r.status() + ' ' + r.request().method() + ' ' + r.url().replace(WEB, '').slice(0, 90)); });
  const pageErrs = []; pg.on('pageerror', (e) => pageErrs.push(e.message.slice(0, 120)));
  const dialogs = []; pg.on('dialog', (d) => { dialogs.push(d.message()); d.dismiss(); });
  await pg.goto(WEB + '/admin/login'); await pg.fill('input[type=email], input[name=email]', EMAIL); await pg.fill('input[type=password]', PW); await pg.click('button[type=submit]'); await pg.waitForURL(/\/admin(\/)?$/);
  const step = async (id, fn) => { apiErrs.length = 0; pageErrs.length = 0; try { const r = await fn(); rec(id, r === false ? 'FAIL' : 'PASS', (typeof r === 'string' ? r : 'ok') + (apiErrs.length ? ' | api errors: ' + apiErrs.join('; ') : '') + (pageErrs.length ? ' | page errors: ' + pageErrs.join('; ') : '')); } catch (e) { rec(id, 'FAIL', 'exception ' + e.message.split('\n')[0].slice(0, 220) + (apiErrs.length ? ' | api errors: ' + apiErrs.join('; ') : '')); try { await pg.keyboard.press('Escape'); } catch {} } };
  const go = async (route) => { await pg.goto(WEB + '/admin' + route); await pg.waitForTimeout(1100); };
  const dlg = () => pg.locator('[role=dialog]').last();
  const fill = async (name, v) => { const el = dlg().locator(`[name="${name}"]`).first(); await el.fill(v); };
  const sel = async (name, label) => { await dlg().locator(`select[name="${name}"]`).selectOption({ label }); };
  const rich = async (v, idx = 0) => { const ed = dlg().locator('.ProseMirror').nth(idx); await ed.click(); await pg.keyboard.type(v); };
  const click = async (txt, scope) => { await (scope || pg).locator(`button:has-text("${txt}")`).first().click(); };
  const save = async (label) => { await dlg().locator(`button:has-text("${label}")`).last().click(); await pg.waitForTimeout(1600); if (await pg.locator('[role=dialog]').count()) { const msg = await pg.evaluate(() => [...document.querySelectorAll('[role=dialog] [role=alert], [role=dialog] .text-destructive, [role=dialog] [id$=-error]')].map((x) => x.textContent.trim()).join(' / ')); throw new Error('dialog still open after save: ' + msg.slice(0, 250)); } };
  const newItem = async (route, btn) => { await go(route); await pg.locator(`main button:has-text("${btn}"), main a:has-text("${btn}")`).first().click(); await pg.waitForSelector('[role=dialog]'); };
  const act = async (lab) => { await pg.locator(`main [aria-label="${lab}"]`).first().click(); await pg.waitForTimeout(1300); };
  const confirm = async () => { await pg.locator('[role=alertdialog] button, [role=dialog] button').filter({ hasText: /^(Delete|Confirm|Yes|Move to trash|Remove)/ }).last().click(); await pg.waitForTimeout(1500); };
  const pub = async (p) => { const r = await fetch(WEB + p); return { s: r.status, t: await r.text() }; };
  const shot = async (name) => pg.screenshot({ path: `${SH}/${name}.png` });
  return { b, pg, ctx, step, go, dlg, fill, sel, rich, click, save, newItem, act, confirm, pub, shot, apiErrs, dialogs, sleep };
}
module.exports = { start, WEB, API, rec, sleep, SH };
