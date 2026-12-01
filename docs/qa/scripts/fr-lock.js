const { Client, rec, sleep } = require('./fr-lib'); const { execSync } = require('child_process');
const U = 'qa-lock@example.com', PWQ = 'Lock-Test-Pass-Phrase-77!';
const unlock = () => execSync('cd /home/user/Barathon-Website/apps/api && node dist/cli.js admin:unlock --email ' + U, { stdio: 'ignore' });
(async () => {
  unlock();
  // limits-off API 4800: lockout 423
  const out = []; for (let i = 1; i <= 6; i++) { const r = await new Client('http://localhost:4800').login(U, 'wrong-password-' + i + 'xx'); out.push(`#${i}:${r.s}${r.j?.code ? ' ' + r.j.code : ''}`); }
  let r = await new Client('http://localhost:4800').login(U, PWQ);
  rec('B9.16a', r.s === 423 && r.j.code === 'ACCOUNT_LOCKED' ? 'PASS' : 'FAIL', out.join(' ') + ' ; correct pw while locked -> ' + r.s + ' ' + r.j?.code + ' retryAfterSeconds=' + r.j?.retryAfterSeconds + ' hdr=' + r.h.get('retry-after'));
  const al = execSync(`PGPASSWORD=barathon psql -h localhost -U barathon -d barathon -t -A -c "select action, count(*) from audit_logs where \\"actorEmail\\"='${U}' or summary like '%${U}%' group by 1 order by 1"`).toString().replace(/\n/g, '; ');
  rec('B9.16b', /ACCOUNT_LOCKED/.test(al) ? 'PASS' : 'FAIL', 'audit for account: ' + al);
  unlock(); r = await new Client('http://localhost:4800').login(U, PWQ); rec('B9.17', r.s === 200 ? 'PASS' : 'FAIL', 'after admin:unlock login ' + r.s);
  // limits-on API 4810: per-account/per-IP throttle comes first
  await sleep(62000);
  const o2 = []; for (let i = 1; i <= 7; i++) { const x = await new Client('http://localhost:4810').login(U, 'wrong-password-' + i + 'xx'); o2.push(`${x.s}${x.j?.code ? ' ' + x.j.code : ''}`); }
  rec('B9.16c', /429/.test(o2.join()) ? 'PASS' : 'FAIL', 'limits-on API repeated wrong logins: ' + o2.join(' | '));
  unlock();
})();
