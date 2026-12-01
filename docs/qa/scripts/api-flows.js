// API-level flows: contact -> inbox, videos (YouTube variants, host rejection, upload + range), XSS sanitising, revalidation webhook, redirects.
const crypto = require('crypto');
const WEB = 'http://localhost:3100', API = 'http://localhost:4010/api/v1';
const jar = {}; const setc = (r) => { for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'); const i = kv.indexOf('='); jar[kv.slice(0, i)] = kv.slice(i + 1); } };
const ck = () => Object.entries(jar).map(([k, v]) => k + '=' + v).join('; ');
const L = (k, v) => console.log(k + ' => ' + v);
async function a(method, path, body, extra = {}) { const h = { origin: WEB, cookie: ck(), 'x-csrf-token': decodeURIComponent(jar.bt_csrf || ''), ...extra.headers }; let b = body; if (body && !(body instanceof FormData)) { h['content-type'] = 'application/json'; b = JSON.stringify(body); } const r = await fetch(API + path, { method, headers: h, body: b }); setc(r); let j = null; try { j = await r.clone().json(); } catch {} return { s: r.status, j, r }; }
(async () => {
  let r = await a('POST', '/auth/login', { email: 'admin@example.com', password: 'Correct-Horse-Battery-9' }); L('login', r.s);
  // contact
  const t0 = Date.now() - 6000;
  r = await fetch(API + '/public/contact', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'QA Tester', email: 'qa@example.org', phone: '+251911000000', message: 'Hello, I need a quote for an air compressor <script>alert(1)</script>', consent: true, sourcePath: '/contact', formStartedAt: t0 }) });
  L('contact submit', r.status + ' ' + (await r.text()).slice(0, 200));
  r = await fetch(API + '/public/contact', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: 'Bot', email: 'bot@example.org', message: 'spam message body here', website: 'http://spam', consent: true, formStartedAt: t0 }) }); L('contact honeypot', r.status + ' ' + (await r.text()).slice(0, 120));
  r = await fetch(API + '/public/contact', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ name: '', email: 'bad', message: '' }) }); L('contact invalid', r.status + ' ' + (await r.text()).slice(0, 160));
  r = await a('GET', '/admin/messages'); L('admin inbox', r.s + ' total=' + (r.j && r.j.meta && r.j.meta.total) + ' first=' + JSON.stringify(r.j && r.j.data && r.j.data[0] && { status: r.j.data[0].status, name: r.j.data[0].name, excerpt: r.j.data[0].excerpt }));
  r = await a('GET', '/admin/messages/unread-count'); L('unread-count', r.s + ' ' + JSON.stringify(r.j));
  r = await a('GET', '/admin/dashboard'); L('dashboard.messages', JSON.stringify(r.j.messages) + ' health=' + JSON.stringify(r.j.health));
  // videos
  const urls = ['https://youtu.be/dQw4w9WgXcQ?t=35', 'https://www.youtube.com/shorts/dQw4w9WgXcQ', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=35s&list=x', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', 'https://evil.example/watch?v=dQw4w9WgXcQ', 'https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ', 'javascript:alert(1)', 'https://www.youtube.com/watch?v=short'];
  const made = [];
  for (const u of urls) { r = await a('POST', '/admin/videos', { title: 'QA ' + u.slice(8, 40), url: u }); L('video ' + u, r.s + ' ' + (r.j && (r.j.youtubeId ? `id=${r.j.youtubeId} start=${r.j.startSeconds} src=${r.j.sourceType}` : r.j.code))); if (r.s === 201) made.push(r.j.id); }
  // publish first, check public
  if (made[0]) { r = await a('POST', `/admin/videos/${made[0]}/publish`, {}); L('publish video', r.s); r = await fetch(API + '/public/videos/' + made[0]); const pj = await r.json(); L('public video', r.status + ' ' + JSON.stringify({ embedUrl: pj.embedUrl, posterUrl: pj.posterUrl, thumb: pj.thumbnailUrl, yt: pj.youtubeId, start: pj.startSeconds })); }
  // upload mp4 (generate with ffmpeg beforehand to /tmp/qa/t.mp4)
  const fs = require('fs'); const buf = fs.readFileSync('/tmp/qa/t.mp4'); const fd = new FormData(); fd.append('file', new Blob([buf], { type: 'video/mp4' }), 't.mp4'); fd.append('title', 'QA upload');
  r = await a('POST', '/admin/videos/upload', fd); L('upload mp4', r.s + ' ' + JSON.stringify(r.j).slice(0, 300));
  if (r.s === 201 || r.s === 200) { const id = r.j.id; await a('POST', `/admin/videos/${id}/publish`, {}); const pj = await (await fetch(API + '/public/videos/' + id)).json(); L('public upload video', JSON.stringify({ mediaUrl: pj.mediaUrl, posterUrl: pj.posterUrl, dur: pj.durationSeconds, src: pj.sourceType }));
    const s1 = await fetch(API + `/public/videos/${id}/stream`, { headers: { range: 'bytes=0-99' } }); L('stream range', s1.status + ' ' + s1.headers.get('content-range') + ' ' + s1.headers.get('accept-ranges') + ' ' + s1.headers.get('content-type') + ' len=' + (await s1.arrayBuffer()).byteLength);
    const s2 = await fetch(API + `/public/videos/${id}/stream`); L('stream full', s2.status + ' ' + s2.headers.get('content-length') + ' ' + s2.headers.get('accept-ranges'));
    const s3 = await fetch(API + `/public/videos/${id}/stream`, { headers: { range: 'bytes=999999999-' } }); L('stream bad range', s3.status);
  }
  const fake = new FormData(); fake.append('file', new Blob([Buffer.from('<html>not a video</html>')], { type: 'video/mp4' }), 'x.mp4'); fake.append('title', 'fake'); r = await a('POST', '/admin/videos/upload', fake); L('upload fake mp4', r.s + ' ' + (r.j && r.j.code));
  // XSS in rich text
  r = await a('POST', '/admin/services', { title: 'QA XSS Service', shortDescription: 'xss test service', bodyHtml: '<p onclick="x()">hi</p><script>alert(1)</script><img src=x onerror=alert(2)><a href="javascript:alert(3)">l</a><iframe src="https://evil.example"></iframe><svg onload=alert(4)></svg><b>ok</b>' }); L('xss create service', r.s);
  const sid = r.j.id; await a('POST', `/admin/services/${sid}/publish`, {}); const ps = await (await fetch(API + '/public/services/' + r.j.slug)).json(); L('xss sanitised bodyHtml', ps.bodyHtml);
  // redirects
  r = await a('POST', '/admin/redirects', { sourcePath: '/qa-old', targetPath: '/about', type: 'MOVED_301' }); L('create redirect (API field names)', r.s + ' ' + JSON.stringify(r.j).slice(0, 200));
  r = await fetch(API + '/public/redirects/resolve?path=/qa-old'); L('resolve', JSON.stringify(await r.json()));
  r = await fetch(WEB + '/qa-old', { redirect: 'manual' }); L('web /qa-old', r.status + ' ' + r.headers.get('location'));
  r = await a('POST', '/admin/redirects', { sourcePath: '/qa-loop', targetPath: '/qa-loop', type: 'MOVED_301' }); L('self-redirect loop', r.s);
  r = await a('POST', '/admin/redirects', { sourcePath: '/qa-ext', targetPath: 'javascript:alert(1)', type: 'MOVED_301' }); L('redirect to javascript:', r.s);
  // revalidation webhook
  const body = JSON.stringify({ tags: ['site'], paths: ['/'] }); const ts = String(Math.floor(Date.now() / 1000)); const sec = 'qa-revalidate-secret-0123456789-abcdefghij';
  const sig = (t, b, s = sec) => 'sha256=' + crypto.createHmac('sha256', s).update(`${t}.${b}`).digest('hex');
  const post = async (h, b = body) => { const x = await fetch(WEB + '/api/revalidate', { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: b }); return x.status + ' ' + (await x.text()).slice(0, 100); };
  L('revalidate valid', await post({ 'x-revalidate-timestamp': ts, 'x-revalidate-signature': sig(ts, body) }));
  L('revalidate bad sig', await post({ 'x-revalidate-timestamp': ts, 'x-revalidate-signature': sig(ts, body, 'wrong') }));
  const old = String(Math.floor(Date.now() / 1000) - 3600); L('revalidate stale', await post({ 'x-revalidate-timestamp': old, 'x-revalidate-signature': sig(old, body) }));
  L('revalidate no headers', await post({}));
  const gt = await fetch(WEB + '/api/revalidate'); L('revalidate GET', gt.status);
  // audit
  r = await a('GET', '/admin/audit-logs?pageSize=5'); L('audit-logs (API path)', r.s + ' n=' + (r.j && r.j.data && r.j.data.length) + ' actions=' + JSON.stringify(r.j && r.j.data && r.j.data.map((x) => x.action)));
  r = await a('GET', '/admin/audit-log'); L('audit-log (web path)', r.s);
})();
