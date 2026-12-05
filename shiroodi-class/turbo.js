/* turbo.js — موتور ثبت روان، ترمیم موضعی DOM و میز کنترل کارایی
   محل بارگذاری: بلافاصله بعد از app.js */
(function () {
  'use strict';
  if (window.__TURBO__) return;
  const C = globalThis.ClassCore;
  if (!C || typeof window.render !== 'function' || typeof window.send !== 'function') return;
  window.__TURBO__ = true;

  /* ═══════════ پیکربندی ═══════════ */
  const DEF = { batchMs: 130, maxBatch: 40, poll: 8000, patch: true, memo: true, anim: true, sound: true, reconcile: false };
  const CFG = Object.assign({}, DEF, LS.get('sh_turbo', {}));
  const saveCfg = () => LS.set('sh_turbo', CFG);
  const touch = () => { try { C.__touch && C.__touch(); } catch (e) {} };
  C.__memoOff = !CFG.memo;

  const HOT = new Set(['grade.set', 'grade.fill', 'att.set', 'att.allPresent', 'att.clear', 'settings.patch', 'level.patch', 'group.update']);
  const Q = { items: [], t: 0, first: 0, chain: Promise.resolve(), inflight: 0, hotFlight: false, dirty: false, lastEdit: 0, batchOK: true, errAt: 0, lat: 0, commits: 0, merged: 0, reqs: 0 };
  const LAST = { sec: '', view: '', side: '', av: '', name: '', role: '', school: '' };

  const isEditing = () => {
    const a = document.activeElement;
    return !!(a && a.closest && a.closest('#view') && /^(SELECT|INPUT|TEXTAREA)$/.test(a.tagName));
  };
  const hotSection = () => UI.section === 'grades' || (UI.section === 'attendance' && UI.attTab === 'reg');
  const busyHot = () => Q.items.length > 0 || Q.hotFlight;
  const safe = (fn, st) => { try { fn(st); } catch (e) { console.warn('patch', e); } };
  const setHTML = (el, html) => { if (!el) return; if (el.__h === html) return; el.__h = html; el.innerHTML = html; };
  const setText = (el, t) => { if (el && el.textContent !== t) el.textContent = t; };

  /* ═══════════ سبک و اسکرول‌بار اختصاصی ═══════════ */
  (function style() {
    const s = document.createElement('style');
    s.id = 'turbo-style';
    s.textContent = `
:root{--tb-deep:#052421;--tb-teal:#0d9488;--tb-teal2:#12b3a3;--tb-gold:#e8b93a;--tb-anar:#e11d48;--tb-ok:#22c55e;--tb-info:#38bdf8;--tb-ink:#eafaf6;--tb-mut:#8fb3ac;--tb-line:rgba(232,185,58,.22)}
*{scrollbar-width:thin;scrollbar-color:var(--tb-teal) rgba(13,148,136,.10)}
*::-webkit-scrollbar{width:11px;height:11px}
*::-webkit-scrollbar-track{background:rgba(13,148,136,.09);border-radius:99px}
*::-webkit-scrollbar-thumb{background:linear-gradient(180deg,var(--tb-teal2),var(--tb-teal) 60%,#0b6e62);border-radius:99px;border:3px solid transparent;background-clip:padding-box}
*::-webkit-scrollbar-thumb:hover{background:linear-gradient(180deg,var(--tb-gold),#d97706);background-clip:padding-box;border:3px solid transparent}
*::-webkit-scrollbar-corner{background:transparent}
.card,.gwrap,.tw,.alist{contain:layout style}
.gwrap{will-change:scroll-position}
body.turbo-burst #view *{transition:none!important;animation-duration:0s!important}
.fx-saving{box-shadow:0 0 0 2px rgba(18,179,163,.45)!important;transition:box-shadow .16s}
.fx-done{animation:fxDone .5s ease-out}
@keyframes fxDone{0%{box-shadow:0 0 0 0 rgba(34,197,94,.55)}100%{box-shadow:0 0 0 8px rgba(34,197,94,0)}}
body.turbo-on #main{padding-bottom:168px}
body.turbo-on #toasts{transform:translateY(-158px)}
@media(max-width:760px){body.turbo-on #main{padding-bottom:132px}body.turbo-on #toasts{transform:translateY(-124px)}}

#turboDock{position:fixed;left:14px;bottom:14px;z-index:190;width:min(620px,calc(100vw - 28px));
 font-family:inherit;color:var(--tb-ink);border-radius:20px;overflow:hidden;
 background:linear-gradient(155deg,rgba(5,36,33,.97),rgba(8,58,53,.97) 55%,rgba(6,44,40,.97));
 border:1.5px solid var(--tb-line);box-shadow:0 26px 60px -24px rgba(0,0,0,.75),inset 0 1px 0 rgba(255,255,255,.07);
 backdrop-filter:blur(14px)}
#turboDock::before{content:"";position:absolute;inset:0;pointer-events:none;opacity:.5;
 background:radial-gradient(80% 120% at 100% 0%,rgba(232,185,58,.16),transparent 60%),radial-gradient(70% 110% at 0% 100%,rgba(18,179,163,.20),transparent 62%)}
.tb-head{position:relative;display:flex;align-items:center;gap:10px;padding:9px 14px;border-bottom:1px solid rgba(232,185,58,.16)}
.tb-brand{display:flex;align-items:center;gap:7px;font-weight:900;font-size:.82rem;letter-spacing:.2px}
.tb-brand i{font-style:normal;font-size:1.05rem;filter:drop-shadow(0 0 8px rgba(232,185,58,.6))}
.tb-fps{display:flex;align-items:flex-end;gap:1.5px;height:20px;width:82px}
.tb-fps b{display:block;width:2px;background:linear-gradient(180deg,var(--tb-teal2),var(--tb-teal));border-radius:2px;height:2px;transition:height .18s}
.tb-fps b.hi{background:linear-gradient(180deg,var(--tb-gold),#d97706)}
.tb-fps b.lo{background:linear-gradient(180deg,#fb7185,var(--tb-anar))}
.tb-num{font-size:.72rem;font-weight:800;color:var(--tb-mut);white-space:nowrap}
.tb-num b{color:var(--tb-ink);font-size:.86rem}
.tb-sp{flex:1}
.tb-pill{display:inline-flex;align-items:center;gap:5px;font-size:.68rem;font-weight:800;padding:3px 10px;border-radius:99px;
 background:rgba(18,179,163,.14);border:1px solid rgba(18,179,163,.32);color:#7ff0e2;white-space:nowrap}
.tb-pill.q{background:rgba(232,185,58,.16);border-color:rgba(232,185,58,.4);color:#ffdf9b}
.tb-pill.err{background:rgba(225,29,72,.16);border-color:rgba(225,29,72,.42);color:#ffb3c4}
.tb-icon{border:1px solid rgba(232,185,58,.28);background:rgba(255,255,255,.05);color:var(--tb-ink);
 width:30px;height:30px;border-radius:10px;cursor:pointer;font-size:.9rem;display:grid;place-items:center;transition:.15s;flex:none}
.tb-icon:hover{background:rgba(232,185,58,.18);transform:translateY(-1px)}
.tb-icon.off{opacity:.5}
.tb-body{position:relative;display:grid;grid-template-columns:repeat(4,1fr);gap:8px;padding:10px 14px 12px}
.tb-ctl{background:rgba(255,255,255,.045);border:1px solid rgba(255,255,255,.08);border-radius:12px;padding:7px 9px;min-width:0}
.tb-ctl>span{display:block;font-size:.63rem;font-weight:800;color:var(--tb-mut);margin-bottom:5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.tb-ctl input[type=range]{width:100%;accent-color:var(--tb-gold);height:16px;cursor:pointer}
.tb-ctl select{width:100%;background:rgba(5,36,33,.9);color:var(--tb-ink);border:1px solid rgba(232,185,58,.25);border-radius:8px;padding:4px 6px;font-size:.7rem;font-weight:800;font-family:inherit;cursor:pointer}
.tb-val{font-size:.68rem;font-weight:900;color:var(--tb-gold)}
.tb-step{display:flex;align-items:center;gap:5px}
.tb-step button{width:22px;height:22px;border-radius:7px;border:1px solid rgba(232,185,58,.28);background:rgba(255,255,255,.06);color:var(--tb-ink);cursor:pointer;font-weight:900;font-size:.8rem;line-height:1}
.tb-step b{flex:1;text-align:center;font-size:.82rem}
.tb-sw{display:flex;align-items:center;justify-content:space-between;gap:6px}
.tb-sw i{position:relative;width:34px;height:19px;border-radius:99px;background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.16);transition:.2s;flex:none}
.tb-sw i::after{content:"";position:absolute;top:2px;right:2px;width:13px;height:13px;border-radius:50%;background:var(--tb-mut);transition:.2s}
.tb-sw input{position:absolute;opacity:0;width:0;height:0}
.tb-sw input:checked+i{background:linear-gradient(135deg,var(--tb-teal2),var(--tb-teal));border-color:transparent}
.tb-sw input:checked+i::after{right:17px;background:#fff}
.tb-sw label{display:flex;align-items:center;justify-content:space-between;gap:6px;width:100%;cursor:pointer;font-size:.68rem;font-weight:800}
.tb-act{display:flex;gap:6px}
.tb-act button{flex:1;border-radius:10px;border:1px solid rgba(232,185,58,.3);background:rgba(232,185,58,.12);color:#ffdf9b;font-family:inherit;font-size:.66rem;font-weight:900;padding:6px 4px;cursor:pointer;transition:.15s;white-space:nowrap}
.tb-act button:hover{background:rgba(232,185,58,.24)}
@media(max-width:760px){
 #turboDock{left:8px;bottom:8px;width:calc(100vw - 16px);border-radius:16px}
 .tb-body{display:grid;grid-auto-flow:column;grid-template-columns:none;grid-auto-columns:132px;overflow-x:auto;padding:9px 10px 11px}
 .tb-fps{width:56px}
 .tb-num.hide-s{display:none}
}`;
    document.head.appendChild(s);
    document.body.classList.add('turbo-on');
  })();

  /* ═══════════ ترمیم موضعی: نمرات ═══════════ */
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
        const sc = scoreOf(st, g);
        if (sc != null) {
          s += sc; c++;
          const ci = el.closest('td').cellIndex;
          const a = cols.get(ci) || { s: 0, c: 0 }; a.s += sc; a.c++; cols.set(ci, a);
          if (!cols.has(ci)) cols.set(ci, a);
        } else {
          const ci = el.closest('td').cellIndex;
          if (!cols.has(ci)) cols.set(ci, { s: 0, c: 0 });
        }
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
    const badge = row.children[0];
    if (badge) { const html = c ? avgBadge(s / c) : '<span class="chip">بدون نمره</span>'; if (badge.__h !== html) { badge.__h = html; badge.outerHTML = html; } }
    const chip = row.children[1];
    if (chip && chip.classList.contains('chip')) setText(chip, fa(c) + ' نمره');
  }

  /* ═══════════ ترمیم موضعی: حضور ═══════════ */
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
    if (rc) { const b = rc.querySelectorAll('.spread b')[1]; setText(b, vals.length ? fa(rate) + '٪' : 'ثبت نشده'); }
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
    if (type === 'grade.set') el = document.querySelector(`#gradeWrap [data-chg="grade"][data-aid="${CSS.escape(p.aid)}"][data-sid="${CSS.escape(p.sid)}"][data-sub="${CSS.escape(p.sub)}"]`);
    else if (type === 'att.set') el = document.querySelector(`#attBody [data-act="attSet"][data-sid="${CSS.escape(p.sid)}"][data-v="${CSS.escape(String(p.status))}"]`);
    if (el) el.classList.add('fx-saving');
  }

  /* ═══════════ رندر با حفظ اسکرول و فوکوس ═══════════ */
  const SCROLLERS = ['.gwrap', '.hscroll', '.alist', '#drawerBody', '.tw'];
  function grabScroll() {
    const out = [];
    SCROLLERS.forEach(sel => document.querySelectorAll(sel).forEach((el, i) => {
      if (el.scrollTop || el.scrollLeft) out.push([sel, i, el.scrollTop, el.scrollLeft]);
    }));
    return out;
  }
  function putScroll(list) {
    list.forEach(([sel, i, t, l]) => { const el = document.querySelectorAll(sel)[i]; if (el) { el.scrollTop = t; el.scrollLeft = l; } });
  }

  const _renderView = window.renderView;
  window.renderView = function () {
    const v = $('#view'); if (!v) return;
    try {
      const map = isT()
        ? { dash: V.dash, students: V.students, attendance: V.attendance, grades: V.grades, ai: V.ai, discipline: V.discipline, groups: V.groups, roles: V.roles, polls: V.polls, quizzes: V.quizzes, news: V.news, reports: V.reports, data: V.data, settings: V.settings }
        : { report: V.report, ai: V.ai, attendance: V.myAttendance, myCourt: V.myCourt, group: V.myGroup, polls: V.polls, quizzes: V.quizzes, news: V.news, judgePanel: V.judgePanel, mayorPanel: V.mayorPanel, repPanel: V.repPanel, leaderPanel: V.leaderPanel };
      const fn = map[UI.section] || Object.values(map)[0];
      const html = `<div class="ve">${fn()}</div>`;
      if (LAST.sec === UI.section && LAST.view === html) return;
      const sc = grabScroll();
      v.innerHTML = html;
      LAST.view = html; LAST.sec = UI.section;
      putScroll(sc);
    } catch (e) {
      console.error(e);
      LAST.view = '';
      v.innerHTML = empty('🛠️', 'خطایی در نمایش رخ داد', 'صفحه را دوباره بارگذاری کنید.', '<button type="button" class="btn" data-act="reload">بارگذاری مجدد</button>');
    }
  };

  const _renderSidebar = window.renderSidebar;
  window.renderSidebar = function () {
    const el = $('#sidebar'); if (!el) return;
    const before = el.innerHTML;
    _renderSidebar();
    LAST.side = el.innerHTML;
    if (before === LAST.side) return;
  };

  const _updateTopbar = window.updateTopbar;
  window.updateTopbar = function () {
    const st = S(); if (!st || !SESS) return;
    setText($('#topSchool'), st.meta.school);
    setText($('#userName'), SESS.name || '');
    const role = isT() ? '👨‍🏫 معلم' : ((myRoles(st, SESS.sid).map(r => ROLES[r].icon).join('') + (leaderGids(st, SESS.sid).length ? '🏅' : '')) || '👦') + ' دانش‌آموز';
    setText($('#userRole'), role);
    const av = isT() ? '<span class="av sm" id="userAv">👨‍🏫</span>' : avHTML(me(), 'sm').replace('class="av sm"', 'class="av sm" id="userAv"');
    if (av !== LAST.av) { const cur = $('#userAv'); if (cur) cur.outerHTML = av; LAST.av = av; }
  };

  function fullRender(keep) {
    if (!ST || !SESS) return;
    const sig = focusSig(), y = window.scrollY;
    window.renderSidebar(); window.updateTopbar(); window.renderView();
    if (keep && Math.abs(window.scrollY - y) > 1) window.scrollTo(0, y);
    restoreFocus(sig);
    LAST.sec = UI.section;
    Q.dirty = false;
  }

  window.render = function (keep) {
    if (keep === undefined) keep = true;
    if (!ST || !SESS) return;
    if (!keep || LAST.sec !== UI.section) { fullRender(keep); return; }
    if (CFG.patch && busyHot() && hotSection()) { Q.dirty = true; return; }
    if (CFG.patch && keep && isEditing() && hotSection()) { paintHot(); Q.dirty = false; return; }
    fullRender(keep);
  };

  /* ═══════════ صف ثبت ═══════════ */
  const keyOf = c =>
    c.type === 'grade.set' ? 'g|' + c.aid + '|' + c.sub + '|' + c.sid :
    c.type === 'att.set' ? 'a|' + c.date + '|' + c.sid :
    c.type === 'settings.patch' ? 's|' + c.path :
    c.type === 'level.patch' ? 'l|' + c.index + '|' + c.field :
    c.type === 'group.update' ? 'u|' + c.id + '|' + Object.keys(c).filter(k => k !== 'type' && k !== 'cid' && k !== 'id').join(',') : null;

  async function rawCommit(cmds) {
    const body = cmds.length === 1 ? cmds[0] : { type: 'batch', cid: uid(), cmds };
    const t0 = performance.now();
    Q.reqs++;
    const r = await Net.mutate(body);
    Q.lat = Math.round(performance.now() - t0);
    return r;
  }
  async function commit(cmds, tries) {
    tries = tries || 4;
    for (let i = 0; ; i++) {
      try { return await rawCommit(cmds); }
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
    let last = null, results = [];
    for (const c of cmds) { last = await commit([c]); results.push(last && last.result); }
    if (last) last.result = { ok: true, results };
    return last;
  }

  function idleSync() {
    if (!UI.pending && !Q.items.length && !Q.inflight)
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
        try { const rr = await Net.mutate({ type: 'data.replace', cid: uid(), state: x.before }); ST = rr.state; Net.rev = rr.revision; touch(); LAST.view = ''; window.render(false); toast('بازگردانی شد', 'ok'); }
        catch (e) { toast('بازگردانی ناموفق: ' + e.message, 'err'); }
      }
    }, 9000);
  }

  async function run(items) {
    const cmds = items.map(x => x.cmd);
    const allHot = items.every(x => HOT.has(x.cmd.type));
    Q.inflight++; Q.hotFlight = allHot;
    try {
      const r = await commitSmart(cmds);
      Q.commits++;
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
      if (allHot && CFG.patch && LAST.sec === UI.section) { paintHot(); flash(); }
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
        if (!(CFG.patch && paintHot())) { LAST.view = ''; fullRender(true); }
      }
    } finally {
      Q.inflight--; Q.hotFlight = false;
      UI.pending = Math.max(0, UI.pending - items.length);
      document.body.classList.toggle('turbo-burst', Q.items.length > 2);
      idleSync();
      if (Q.dirty && !Q.items.length) { Q.dirty = false; LAST.view = ''; fullRender(true); }
    }
  }

  function plan() {
    const n = Date.now(); if (!Q.first) Q.first = n;
    clearTimeout(Q.t);
    if (Q.items.length >= CFG.maxBatch || n - Q.first > CFG.batchMs * 3) { Q.first = 0; flush(); return; }
    Q.t = setTimeout(() => { Q.first = 0; flush(); }, CFG.batchMs);
  }
  function flush() {
    clearTimeout(Q.t); Q.t = 0;
    if (!Q.items.length) return;
    const items = Q.items.splice(0, Q.items.length);
    Q.chain = Q.chain.then(() => run(items)).catch(e => console.warn('turbo queue', e));
  }

  window.send = function (type, payload, patch, opts) {
    opts = opts || {};
    if (!Net.online && Net.mode === 'server') {
      toast('اتصال به سرور برقرار نیست؛ تغییر ثبت نشد.', 'err', { label: 'تلاش مجدد', cb: () => window.send(type, payload, patch, opts) }, 8000);
      return Promise.resolve(null);
    }
    const cmd = Object.assign({ type, cid: uid() }, payload);
    const before = opts.undo ? clone(ST) : null;
    if (patch) safe(patch, ST);
    touch();
    Q.lastEdit = Date.now();

    const hot = HOT.has(type);
    if (hot && CFG.patch) { markSaving(type, payload || {}); paintHot(); }
    else { LAST.view = ''; window.render(true); }

    let resolve; const promise = new Promise(r => resolve = r);
    const k = keyOf(cmd);
    if (k) {
      const i = Q.items.findIndex(x => x.key === k);
      if (i > -1) {
        const old = Q.items[i]; Q.merged++;
        Q.items[i] = { cmd, patch, opts, key: k, before: old.before, resolve: old.resolve };
        plan(); return old.promise;
      }
    }
    Q.items.push({ cmd, patch, opts, key: k, before, resolve });
    UI.pending++;
    document.body.classList.toggle('turbo-burst', Q.items.length > 2);
    syncStatus('busy', 'در حال ثبت…');
    plan();
    return promise;
  };

  /* ═══════════ همگام‌سازی آرام ═══════════ */
  window.pull = async function (force) {
    if (!SESS || Net.busy) return;
    if (!force && (UI.pending || Q.items.length || Q.inflight || isEditing() || Date.now() - Q.lastEdit < 1400)) return;
    Net.busy = true;
    try {
      const r = await Net.state(force ? null : Net.rev);
      Net.online = true;
      if (r.changed) {
        const had = Net.rev;
        ST = r.state; Net.rev = r.revision; UI.lastSync = Date.now(); touch();
        LAST.view = '';
        if (CFG.patch && hotSection() && isEditing()) paintHot();
        else fullRender(true);
        if (had && !force) Sound.play('sync');
      }
      idleSync();
    } catch (e) {
      if (e.status === 401) { SS.del('sh12_sess'); toast('نشست پایان یافت؛ دوباره وارد شوید.', 'err'); setTimeout(() => location.reload(), 1000); }
      else { Net.online = false; syncStatus('err', 'آفلاین'); }
    } finally { Net.busy = false; }
  };

  /* ═══════════ حالت نمایشی: حذف parse تکراری ═══════════ */
  let demoCache = { rev: -1, st: null };
  const _demoState = Net.demoState.bind(Net);
  Net.demoState = function () {
    const rev = LS.get(this.revKey, 1) || 1;
    if (demoCache.st && demoCache.rev === rev) return demoCache.st;
    const st = _demoState();
    demoCache = { rev, st };
    return st;
  };
  Net.demoWrite = function (st) {
    LS.set(this.key, st);
    const rev = (LS.get(this.revKey, 0) || 0) + 1;
    LS.set(this.revKey, rev); this.rev = rev;
    demoCache = { rev, st };
    touch();
    try { this.chan && this.chan.postMessage({ rev }); } catch (e) {}
  };

  /* ═══════════ تایمر و پولر سبک ═══════════ */
  let dayCache = { iso: '', txt: '' };
  window.startTicker = function () {
    clearInterval(ticker);
    let lastSec = -1;
    const clock = () => $('#clock'), chip = $('#dateChip');
    ticker = setInterval(() => {
      const n = new Date(), sec = n.getSeconds();
      if (sec !== lastSec) {
        lastSec = sec;
        const [h, mi] = iranHM(n);
        setText(clock(), fa(pad(h)) + ':' + fa(pad(mi)) + ':' + fa(pad(sec)));
        const iso = todayISO();
        if (dayCache.iso !== iso) dayCache = { iso, txt: weekDay(iso) + ' ' + jLabel(iso) };
        setText(chip(), dayCache.txt);
      }
      const loginOn = !$('#login').classList.contains('hidden');
      if (loginOn) {
        const lock = LS.get('sh_lock', { n: 0, until: 0 }), lb = $('#loginBtn');
        if (lb) {
          if (lock.until > Date.now()) { lb.disabled = true; lb.textContent = `🔒 قفل موقت — ${fa(Math.ceil((lock.until - Date.now()) / 1000))} ثانیه`; }
          else if (lb.disabled && lb.textContent.includes('قفل')) { lb.disabled = false; lb.textContent = '🔓 ورود به سامانه'; }
        }
      }
      if (UI.section === 'quizzes') {
        let rerender = false;
        document.querySelectorAll('[data-cd]').forEach(el => {
          const diff = new Date(el.dataset.cd).getTime() - Date.now();
          if (diff <= 0) { if (!el.dataset.done) { el.dataset.done = '1'; rerender = true; } }
          else setText(el, fmtDur(diff));
        });
        if (rerender && SESS && !UI.run) window.pull(true);
      }
      if (UI.run) {
        const rem = UI.run.endAt - Date.now(), el = $('#qTimer');
        if (el) { setText(el, fmtDur(rem)); el.classList.toggle('low', rem < 60000); }
        if (rem <= 0) { toast('⏰ زمان تمام شد؛ پاسخ‌ها خودکار ارسال شد', 'info'); finalizeRun(true); }
      }
    }, 1000);
  };

  window.startPoller = function () {
    clearInterval(poller);
    poller = setInterval(() => {
      if (!CFG.poll || !SESS || document.hidden || UI.pending || Q.items.length || Q.inflight) return;
      const every = document.hasFocus() ? CFG.poll : CFG.poll * 2.5;
      if (Date.now() - UI.lastSync >= every) window.pull();
    }, 2500);
  };

  /* ═══════════ پیش‌گرم‌سازی ═══════════ */
  const idle = window.requestIdleCallback || (fn => setTimeout(() => fn({ timeRemaining: () => 8 }), 220));
  function prewarm() {
    if (!ST || !SESS || !isT()) return;
    idle(() => { try { ST.students.forEach(s => C.stats(ST, s.id)); C.aiClass(ST); C.groupRanks(ST); } catch (e) {} });
  }
  const _enter = window.enterApp;
  window.enterApp = async function (sess) { const r = await _enter(sess); LAST.view = ''; LAST.sec = ''; prewarm(); return r; };

  /* ═══════════ میز کنترل کارایی ═══════════ */
  const dock = document.createElement('div');
  dock.id = 'turboDock';
  dock.innerHTML = `
<div class="tb-head">
  <span class="tb-brand"><i>⚡</i>توربو</span>
  <span class="tb-fps" id="tbFps"></span>
  <span class="tb-num"><b id="tbFpsN">۶۰</b> fps</span>
  <span class="tb-sp"></span>
  <span class="tb-num hide-s">تأخیر <b id="tbLat">—</b></span>
  <span class="tb-pill" id="tbQ">آماده</span>
  <button type="button" class="tb-icon" id="tbMute" title="قطع/وصل همهٔ صداها">🔊</button>
</div>
<div class="tb-body">
  <div class="tb-ctl"><span>پنجرهٔ دسته <b class="tb-val" id="tbBMv"></b></span><input type="range" id="tbBM" min="40" max="400" step="10"></div>
  <div class="tb-ctl"><span>سقف هر دسته</span><div class="tb-step"><button type="button" id="tbMXm">−</button><b id="tbMXv"></b><button type="button" id="tbMXp">+</button></div></div>
  <div class="tb-ctl"><span>همگام‌سازی خودکار</span><select id="tbPoll">
    <option value="3000">۳ ثانیه</option><option value="8000">۸ ثانیه</option><option value="20000">۲۰ ثانیه</option><option value="0">خاموش</option></select></div>
  <div class="tb-ctl"><span>ترمیم موضعی</span><div class="tb-sw"><label>بدون رفرش<input type="checkbox" id="tbPatch"><i></i></label></div></div>
  <div class="tb-ctl"><span>حافظهٔ محاسبات</span><div class="tb-sw"><label>کش هوشمند<input type="checkbox" id="tbMemo"><i></i></label></div></div>
  <div class="tb-ctl"><span>انیمیشن‌ها</span><div class="tb-sw"><label>حرکت نرم<input type="checkbox" id="tbAnim"><i></i></label></div></div>
  <div class="tb-ctl"><span>تطبیق پس‌زمینه</span><div class="tb-sw"><label>بعد از ثبت<input type="checkbox" id="tbRec"><i></i></label></div></div>
  <div class="tb-ctl"><span>ابزار</span><div class="tb-act"><button type="button" id="tbReset">بازنشانی</button><button type="button" id="tbExp">گزارش</button></div></div>
</div>`;
  document.body.appendChild(dock);

  const fpsBox = $('#tbFps');
  const bars = Array.from({ length: 30 }, () => { const b = document.createElement('b'); fpsBox.appendChild(b); return b; });
  const samples = new Array(30).fill(60);

  function syncDock() {
    $('#tbBM').value = CFG.batchMs; $('#tbBMv').textContent = fa(CFG.batchMs) + 'ms';
    $('#tbMXv').textContent = fa(CFG.maxBatch);
    $('#tbPoll').value = String(CFG.poll);
    $('#tbPatch').checked = CFG.patch; $('#tbMemo').checked = CFG.memo;
    $('#tbAnim').checked = CFG.anim; $('#tbRec').checked = CFG.reconcile;
    const m = $('#tbMute'); m.textContent = Sound.on ? '🔊' : '🔇'; m.classList.toggle('off', !Sound.on);
  }
  function applyAnim() {
    document.body.classList.toggle('no-anim', !CFG.anim);
    if (ST && ST.meta && ST.meta.appearance) { ST.meta.appearance.anim = CFG.anim; }
  }
  $('#tbBM').addEventListener('input', e => { CFG.batchMs = +e.target.value; $('#tbBMv').textContent = fa(CFG.batchMs) + 'ms'; saveCfg(); });
  $('#tbMXm').addEventListener('click', () => { CFG.maxBatch = clamp(CFG.maxBatch - 5, 5, 60); syncDock(); saveCfg(); Sound.play('tap'); });
  $('#tbMXp').addEventListener('click', () => { CFG.maxBatch = clamp(CFG.maxBatch + 5, 5, 60); syncDock(); saveCfg(); Sound.play('tap'); });
  $('#tbPoll').addEventListener('change', e => { CFG.poll = +e.target.value; saveCfg(); window.startPoller(); Sound.play('pop'); });
  $('#tbPatch').addEventListener('change', e => { CFG.patch = e.target.checked; saveCfg(); LAST.view = ''; Sound.play('pop'); });
  $('#tbMemo').addEventListener('change', e => { CFG.memo = e.target.checked; C.__memoOff = !CFG.memo; touch(); saveCfg(); Sound.play('pop'); });
  $('#tbAnim').addEventListener('change', e => { CFG.anim = e.target.checked; applyAnim(); saveCfg(); Sound.play('pop'); });
  $('#tbRec').addEventListener('change', e => { CFG.reconcile = e.target.checked; saveCfg(); Sound.play('pop'); });
  $('#tbMute').addEventListener('click', () => {
    Sound.on = !Sound.on; LS.set('sh_sound', Sound.on);
    if (ST) { try { applyAppearance(); } catch (e) {} }
    syncDock(); if (Sound.on) Sound.play('pop');
  });
  $('#tbReset').addEventListener('click', () => {
    Object.assign(CFG, DEF); C.__memoOff = !CFG.memo; touch(); applyAnim(); saveCfg(); syncDock();
    window.startPoller(); toast('⚡ تنظیمات توربو بازنشانی شد', 'ok');
  });
  $('#tbExp').addEventListener('click', () => {
    const m = C.__memoStats ? C.__memoStats() : {};
    const rep = { at: new Date().toISOString(), config: { ...CFG }, fps: Math.round(samples.reduce((a, b) => a + b, 0) / samples.length), latencyMs: Q.lat, requests: Q.reqs, commits: Q.commits, mergedClicks: Q.merged, batchSupported: Q.batchOK, memo: m, students: ST ? ST.students.length : 0, grades: ST ? Object.keys(ST.grades || {}).length : 0 };
    download('گزارش-کارایی-' + jShortEn(todayISO()).replace(/\//g, '-') + '.json', JSON.stringify(rep, null, 2), 'application/json');
    toast('📊 گزارش کارایی دانلود شد', 'ok');
  });

  let frames = 0, acc = 0, prev = performance.now(), lastPaint = 0;
  function loop(t) {
    const dt = t - prev; prev = t;
    if (dt > 0 && dt < 500) { frames++; acc += dt; }
    if (t - lastPaint > 240) {
      lastPaint = t;
      const fps = acc > 0 ? clamp(Math.round(frames / (acc / 1000)), 1, 120) : 60;
      frames = 0; acc = 0;
      samples.push(fps); samples.shift();
      for (let i = 0; i < bars.length; i++) {
        const v = samples[i];
        bars[i].style.height = clamp(v / 60 * 20, 2, 20).toFixed(1) + 'px';
        bars[i].className = v >= 50 ? '' : v >= 32 ? 'hi' : 'lo';
      }
      setText($('#tbFpsN'), fa(fps));
      setText($('#tbLat'), Q.lat ? fa(Q.lat) + 'ms' : '—');
      const q = $('#tbQ'), n = Q.items.length + Q.inflight;
      if (!Net.online) { q.className = 'tb-pill err'; q.textContent = 'آفلاین'; }
      else if (n) { q.className = 'tb-pill q'; q.textContent = fa(n) + ' در صف'; }
      else { q.className = 'tb-pill'; q.textContent = Q.commits ? fa(Q.commits) + ' ثبت' : 'آماده'; }
      if (CFG.reconcile && !n && !isEditing() && Q.dirty) { Q.dirty = false; LAST.view = ''; fullRender(true); }
    }
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  /* ═══════════ خروج امن تغییرات ═══════════ */
  window.addEventListener('beforeunload', () => { if (Q.items.length) flush(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && Q.items.length) flush(); });
  document.addEventListener('focusout', () => {
    if (!Q.dirty || Q.items.length) return;
    setTimeout(() => { if (Q.dirty && !isEditing() && !Q.items.length) { Q.dirty = false; LAST.view = ''; fullRender(true); } }, 0);
  }, true);

  /* ═══════════ نصب ═══════════ */
  syncDock(); applyAnim();
  if (typeof SESS !== 'undefined' && SESS) { window.startTicker(); window.startPoller(); prewarm(); }
  setTimeout(() => { if (typeof SESS !== 'undefined' && SESS) { window.startTicker(); window.startPoller(); } }, 400);
})();
