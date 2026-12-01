// Regression check of HTML sanitisation after sanitize-html 2.18.2 / htmlparser2 10 upgrade
const { Client, rec, WEB } = require('./fr-lib');
(async () => {
  const a = new Client(); const lg = await a.login(); console.log('login', lg.s);
  const P = '/api/v1'; const SL = 'qa-sanitize-' + Date.now();
  const payloads = {
    script: '<p>safe</p><script>alert(1)</script>',
    onerror: '<img src=x onerror=alert(1)>',
    jsHref: '<a href="javascript:alert(2)">j</a>',
    jsHrefEnc: '<a href="jav&#x61;script:alert(3)">j2</a>',
    dataHref: '<a href="data:text/html,<script>alert(4)</script>">d</a>',
    iframe: '<iframe src="//evil.example"></iframe>',
    svg: '<svg onload=alert(5)><circle/></svg>',
    style: '<p style="background:url(javascript:alert(6))" onclick="alert(7)">s</p>',
    nested: '<scr<script>ipt>alert(8)</scr</script>ipt>',
    math: '<math><mtext><table><mglyph><style><!--</style><img title="--&gt;&lt;img src=1 onerror=alert(9)&gt;">',
    noscript: '<noscript><p title="</noscript><img src=x onerror=alert(10)>"></noscript>',
    form: '<form action="javascript:alert(11)"><button formaction="javascript:alert(12)">x</button></form>',
    target: '<a href="https://example.org" target="_blank">t</a>',
    keep: '<h2>Heading</h2><ul><li><strong>bold</strong> <em>it</em></li></ul><table><tr><td>c</td></tr></table><blockquote>q</blockquote><a href="https://example.org">ok</a>',
  };
  payloads.yt='<iframe src="https://www.youtube-nocookie.com/embed/AJSPVh_fCoY"></iframe>'; const html = Object.values(payloads).join('\n');
  let r = await a.call('POST', P + '/admin/pages', { title: 'QA Sanitize', slug: SL, template: 'DEFAULT' });
  const id = r.j?.id; console.log('page', r.s, id);
  if (!id) { console.log(r.txt); return; }
  r = await a.call('POST', P + `/admin/pages/${id}/blocks`, { type: 'RICH_TEXT', data: { html } }); console.log('block', r.s);
  await a.call('POST', P + `/admin/pages/${id}/publish`, {});
  const pub = await fetch('http://localhost:4800' + P + '/public/pages/'+SL+''); const j = await pub.json();
  const out = JSON.stringify(j.blocks?.map((b) => b.data?.html ?? b.html)); console.log('PUBLIC HTML:\n' + (j.blocks?.[0]?.data?.html ?? JSON.stringify(j).slice(0, 1500)));
  const bad = /<script|onerror|onload|onclick|javascript:|<iframe[^>]*src|formaction|data:text\/html|<svg|<form|<style|<noscript|<math/i.test(out);
  rec('SAN.rich.api', bad ? 'FAIL' : 'PASS', 'bad pattern in public html: ' + bad);
  const kept = /<h2>Heading/.test(out) && /<strong>bold/.test(out) && /<table>/.test(out) && /href=\\"https:\/\/example.org/.test(out);
  rec('SAN.rich.keep', kept ? 'PASS' : 'FAIL', 'legit formatting kept: ' + kept);
  // web render
  const w = await (await fetch(WEB + '/'+SL)).text(); const m = w.match(/.{40}(<script[^>]*>[^<]*alert\(|onerror=|javascript:alert|<iframe[^>]*src=).{40}/i); const wb = !!m; console.log('web match', m && m[0]);
  rec('SAN.rich.web', wb ? 'FAIL' : 'PASS', 'web page status ok, injected payload present in HTML: ' + wb);
  // post body + product contentHtml
  r = await a.call('POST', P + '/admin/posts', { title: 'QA Sanitize Post', excerpt: 'Sanitize test excerpt text.', bodyHtml: html });
  const pid = r.j?.id; console.log('post', r.s);
  if (pid) { const pp = await a.call('GET', P + '/admin/posts/' + pid); const bb = /<script|onerror|javascript:|<iframe[^>]*src|formaction/i.test(pp.j?.bodyHtml || ''); rec('SAN.post.admin', bb ? 'FAIL' : 'PASS', 'admin stored bodyHtml bad=' + bb); await a.call('DELETE', P + '/admin/posts/' + pid); await a.call('DELETE', P + '/admin/posts/' + pid + '/purge').catch(()=>{}); }
  await a.call('DELETE', P + '/admin/pages/' + id);
})();
