const crypto = require('crypto'); const { rec, WEB } = require('./fr-lib');
const SECRET = 'qa-revalidate-secret-0123456789-abcdefghij';
const post = async (body, ts, secret = SECRET, sigOverride) => { const sig = sigOverride ?? 'sha256=' + crypto.createHmac('sha256', secret).update(`${ts}.${body}`).digest('hex'); const r = await fetch(WEB + '/api/revalidate', { method: 'POST', headers: { 'content-type': 'application/json', 'x-revalidate-timestamp': String(ts), 'x-revalidate-signature': sig }, body }); return r.status + ' ' + (await r.text()).slice(0, 100); };
(async () => {
  const body = JSON.stringify({ tags: ['products'], paths: ['/products'], ts: Math.floor(Date.now() / 1000) });
  let r = await post(body, Date.now()); rec('F.167a', /^200/.test(r) ? 'PASS' : 'FAIL', 'valid signature ' + r);
  r = await post(body, Date.now(), 'wrong-secret-0123456789-abcdefghijkl'); rec('F.167b', /^401/.test(r) ? 'PASS' : 'FAIL', 'bad signature ' + r);
  r = await post(body, Date.now() - 10 * 60 * 1000); rec('F.167c', /^401/.test(r) ? 'PASS' : 'FAIL', 'stale timestamp (10 min old, valid HMAC) ' + r);
  r = await post(body, Date.now(), SECRET, 'sha256=00'); rec('F.167d', /^401/.test(r) ? 'PASS' : 'FAIL', 'garbage signature ' + r);
  const rr = await fetch(WEB + '/api/revalidate', { method: 'POST', body }); rec('F.167e', rr.status === 401 ? 'PASS' : 'FAIL', 'no headers ' + rr.status);
  const g = await fetch(WEB + '/api/revalidate'); rec('F.167f', 'INFO', 'GET method -> ' + g.status);
  r = await post('not-json', Date.now()); rec('F.167g', /^400/.test(r) ? 'PASS' : 'FAIL', 'valid HMAC, malformed body ' + r);
})();
