// F7 (sanitiser part): an iframe with a disallowed host must not leave an empty <iframe> behind; youtube-nocookie stays.
const { rec, Client, sleep, get } = require('./rc-lib');
(async () => {
  const c = new Client(); await c.login();
  const html = '<p>x</p><iframe src="https://evil.example/embed"></iframe><iframe src="javascript:alert(1)"></iframe><iframe></iframe><iframe src="https://www.youtube-nocookie.com/embed/AJSPVh_fCoY"></iframe>';
  const r = await c.call('POST', '/api/v1/admin/posts', { title: 'QA RC sanitize', slug: 'qa-rc-sanitize-' + Date.now(), excerpt: 'QA sanitize excerpt text for the release check run.', bodyHtml: html });
  const row = r.j.data ?? r.j; const out = row.bodyHtml || '';
  const n = (out.match(/<iframe/g) || []).length; const bare = (out.match(/<iframe(?![^>]*src=)[^>]*>/g) || []).length;
  rec('F7.iframe.api', 'INFO', `API stores ${n} iframes, ${bare} without src (the empty ones are removed at render time by apps/web/src/lib/utils/html.ts, not in the API sanitiser)`);
  await c.call('POST', `/api/v1/admin/posts/${row.id}/publish`); await sleep(4000);
  const page = await get('/news/' + row.slug); const body = page.t.slice(page.t.indexOf('<main'));
  const web = (body.match(/<iframe/g) || []).length; const webBare = (body.match(/<iframe(?![^>]*src=)[^>]*>/g) || []).length;
  rec('F7.iframe', page.s === 200 && webBare === 0 && web === 1 ? 'PASS' : 'FAIL', `public render status=${page.s}: iframes=${web} (expect 1 youtube-nocookie), without src=${webBare}`);
  await c.call('DELETE', `/api/v1/admin/posts/${row.id}`); await c.call('DELETE', `/api/v1/admin/posts/${row.id}/purge`);
})();
