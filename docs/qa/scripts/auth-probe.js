// API-level auth/CSRF/cookie probes through the web origin (rewrite) and directly against the API.
const WEB = 'http://localhost:3100', API = 'http://localhost:4010';
const EMAIL = 'admin@example.com', PW = 'Correct-Horse-Battery-9';
const out = [];
const log = (k, v) => { out.push(k + ' => ' + v); console.log(k + ' => ' + v); };
const jar = {};
const setc = (r) => { for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'); const i = kv.indexOf('='); jar[kv.slice(0, i)] = kv.slice(i + 1); } };
const cookie = () => Object.entries(jar).map(([k, v]) => k + '=' + v).join('; ');
async function call(base, method, path, body, opts = {}) {
  const h = { 'content-type': 'application/json', origin: opts.origin ?? WEB };
  if (!opts.noCookie) h.cookie = cookie();
  if (!opts.noCsrf && jar.bt_csrf) h['x-csrf-token'] = opts.csrf ?? decodeURIComponent(jar.bt_csrf);
  const r = await fetch(base + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined, redirect: 'manual' });
  if (!opts.keepJar) setc(r);
  let j = null; try { j = await r.json(); } catch {}
  return { s: r.status, j, r };
}
(async () => {
  let r = await call(WEB, 'POST', '/api/v1/auth/login', { email: EMAIL, password: PW }, { noCsrf: true });
  log('login via web proxy', r.s + ' ' + JSON.stringify(r.j).slice(0, 200));
  for (const c of r.r.headers.getSetCookie()) log('  set-cookie', c.replace(/=[^;]{12,}/, '=<redacted>'));
  log('body contains token?', /eyJ/.test(JSON.stringify(r.j)));
  r = await call(WEB, 'GET', '/api/v1/auth/me'); log('me', r.s + ' ' + JSON.stringify(r.j).slice(0, 200));
  r = await call(WEB, 'GET', '/api/v1/admin/dashboard'); log('dashboard keys', r.s + ' ' + Object.keys(r.j || {}).join(','));
  // CSRF
  r = await call(WEB, 'POST', '/api/v1/admin/redirects', { source: '/qa-csrf', target: '/', type: 'MOVED_301' }, { noCsrf: true }); log('POST admin without CSRF', r.s + ' ' + (r.j && r.j.code));
  r = await call(WEB, 'POST', '/api/v1/admin/redirects', { source: '/qa-csrf', target: '/' }, { csrf: 'wrong' }); log('POST admin wrong CSRF', r.s + ' ' + (r.j && r.j.code));
  r = await call(WEB, 'POST', '/api/v1/admin/redirects', { source: '/qa-csrf', target: '/' }, { origin: 'https://evil.example' }); log('POST admin evil Origin', r.s + ' ' + (r.j && r.j.code));
  r = await call(WEB, 'GET', '/api/v1/admin/products', null, { noCookie: true }); log('admin GET no cookie', r.s + ' ' + (r.j && r.j.code));
  // CORS
  const pre = await fetch(API + '/api/v1/admin/products', { method: 'OPTIONS', headers: { origin: 'https://evil.example', 'access-control-request-method': 'GET' } });
  log('CORS preflight evil origin ACAO', pre.headers.get('access-control-allow-origin'));
  const pre2 = await fetch(API + '/api/v1/admin/products', { method: 'OPTIONS', headers: { origin: WEB, 'access-control-request-method': 'GET' } });
  log('CORS preflight allowed origin ACAO/ACAC', pre2.headers.get('access-control-allow-origin') + ' / ' + pre2.headers.get('access-control-allow-credentials'));
  // bearer token must not work
  const tok = decodeURIComponent(jar.bt_at || '');
  const b = await fetch(API + '/api/v1/admin/products', { headers: { authorization: 'Bearer ' + tok } }); log('Bearer header accepted (ALLOW_BEARER=false)?', b.status);
  // headers
  const h = await fetch(API + '/api/v1/public/site'); log('API security headers', ['content-security-policy','x-content-type-options','referrer-policy','x-frame-options','strict-transport-security','x-powered-by','x-request-id','permissions-policy'].map((k) => k + '=' + h.headers.get(k)).join(' | '));
  // refresh rotation
  const rt1 = jar.bt_rt;
  r = await call(WEB, 'POST', '/api/v1/auth/refresh', {}); log('refresh', r.s + ' ' + JSON.stringify(r.j).slice(0, 120));
  const rt2 = jar.bt_rt; log('refresh token rotated', rt1 !== rt2);
  const saved = { ...jar };
  jar.bt_rt = rt1; r = await call(WEB, 'POST', '/api/v1/auth/refresh', {}, { keepJar: true }); log('replay old refresh within 10s', r.s + ' ' + (r.j && r.j.code));
  await new Promise((x) => setTimeout(x, 11000));
  jar.bt_rt = rt1; r = await call(WEB, 'POST', '/api/v1/auth/refresh', {}, { keepJar: true }); log('replay old refresh after 10s (reuse -> revoke family)', r.s + ' ' + (r.j && r.j.code));
  Object.assign(jar, saved); r = await call(WEB, 'POST', '/api/v1/auth/refresh', {}, { keepJar: true }); log('current refresh after reuse detection', r.s + ' ' + (r.j && r.j.code));
  // login error generic
  for (const [e, p] of [['nobody@example.com', 'Whatever-Pass-12345'], [EMAIL, 'wrong-password-123']]) { const x = await call(WEB, 'POST', '/api/v1/auth/login', { email: e, password: p }, { noCookie: true, noCsrf: true, keepJar: true }); log(`bad login ${e}`, x.s + ' ' + JSON.stringify(x.j).slice(0, 160)); }
  // lockout (5 consecutive failures)
  let last; for (let i = 0; i < 6; i++) { last = await call(WEB, 'POST', '/api/v1/auth/login', { email: EMAIL, password: 'wrong-password-' + i }, { noCookie: true, noCsrf: true, keepJar: true }); log(`  failure #${i + 3}`, last.s + ' ' + (last.j && last.j.code)); }
  const good = await call(WEB, 'POST', '/api/v1/auth/login', { email: EMAIL, password: PW }, { noCookie: true, noCsrf: true, keepJar: true }); log('correct password while locked', good.s + ' ' + (good.j && good.j.code));
})();
