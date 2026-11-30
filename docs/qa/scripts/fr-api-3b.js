// Backend checklist G-J (media, contact, SEO, revalidation). API :4800 STORAGE_DRIVER=memory
const { Client, rec, sleep, API, ORIGIN } = require('./fr-lib');
const sharp = require('/home/user/Barathon-Website/apps/api/node_modules/sharp');
const P = '/api/v1', U = P + '/public';
const T = (id, cond, ev, neg = 'FAIL') => rec(id, cond ? 'PASS' : neg, ev);
async function upload(a, buf, name, type, extra = {}, path = '/admin/media') {
  const fd = new FormData(); fd.append('file', new Blob([buf], { type }), name); for (const [k, v] of Object.entries(extra)) fd.append(k, v);
  const csrf = decodeURIComponent(a.jar.bt_csrf);
  const r = await fetch(API + P + path, { method: 'POST', headers: { origin: ORIGIN, cookie: a.cookie(), 'x-csrf-token': csrf }, body: fd });
  const txt = await r.text(); let j = null; try { j = JSON.parse(txt); } catch {} let st = r.status; if (j && Array.isArray(j.data) && j.data[0] && 'ok' in j.data[0]) { const d = j.data[0]; st = d.ok ? r.status : (d.status || d.error?.statusCode || 422); j = d.ok ? { ...d.media, duplicates: d.duplicates || d.media?.duplicates } : { ...(d.error || d), code: d.code || d.error?.code }; } return { s: st, j, txt, raw: r.status };
}
(async () => {
  const a = new Client(); await a.login(); const pub = new Client();
  // H contact
  const body = (o = {}) => ({ name: 'QA Tester', email: 'qa@example.com', phone: '+251911000000', subject: 'general', message: 'Hello this is a QA retest message.', consent: true, formStartedAt: Date.now() - 10000, website: '', ...o });
  const cnt0 = (await a.call('GET', P + '/admin/messages/unread-count')).j; 
  r = await pub.call('POST', U + '/contact', body()); T('B9.124', r.s === 201 && /^BT-\d{6}-[0-9A-Z]{4}$/.test(r.j?.reference || ''), `${r.s} ${r.txt.slice(0, 120)}`);
  rec('B9.124b', 'NOT IMPLEMENTED', 'notification email by design removed (amendment A1)');
  r = await pub.call('POST', U + '/contact', body({ name: '', email: 'bad', message: 'short', phone: 'abc' })); T('B9.125a', r.s === 422 && r.j.details?.length >= 3, r.s + ' fields=' + (r.j?.details || []).map((d) => d.field).join());
  r = await pub.call('POST', U + '/contact', body({ extra: 1 })); T('B9.125b', r.s === 422, 'extra field ' + r.s);
  const mcount = async () => { const x = (await a.call('GET', P + '/admin/messages?pageSize=100&status=NEW,READ,REPLIED,ARCHIVED,SPAM')).j; return x.meta?.total ?? x.data.length; };
  const c1 = await mcount(); r = await pub.call('POST', U + '/contact', body({ website: 'http://spam.example' })); const c2 = await mcount(); T('B9.126', r.s === 201 && c1 === c2, `honeypot ${r.s}; count ${c1}->${c2}`);
  r = await pub.call('POST', U + '/contact', body({ formStartedAt: Date.now(), message: 'Quick fast submission test message' })); const ml = (await a.call('GET', P + '/admin/messages?pageSize=100&status=SPAM')).j; T('B9.127', r.s === 201 && JSON.stringify(ml).includes('Quick fast submission'), 'fast submit stored as SPAM: ' + JSON.stringify(ml).includes('Quick fast submission') + ' status ' + r.s);
  r = await pub.call('POST', U + '/contact', body({ name: '<b>Bold</b><script>alert(1)</script>Name', message: '<script>alert(1)</script><img src=x onerror=alert(1)> =cmd|calc message text', email: 'xss@example.com' })); const mid = r.j?.id;
  let one = (await a.call('GET', P + '/admin/messages/' + mid)).j; T('B9.132a', one && !/<script|<b>|onerror/.test(JSON.stringify(one)), 'stored name=' + JSON.stringify(one?.name) + ' message=' + JSON.stringify(one?.message)); 
  T('B9.134a', one?.status === 'NEW' || one?.status === 'READ', 'status after open ' + one?.status);
  const csv = await fetch(API + P + '/admin/messages/export.csv', { headers: { cookie: a.cookie(), origin: ORIGIN } }); const ct = await csv.text(); rec('B9.138', /text\/csv/.test(csv.headers.get('content-type')) && ct.charCodeAt(0) === 0xfeff ? 'PASS' : 'FAIL', `csv ct=${csv.headers.get('content-type')} bom=${ct.charCodeAt(0) === 0xfeff} head=${ct.slice(0, 120).replace(/\n/g, '\\n')}`);
  rec('B9.132b', /(^|,)"?'=cmd|'=cmd/.test(ct) || !/(^|,)"?=cmd/m.test(ct) ? 'PASS' : 'FAIL', 'csv formula neutralised: ' + (ct.match(/.{0,20}cmd\|calc.{0,10}/) || ['n/a'])[0]);
  // spam score
  r = await pub.call('POST', U + '/contact', body({ email: 'spammer@example.com', message: 'Buy cheap viagra now http://a.example http://b.example http://c.example casino bonus' })); const sl = (await a.call('GET', P + '/admin/messages?status=SPAM&pageSize=100')).j; T('B9.130', JSON.stringify(sl).includes('viagra'), 'multi-url spam stored as SPAM: ' + JSON.stringify(sl).includes('viagra'));
  r = await pub.call('POST', U + '/contact', body({ productSlug: 'montabert', email: 'prod@example.com', message: 'Question about the Montabert product line.' })); const pm = (await a.call('GET', P + '/admin/messages/' + r.j?.id)).j; T('B9.131', pm?.productId || pm?.product, 'product link ' + JSON.stringify(pm?.product || pm?.productId));
  r = await pub.call('POST', U + '/contact', body({ productSlug: 'zzz-unknown', email: 'prod2@example.com' })); T('B9.131b', r.s === 201, 'unknown product ignored ' + r.s);
  const ctr = await a.call('GET', P + '/admin/messages?pageSize=5&status=NEW,READ,REPLIED,ARCHIVED'); rec('B9.134', ctr.j?.meta?.counts ? 'PASS' : 'FAIL', 'meta.counts=' + JSON.stringify(ctr.j?.meta?.counts));
  const list = ctr.j.data; const first = list[0]; r = await a.call('PATCH', P + '/admin/messages/' + first.id, { isStarred: true }); rec('B9.134c', r.s === 200 ? 'PASS' : 'FAIL', 'star ' + r.s + ' ' + r.txt.slice(0, 120));
  r = await a.call('POST', P + `/admin/messages/${first.id}/notes`, { body: 'QA note' }); const nid = r.j?.id || r.j?.notes?.at?.(-1)?.id; rec('B9.136a', r.s < 300 ? 'PASS' : 'FAIL', 'add note ' + r.s + ' ' + r.txt.slice(0, 120));
  r = await a.call('POST', P + `/admin/messages/${first.id}/mark-spam`, {}); const ns = await a.call('POST', P + `/admin/messages/${first.id}/not-spam`, {}); rec('B9.137', r.s < 300 && ns.s < 300 ? 'PASS' : 'FAIL', `mark-spam ${r.s} not-spam ${ns.s}`);
  rec('B9.135', 'NOT IMPLEMENTED', 'reply-by-email removed by amendment A1');
  const ids = list.slice(1, 3).map((x) => x.id); r = await a.call('POST', P + '/admin/messages/bulk', { ids, action: 'archive' }); rec('B9.136b', r.s < 300 ? 'PASS' : 'FAIL', 'bulk archive ' + r.s + ' ' + r.txt.slice(0, 160));
  rec('B9.139', 'NOT TESTED', 'IP truncation after 90 days needs time travel');
  rec('B9.133', 'NOT IMPLEMENTED', 'no email path (amendment A1)');
  rec('B9.129', 'NOT TESTED', 'captcha provider not configured');
  global.CNT = cnt0;
})().catch((e) => { console.error(e); process.exit(1); });
