// Backend checklist A-D (plan section 9.3). API with limits OFF on :4400
const { Client, rec, API, ORIGIN, EMAIL, PW, sleep } = require('./rt-lib');
const P = '/api/v1';
(async () => {
  const pub = new Client();
  let r = await pub.call('GET', P + '/health/live', undefined, { noCookie: true });
  rec('B9.1', r.s === 200 && r.j?.status === 'ok' ? 'PASS' : 'FAIL', r.s + ' ' + r.txt);
  r = await pub.call('GET', P + '/health/ready'); rec('B9.2', r.s === 200 ? 'PASS' : 'FAIL', r.s + ' ' + r.txt + ' (503-on-DB-stop not exercised: shared Postgres)');
  r = await pub.call('GET', P + '/public/site', undefined, { headers: { 'x-request-id': 'qa-req-12345678' } });
  rec('B9.3', r.h.get('x-request-id') === 'qa-req-12345678' ? 'PASS' : 'FAIL', 'echo=' + r.h.get('x-request-id'));
  r = await pub.call('GET', P + '/nope', undefined, { headers: { 'x-request-id': 'qa-req-12345679' } });
  rec('B9.4', r.s === 404 && r.j?.code === 'NOT_FOUND' && r.j?.requestId === 'qa-req-12345679' ? 'PASS' : 'FAIL', r.s + ' ' + r.txt.slice(0, 200));
  r = await pub.call('GET', P + '/openapi.json'); const ok6 = r.s === 200 && r.j?.openapi && r.j.paths;
  rec('B9.6', ok6 ? 'PASS' : 'FAIL', ok6 ? `openapi ${r.j.openapi}, ${Object.keys(r.j.paths).length} paths` : r.s + r.txt.slice(0, 100));
  r = await pub.call('GET', '/api/docs'); rec('B9.6b', 'INFO', 'swagger /api/docs status ' + r.s + ' (SWAGGER_ENABLED from env)');
  r = await pub.call('GET', P + '/public/site'); const h = r.h;
  const hdr = { xcto: h.get('x-content-type-options'), rp: h.get('referrer-policy'), csp: h.get('content-security-policy'), xpb: h.get('x-powered-by') };
  rec('B9.7', hdr.xcto === 'nosniff' && hdr.rp === 'no-referrer' && /frame-ancestors 'none'/.test(hdr.csp || '') && !hdr.xpb ? 'PASS' : 'FAIL', JSON.stringify(hdr));
  const pre = await fetch(API + P + '/admin/products', { method: 'OPTIONS', headers: { origin: 'https://evil.example', 'access-control-request-method': 'GET' } });
  const pre2 = await fetch(API + P + '/admin/products', { method: 'OPTIONS', headers: { origin: ORIGIN, 'access-control-request-method': 'GET' } });
  rec('B9.8', !pre.headers.get('access-control-allow-origin') && pre2.headers.get('access-control-allow-origin') === ORIGIN && pre2.headers.get('access-control-allow-credentials') === 'true' ? 'PASS' : 'FAIL', `evil=${pre.headers.get('access-control-allow-origin')} ok=${pre2.headers.get('access-control-allow-origin')}/${pre2.headers.get('access-control-allow-credentials')}`);
  // error 500 body generic: cannot force; rely on unit. skip
  rec('B9.9', 'NOT TESTED', 'no safe way to force a 500 on a running API; no 500 observed in any probe in this run (see api.log)');
  const big = '{"a":"' + 'x'.repeat(1_100_000) + '"}';
  r = await pub.call('POST', P + '/public/contact', big, { raw: true, noCsrf: true });
  rec('B9.10', r.s === 413 ? 'PASS' : 'FAIL', r.s + ' ' + r.txt.slice(0, 120));
  r = await pub.call('POST', P + '/public/contact', '{bad json', { raw: true, noCsrf: true });
  rec('B9.11a', r.s === 400 ? 'PASS' : 'FAIL', 'malformed json -> ' + r.s + ' ' + (r.j?.code));
  // B
  for (const p of ['/auth/register', '/auth/signup', '/users']) { r = await pub.call('POST', P + p, {}, { noCsrf: true }); rec('B9.12' + p, r.s === 404 ? 'PASS' : 'FAIL', r.s); }
  const c = new Client();
  r = await c.login(); const sc = (await fetch(API + P + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGIN }, body: JSON.stringify({ email: EMAIL, password: PW }) })).headers.getSetCookie();
  const cookieDesc = sc.map((x) => x.replace(/=[^;]{8,}/, '=<v>')).join(' || ');
  const at = sc.find((x) => x.startsWith('bt_at=')) || '', rt = sc.find((x) => x.startsWith('bt_rt=')) || '', cs = sc.find((x) => x.startsWith('bt_csrf=')) || '';
  rec('B9.14', r.s === 200 && r.j.status === 'OK' && /HttpOnly/i.test(at) && /SameSite=Lax/i.test(at) && /HttpOnly/i.test(rt) && /SameSite=Strict/i.test(rt) && /Path=\/api\/v1\/auth/.test(rt) && !/HttpOnly/i.test(cs) && !/eyJ/.test(r.txt) ? 'PASS' : 'FAIL', cookieDesc + ' bodyHasJwt=' + /eyJ/.test(r.txt));
  const bad = await new Client().login(EMAIL, 'definitely-wrong-pass-1'); const unk = await new Client().login('nobody@example.com', 'definitely-wrong-pass-1');
  rec('B9.15', bad.s === 401 && unk.s === 401 && bad.j.code === 'INVALID_CREDENTIALS' && unk.j.code === bad.j.code && Object.keys(bad.j).join() === Object.keys(unk.j).join() ? 'PASS' : 'FAIL', `${bad.s}/${unk.s} ${bad.j.code}/${unk.j.code}`);
  // timing
  const tk = [], tu = []; for (let i = 0; i < 4; i++) { tk.push((await new Client().login(EMAIL, 'wrong-pass-zzzzz1')).ms); tu.push((await new Client().login('nobody@example.com', 'wrong-pass-zzzzz1')).ms); }
  const med = (a) => a.sort((x, y) => x - y)[a.length >> 1];
  rec('B9.15t', Math.abs(med(tk) - med(tu)) < 50 ? 'PASS' : 'FAIL', `median known=${med(tk)}ms unknown=${med(tu)}ms (4 tries each; known account locks after 5 failures)`);
  // restore admin lock state (5 wrong already counted? 12 wrongs may lock) -> check
  require('child_process').execSync('cd ../../../apps/api && node dist/cli.js admin:unlock --email admin@example.com',{stdio:'ignore'}); const lk = await new Client().login(); rec('B9.16pre', 'INFO', 'after 4+2 wrong attempts correct login status=' + lk.s + ' ' + (lk.j?.code || '') + ' (limits off on this instance; lockout verified on :4410 instance)');
  r = await c.call('GET', P + '/auth/me'); rec('B9.19a', r.s === 200 ? 'PASS' : 'FAIL', 'me ' + r.s);
  r = await pub.call('GET', P + '/auth/me'); rec('B9.19b', r.s === 401 && r.j.code === 'UNAUTHENTICATED' ? 'PASS' : 'FAIL', r.s + ' ' + r.j?.code);
  // JWT claims
  const tok = decodeURIComponent(c.jar.bt_at); const [hh, pp] = tok.split('.'); const pl = JSON.parse(Buffer.from(pp, 'base64url')); 
  rec('B9.20', ['sub', 'sid', 'role', 'tv', 'exp', 'iss', 'aud'].every((k) => k in pl) && pl.exp - pl.iat === 900 ? 'PASS' : 'FAIL', JSON.stringify(Object.keys(pl)) + ' ttl=' + (pl.exp - pl.iat));
  const none = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url') + '.' + pp + '.';
  const x = new Client(); x.jar.bt_at = none; r = await x.call('GET', P + '/auth/me'); 
  const forged = new Client(); forged.jar.bt_at = hh + '.' + pp + '.' + Buffer.from('badsig').toString('base64url'); const r2 = await forged.call('GET', P + '/auth/me');
  rec('B9.20b', r.s === 401 && r2.s === 401 ? 'PASS' : 'FAIL', `alg:none ${r.s}, bad sig ${r2.s}`);
  r = await fetch(API + P + '/admin/products', { headers: { authorization: 'Bearer ' + tok } }); rec('B9.21', r.status === 401 ? 'PASS' : 'FAIL', 'Bearer ' + r.status);
  // refresh
  const rt1 = c.jar.bt_rt; r = await c.call('POST', P + '/auth/refresh', {}); const rt2 = c.jar.bt_rt;
  rec('B9.22', r.s === 200 && rt1 !== rt2 ? 'PASS' : 'FAIL', r.s + ' rotated=' + (rt1 !== rt2) + ' (DB usedAt/parentId not inspected directly)');
  const saved = { ...c.jar };
  r = await new Client().call('POST', P + '/auth/refresh', {}, { noCsrf: true, headers: { cookie: 'bt_rt=' + rt2 } }); rec('B9.25', r.s === 403 && r.j.code === 'CSRF_INVALID' ? 'PASS' : 'FAIL', r.s + ' ' + r.j?.code);
  c.jar.bt_rt = rt1; r = await c.call('POST', P + '/auth/refresh', {}, { keepJar: true }); rec('B9.24', r.s === 401 && r.j.code === 'REFRESH_RACE' ? 'PASS' : 'FAIL', r.s + ' ' + r.j?.code);
  Object.assign(c.jar, saved); r = await c.call('GET', P + '/auth/me'); rec('B9.24b', r.s === 200 ? 'PASS' : 'FAIL', 'session still valid after race: ' + r.s);
  await sleep(11000);
  c.jar.bt_rt = rt1; r = await c.call('POST', P + '/auth/refresh', {}, { keepJar: true }); rec('B9.23', r.s === 401 && r.j.code === 'REFRESH_REUSE' ? 'PASS' : 'FAIL', r.s + ' ' + r.j?.code);
  Object.assign(c.jar, saved); r = await c.call('GET', P + '/auth/me'); const af = r.s;
  rec('B9.23b', af === 401 ? 'PASS' : 'FAIL', 'me after reuse (access token still valid up to 15min?) ' + af);
  // new session for the rest
  const a = new Client(); await a.login(); 
  r = await a.call('POST', P + '/admin/products', {}, { noCsrf: true }); rec('B9.41a', r.s === 403 && r.j.code === 'CSRF_INVALID' ? 'PASS' : 'FAIL', r.s + ' ' + r.j?.code);
  r = await a.call('POST', P + '/admin/products', {}, { csrf: 'wrong' }); rec('B9.41b', r.s === 403 ? 'PASS' : 'FAIL', r.s + ' ' + r.j?.code);
  r = await a.call('POST', P + '/admin/products', {}, { origin: 'https://evil.example' }); rec('B9.42a', r.s === 403 ? 'PASS' : 'FAIL', r.s + ' ' + r.j?.code);
  r = await a.call('POST', P + '/admin/products', {}, { noOrigin: true }); rec('B9.42b', r.s === 403 && r.j.code === 'ORIGIN_REQUIRED' ? 'PASS' : 'FAIL', r.s + ' ' + r.j?.code);
  // 43: all admin routes 401 w/o cookie
  const sw = (await pub.call('GET', P + '/openapi.json')).j; const adminGets = Object.keys(sw.paths).filter((p) => p.includes('/admin/') && sw.paths[p].get && !p.includes('{')); let bad43 = [];
  for (const p of adminGets) { const rr = await pub.call('GET', P + p.replace(/^\/api\/v1/, ''), undefined, { noCookie: true }); if (rr.s !== 401) bad43.push(p + ' ' + rr.s); }
  rec('B9.43a', bad43.length === 0 ? 'PASS' : 'FAIL', `${adminGets.length} admin GET routes without cookie; non-401: ${bad43.join(', ') || 'none'}`);
  const pubGets = Object.keys(sw.paths).filter((p) => p.includes('/public/') && sw.paths[p].get && !p.includes('{')); let bad43b = [];
  for (const p of pubGets) { const rr = await pub.call('GET', P + p.replace(/^\/api\/v1/, ''), undefined, { noCookie: true }); if (![200, 400, 404].includes(rr.s)) bad43b.push(p + ' ' + rr.s); }
  rec('B9.43b', bad43b.length === 0 ? 'PASS' : 'FAIL', `${pubGets.length} public GET routes; unexpected: ${bad43b.join(', ') || 'none'}`);
  // 28 logout; 29,30 sessions
  const s2 = new Client(); await s2.login(); const s3 = new Client(); await s3.login();
  r = await s3.call('GET', P + '/auth/sessions'); const cur = (r.j?.data || r.j || []).filter?.((x) => x.current) || []; rec('B9.30a', r.s === 200 && cur.length === 1 ? 'PASS' : 'FAIL', r.s + ' current count ' + cur.length + ' of ' + (r.j?.data || r.j || []).length);
  const list = r.j?.data; const other = list.find((x) => !x.current);
  r = await s3.call('DELETE', P + '/auth/sessions/' + other.id); rec('B9.30b', r.s === 204 ? 'PASS' : 'FAIL', 'delete other ' + r.s);
  r = await s3.call('DELETE', P + '/auth/sessions/01a21d62-0000-7000-8000-000000000000'); rec('B9.30c', r.s === 404 ? 'PASS' : 'FAIL', 'unknown id ' + r.s);
  const keep = { ...s3.jar }; r = await s3.call('POST', P + '/auth/logout', {}); rec('B9.28a', r.s === 204 ? 'PASS' : 'FAIL', 'logout ' + r.s + ' jar after=' + Object.keys(s3.jar));
  const old = new Client(); old.jar = keep; r = await old.call('GET', P + '/auth/me'); await sleep(11000); const r11 = await old.call('GET', P + '/auth/me'); rec('B9.28b', r11.s === 401 ? 'PASS' : 'FAIL', `old access token after logout: immediately ${r.s}, after 11s ${r11.s}`);
  const l1 = new Client(); await l1.login(); const l2 = new Client(); await l2.login();
  r = await l1.call('POST', P + '/auth/logout-all', {}); const m2 = await l2.call('GET', P + '/auth/me'); rec('B9.29', r.s === 204 && m2.s === 401 ? 'PASS' : 'FAIL', `logout-all ${r.s}; other device me ${m2.s}`);
  // 31-33 reset token flow: removed by amendment
  for (const n of [31, 32, 33]) rec('B9.' + n, 'NOT IMPLEMENTED', 'superseded by amendment A2 (no tokens/email); constant reset verified in rt-api-auth-limits');
  rec('B9.34', 'SEE', 'forgot-password limit checked on :4410 instance');
  const ch = new Client(); await ch.login();
  r = await ch.call('POST', P + '/auth/change-password', { currentPassword: 'wrong-current-pass-1', newPassword: 'Another-Long-Pass-77x!' }); rec('B9.35a', r.s === 401 ? 'PASS' : 'FAIL', r.s + ' ' + r.j?.code);
  for (const n of [37, 38, 39, 40]) rec('B9.' + n, 'NOT IMPLEMENTED', '2FA deferred (amendment A3)');
  // 44 argon2 params
  const { execSync } = require('child_process');
  const hash = execSync(`PGPASSWORD=barathon psql -h localhost -U barathon -d barathon -t -A -c "select \\"passwordHash\\" from users limit 1"`).toString().trim();
  rec('B9.13/44', /^\$argon2id\$v=19\$m=65536,t=3,p=1\$/.test(hash) ? 'PASS' : 'FAIL', hash.slice(0, 40));
  const rtl = execSync(`PGPASSWORD=barathon psql -h localhost -U barathon -d barathon -t -A -c "select length(\\"tokenHash\\"), \\"tokenHash\\" ~ '^[0-9a-f]{64}$' from refresh_tokens limit 3"`).toString().trim();
  rec('B9.27', /t/.test(rtl) ? 'PASS' : 'FAIL', 'refresh_tokens.tokenHash sha256 hex: ' + rtl.replace(/\n/g, ' ; '));
  const al = execSync(`PGPASSWORD=barathon psql -h localhost -U barathon -d barathon -t -A -c "select action, count(*) from audit_logs group by 1 order by 1"`).toString().trim().replace(/\n/g, '; ');
  rec('B9.45', 'INFO', 'audit actions: ' + al);
})().catch((e) => { console.error(e); process.exit(1); });
