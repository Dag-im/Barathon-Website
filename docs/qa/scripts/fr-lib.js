// Shared helpers for the retest scripts (node 22, global fetch). Results are appended to /tmp/rt/fr-results.jsonl
const fs = require('fs');
const API = process.env.RT_API || 'http://localhost:4800';
const WEB = process.env.RT_WEB || 'http://localhost:3800';
const ORIGIN = process.env.RT_ORIGIN || 'http://localhost:3800';
const EMAIL = 'admin@example.com';
const PW = process.env.RT_PW || 'Correct-Horse-Battery-9';
function rec(id, status, ev) {
  const line = JSON.stringify({ id, status, ev: String(ev).slice(0, 400) });
  fs.appendFileSync('/tmp/rt/fr-results.jsonl', line + '\n');
  console.log(`${id} ${status} :: ${String(ev).slice(0, 220)}`);
}
class Client {
  constructor(base = API) { this.base = base; this.jar = {}; }
  setc(r) { for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'); const i = kv.indexOf('='); const k = kv.slice(0, i), v = kv.slice(i + 1); if (/max-age=0|expires=thu, 01 jan 1970/i.test(c) || v === '') delete this.jar[k]; else this.jar[k] = v; } }
  cookie() { return Object.entries(this.jar).map(([k, v]) => k + '=' + v).join('; '); }
  async call(method, path, body, o = {}) {
    const h = { origin: o.origin ?? ORIGIN };
    if (body !== undefined) h['content-type'] = 'application/json';
    if (o.headers) Object.assign(h, o.headers);
    if (!o.noCookie) h.cookie = this.cookie();
    const csrf = this.jar.bt_csrf || this.jar['__Host-bt_csrf'];
    if (!o.noCsrf && csrf) h['x-csrf-token'] = o.csrf ?? decodeURIComponent(csrf);
    if (o.noOrigin) delete h.origin;
    const t0 = Date.now();
    const r = await fetch(this.base + path, { method, headers: h, body: body === undefined ? undefined : (o.raw ? body : JSON.stringify(body)), redirect: 'manual' });
    if (!o.keepJar) this.setc(r);
    const txt = await r.text(); let j = null; try { j = JSON.parse(txt); } catch {}
    return { s: r.status, j, txt, h: r.headers, ms: Date.now() - t0 };
  }
  login(email = EMAIL, pw = PW) { return this.call('POST', '/api/v1/auth/login', { email, password: pw }, { noCsrf: true, noCookie: true }); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
module.exports = { API, WEB, ORIGIN, EMAIL, PW, rec, Client, sleep };
