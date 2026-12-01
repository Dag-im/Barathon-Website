// F1: CEO message visible on /about and /public/leadership, including when no message is primary.
const { rec, Client, sleep, get, WEB, API } = require('./rc-lib');
const MARK = 'Since our company';
async function state() {
  const about = await get('/about');
  const lead = await (await fetch(WEB + '/api/v1/public/leadership')).json();
  const apiLead = await (await fetch(API + '/api/v1/public/leadership')).json();
  return { aboutHas: about.t.includes(MARK), leadHas: !!(lead.leader && /Since our company/.test(lead.leader.messageHtml)), apiLeader: !!apiLead.leader, aboutStatus: about.s };
}
(async () => {
  const c = new Client(); const l = await c.login(); if (l.s !== 200) { rec('F1', 'FAIL', 'login ' + l.s); return; }
  const base = await state(); rec('F1.baseline', base.aboutHas && base.leadHas ? 'PASS' : 'FAIL', JSON.stringify(base));
  const list = await c.call('GET', '/api/v1/admin/leader-messages?pageSize=50');
  const row = list.j.data.find((r) => r.isPrimary && r.status === 'PUBLISHED');
  if (!row) { rec('F1', 'FAIL', 'no primary row'); return; }
  const before = { id: row.id, isPrimary: row.isPrimary, version: row.version };
  let res = 'PASS', ev = '';
  try {
    // scratch change through the admin API: no message is primary any more
    const p = await c.call('PATCH', `/api/v1/admin/leader-messages/${row.id}`, { isPrimary: false, expectedVersion: row.version });
    ev += `unflag=${p.s} `;
    const db = await c.call('GET', `/api/v1/admin/leader-messages/${row.id}`);
    ev += `row.isPrimary=${db.j.isPrimary ?? db.j.data?.isPrimary} `;
    let st;
    await sleep(5000); st = await state(); // wait past the 3 s revalidation so a cached page cannot hide a regression
    const apiL = await (await fetch(API + '/api/v1/public/leadership')).json(); ev += `apiLeaderId=${apiL.leader && apiL.leader.id === row.id} `;
    ev += 'afterUnflag=' + JSON.stringify(st) + ' ';
    if (!(st.aboutHas && st.leadHas)) res = 'FAIL';
  } finally {
    const cur = await c.call('GET', `/api/v1/admin/leader-messages/${row.id}`);
    const cv = (cur.j.data ?? cur.j);
    const r = await c.call('PATCH', `/api/v1/admin/leader-messages/${row.id}`, { isPrimary: true, expectedVersion: cv.version });
    ev += `restore=${r.s} `;
    await sleep(2500);
    const st2 = await state(); ev += 'afterRestore=' + JSON.stringify(st2);
    const chk = await c.call('GET', `/api/v1/admin/leader-messages/${row.id}`);
    const cc = (chk.j.data ?? chk.j); ev += ` finalPrimary=${cc.isPrimary}`;
    if (!cc.isPrimary || !(st2.aboutHas && st2.leadHas)) res = 'FAIL';
  }
  rec('F1', res, ev);
})();
