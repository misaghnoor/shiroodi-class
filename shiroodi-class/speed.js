/* speed.js — موتور ثبت سبک: بدون رفرش، بدون صف موازی، بدون پنل شناور */
(function () {
'use strict';
if (window.__SPEED__) return;
if (typeof send !== 'function' || typeof render !== 'function') return;
window.__SPEED__ = true;

const HOT = new Set(['grade.set', 'grade.fill', 'att.set', 'att.allPresent', 'settings.patch', 'level.patch', 'group.update']);
const Q = { q: [], t: 0, first: 0, chain: Promise.resolve(), fly: 0, edit: 0, batch: true, errAt: 0, dirty: false };
const MEM = { html: '', sec: '' };

const editing = () => {
  const a = document.activeElement;
  return !!(a && a.closest && a.closest('#view') && /^(SELECT|INPUT|TEXTAREA)$/.test(a.tagName));
};
const hotSec = () => UI.section === 'grades' || (UI.section === 'attendance' && UI.attTab === 'reg');
const busy = () => Q.q.length > 0 || Q.fly > 0;
const put = (el, h) => { if (el && el.__h !== h) { el.__h = h; el.innerHTML = h; } };
const txt = (el, v) => { if (el && el.textContent !== v) el.textContent = v; };
const apply = (p, st) => { if (p) { try { p(st); } catch (e) {} } };

/* ═════ همگام‌سازی موضعی جدول نمرات ═════ */
function syncGrades() {
  if (UI.section !== 'grades') return false;
  const wrap = document.getElementById('gradeWrap');
  const body = wrap && wrap.querySelector('tbody');
  if (!body || !body.rows.length) return false;
  const st = S(); if (!st) return false;
  const numeric = st.meta.gradingMode === 'numeric';
  const aid = UI.gradeAid;
  const a = st.assessments.find(x => x.id === aid);
  if (!a) return false;

  const colSum = {}, colCnt = {};
  for (const tr of body.rows) {
    let rs = 0, rc = 0;
    for (const el of tr.querySelectorAll('[data-chg="grade"]')) {
      const d = el.dataset;
      const g = st.grades?.[d.aid]?.[d.sub]?.[d.sid];
      if (numeric) {
        const want = g == null ? '' : fa(g);
        if (el.value !== want && el !== document.activeElement) el.value = want;
      } else {
        const want = g == null ? '' : String(g);
        if (el.value !== want) el.value = want;
        const l = levelFor(st, g), col = l ? l.color : '#9aa0a6';
        const bg = tint(col, .1), fg = l ? col : 'var(--muted)', bd = tint(col, .35);
        if (el.style.background !== bg) el.style.background = bg;
        if (el.style.color !== fg) el.style.color = fg;
        if (el.style.borderColor !== bd) el.style.borderColor = bd;
      }
      const sc = scoreOf(st, g);
      if (sc != null) { rs += sc; rc++; }
      const ci = el.closest('td').cellIndex;
      if (colSum[ci] === undefined) { colSum[ci] = 0; colCnt[ci] = 0; }
    }
    put(tr.lastElementChild, rc ? avgBadge(rs / rc) : '<span class="chip">—</span>');
  }

  a.subjects.forEach((sub, i) => {
    let s = 0, c = 0;
    for (const stu of st.students) {
      const v = scoreOf(st, st.grades?.[aid]?.[sub]?.[stu.id]);
      if (v != null) { s += v; c++; }
    }
    colSum[i + 1] = s; colCnt[i + 1] = c;
  });

  const foot = wrap.querySelector('tfoot tr');
  if (foot) Object.keys(colSum).forEach(ci => {
    const cell = foot.cells[ci];
    if (cell) put(cell, colCnt[ci] ? avgBadge(colSum[ci] / colCnt[ci]) : '—');
  });

  const card = document.querySelector('.acard[data-id="' + CSS.escape(aid) + '"]');
  if (card) {
    const g = st.grades?.[aid] || {};
    let s = 0, c = 0;
    for (const sub in g) for (const sid in g[sub]) { const v = scoreOf(st, g[sub][sid]); if (v != null) { s += v; c++; } }
    const row = card.querySelector('.row');
    if (row) {
      const chip = row.children[1];
      if (chip && chip.classList.contains('chip')) txt(chip, fa(c) + ' نمره');
    }
  }
  MEM.html = '';
  return true;
}

/* ═════ همگام‌سازی موضعی حضور ═════ */
function syncAtt() {
  if (UI.section !== 'attendance' || UI.attTab !== 'reg') return false;
  const box = document.getElementById('attBody');
  const btns = box && box.querySelectorAll('[data-act="attSet"]');
  if (!btns || !btns.length) return false;
  const st = S(), day = st.attendance?.[UI.attDate] || {};
  btns.forEach(b => {
    const on = day[b.dataset.sid] === b.dataset.v;
    if (b.classList.contains('on') !== on) b.classList.toggle('on', on);
    const bg = on ? ATT[b.dataset.v].color : '';
    if (b.style.background !== bg) b.style.background = bg;
  });
  const c = { present: 0, late: 0, absent: 0, excused: 0 };
  Object.values(day).forEach(v => { if (c[v] != null) c[v]++; });
  const bs = box.querySelectorAll('.grid.g4 .card.stat div b');
  Object.keys(ATT).forEach((k, i) => txt(bs[i], fa(c[k])));
  const n = Object.values(day).length;
  const rate = n ? Math.round((c.present + c.late) / n * 100) : 0;
  const bar = box.querySelector('.progress i');
  if (bar) bar.style.width = rate + '%';
  const rc = bar && bar.closest('.card');
  if (rc) txt(rc.querySelectorAll('.spread b')[1], n ? fa(rate) + '٪' : 'ثبت نشده');
  MEM.html = '';
  return true;
}
const syncHot = () => (syncGrades() || syncAtt());

function mark(type, p) {
  let el = null;
  if (type === 'grade.set') el = document.querySelector('#gradeWrap [data-chg="grade"][data-aid="' + CSS.escape(p.aid) + '"][data-sub="' + CSS.escape(p.sub) + '"][data-sid="' + CSS.escape(p.sid) + '"]');
  else if (type === 'att.set') el = document.querySelector('#attBody [data-act="attSet"][data-sid="' + CSS.escape(p.sid) + '"][data-v="' + CSS.escape(String(p.status)) + '"]');
  if (!el) return;
  el.style.transition = 'box-shadow .15s';
  el.style.boxShadow = '0 0 0 2px ' + tint('#0d9488', .45);
  setTimeout(() => { el.style.boxShadow = ''; }, 420);
}

/* ═════ رندر با حفظ اسکرول ═════ */
const _view = renderView;
renderView = function () {
  const v = $('#view'); if (!v) return;
  const sc = [];
  ['.gwrap', '.hscroll', '.alist', '.tw'].forEach(s => document.querySelectorAll(s).forEach((el, i) => {
    if (el.scrollTop || el.scrollLeft) sc.push([s, i, el.scrollTop, el.scrollLeft]);
  }));
  _view();
  MEM.sec = UI.section;
  sc.forEach(x => { const el = document.querySelectorAll(x[0])[x[1]]; if (el) { el.scrollTop = x[2]; el.scrollLeft = x[3]; } });
};

function full(keep) {
  if (!ST || !SESS) return;
  const sig = focusSig(), y = window.scrollY;
  renderSidebar(); updateTopbar(); renderView();
  if (keep && Math.abs(window.scrollY - y) > 1) window.scrollTo(0, y);
  restoreFocus(sig);
  Q.dirty = false;
}

render = function (keep) {
  if (keep === undefined) keep = true;
  if (!ST || !SESS) return;
  if (!keep || MEM.sec !== UI.section) { full(keep); return; }
  if (hotSec() && (busy() || editing())) { syncHot(); Q.dirty = false; return; }
  full(keep);
};

/* ═════ صف ثبت ═════ */
const keyOf = c =>
  c.type === 'grade.set' ? 'g|' + c.aid + '|' + c.sub + '|' + c.sid :
  c.type === 'att.set' ? 'a|' + c.date + '|' + c.sid :
  c.type === 'settings.patch' ? 's|' + c.path :
  c.type === 'level.patch' ? 'l|' + c.index + '|' + c.field : null;

async function once(cmds, tries) {
  tries = tries || 4;
  const body = cmds.length === 1 ? cmds[0] : { type: 'batch', cid: uid(), cmds };
  for (let i = 0; ; i++) {
    try { return await Net.mutate(body); }
    catch (e) {
      const soft = e.status === 409 || e.status === 0 || e.status >= 500 || /Failed to fetch|NetworkError/i.test(e.message || '');
      if (e.status === 401 || !soft || i >= tries - 1) throw e;
      await new Promise(z => setTimeout(z, 90 * (i + 1)));
    }
  }
}
async function smart(cmds) {
  if (cmds.length > 1 && Q.batch) {
    try { return await once(cmds); }
    catch (e) {
      if (e.status === 401) throw e;
      if (!(e.status === 400 || e.status === 422 || /unknown|نامعتبر|batch|command/i.test(e.message || ''))) throw e;
      Q.batch = false;
    }
  }
  let last = null; const results = [];
  for (const c of cmds) { last = await once([c]); results.push(last && last.result); }
  if (last) last.result = { ok: true, results };
  return last;
}
function idle() {
  if (!UI.pending && !Q.q.length && !Q.fly)
    syncStatus(Net.online ? '' : 'err', Net.online ? (Net.mode === 'server' ? 'همگام با سرور' : 'نمایشی همگام') : 'آفلاین');
}
function errOnce(m, retry) {
  const n = Date.now(); if (n - Q.errAt < 2600) return; Q.errAt = n;
  toast(m || 'ثبت تغییر ناموفق بود', 'err', retry ? { label: 'تلاش مجدد', cb: retry } : null, 8000);
  Sound.play('err');
}
function undoToast(x) {
  toast(x.opts.msg || 'تغییر اعمال شد', 'ok', {
    label: 'بازگردانی', cb: async () => {
      try { const r = await Net.mutate({ type: 'data.replace', cid: uid(), state: x.before }); ST = r.state; Net.rev = r.revision; MEM.html = ''; render(false); toast('بازگردانی شد', 'ok'); }
      catch (e) { toast('بازگردانی ناموفق: ' + e.message, 'err'); }
    }
  }, 9000);
}

async function run(items) {
  const cmds = items.map(x => x.cmd);
  const allHot = items.every(x => HOT.has(x.cmd.type));
  Q.fly++;
  try {
    const r = await smart(cmds);
    Net.online = true; Net.lastError = null; UI.lastSync = Date.now();
    ST = r.state; Net.rev = r.revision;
    Q.q.forEach(x => apply(x.patch, ST));
    const res = r.result && Array.isArray(r.result.results) ? r.result.results : null;
    items.forEach((x, i) => {
      if (x.opts.msg) toast(x.opts.msg, 'ok');
      if (x.opts.undo && isT() && x.before) undoToast(x);
      x.resolve(res ? res[i] : r.result);
    });
    const s = items[items.length - 1].opts.sound;
    Sound.play(s === undefined ? (allHot ? 'tap' : 'ok') : s);
    if (allHot && MEM.sec === UI.section) syncHot();
    else { MEM.html = ''; full(true); }
  } catch (e) {
    items.forEach(x => x.resolve(null));
    if (e.status === 401) {
      SS.del('sh12_sess'); toast('نشست منقضی شده است؛ دوباره وارد شوید.', 'err');
      setTimeout(() => location.reload(), 1200);
    } else {
      if (e.status === 0 || /Failed to fetch|NetworkError/i.test(e.message || '')) { Net.online = false; syncStatus('err', 'آفلاین'); }
      errOnce(e.message, () => { items.forEach(x => { UI.pending++; Q.q.push(x); }); plan(); });
      try { const rr = await Net.state(null); ST = rr.state; Net.rev = rr.revision; Q.q.forEach(x => apply(x.patch, ST)); } catch (_) {}
      if (!syncHot()) { MEM.html = ''; full(true); }
    }
  } finally {
    Q.fly--;
    UI.pending = Math.max(0, UI.pending - items.length);
    idle();
    if (Q.dirty && !Q.q.length) { Q.dirty = false; MEM.html = ''; full(true); }
  }
}
function plan() {
  const n = Date.now(); if (!Q.first) Q.first = n;
  clearTimeout(Q.t);
  if (Q.q.length >= 40 || n - Q.first > 400) { Q.first = 0; flush(); return; }
  Q.t = setTimeout(() => { Q.first = 0; flush(); }, 120);
}
function flush() {
  clearTimeout(Q.t); Q.t = 0;
  if (!Q.q.length) return;
  const items = Q.q.splice(0, Q.q.length);
  Q.chain = Q.chain.then(() => run(items)).catch(() => {});
}

send = function (type, payload, patch, opts) {
  opts = opts || {};
  if (!Net.online && Net.mode === 'server') {
    toast('اتصال به سرور برقرار نیست؛ تغییر ثبت نشد.', 'err', { label: 'تلاش مجدد', cb: () => send(type, payload, patch, opts) }, 8000);
    return Promise.resolve(null);
  }
  const cmd = Object.assign({ type, cid: uid() }, payload);
  const before = opts.undo ? clone(ST) : null;
  apply(patch, ST);
  Q.edit = Date.now();

  if (HOT.has(type)) { mark(type, payload || {}); syncHot(); }
  else { MEM.html = ''; render(true); }

  let resolve; const promise = new Promise(r => resolve = r);
  const k = keyOf(cmd);
  if (k) {
    const i = Q.q.findIndex(x => x.key === k);
    if (i > -1) {
      const old = Q.q[i];
      Q.q[i] = { cmd, patch, opts, key: k, before: old.before, resolve: old.resolve };
      plan(); return old.promise;
    }
  }
  Q.q.push({ cmd, patch, opts, key: k, before, resolve });
  UI.pending++;
  syncStatus('busy', 'در حال ثبت…');
  plan();
  return promise;
};

/* ═════ همگام‌سازی آرام ═════ */
pull = async function (force) {
  if (!SESS || Net.busy) return;
  if (!force && (UI.pending || Q.q.length || Q.fly || editing() || Date.now() - Q.edit < 1600)) return;
  Net.busy = true;
  try {
    const r = await Net.state(force ? null : Net.rev);
    Net.online = true;
    if (r.changed) {
      const had = Net.rev;
      ST = r.state; Net.rev = r.revision; UI.lastSync = Date.now();
      MEM.html = '';
      if (hotSec() && editing()) syncHot(); else full(true);
      if (had && !force) Sound.play('sync');
    }
    idle();
  } catch (e) {
    if (e.status === 401) { SS.del('sh12_sess'); toast('نشست پایان یافت؛ دوباره وارد شوید.', 'err'); setTimeout(() => location.reload(), 1000); }
    else { Net.online = false; syncStatus('err', 'آفلاین'); }
  } finally { Net.busy = false; }
};

startPoller = function () {
  clearInterval(poller);
  poller = setInterval(() => {
    if (!SESS || document.hidden || UI.pending || Q.q.length || Q.fly) return;
    const every = document.hasFocus() ? 12000 : 30000;
    if (Date.now() - UI.lastSync >= every) pull();
  }, 3000);
};

/* ═════ حالت نمایشی: بدون parse تکراری ═════ */
let dc = { rev: -1, st: null };
const _ds = Net.demoState.bind(Net);
Net.demoState = function () {
  const rev = LS.get(this.revKey, 1) || 1;
  if (dc.st && dc.rev === rev) return dc.st;
  const st = _ds(); dc = { rev, st }; return st;
};
Net.demoWrite = function (st) {
  LS.set(this.key, st);
  const rev = (LS.get(this.revKey, 0) || 0) + 1;
  LS.set(this.revKey, rev); this.rev = rev; dc = { rev, st };
  try { this.chan && this.chan.postMessage({ rev }); } catch (e) {}
};

/* ═════ جستجوی سبک ═════ */
let t1 = 0, t2 = 0, t3 = 0, raf = 0;
const stuRefresh = () => {
  if (raf) return;
  raf = requestAnimationFrame(() => { raf = 0; const w = $('#stuWrap'); if (w) w.innerHTML = stuList(); });
};
INP.stuQ = el => { UI.stuQ = el.value; clearTimeout(t1); t1 = setTimeout(stuRefresh, 140); };
INP.gradeQ = el => {
  UI.gradeQ = el.value; clearTimeout(t2);
  t2 = setTimeout(() => {
    const w = $('#gradeWrap'); if (!w) return;
    const s = w.querySelector('.gwrap'), t = s ? s.scrollTop : 0, l = s ? s.scrollLeft : 0;
    w.innerHTML = gradeGrid();
    const n = w.querySelector('.gwrap'); if (n) { n.scrollTop = t; n.scrollLeft = l; }
    MEM.html = '';
  }, 160);
};
INP.discQ = el => { UI.discQ = el.value; clearTimeout(t3); t3 = setTimeout(() => { MEM.html = ''; renderView(); }, 160); };
CHG.stuSel = el => { el.checked ? UI.sel.add(el.dataset.id) : UI.sel.delete(el.dataset.id); stuRefresh(); };
CHG.stuSelAll = el => { const l = stuFiltered(); if (el.checked) l.forEach(s => UI.sel.add(s.id)); else UI.sel.clear(); stuRefresh(); };
CHG.stuSort = el => { UI.stuSort = el.value; stuRefresh(); };
CHG.stuGroup = el => { UI.stuGroup = el.value; stuRefresh(); };
ACT.bulkClear = () => { UI.sel.clear(); stuRefresh(); };

/* ═════ خروج امن ═════ */
window.addEventListener('beforeunload', () => { if (Q.q.length) flush(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && Q.q.length) flush(); });
document.addEventListener('focusout', () => {
  if (!Q.dirty || Q.q.length) return;
  setTimeout(() => { if (Q.dirty && !editing() && !Q.q.length) { Q.dirty = false; MEM.html = ''; full(true); } }, 0);
}, true);

if (SESS) { startPoller(); MEM.sec = UI.section; }
})();
