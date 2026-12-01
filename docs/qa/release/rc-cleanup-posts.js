// Removes scratch rows created by the release check (titles starting with "QA RC").
const { Client } = require('./rc-lib');
(async () => {
  const c = new Client(); await c.login();
  for (const res of ['posts', 'pages']) {
    for (const trash of ['', '&trashed=true', '&status=ALL']) {
      const l = await c.call('GET', `/api/v1/admin/${res}?pageSize=100${trash}`);
      for (const r of (l.j && l.j.data) || []) if (/^QA RC/.test(r.title || '')) { const d = await c.call('DELETE', `/api/v1/admin/${res}/${r.id}`); const p = await c.call('DELETE', `/api/v1/admin/${res}/${r.id}/purge`); console.log('removed', res, r.title, d.s, p.s); }
    }
  }
})();
