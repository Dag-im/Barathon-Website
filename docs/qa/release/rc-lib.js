// Helpers for the release check (node 22, global fetch). Bases come from the environment.
const fs = require('fs');
const path = require('path');
const API = process.env.RC_API || 'http://localhost:5100';
const WEB = process.env.RC_WEB || 'http://localhost:5200';
const EMAIL = process.env.RC_EMAIL || 'admin@example.com';
const PW = process.env.RC_PW || 'Correct-Horse-Battery-9';
const OUT = process.env.RC_OUT || path.join(__dirname, 'results.jsonl');
function rec(id, status, ev) {
  const line = JSON.stringify({ id, status, ev: String(ev).slice(0, 600) });
  fs.appendFileSync(OUT, line + '\n');
  console.log(`${id} ${status} :: ${String(ev).slice(0, 260)}`);
}
class Client {
  constructor(base = API) { this.base = base; this.jar = {}; }
  setc(r) { for (const c of r.headers.getSetCookie()) { const [kv] = c.split(';'); const i = kv.indexOf('='); const k = kv.slice(0, i), v = kv.slice(i + 1); if (/max-age=0/i.test(c) || v === '') delete this.jar[k]; else this.jar[k] = v; } }
  cookie() { return Object.entries(this.jar).map(([k, v]) => k + '=' + v).join('; '); }
  async call(method, p, body) {
    const h = { origin: WEB, cookie: this.cookie() };
    if (body !== undefined) h['content-type'] = 'application/json';
    const csrf = this.jar.bt_csrf;
    if (csrf) h['x-csrf-token'] = decodeURIComponent(csrf);
    const r = await fetch(this.base + p, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'manual' });
    this.setc(r);
    const txt = await r.text(); let j = null; try { j = JSON.parse(txt); } catch {}
    return { s: r.status, j, txt, h: r.headers };
  }
  login() { return this.call('POST', '/api/v1/auth/login', { email: EMAIL, password: PW }); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function get(p, opts = {}) { const r = await fetch(WEB + p, { redirect: 'manual', ...opts }); const t = await r.text(); return { s: r.status, h: r.headers, t }; }
const meta = (html, attr, name) => { const m = html.match(new RegExp(`<meta[^>]+${attr}="${name}"[^>]*>`, 'i')); if (!m) return null; const c = m[0].match(/content="([^"]*)"/i); return c ? c[1].replace(/&amp;/g, '&').replace(/&#x27;/g, "'").replace(/&quot;/g, '"') : null; };
const title = (html) => { const m = html.match(/<title[^>]*>([^<]*)<\/title>/i); return m ? m[1].replace(/&amp;/g, '&').replace(/&#x27;/g, "'") : null; };
const canonical = (html) => { const m = html.match(/<link[^>]+rel="canonical"[^>]*>/i); const h = m && m[0].match(/href="([^"]*)"/); return h ? h[1] : null; };
module.exports = { API, WEB, EMAIL, PW, rec, Client, sleep, get, meta, title, canonical };
