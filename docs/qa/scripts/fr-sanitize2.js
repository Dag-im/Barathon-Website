const { Client, rec, WEB } = require('./fr-lib');
const { chromium } = require('playwright');
(async () => {
  const a = new Client(); await a.login(); const P = '/api/v1'; const SL = 'qa-sanitize-' + Date.now();
  const html = ['<p>safe</p><script>alert(1)</script>','<img src=x onerror=alert(1)>','<a href="javascript:alert(2)">j</a>','<a href="jav&#x61;script:alert(3)">j2</a>','<a href="data:text/html,<script>alert(4)</script>">d</a>','<iframe src="//evil.example"></iframe>','<iframe src="https://www.youtube-nocookie.com/embed/AJSPVh_fCoY"></iframe>','<svg onload=alert(5)><circle/></svg>','<p style="background:url(javascript:alert(6))" onclick="alert(7)">s</p>','<scr<script>ipt>alert(8)</scr</script>ipt>','<math><mtext><table><mglyph><style><!--</style><img title="--&gt;&lt;img src=1 onerror=alert(9)&gt;">','<noscript><p title="</noscript><img src=x onerror=alert(10)>"></noscript>','<form action="javascript:alert(11)"><button formaction="javascript:alert(12)">x</button></form>','<h2>Heading</h2><ul><li><strong>b</strong></li></ul><a href="https://example.org">ok</a>'].join('\n');
  let r = await a.call('POST', P + '/admin/pages', { title: 'QA Sanitize', slug: SL, template: 'DEFAULT' }); const id = r.j.id;
  await a.call('POST', P + `/admin/pages/${id}/blocks`, { type: 'RICH_TEXT', data: { html } }); await a.call('POST', P + `/admin/pages/${id}/publish`, {});
  const j = await (await fetch('http://localhost:4800' + P + '/public/pages/' + SL)).json(); const h = j.blocks[0].html; console.log(h);
  const flag = (s) => /<script|<svg|<form|<style|<noscript|<math|\son\w+=|javascript:|data:text|formaction|<iframe[^>]*src=["'](?!https:\/\/www\.youtube-nocookie\.com\/)/i.test(s);
  rec('SAN.rich.api', flag(h) ? 'FAIL' : 'PASS', 'dangerous constructs in public API html: ' + flag(h) + '; evil iframe src removed, youtube-nocookie iframe kept=' + /youtube-nocookie\.com\/embed\/AJSPVh_fCoY/.test(h));
  const br = await chromium.launch({ executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome', args: ['--no-sandbox'] }); const pg = await br.newPage(); let dialogs = 0; pg.on('dialog', (d) => { dialogs++; d.dismiss(); });
  await pg.goto(WEB + '/' + SL, { waitUntil: 'networkidle' }); await pg.waitForTimeout(800);
  const dom = await pg.evaluate(() => { const m = document.querySelector('main'); const bad = [...m.querySelectorAll('*')].filter((e) => [...e.attributes].some((x) => /^on/i.test(x.name) || /^\s*javascript:/i.test(x.value))).map((e) => e.outerHTML.slice(0, 80)); return { bad, scripts: [...m.querySelectorAll('script')].filter((s) => !/ld\+json/.test(s.type)).length, iframes: [...m.querySelectorAll('iframe')].map((i) => i.src) }; });
  rec('SAN.rich.web', dialogs === 0 && dom.bad.length === 0 && dom.scripts === 0 ? 'PASS' : 'FAIL', `dialogs=${dialogs} badAttrs=${dom.bad.length} scripts in main=${dom.scripts} iframes=${JSON.stringify(dom.iframes)}`);
  // admin SVG upload path
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="100" height="100" onload="alert(1)"><script>alert(2)</script><a xlink:href="javascript:alert(3)"><rect width="50" height="50" onclick="alert(4)"/></a><foreignObject><div xmlns="http://www.w3.org/1999/xhtml">x</div></foreignObject><image href="https://evil.example/x.png"/><style>@import url(https://evil.example/a.css);</style></svg>';
  const fd = new FormData(); fd.append('file', new Blob([svg], { type: 'image/svg+xml' }), 'x.svg');
  const csrf = decodeURIComponent(a.jar.bt_csrf);
  const up = await fetch('http://localhost:4800' + P + '/admin/media', { method: 'POST', headers: { cookie: a.cookie(), 'x-csrf-token': csrf, origin: 'http://localhost:3800' }, body: fd }); const uj = await up.json().catch(() => ({}));
  const first = Array.isArray(uj.data) ? uj.data[0] : (uj.results ? uj.results[0] : uj); const m0 = first?.media || first?.item || first; console.log('svg upload', up.status, JSON.stringify(uj).slice(0, 300));
  const url = m0?.url || m0?.variants?.original?.url || m0?.publicUrl; 
  if (url) { const rr = await fetch(url.startsWith('http') ? url.replace(/^https?:\/\/localhost:3800/, 'http://localhost:3800') : 'http://localhost:3800' + url); const t = await rr.text(); const bad = /<script|onload|onclick|javascript:|foreignObject|evil\.example|<style/i.test(t); console.log(t.slice(0, 400)); console.log('csp', rr.headers.get('content-security-policy'), rr.headers.get('content-type')); rec('SAN.svg.upload', !bad ? 'PASS' : 'FAIL', 'sanitised svg served; dangerous constructs=' + bad + '; csp=' + (rr.headers.get('content-security-policy') || '').slice(0, 80)); }
  else rec('SAN.svg.upload', 'FAIL', 'could not locate url ' + JSON.stringify(uj).slice(0, 200));
  await br.close(); await a.call('DELETE', P + '/admin/pages/' + id);
})();
