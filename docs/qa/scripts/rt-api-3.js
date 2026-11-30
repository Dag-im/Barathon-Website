// Backend checklist G-J (media, contact, SEO, revalidation). API :4400 STORAGE_DRIVER=memory
const { Client, rec, sleep, API, ORIGIN } = require('./rt-lib');
const sharp = require('/home/user/Barathon-Website/apps/api/node_modules/sharp');
const P = '/api/v1', U = P + '/public';
const T = (id, cond, ev, neg = 'FAIL') => rec(id, cond ? 'PASS' : neg, ev);
async function upload(a, buf, name, type, extra = {}, path = '/admin/media') {
  const fd = new FormData(); fd.append('file', new Blob([buf], { type }), name); for (const [k, v] of Object.entries(extra)) fd.append(k, v);
  const csrf = decodeURIComponent(a.jar.bt_csrf);
  const r = await fetch(API + P + path, { method: 'POST', headers: { origin: ORIGIN, cookie: a.cookie(), 'x-csrf-token': csrf }, body: fd });
  const txt = await r.text(); let j = null; try { j = JSON.parse(txt); } catch {} let st = r.status; if (j && Array.isArray(j.data) && j.data[0] && 'ok' in j.data[0]) { const d = j.data[0]; st = d.ok ? r.status : (d.status || d.error?.statusCode || 422); j = d.ok ? { ...d.media, duplicates: d.duplicates || d.media?.duplicates } : { ...(d.error || d), code: d.code || d.error?.code }; } return { s: st, j, txt, raw: r.status };
}
(async () => {
  const a = new Client(); await a.login(); const pub = new Client();
  // G media
  const jpg = await sharp({ create: { width: 3000, height: 2000, channels: 3, background: '#335' } }).jpeg().withMetadata({ exif: { IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '9/1 1/1 0/1' } } }).toBuffer();
  let r = await upload(a, jpg, 'Secret Original Name.jpg', 'image/jpeg'); const m = r.j; 
  rec('B9.107a', r.s === 201 && m.width === 3000 && m.height === 2000 && m.url ? 'PASS' : 'FAIL', `${r.s} keys=${m && Object.keys(m).join()} variants=${JSON.stringify((m?.variants || []).map((v) => v.label + '.' + v.format)).slice(0, 300)}`);
  rec('B9.107b', 'INFO', 'blurhash=' + m?.blurhash + ' dominant=' + m?.dominantColor + ' status=' + m?.processingStatus + ' url=' + m?.url);
  await sleep(1500); const mm = (await a.call('GET', P + '/admin/media/' + m.id)).j; rec('B9.107c', mm.processingStatus === 'READY' ? 'PASS' : 'FAIL', 'status ' + mm.processingStatus + ' variants ' + JSON.stringify((mm.variants || []).map((v) => v.label + '.' + v.format)).slice(0, 300));
  const urls = [m.url, ...(mm.variants || []).map((v) => v.url).filter(Boolean)]; 
  rec('B9.108', urls.every((u) => /\/media\/\d{4}\/\d{2}\/[0-9a-f-]{36}\/v1\//.test(u)) && !urls.some((u) => /Secret/i.test(u)) ? 'PASS' : 'FAIL', urls.slice(0, 3).join(' '));
  // fetch through the web proxy /media and the API route
  const fu = (u) => u.replace(/^https?:\/\/[^/]+/, '');
  let x = await fetch('http://localhost:3400' + fu(m.url)); const bodyBuf = Buffer.from(await x.arrayBuffer());
  rec('B9.123', x.status === 200 && /immutable/.test(x.headers.get('cache-control') || '') ? 'PASS' : 'FAIL', `web /media proxy ${x.status} cc=${x.headers.get('cache-control')} ct=${x.headers.get('content-type')} len=${bodyBuf.length}`);
  const meta = await sharp(bodyBuf).metadata(); rec('B9.110', !meta.exif ? 'PASS' : 'FAIL', 'served original has exif block: ' + !!meta.exif);
  x = await fetch('http://localhost:3400' + fu(m.url), { headers: { range: 'bytes=0-99' } }); rec('B9.media-range', x.status === 206 ? 'PASS' : 'FAIL', 'range via web proxy ' + x.status + ' ' + x.headers.get('content-range'));
  // small image 109
  const small = await sharp({ create: { width: 500, height: 300, channels: 3, background: '#a33' } }).png().toBuffer(); r = await upload(a, small, 'small.png', 'image/png'); await sleep(1200);
  const sm = (await a.call('GET', P + '/admin/media/' + r.j.id)).j; const names = JSON.stringify(sm.variants); rec('B9.109', !/w640|w960|w1280|w1920/.test(names) ? 'PASS' : 'FAIL', 'variants of 500px image: ' + names.slice(0, 300));
  // 111 invalid
  r = await upload(a, Buffer.from('MZ\x90\x00fakeexe'.padEnd(200, 'x')), 'evil.jpg', 'image/jpeg'); rec('B9.111a', r.s === 415 ? 'PASS' : 'FAIL', 'exe as jpg ' + r.s + ' ' + r.j?.code);
  r = await upload(a, small, 'png-as.jpg', 'image/jpeg'); rec('B9.111b', r.s === 415 ? 'PASS' : 'FAIL', 'png named .jpg ' + r.s + ' ' + r.j?.code);
  r = await upload(a, Buffer.alloc(13 * 1024 * 1024, 1), 'big.jpg', 'image/jpeg'); rec('B9.111c', r.s === 413 || r.s === 415 ? 'PASS' : 'FAIL', '13MB ' + r.s + ' ' + r.j?.code);
  r = await upload(a, Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(26 * 1024 * 1024, 32)]), 'big.pdf', 'application/pdf'); rec('B9.111d', r.s === 413 ? 'PASS' : 'FAIL', '26MB pdf ' + r.s + ' ' + r.j?.code);
  const corrupt = jpg.subarray(0, 600); r = await upload(a, corrupt, 'corrupt.jpg', 'image/jpeg'); rec('B9.111e', r.s === 422 || r.s === 415 ? 'PASS' : 'FAIL', 'corrupt ' + r.s + ' ' + r.j?.code);
  // 112 svg
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 10 10" onload="alert(1)"><script>alert(2)</script><a xlink:href="https://evil.example/x"><rect width="5" height="5" onclick="alert(3)"/></a><foreignObject><div>x</div></foreignObject><image href="https://evil.example/i.png"/></svg>`;
  r = await upload(a, Buffer.from(svg), 'x.svg', 'image/svg+xml'); const sv = r.j; rec('B9.112pre', 'INFO', r.s + ' ' + r.txt.slice(0, 200));
  if (sv?.url) { x = await fetch('http://localhost:3400' + fu(sv.url)); const t = await x.text(); rec('B9.112', !/script|onload|onclick|evil\.example|foreignObject/i.test(t) ? 'PASS' : 'FAIL', `stored svg: ${t.slice(0, 200)} | ct=${x.headers.get('content-type')} csp=${x.headers.get('content-security-policy')} xcto=${x.headers.get('x-content-type-options')}`); }
  // 113 pdf js
  const pdfJs = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/OpenAction<</S/JavaScript/JS(app.alert(1))>>>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF'); r = await upload(a, pdfJs, 'js.pdf', 'application/pdf'); rec('B9.113a', r.s === 415 ? 'PASS' : 'FAIL', 'pdf with /JavaScript ' + r.s + ' ' + r.j?.code);
  const pdfOk = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 100 100]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF'); r = await upload(a, pdfOk, 'ok.pdf', 'application/pdf'); const pdf = r.j; rec('B9.113b', r.s === 201 ? 'PASS' : 'FAIL', `ok pdf ${r.s} kind=${pdf?.kind} visibility=${pdf?.visibility} url=${pdf?.url}`);
  // 115 bulk
  const fd = new FormData(); fd.append('files', new Blob([small], { type: 'image/png' }), 'a.png'); fd.append('files', new Blob([Buffer.from('nope')], { type: 'image/jpeg' }), 'b.jpg'); fd.append('files', new Blob([small], { type: 'image/png' }), 'c.png');
  x = await fetch(API + P + '/admin/media', { method: 'POST', headers: { origin: ORIGIN, cookie: a.cookie(), 'x-csrf-token': decodeURIComponent(a.jar.bt_csrf) }, body: fd }); const bt = await x.text(); rec('B9.115', 'INFO', 'multi-file POST /admin/media -> ' + x.status + ' ' + bt.slice(0, 200));
  r = await a.call('POST', P + '/admin/media/bulk', {}); rec('B9.115b', 'INFO', '/admin/media/bulk (json) -> ' + r.s + ' ' + r.txt.slice(0, 120));
  // 116 patch alt
  r = await a.call('PATCH', P + '/admin/media/' + m.id, { alt: 'QA alt text', caption: 'cap', focalX: 0.3, focalY: 0.6 }); rec('B9.116', r.s === 200 && r.j.alt === 'QA alt text' ? 'PASS' : 'FAIL', r.s + ' ' + r.txt.slice(0, 250));
  // 117/120 in use
  const pr = (await a.call('POST', P + '/admin/products', { title: 'QA Media Product', shortDescription: 'Product used to test media usage index.', heroImageMediaId: m.id, contentHtml: `<p>x</p><img src="${m.url}" alt="a">` })).j;
  r = await a.call('GET', P + '/admin/media/' + m.id); rec('B9.120', /QA Media Product|product/i.test(JSON.stringify(r.j?.usage || r.j?.usages || r.j)) ? 'PASS' : 'FAIL', 'usage=' + JSON.stringify(r.j?.usage || r.j?.usages).slice(0, 300));
  r = await a.call('DELETE', P + '/admin/media/' + m.id); rec('B9.117a', r.s === 409 && r.j.code === 'MEDIA_IN_USE' ? 'PASS' : 'FAIL', r.s + ' ' + r.txt.slice(0, 250));
  r = await a.call('DELETE', P + '/admin/media/' + m.id + '?force=true'); const pr2 = await a.call('GET', P + '/admin/products/' + pr.id); rec('B9.117b', r.s === 204 && pr2.j.heroImageMediaId === null ? 'PASS' : 'FAIL', `force delete ${r.s}; product heroImageMediaId=${pr2.j.heroImageMediaId}`);
  await a.call('DELETE', P + '/admin/products/' + pr.id); await a.call('DELETE', P + `/admin/products/${pr.id}/purge`);
  // unused delete removes objects
  r = await upload(a, small, 'u.png', 'image/png'); const u = r.j; const delr = await a.call('DELETE', P + '/admin/media/' + u.id); x = await fetch('http://localhost:3400' + fu(u.url)); rec('B9.117c', delr.s === 204 && x.status === 404 ? 'PASS' : 'FAIL', `delete unused ${delr.s}; object fetch after ${x.status}`);
  // 118 replace
  r = await upload(a, small, 'r.png', 'image/png'); const rp = r.j; const fd2 = new FormData(); fd2.append('file', new Blob([await sharp({ create: { width: 600, height: 400, channels: 3, background: '#3a3' } }).png().toBuffer()], { type: 'image/png' }), 'r2.png');
  x = await fetch(API + P + `/admin/media/${rp.id}/file`, { method: 'PUT', headers: { origin: ORIGIN, cookie: a.cookie(), 'x-csrf-token': decodeURIComponent(a.jar.bt_csrf) }, body: fd2 }); const rj = await x.json().catch(() => ({})); const oldUrl = rp.url; 
  const old = await fetch('http://localhost:3400' + fu(oldUrl)); rec('B9.118', x.status === 200 && rj.id === rp.id && rj.url !== oldUrl && /\/v2\//.test(rj.url) && old.status === 404 ? 'PASS' : 'FAIL', `replace ${x.status} same id ${rj.id === rp.id} newUrl=${rj.url} old url status ${old.status}`);
  // 119 duplicates
  r = await upload(a, small, 'dup.png', 'image/png'); rec('B9.119', r.s === 201 && (r.j.duplicates || []).length > 0 ? 'PASS' : 'FAIL', 'dup upload ' + r.s + ' duplicates=' + JSON.stringify(r.j?.duplicates));
  r = await a.call('GET', P + '/admin/media?unused=true'); rec('B9.121', r.s === 200 ? 'PASS' : 'FAIL', 'unused filter ' + r.s + ' items ' + (r.j?.data?.length));
  rec('B9.114', 'BLOCKED', 'real MinIO bucket policies not available (STORAGE_DRIVER=memory)'); rec('B9.122', 'BLOCKED', 'MinIO failure injection not possible'); 
  rec('B9.113c', 'BLOCKED', 'PRIVATE pdf via MinIO anonymous denial needs MinIO; admin download route at /admin/media/{id}/download exists in OpenAPI');
  // H contact
  const body = (o = {}) => ({ name: 'QA Tester', email: 'qa@example.com', phone: '+251911000000', company: 'QA Co', subject: 'general', message: 'Hello this is a QA retest message.', consent: true, formStartedAt: new Date(Date.now() - 10000).toISOString(), website: '', ...o });
  const cnt0 = (await a.call('GET', P + '/admin/messages/unread-count')).j; 
  r = await pub.call('POST', U + '/contact', body()); T('B9.124', r.s === 201 && /^BT-\d{6}-[0-9A-Z]{4}$/.test(r.j?.reference || ''), `${r.s} ${r.txt.slice(0, 120)}`);
  rec('B9.124b', 'NOT IMPLEMENTED', 'notification email by design removed (amendment A1)');
  r = await pub.call('POST', U + '/contact', body({ name: '', email: 'bad', message: 'short', phone: 'abc' })); T('B9.125a', r.s === 422 && r.j.details?.length >= 3, r.s + ' fields=' + (r.j?.details || []).map((d) => d.field).join());
  r = await pub.call('POST', U + '/contact', body({ extra: 1 })); T('B9.125b', r.s === 422, 'extra field ' + r.s);
  const mcount = async () => (await a.call('GET', P + '/admin/messages?pageSize=100')).j.meta?.total ?? (await a.call('GET', P + '/admin/messages?pageSize=100')).j.data.length;
  const c1 = await mcount(); r = await pub.call('POST', U + '/contact', body({ website: 'http://spam.example' })); const c2 = await mcount(); T('B9.126', r.s === 201 && c1 === c2, `honeypot ${r.s}; count ${c1}->${c2}`);
  r = await pub.call('POST', U + '/contact', body({ formStartedAt: new Date().toISOString(), message: 'Quick fast submission test message' })); const ml = (await a.call('GET', P + '/admin/messages?pageSize=100&status=SPAM')).j; T('B9.127', r.s === 201 && JSON.stringify(ml).includes('Quick fast submission'), 'fast submit stored as SPAM: ' + JSON.stringify(ml).includes('Quick fast submission') + ' status ' + r.s);
  r = await pub.call('POST', U + '/contact', body({ name: '<b>Bold</b><script>alert(1)</script>Name', message: '<script>alert(1)</script><img src=x onerror=alert(1)> =cmd|calc message text', email: 'xss@example.com' })); const mid = r.j?.id;
  let one = (await a.call('GET', P + '/admin/messages/' + mid)).j; T('B9.132a', one && !/<script|<b>|onerror/.test(JSON.stringify(one)), 'stored name=' + JSON.stringify(one?.name) + ' message=' + JSON.stringify(one?.message)); 
  T('B9.134a', one?.status === 'NEW' || one?.status === 'READ', 'status after open ' + one?.status);
  const csv = await fetch(API + P + '/admin/messages/export.csv', { headers: { cookie: a.cookie(), origin: ORIGIN } }); const ct = await csv.text(); rec('B9.138', /text\/csv/.test(csv.headers.get('content-type')) && ct.charCodeAt(0) === 0xfeff ? 'PASS' : 'FAIL', `csv ct=${csv.headers.get('content-type')} bom=${ct.charCodeAt(0) === 0xfeff} head=${ct.slice(0, 120).replace(/\n/g, '\\n')}`);
  rec('B9.132b', /(^|,)"?'=cmd|'=cmd/.test(ct) || !/(^|,)"?=cmd/m.test(ct) ? 'PASS' : 'FAIL', 'csv formula neutralised: ' + (ct.match(/.{0,20}cmd\|calc.{0,10}/) || ['n/a'])[0]);
  // spam score
  r = await pub.call('POST', U + '/contact', body({ email: 'spammer@example.com', message: 'Buy cheap viagra now http://a.example http://b.example http://c.example casino bonus' })); const sl = (await a.call('GET', P + '/admin/messages?status=SPAM&pageSize=100')).j; T('B9.130', JSON.stringify(sl).includes('viagra'), 'multi-url spam stored as SPAM: ' + JSON.stringify(sl).includes('viagra'));
  r = await pub.call('POST', U + '/contact', body({ productSlug: 'montabert', email: 'prod@example.com', message: 'Question about the Montabert product line.' })); const pm = (await a.call('GET', P + '/admin/messages/' + r.j?.id)).j; T('B9.131', pm?.productId || pm?.product, 'product link ' + JSON.stringify(pm?.product || pm?.productId));
  r = await pub.call('POST', U + '/contact', body({ productSlug: 'zzz-unknown', email: 'prod2@example.com' })); T('B9.131b', r.s === 201, 'unknown product ignored ' + r.s);
  const ctr = await a.call('GET', P + '/admin/messages?pageSize=5'); rec('B9.134', ctr.j?.meta?.counts ? 'PASS' : 'FAIL', 'meta.counts=' + JSON.stringify(ctr.j?.meta?.counts));
  const list = ctr.j.data; const first = list[0]; r = await a.call('PATCH', P + '/admin/messages/' + first.id, { status: 'IN_PROGRESS', starred: true }); rec('B9.134c', r.s === 200 ? 'PASS' : 'FAIL', 'status+star ' + r.s + ' ' + r.txt.slice(0, 120));
  r = await a.call('POST', P + `/admin/messages/${first.id}/notes`, { body: 'QA note' }); const nid = r.j?.id || r.j?.notes?.at?.(-1)?.id; rec('B9.136a', r.s < 300 ? 'PASS' : 'FAIL', 'add note ' + r.s + ' ' + r.txt.slice(0, 120));
  r = await a.call('POST', P + `/admin/messages/${first.id}/mark-spam`, {}); const ns = await a.call('POST', P + `/admin/messages/${first.id}/not-spam`, {}); rec('B9.137', r.s < 300 && ns.s < 300 ? 'PASS' : 'FAIL', `mark-spam ${r.s} not-spam ${ns.s}`);
  rec('B9.135', 'NOT IMPLEMENTED', 'reply-by-email removed by amendment A1');
  const ids = list.slice(1, 3).map((x) => x.id); r = await a.call('POST', P + '/admin/messages/bulk', { ids, action: 'archive' }); rec('B9.136b', r.s < 300 ? 'PASS' : 'FAIL', 'bulk archive ' + r.s + ' ' + r.txt.slice(0, 160));
  rec('B9.139', 'NOT TESTED', 'IP truncation after 90 days needs time travel');
  rec('B9.133', 'NOT IMPLEMENTED', 'no email path (amendment A1)');
  rec('B9.129', 'NOT TESTED', 'captcha provider not configured');
  global.CNT = cnt0;
})().catch((e) => { console.error(e); process.exit(1); });
