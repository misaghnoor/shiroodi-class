/* turbo.js — ثبت روان، ترمیم موضعی DOM، بدون هیچ پنل یا عنصر شناور */
(function () {
'use strict';
if (window.__TURBO__) return;
const C = globalThis.ClassCore;
if (!C || typeof render !== 'function' || typeof send !== 'function') return;
window.__TURBO__ = true;

const touch = () => { try { C.__touch && C.__touch(); } catch (e) {} };
const VER = () => (C.__ver ? C.__ver() : 0);

const HOT = new Set(['grade.set', 'grade.fill', 'att.set', 'att.allPresent', 'att.clear', 'settings.patch', 'level.patch', 'group.update']);
const Q = { items: [], t: 0, first: 0, chain: Promise.resolve(), flight: 0, dirty: false, lastEdit: 0, batchOK: true, errAt: 0 };
const LAST = { sec: '', view: '', side: '', av: '', sig: '' };
const BATCH_MS = 130, MAX_BATCH = 40;

const isEditing = () => {
  const a = document.activeElement;
  return !!(a && a.closest && a.closest('#view') && /^(SELECT|INPUT|TEXTAREA)$/.test(a.tagName));
};
const hotSection = () => UI.section === 'grades' || (UI.section === 'attendance' && UI.attTab === 'reg');
const busy = () => Q.items.length > 0 || Q.flight > 0;
const safe = (fn, st) => { try { fn(st); } catch (e) { console.warn('patch', e); } };
const setHTML = (el, h) => { if (el && el.__h !== h) { el.__h = h; el.innerHTML = h; } };
const setText = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };

/* ═════ سبک: فقط اسکرول‌بار و بازخورد سلول ═════ */
(function style() {
  const s = document.createElement('style');
  s.textContent = `
*{scrollbar-width:thin;scrollbar-color:var(--acc) var(--surface2)}
*::-webkit-scrollbar{width:11px;height:11px}
*::-webkit-scrollbar-track{background:var(--surface2);border-radius:99px}
*::-webkit-scrollbar-thumb{background:linear-gradient(180deg,var(--acc),var(--acc2,#0b6e62));border-radius:99px;border:3px solid var(--surface2)}
*::-webkit-scrollbar-thumb:hover{background:linear-gradient(180deg,var(--gold,#d97706),var(--acc))}
*::-webkit-scrollbar-corner{background:transparent}
#view .card{contain:layout style}
body.tb-burst #view *{transition:none!important;animation:none!important}
.fx-saving{box-shadow:0 0 0 2px color-mix(in srgb,var(--acc) 45%,transparent)!important;transition:box-shadow .16s}
.fx-done{animation:fxDone .5s ease-out}
@keyframes fxDone{0%{box-shadow:0 0 0 0 color-mix(in srgb,var(--ok,#16a34a) 55%,transparent)}100%{box-shadow:0 0 0 8px transparent}}`;
  document.head.appendChild(s);
})();

/* ═════ کش نشان‌ها ═════ */
let bCache = new Map();
const _avgBadge = avgBadge, _gradeBadge = gradeBadge;
avgBadge = function (v) {
  const k = 'a' + VER() + '|' + (v == null ? '' : v);
  let h = bCache.get(k);
  if (h === undefined) { h = _avgBadge(v); bCache.set(k, h); if (bCache.size > 4000) bCache.clear(); }
  return h;
};
gradeBadge = function (g) {
  const k = 'g' + VER() + '|' + (g == null ? '' : g);
  let h = bCache.get(k);
  if (h === undefined) { h = _gradeBadge(g); bCache.set(k, h); if (bCache.size > 4000) bCache.clear(); }
  return h;
};

/* ═════ ترمیم موضعی جدول نمرات ═════ */
function paintGrades() {
  if (UI.section !== 'grades') return false;
  const wrap = document.getElementById('gradeWrap');
  const body = wrap && wrap.querySelector('tbody');
  if (!body || !body.rows.length) return false;
  const st = S(); if (!st) return false;
  const numeric = st.meta.gradingMode === 'numeric';
  const cols = new Map(); let aid = '';
  for (const tr of body.rows) {
    let s = 0, c = 0;
    for (const el of tr.querySelectorAll('[data-chg="grade"]')) {
      const d = el.dataset; aid = d.aid;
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
      const ci = el.closest('td').cellIndex;
      const acc = cols.get(ci) || { s: 0, c: 0 };
      const sc = scoreOf(st, g);
      if (sc != null) { s += sc; c++; acc.s += sc; acc.c++; }
      cols.set(ci, acc);
    }
    setHTML(tr.lastElementChild, c ? avgBadge(s / c) : '<span class="chip">—</span>');
  }
  const foot = wrap.querySelector('tfoot tr');
  if (foot) cols.forEach((v, ci) => { const cell = foot.cells[ci]; if (cell) setHTML(cell, v.c ? avgBadge(v.s / v.c) : '—'); });
  if (aid) paintCard(aid);
  return true;
}
function paintCard(aid) {
  const card = document.querySelector('.acard[data-id="' + CSS.escape(aid) + '"]');
  if (!card) return;
  const st = S(), g = st.grades?.[aid] || {};
  let s = 0, c = 0;
  for (const sub in g) for (const sid in g[sub]) { const v = scoreOf(st, g[sub][sid]); if (v != null) { s += v; c++; } }
  const row = card.querySelector('.row'); if (!row) return;
  const chip = row.children[1];
  if (chip && chip.classList.contains('chip')) setText(chip, fa(c) + ' نمره');
}

/* ═════ ترمیم موضعی حضور ═════ */
function paintAtt() {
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
  Object.keys(ATT).forEach((k, i) => setText(bs[i], fa(c[k])));
  const vals = Object.values(day);
  const rate = vals.length ? Math.round((c.present + c.late) / vals.length * 100) : 0;
  const bar = box.querySelector('.progress i');
  if (bar) bar.style.width = rate + '%';
  const rc = bar && bar.closest('.card');
  if (rc) setText(rc.querySelectorAll('.spread b')[1], vals.length ? fa(rate) + '٪' : 'ثبت نشده');
  return true;
}
const paintHot = () => (paintGrades() || paintAtt());
function flash() {
  document.querySelectorAll('.fx-saving').forEach(el => {
    el.classList.remove('fx-saving'); el.classList.add('fx-done');
    setTimeout(() => el.classList.remove('fx-done'), 520);
  });
}
function markSaving(type, p) {
  let el = null;
  if (type === 'grade.set') el = document.querySelector('#gradeWrap [data-chg="grade"][data-aid="' + CSS.escape(p.aid) + '"][data-sid="' + CSS.escape(p.sid) + '"][data-sub="' + CSS.escape(p.sub) + '"]');
  else if (type === 'att.set') el = document.querySelector('#attBody [data-act="attSet"][data-sid="' + CSS.escape(p.sid) + '"][data-v="' + CSS.escape(String(p.status)) + '"]');
  if (el) el.classList.add('fx-saving');
}

/* ═════ رندر با حفظ اسکرول ═════ */
const SCROLLERS = ['.gwrap', '.hscroll', '.alist', '#drawerBody', '.tw'];
function grabScroll() {
  const out = [];
  SCROLLERS.forEach(sel => document.querySelectorAll(sel).forEach((el, i) => {
    if (el.scrollTop || el.scrollLeft) out.push([sel, i, el.scrollTop, el.scrollLeft]);
  }));
  return out;
}
function putScroll(list) {
  list.forEach(x => { const el = document.querySelectorAll(x[0])[x[1]]; if (el) { el.scrollTop = x[2]; el.scrollLeft = x[3]; } });
}

const _renderView = renderView;
renderView = function () {
  const v = $('#view'); if (!v) return;
  try {
    const map = isT()
      ? { dash: V.dash, students: V.students, attendance: V.attendance, grades: V.grades, ai: V.ai, discipline: V.discipline, groups: V.groups, roles: V.roles, polls: V.polls, quizzes: V.quizzes, news: V.news, reports: V.reports, data: V.data, settings: V.settings }
      : { report: V.report, ai: V.ai, attendance: V.myAttendance, myCourt: V.myCourt, group: V.myGroup, polls: V.polls, quizzes: V.quizzes, news: V.news, judgePanel: V.judgePanel, mayorPanel: V.mayorPanel, repPanel: V.repPanel, leaderPanel: V.leaderPanel };
    const fn = map[UI.section] || Object.values(map)[0];
    const html = '<div class="ve">' + fn() + '</div>';
    if (LAST.sec === UI.section && LAST.view === html) return;
    const sc = grabScroll();
    v.innerHTML = html;
    LAST.view = html; LAST.sec = UI.section;
    putScroll(sc);
  } catch (e) {
    console.error(e); LAST.view = '';
    v.innerHTML = empty('🛠️', 'خطایی در نمایش رخ داد', 'صفحه را دوباره بارگذاری کنید.', '<button type="button" class="btn" data-act="reload">بارگذاری مجدد</button>');
  }
};

const _renderSidebar = renderSidebar;
renderSidebar = function () {
  const sig = UI.section + '|' + VER() + '|' + (isT() ? 't' : SESS.sid) + '|' + Net.mode + '|' + Math.floor(Date.now() / 30000);
  if (LAST.sig === sig) return;
  LAST.sig = sig;
  _renderSidebar();
};

const _updateTopbar = updateTopbar;
updateTopbar = function () {
  const st = S(); if (!st || !SESS) return;
  setText($('#topSchool'), st.meta.school);
  setText($('#userName'), SESS.name || '');
  setText($('#userRole'), isT() ? '👨‍🏫 معلم' : ((myRoles(st, SESS.sid).map(r => ROLES[r].icon).join('') + (leaderGids(st, SESS.sid).length ? '🏅' : '')) || '👦') + ' دانش‌آموز');
  const av = isT() ? '<span class="av sm" id="userAv">👨‍🏫</span>' : avHTML(me(), 'sm').replace('class="av sm"', 'class="av sm" id="userAv"');
  if (av !== LAST.av) { const cur = $('#userAv'); if (cur) cur.outerHTML = av; LAST.av = av; }
};

function fullRender(keep) {
  if (!ST || !SESS) return;
  const sig = focusSig(), y = window.scrollY;
  renderSidebar(); updateTopbar(); renderView();
  if (keep && Math.abs(window.scrollY - y) > 1) window.scrollTo(0, y);
  restoreFocus(sig);
  LAST.sec = UI.section; Q.dirty = false;
}

render = function (keep) {
  if (keep === undefined) keep = true;
  if (!ST || !SESS) return;
  if (!keep || LAST.sec !== UI.section) { fullRender(keep); return; }
  if (busy() && hotSection()) { Q.dirty = true; return; }
  if (keep && isEditing() && hotSection()) { paintHot(); Q.dirty = false; return; }
  fullRender(keep);
};

/* ═════ صف ثبت ═════ */
const keyOf = c =>
  c.type === 'grade.set' ? 'g|' + c.aid + '|' + c.sub + '|' + c.sid :
  c.type === 'att.set' ? 'a|' + c.date + '|' + c.sid :
  c.type === 'settings.patch' ? 's|' + c.path :
  c.type === 'level.patch' ? 'l|' + c.index + '|' + c.field :
  c.type === 'group.update' ? 'u|' + c.id + '|' + Object.keys(c).filter(k => k !== 'type' && k !== 'cid' && k !== 'id').join(',') : null;

async function commit(cmds, tries) {
  tries = tries || 4;
  const body = cmds.length === 1 ? cmds[0] : { type: 'batch', cid: uid(), cmds };
  for (let i = 0; ; i++) {
    try { return await Net.mutate(body); }
    catch (e) {
      const transient = e.status === 409 || e.status === 0 || e.status >= 500 || /Failed to fetch|NetworkError/i.test(e.message || '');
      if (e.status === 401 || !transient || i >= tries - 1) throw e;
      await new Promise(z => setTimeout(z, 80 * (i + 1) + Math.random() * 70));
    }
  }
}
async function commitSmart(cmds) {
  if (cmds.length > 1 && Q.batchOK) {
    try { return await commit(cmds); }
    catch (e) {
      if (e.status === 401) throw e;
      const unknown = e.status === 400 || e.status === 422 || /unknown|نامعتبر|batch|command/i.test(e.message || '');
      if (!unknown) throw e;
      Q.batchOK = false;
    }
  }
  let last = null; const results = [];
  for (const c of cmds) { last = await commit([c]); results.push(last && last.result); }
  if (last) last.result = { ok: true, results };
  return last;
}
function idleSync() {
  if (!UI.pending && !Q.items.length && !Q.flight)
    syncStatus(Net.online ? '' : 'err', Net.online ? (Net.mode === 'server' ? 'همگام با سرور' : 'نمایشی همگام') : 'آفلاین');
}
function errOnce(msg, retry) {
  const n = Date.now(); if (n - Q.errAt < 2600) return; Q.errAt = n;
  toast(msg || 'ثبت تغییر ناموفق بود', 'err', retry ? { label: 'تلاش مجدد', cb: retry } : null, 8000);
  Sound.play('err');
}
function offerUndo(x) {
  toast(x.opts.msg || 'تغییر اعمال شد', 'ok', {
    label: 'بازگردانی', cb: async () => {
      try { const rr = await Net.mutate({ type: 'data.replace', cid: uid(), state: x.before }); ST = rr.state; Net.rev = rr.revision; touch(); LAST.view = ''; render(false); toast('بازگردانی شد', 'ok'); }
      catch (e) { toast('بازگردانی ناموفق: ' + e.message, 'err'); }
    }
  }, 9000);
}

async function run(items) {
  const cmds = items.map(x => x.cmd);
  const allHot = items.every(x => HOT.has(x.cmd.type));
  Q.flight++;
  try {
    const r = await commitSmart(cmds);
    Net.online = true; Net.lastError = null; UI.lastSync = Date.now();
    ST = r.state; Net.rev = r.revision; touch();
    Q.items.forEach(x => x.patch && safe(x.patch, ST));
    const res = r.result && Array.isArray(r.result.results) ? r.result.results : null;
    items.forEach((x, i) => {
      if (x.opts.msg) toast(x.opts.msg, 'ok');
      if (x.opts.undo && isT() && x.before) offerUndo(x);
      x.resolve(res ? res[i] : r.result);
    });
    const snd = items[items.length - 1].opts.sound;
    Sound.play(snd === undefined ? (allHot ? 'tap' : 'ok') : snd);
    if (allHot && LAST.sec === UI.section) { paintHot(); flash(); }
    else { LAST.view = ''; fullRender(true); }
  } catch (e) {
    items.forEach(x => x.resolve(null));
    if (e.status === 401) {
      SS.del('sh12_sess'); toast('نشست منقضی شده است؛ دوباره وارد شوید.', 'err');
      setTimeout(() => location.reload(), 1200);
    } else {
      if (e.status === 0 || /Failed to fetch|NetworkError/i.test(e.message || '')) { Net.online = false; syncStatus('err', 'آفلاین'); }
      errOnce(e.message, () => { items.forEach(x => { UI.pending++; Q.items.push(x); }); plan(); });
      try { const rr = await Net.state(null); ST = rr.state; Net.rev = rr.revision; touch(); Q.items.forEach(x => x.patch && safe(x.patch, ST)); } catch (_) {}
      if (!paintHot()) { LAST.view = ''; fullRender(true); }
    }
  } finally {
    Q.flight--;
    UI.pending = Math.max(0, UI.pending - items.length);
    document.body.classList.toggle('tb-burst', Q.items.length > 2);
    idleSync();
    if (Q.dirty && !Q.items.length) { Q.dirty = false; LAST.view = ''; fullRender(true); }
  }
}
function plan() {
  const n = Date.now(); if (!Q.first) Q.first = n;
  clearTimeout(Q.t);
  if (Q.items.length >= MAX_BATCH || n - Q.first > BATCH_MS * 3) { Q.first = 0; flush(); return; }
  Q.t = setTimeout(() => { Q.first = 0; flush(); }, BATCH_MS);
}
function flush() {
  clearTimeout(Q.t); Q.t = 0;
  if (!Q.items.length) return;
  const items = Q.items.splice(0, Q.items.length);
  Q.chain = Q.chain.then(() => run(items)).catch(e => console.warn('queue', e));
}

send = function (type, payload, patch, opts) {
  opts = opts || {};
  if (!Net.online && Net.mode === 'server') {
    toast('اتصال به سرور برقرار نیست؛ تغییر ثبت نشد.', 'err', { label: 'تلاش مجدد', cb: () => send(type, payload, patch, opts) }, 8000);
    return Promise.resolve(null);
  }
  const cmd = Object.assign({ type, cid: uid() }, payload);
  const before = opts.undo ? clone(ST) : null;
  if (patch) safe(patch, ST);
  touch();
  Q.lastEdit = Date.now();

  if (HOT.has(type)) { markSaving(type, payload || {}); paintHot(); }
  else { LAST.view = ''; render(true); }

  let resolve; const promise = new Promise(r => resolve = r);
  const k = keyOf(cmd);
  if (k) {
    const i = Q.items.findIndex(x => x.key === k);
    if (i > -1) {
      const old = Q.items[i];
      Q.items[i] = { cmd, patch, opts, key: k, before: old.before, resolve: old.resolve };
      plan(); return old.promise;
    }
  }
  Q.items.push({ cmd, patch, opts, key: k, before, resolve });
  UI.pending++;
  document.body.classList.toggle('tb-burst', Q.items.length > 2);
  syncStatus('busy', 'در حال ثبت…');
  plan();
  return promise;
};

/* ═════ همگام‌سازی آرام ═════ */
pull = async function (force) {
  if (!SESS || Net.busy) return;
  if (!force && (UI.pending || Q.items.length || Q.flight || isEditing() || Date.now() - Q.lastEdit < 1400)) return;
  Net.busy = true;
  try {
    const r = await Net.state(force ? null : Net.rev);
    Net.online = true;
    if (r.changed) {
      const had = Net.rev;
      ST = r.state; Net.rev = r.revision; UI.lastSync = Date.now(); touch();
      LAST.view = '';
      if (hotSection() && isEditing()) paintHot(); else fullRender(true);
      if (had && !force) Sound.play('sync');
    }
    idleSync();
  } catch (e) {
    if (e.status === 401) { SS.del('sh12_sess'); toast('نشست پایان یافت؛ دوباره وارد شوید.', 'err'); setTimeout(() => location.reload(), 1000); }
    else { Net.online = false; syncStatus('err', 'آفلاین'); }
  } finally { Net.busy = false; }
};

/* ═════ حالت نمایشی بدون parse تکراری ═════ */
let demoCache = { rev: -1, st: null };
const _demoState = Net.demoState.bind(Net);
Net.demoState = function () {
  const rev = LS.get(this.revKey, 1) || 1;
  if (demoCache.st && demoCache.rev === rev) return demoCache.st;
  const st = _demoState(); demoCache = { rev, st }; return st;
};
Net.demoWrite = function (st) {
  LS.set(this.key, st);
  const rev = (LS.get(this.revKey, 0) || 0) + 1;
  LS.set(this.revKey, rev); this.rev = rev;
  demoCache = { rev, st }; touch();
  try { this.chan && this.chan.postMessage({ rev }); } catch (e) {}
};

/* ═════ ورودی‌های جستجو: سبک و بدون کندی ═════ */
let tStu = 0, tGrd = 0, tDsc = 0, rafStu = 0;
const refreshStudents = () => {
  if (rafStu) return;
  rafStu = requestAnimationFrame(() => { rafStu = 0; const w = $('#stuWrap'); if (w) w.innerHTML = stuList(); });
};
INP.stuQ = el => { UI.stuQ = el.value; clearTimeout(tStu); tStu = setTimeout(refreshStudents, 110); };
INP.gradeQ = el => {
  UI.gradeQ = el.value;
  clearTimeout(tGrd);
  tGrd = setTimeout(() => {
    const w = $('#gradeWrap'); if (!w) return;
    const sc = w.querySelector('.gwrap'), t = sc ? sc.scrollTop : 0, l = sc ? sc.scrollLeft : 0;
    w.innerHTML = gradeGrid();
    const n = w.querySelector('.gwrap'); if (n) { n.scrollTop = t; n.scrollLeft = l; }
    LAST.view = '';
  }, 120);
};
INP.discQ = el => { UI.discQ = el.value; clearTimeout(tDsc); tDsc = setTimeout(() => { LAST.view = ''; renderView(); }, 130); };
CHG.stuSel = el => { el.checked ? UI.sel.add(el.dataset.id) : UI.sel.delete(el.dataset.id); refreshStudents(); };
CHG.stuSelAll = el => { const l = stuFiltered(); if (el.checked) l.forEach(s => UI.sel.add(s.id)); else UI.sel.clear(); refreshStudents(); };
CHG.stuSort = el => { UI.stuSort = el.value; refreshStudents(); };
CHG.stuGroup = el => { UI.stuGroup = el.value; refreshStudents(); };
ACT.bulkClear = () => { UI.sel.clear(); refreshStudents(); };

/* ═════ تایمر و پولر سبک ═════ */
let dayCache = { iso: '', txt: '' };
startTicker = function () {
  clearInterval(ticker);
  let lastSec = -1;
  ticker = setInterval(() => {
    const n = new Date(), sec = n.getSeconds();
    if (sec !== lastSec) {
      lastSec = sec;
      const hm = iranHM(n);
      setText($('#clock'), fa(pad(hm[0])) + ':' + fa(pad(hm[1])) + ':' + fa(pad(sec)));
      const iso = todayISO();
      if (dayCache.iso !== iso) dayCache = { iso, txt: weekDay(iso) + ' ' + jLabel(iso) };
      setText($('#dateChip'), dayCache.txt);
    }
    if (!$('#login').classList.contains('hidden')) {
      const lock = LS.get('sh_lock', { n: 0, until: 0 }), lb = $('#loginBtn');
      if (lb) {
        if (lock.until > Date.now()) { lb.disabled = true; lb.textContent = '🔒 قفل موقت — ' + fa(Math.ceil((lock.until - Date.now()) / 1000)) + ' ثانیه'; }
        else if (lb.disabled && lb.textContent.indexOf('قفل') > -1) { lb.disabled = false; lb.textContent = '🔓 ورود به سامانه'; }
      }
    }
    let rerender = false;
    document.querySelectorAll('[data-cd]').forEach(el => {
      const diff = new Date(el.dataset.cd).getTime() - Date.now();
      if (diff <= 0) { if (!el.dataset.done) { el.dataset.done = '1'; rerender = true; } }
      else setText(el, fmtDur(diff));
    });
    if (rerender && SESS && UI.section === 'quizzes' && !UI.run) pull(true);
    if (UI.run) {
      const rem = UI.run.endAt - Date.now(), el = $('#qTimer');
      if (el) { setText(el, fmtDur(rem)); el.classList.toggle('low', rem < 60000); }
      if (rem <= 0) { toast('⏰ زمان تمام شد؛ پاسخ‌ها خودکار ارسال شد', 'info'); finalizeRun(true); }
    }
  }, 1000);
};
startPoller = function () {
  clearInterval(poller);
  poller = setInterval(() => {
    if (!SESS || document.hidden || UI.pending || Q.items.length || Q.flight) return;
    const every = document.hasFocus() ? 9000 : 25000;
    if (Date.now() - UI.lastSync >= every) pull();
  }, 3000);
};

/* ═════ پیش‌گرم‌سازی بی‌صدا ═════ */
const idle = window.requestIdleCallback || (fn => setTimeout(() => fn(), 240));
function prewarm() {
  if (!ST || !SESS || !isT()) return;
  idle(() => { try { ST.students.forEach(s => C.stats(ST, s.id)); C.aiClass(ST); C.groupRanks(ST); } catch (e) {} });
}
const _enter = enterApp;
enterApp = async function (sess) { const r = await _enter(sess); LAST.view = ''; LAST.sec = ''; LAST.sig = ''; prewarm(); return r; };

/* ═════ خروج امن تغییرات ═════ */
window.addEventListener('beforeunload', () => { if (Q.items.length) flush(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && Q.items.length) flush(); });
document.addEventListener('focusout', () => {
  if (!Q.dirty || Q.items.length) return;
  setTimeout(() => { if (Q.dirty && !isEditing() && !Q.items.length) { Q.dirty = false; LAST.view = ''; fullRender(true); } }, 0);
}, true);

if (SESS) { startTicker(); startPoller(); prewarm(); }
})();
