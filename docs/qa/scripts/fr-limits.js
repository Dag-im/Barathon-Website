const { Client, rec, sleep } = require('./fr-lib'); const { execSync } = require('child_process');
const B = 'http://localhost:4810'; const P = '/api/v1'; const U = 'qa-lock@example.com'; const PWQ = 'Lock-Test-Pass-Phrase-77!';
const unlock = () => execSync('cd /home/user/Barathon-Website/apps/api && node dist/cli.js admin:unlock --email ' + U, { stdio: 'ignore' });
const sql = (q) => execSync(`PGPASSWORD=barathon psql -h localhost -U barathon -d barathon -t -A -c "${q}"`).toString().trim();
(async () => {
  const out = [];
  for (let i = 1; i <= 6; i++) { const c = new Client(B); const r = await c.login(U, 'wrong-password-' + i + 'xx'); out.push(`#${i}:${r.s}${r.j?.code ? ' ' + r.j.code : ''}`); }
  const c = new Client(B); let r = await c.login(U, PWQ);
  rec('B9.16a', r.s === 423 && r.j.code === 'ACCOUNT_LOCKED' && r.j.retryAfterSeconds > 0 ? 'PASS' : 'FAIL', out.join(' ') + ' ; correct pw while locked -> ' + r.s + ' ' + r.j?.code + ' retryAfterSeconds=' + r.j?.retryAfterSeconds + ' Retry-After hdr=' + r.h.get('retry-after'));
  const al = sql(`select action, count(*) from audit_logs where \\"actorEmail\\" = '${U}' or summary like '%${U}%' group by 1 order by 1`).replace(/\n/g, '; '); rec('B9.16b', /ACCOUNT_LOCKED/.test(al) && /LOGIN_FAILED\|5/.test(al) ? 'PASS' : 'FAIL', 'audit: ' + al);
  unlock(); r = await new Client(B).login(U, PWQ); rec('B9.17', r.s === 200 ? 'PASS' : 'FAIL', 'after admin:unlock login ' + r.s);
  await sleep(62000);
  const codes = []; let first429 = null; for (let i = 0; i < 13; i++) { const x = await new Client(B).login('nobody' + i + '@example.com', 'whatever-pass-12345'); codes.push(x.s); if (x.s === 429 && !first429) first429 = { ra: x.h.get('retry-after'), code: x.j?.code }; }
  rec('B9.18', first429 && first429.code === 'RATE_LIMITED' && first429.ra ? 'PASS' : 'FAIL', 'codes ' + codes.join(',') + ' first429 ' + JSON.stringify(first429) + ' (D13: Retry-After now present)');
  rec('B9.177a', first429?.ra ? 'PASS' : 'FAIL', 'Retry-After on 429: ' + first429?.ra);
  // forgot password
  await sleep(62000);
  const fp = []; const bodyTexts = new Set();
  for (let i = 0; i < 5; i++) { const x = await new Client(B).call('POST', P + '/auth/forgot-password', { identifier: i === 1 ? 'nobody@example.com' : U }, { noCsrf: true, noCookie: true }); fp.push(x.s); bodyTexts.add(JSON.stringify(x.j && x.j.message ? x.j.message : x.txt).slice(0, 120)); }
  rec('B9.34/A2.ratelimit-ip', fp.slice(0, 3).every((s) => s === 200) && fp[3] === 429 ? 'PASS' : 'FAIL', 'statuses ' + fp.join(',') + ' ; distinct 200-bodies ' + bodyTexts.size + ' ' + [...bodyTexts].join(' / '));
  // global 5/hour: with X-Forwarded-For different IPs
  const g = []; for (let i = 0; i < 6; i++) { const x = await new Client(B).call('POST', P + '/auth/forgot-password', { identifier: U }, { noCsrf: true, noCookie: true, headers: { 'x-forwarded-for': `203.0.113.${10 + i}` } }); g.push(x.s); }
  rec('A2.ratelimit-global', 'INFO', 'with distinct X-Forwarded-For per call: ' + g.join(',') + ' (200s then 429 => global limit or XFF ignored; 429 straight away => per-IP key ignores XFF / counters already used)');
  rec('B9.177b', 'INFO', 'XFF honoured? ' + (g[0] === 200 ? 'yes: new IP not throttled' : 'no: client IP is the socket address (trust proxy not set), so behind a reverse proxy all users share one limit unless TRUST_PROXY is configured'));
  const rc = sql(`select \\"mustChangePassword\\" from users where email='${U}'`); rec('A2.must-change-set', rc === 't' ? 'PASS' : 'FAIL', 'mustChangePassword for reset account = ' + rc);
  const ev = sql(`select count(*) from audit_logs where action='PASSWORD_RESET'`); rec('A2.audit', Number(ev) > 0 ? 'PASS' : 'FAIL', 'PASSWORD_RESET audit rows ' + ev);
})().catch((e) => { console.error(e); process.exit(1); });
