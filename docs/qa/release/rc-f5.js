// F5: consent link and footer legal row appear only when the privacy page is published (publish, then unpublish and restore).
const { rec, Client, sleep, get, WEB, API } = require('./rc-lib');
const crypto = require('crypto');
const SECRET = process.env.RC_REVALIDATE_SECRET || 'rc-revalidate-secret-0123456789-abcdefghij';
// Signed revalidation call, the same contract the API uses (used to refresh the "site" tag, as a settings save does).
async function revalSite() { const ts = String(Date.now()); const raw = JSON.stringify({ tags: ['site'], paths: [], ts: Math.floor(Date.now() / 1000) }); const sig = crypto.createHmac('sha256', SECRET).update(`${ts}.${raw}`).digest('hex'); const r = await fetch(WEB + '/api/revalidate', { method: 'POST', headers: { 'content-type': 'application/json', 'x-revalidate-signature': 'sha256=' + sig, 'x-revalidate-timestamp': ts }, body: raw }); return r.status; }
const hasConsentLink = (h) => /href="\/privacy-policy"[^>]*>\s*privacy policy/i.test(h) || /See the <a[^>]*href="\/privacy[^"]*"/i.test(h);
const footerLegal = (h) => { const f = h.slice(h.indexOf('<footer')); return { privacy: /href="\/privacy-policy"/.test(f), terms: /href="\/terms-of-service"/.test(f) }; };
async function snap() { const c = await get('/contact'); const a = await get('/about'); const pp = await get('/privacy-policy'); return { contactLink: hasConsentLink(c.t), contactFooter: footerLegal(c.t), aboutFooter: footerLegal(a.t), privacyPage: pp.s }; }
async function waitFor(pred, ms = 10000) { await revalSite(); let s; for (let i = 0; i < ms / 1000; i++) { await sleep(1000); s = await snap(); if (pred(s)) return s; } return s; }
(async () => {
  const c = new Client(); await c.login();
  const list = await c.call('GET', '/api/v1/admin/pages?pageSize=50'); const pages = list.j.data;
  const pp = pages.find((p) => p.slug === 'privacy-policy'), tos = pages.find((p) => p.slug === 'terms-of-service');
  const orig = { pp: pp.status, tos: tos.status };
  const base = await snap();
  rec('F5.unpublished', !base.contactLink && !base.contactFooter.privacy && !base.contactFooter.terms && base.privacyPage === 404 ? 'PASS' : 'FAIL', `pages ${orig.pp}/${orig.tos}: ${JSON.stringify(base)}`);
  let pub;
  try {
    const a = await c.call('POST', `/api/v1/admin/pages/${pp.id}/publish`); const b = await c.call('POST', `/api/v1/admin/pages/${tos.id}/publish`);
    await sleep(6000); const lag = await snap();
    rec('F5.lag', lag.contactLink ? 'PASS' : 'FAIL', `6 s after publish WITHOUT a site-tag revalidation: contactLink=${lag.contactLink} footer=${JSON.stringify(lag.contactFooter)} (page publish revalidates pages/sitemap/page:<slug> only; getSite is tagged site and cached 3600 s)`);
    const s = await waitFor((x) => x.contactLink && x.contactFooter.privacy && x.contactFooter.terms);
    pub = s; rec('F5.published', s.contactLink && s.contactFooter.privacy && s.contactFooter.terms && s.aboutFooter.privacy && s.privacyPage === 200 ? 'PASS' : 'FAIL', `publish=${a.s}/${b.s} ${JSON.stringify(s)}`);
    // only privacy published: consent link present, terms row absent
    const u = await c.call('POST', `/api/v1/admin/pages/${tos.id}/unpublish`);
    const s2 = await waitFor((x) => !x.contactFooter.terms);
    rec('F5.privacyOnly', s2.contactLink && s2.contactFooter.privacy && !s2.contactFooter.terms ? 'PASS' : 'FAIL', `unpublish terms=${u.s} ${JSON.stringify(s2)}`);
  } finally {
    const a = await c.call('POST', `/api/v1/admin/pages/${pp.id}/unpublish`); await c.call('POST', `/api/v1/admin/pages/${tos.id}/unpublish`);
    const s3 = await waitFor((x) => !x.contactLink && !x.contactFooter.privacy && !x.contactFooter.terms && x.privacyPage === 404);
    const chk = (await c.call('GET', '/api/v1/admin/pages?pageSize=50')).j.data;
    const now = { pp: chk.find((p) => p.slug === 'privacy-policy').status, tos: chk.find((p) => p.slug === 'terms-of-service').status };
    rec('F5.restored', now.pp === orig.pp && now.tos === orig.tos && !s3.contactLink && !s3.contactFooter.privacy ? 'PASS' : 'FAIL', `unpublish=${a.s} status ${JSON.stringify(now)} vs ${JSON.stringify(orig)} ${JSON.stringify(s3)}`);
  }
})();
