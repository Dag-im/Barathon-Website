const { chromium } = require('playwright'); const { WEB, rec } = require('./rt-lib');
(async () => {
  const b = await chromium.launch(); const pg = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  await pg.goto(WEB + '/admin/login'); await pg.fill('input[type=email]', 'admin@example.com'); await pg.fill('input[type=password]', 'Correct-Horse-Battery-9'); await pg.click('button[type=submit]'); await pg.waitForURL(/\/admin(\/)?$/);
  await pg.goto(WEB + '/admin/products'); await pg.waitForTimeout(1500);
  const rows = await pg.$$eval('main tbody tr', (r) => r.map((x) => [...x.querySelectorAll('td')].map((t) => t.innerText.replace(/\s+/g, ' ').trim().slice(0, 28)).join(' | ')));
  rec('D10', rows.slice(0, 8).every((r) => !/\|\s*—\s*\|\s*—/.test(r)) && !rows.some((r) => /warning/i.test(r)) ? 'PASS' : 'FAIL', rows.slice(0, 4).join(' || '));
  // brand edit via UI
  await pg.goto(WEB + '/admin/brands'); await pg.waitForTimeout(1200); await pg.click('main [aria-label^="Edit Montabert"]'); await pg.waitForSelector('[role=dialog]');
  await pg.fill('[role=dialog] [name=shortDescription]', 'Since 1921, montabert products have been produced with a commitment to designing methods and solutions focused on productivity, reliability and safety (edited).'); await pg.click('[role=dialog] button:has-text("Save")'); await pg.waitForTimeout(1500);
  const closed = !(await pg.$('[role=dialog]')); const api = await (await fetch('http://localhost:4400/api/v1/public/brands/montabert')).json(); rec('D5', closed && /\(edited\)/.test(api.shortDescription || '') ? 'PASS' : 'FAIL', 'brand edit via UI saved: ' + closed + ' ; public shortDescription edited ' + /\(edited\)/.test(api.shortDescription || ''));
  await b.close();
  for (const p of ['/', '/about', '/products', '/brands', '/services', '/contact', '/news', '/faq', '/products/montabert']) { const h = await (await fetch(WEB + p)).text(); const t = h.match(/<title>([^<]*)<\/title>/)[1]; rec('D11' + p, /Barathon/.test(h.replace(/<script[\s\S]*?<\/script>/g, '')) ? 'FAIL' : 'PASS', 'title="' + t + '" contains "Barathon": ' + /Barathon/.test(h.replace(/<script[\s\S]*?<\/script>/g, ''))); }
})();
