/* fast-patch.js — موتور ثبت سریع، بدون رفرش و بدون تداخل
   بلافاصله بعد از app.js لود شود. هیچ فایل دیگری تغییر نمی‌کند. */
(function () {
'use strict';
if (window.__FAST_PATCH__) return;
if (typeof send !== 'function' || typeof render !== 'function' || typeof pull !== 'function') return;
window.__FAST_PATCH__ = true;

const _send = send, _render = render, _pull = pull;

/* ---------- صف ثبت ---------- */
const Q = {
  items: [], timer: 0, first: 0, chain: Promise.resolve(),
  lastEdit: 0, raf: 0, deferred: false, batchOK: true, errAt: 0
};
const FAST = new Set(['grade.set', 'att.set']);

/* ---------- بازخورد بصری ظریف ---------- */
(function style() {
  const s = document.createElement('style');
  s.textContent = `
  .gsel.fx-saving,.gnum.fx-saving{box-shadow:0 0 0 2px color-mix(in srgb,var(--acc) 38%,transparent);transition:box-shadow .18s}
  .abtn.fx-saving{outline:2px solid color-mix(in srgb,var(--acc) 50%,transparent);outline-offset:1px}
  .fx-saved{animation:fxSaved .5s ease-out}
  @keyframes fxSaved{0%{box-shadow:0 0 0 0 color-mix(in srgb,var(--ok,#16a34a) 55%,transparent)}100%{box-shadow:0 0 0 7px transparent}}
  #sync .dot{transition:background .2s}
  `;
  document.head.appendChild(s);
})();

/* ---------- کلید یکتا برای ادغام کلیک‌های تکراری ---------- */
function keyOf(c) {
  if (c.type === 'grade.set') return 'g|' + c.aid + '|' + c.sub + '|' + c.sid;
  if (c.type === 'att.set') return 'a|' + c.date + '|' + c.sid;
  if (c.type === 'settings.patch') return 's|' + c.path;
  if (c.type === 'level.patch') return 'l|' + c.index + '|' + c.field;
  if (c.type === 'group.update') return 'u|' + c.id;
  return null;
}
function isEditing() {
  const a = document.activeElement;
  return !!(a && a.closest && a.closest('#view') && /^(SELECT|INPUT|TEXTAREA)$/.test(a.tagName));
}
function scheduleRender() {
  if (Q.raf) return;
  Q.raf = requestAnimationFrame(() => { Q.raf = 0; try { _render(true); } catch (e) { console.warn(e); } });
}

/* ---------- رنگ‌آمیزی موضعی نمره ---------- */
function setElValue(el, g, st) {
  if (el.tagName === 'SELECT') {
    const v = g == null ? '' : String(g);
    if (el.value !== v) el.value = v;
    const l = levelFor(st, g), col = l ? l.color : '#9aa0a6';
    el.style.background = tint(col, .1);
    el.style.color = l ? col : 'var(--muted)';
    el.style.borderColor = tint(col, .35);
  } else if (el !== document.activeElement) {
    const v = g == null ? '' : fa(g);
    if (el.value !== v) el.value = v;
  }
}
function gradeOf(st, el) {
  return st.grades?.[el.dataset.aid]?.[el.dataset.sub]?.[el.dataset.sid];
}
function paintAsmtCard(aid) {
  const card = document.querySelector('.acard[data-id="' + CSS.escape(aid) + '"]');
  if (!card) return;
  const st = S(), g = st.grades?.[aid] || {};
  let sum = 0, c = 0;
  for (const sub in g) for (const sid in g[sub]) { const s = scoreOf(st, g[sub][sid]); if (s != null) { sum += s; c++; } }
  const row = card.querySelector('.row'); if (!row) return;
  if (row.children[0]) row.children[0].outerHTML = c ? avgBadge(sum / c) : '<span class="chip">بدون نمره</span>';
  const n = row.children[1];
  if (n && n.classList.contains('chip')) n.textContent = fa(c) + ' نمره';
}
function repaintGrid() {
  const st = S(); if (!st) return false;
  const table = document.querySelector('#gradeWrap table.gg'); if (!table) return false;
  const sums = {}, cnts = {}, seen = {};
  table.querySelectorAll('tbody tr').forEach(tr => {
    let sum = 0, c = 0;
    tr.querySelectorAll('[data-chg="grade"]').forEach(el => {
      const g = gradeOf(st, el);
      setElValue(el, g, st);
      const idx = el.closest('td').cellIndex; seen[idx] = 1;
      const s = scoreOf(st, g);
      if (s != null) { sum += s; c++; sums[idx] = (sums[idx] || 0) + s; cnts[idx] = (cnts[idx] || 0) + 1; }
    });
    const last = tr.lastElementChild;
    if (last) last.innerHTML = c ? avgBadge(sum / c) : '<span class="chip">—</span>';
  });
  const fr = table.tFoot && table.tFoot.rows[0];
  if (fr) Object.keys(seen).forEach(i => {
    const cell = fr.cells[i]; if (!cell) return;
    cell.innerHTML = cnts[i] ? avgBadge(sums[i] / cnts[i]) : '—';
  });
  const aid = table.querySelector('[data-chg="grade"]')?.dataset.aid;
  if (aid) paintAsmtCard(aid);
  return true;
}
function paintGrade(aid, sub, sid) {
  if (UI.section !== 'grades') { scheduleRender(); return; }
  const st = S(); if (!st) return;
  let target = null;
  document.querySelectorAll('#gradeWrap [data-chg="grade"]').forEach(el => {
    if (el.dataset.aid === aid && el.dataset.sub === sub && el.dataset.sid === sid) target = el;
  });
  if (!target) { scheduleRender(); return; }
  const g = st.grades?.[aid]?.[sub]?.[sid];
  setElValue(target, g, st);
  target.classList.add('fx-saving');
  const tr = target.closest('tr');
  if (tr) {
    let sum = 0, c = 0;
    tr.querySelectorAll('[data-chg="grade"]').forEach(el => { const s = scoreOf(st, gradeOf(st, el)); if (s != null) { sum += s; c++; } });
    const last = tr.lastElementChild;
    if (last) last.innerHTML = c ? avgBadge(sum / c) : '<span class="chip">—</span>';
  }
  const td = target.closest('td'), table = target.closest('table');
  if (td && table && table.tFoot && table.tFoot.rows[0]) {
    const idx = td.cellIndex; let s = 0, c = 0;
    table.querySelectorAll('tbody [data-chg="grade"]').forEach(el => {
      if (el.closest('td').cellIndex !== idx) return;
      const v = scoreOf(st, gradeOf(st, el)); if (v != null) { s += v; c++; }
    });
    const cell = table.tFoot.rows[0].cells[idx];
    if (cell) cell.innerHTML = c ? avgBadge(s / c) : '—';
  }
  paintAsmtCard(aid);
}

/* ---------- رنگ‌آمیزی موضعی حضور ---------- */
function paintAttRow(sid) {
  const st = S(), day = st.attendance?.[UI.attDate] || {};
  let found = false;
  document.querySelectorAll('#attBody [data-act="attSet"]').forEach(btn => {
    if (btn.dataset.sid !== sid) return;
    found = true;
    const k = btn.dataset.v, on = day[sid] === k, a = ATT[k];
    btn.classList.toggle('on', on);
    btn.style.background = on ? a.color : '';
  });
  return found;
}
function paintAttStats() {
  const st = S(), day = st.attendance?.[UI.attDate] || {};
  const c = { present: 0, late: 0, absent: 0, excused: 0 };
  Object.values(day).forEach(v => { if (c[v] != null) c[v]++; });
  const bs = document.querySelectorAll('#attBody .grid.g4 .card.stat b');
  Object.keys(ATT).forEach((k, i) => { if (bs[i]) bs[i].textContent = fa(c[k]); });
  const vals = Object.values(day);
  const rate = vals.length ? Math.round((c.present + c.late) / vals.length * 100) : 0;
  const prog = document.querySelector('#attBody .progress');
  if (prog) { const i = prog.querySelector('i'); if (i) i.style.width = rate + '%'; }
  const card = prog && prog.closest('.card');
  if (card) { const b = card.querySelectorAll('.spread b'); if (b[1]) b[1].textContent = vals.length ? fa(rate) + '٪' : 'ثبت نشده'; }
}
function paintAtt(sid) {
  if (UI.section !== 'attendance' || UI.attTab !== 'reg') { scheduleRender(); return; }
  if (!paintAttRow(sid)) { scheduleRender(); return; }
  const btn = document.querySelector('#attBody [data-act="attSet"][data-sid="' + CSS.escape(sid) + '"].on');
  if (btn) btn.classList.add('fx-saving');
  paintAttStats();
}
function repaintAtt() {
  const st = S(); if (!st || UI.section !== 'attendance' || UI.attTab !== 'reg') return false;
  const rows = document.querySelectorAll('#attBody [data-act="attSet"]');
  if (!rows.length) return false;
  st.students.forEach(s => paintAttRow(s.id));
  paintAttStats();
  return true;
}
function clearSaving() {
  document.querySelectorAll('.fx-saving').forEach(el => {
    el.classList.remove('fx-saving'); el.classList.add('fx-saved');
    setTimeout(() => el.classList.remove('fx-saved'), 520);
  });
}
function repaintVisible() {
  if (UI.section === 'grades' && repaintGrid()) { clearSaving(); return; }
  if (repaintAtt()) { clearSaving(); return; }
  scheduleRender();
}

/* ---------- ادغام وضعیت سرور بدون از بین بردن تغییرات در صف ---------- */
function mergeState(fresh) {
  if (!fresh) return;
  ST = fresh;
  Q.items.forEach(x => { if (x.patch) { try { x.patch(ST); } catch (e) {} } });
}

/* ---------- ارسال با تلاش مجدد بی‌صدا ---------- */
async function commit(cmds, tries) {
  tries = tries || 4;
  const body = cmds.length === 1 ? cmds[0] : { type: 'batch', cid: uid(), cmds };
  for (let i = 0; ; i++) {
    try { const r = await Net.mutate(body); Net.rev = r.revision; return r; }
    catch (e) {
      const transient = e.status === 409 || e.status === 0 || e.status >= 500 || /Failed to fetch/i.test(e.message || '');
      if (e.status === 401 || !transient || i >= tries - 1) throw e;
      await new Promise(z => setTimeout(z, 90 * (i + 1) + Math.random() * 60));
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
  let last = null;
  for (const c of cmds) last = await commit([c]);
  return last;
}
function toastOnce(msg, retry) {
  const n = Date.now(); if (n - Q.errAt < 2500) return; Q.errAt = n;
  toast(msg || 'ثبت تغییر ناموفق بود', 'err', retry ? { label: 'تلاش مجدد', cb: retry } : null, 8000);
  Sound.play('err');
}
function offerUndo(x) {
  toast(x.opts.msg || 'تغییر اعمال شد', 'ok', {
    label: 'بازگردانی', cb: async () => {
      try {
        const rr = await Net.mutate({ type: 'data.replace', cid: uid(), state: x.before });
        ST = rr.state; Net.rev = rr.revision; render(false); toast('بازگردانی شد', 'ok');
      } catch (e) { toast('بازگردانی ناموفق: ' + e.message, 'err'); }
    }
  }, 9000);
}
function idle() {
  if (!UI.pending && !Q.items.length)
    syncStatus(Net.online ? '' : 'err', Net.online ? (Net.mode === 'server' ? 'همگام با سرور' : 'نمایشی همگام') : 'آفلاین');
}

/* ---------- اجرای یک دسته ---------- */
async function run(items) {
  const cmds = items.map(x => x.cmd);
  const allFast = items.every(x => FAST.has(x.cmd.type));
  try {
    const r = await commitSmart(cmds);
    Net.online = true; Net.lastError = null; UI.lastSync = Date.now();
    mergeState(r.state);
    items.forEach(x => {
      if (x.opts.msg) toast(x.opts.msg, 'ok');
      if (x.opts.undo && isT() && x.before) offerUndo(x);
      x.resolve(r.result);
    });
    const snd = items[items.length - 1].opts.sound;
    Sound.play(snd === undefined ? (allFast ? 'tap' : 'ok') : snd);
    if (allFast) repaintVisible(); else scheduleRender();
    clearSaving();
  } catch (e) {
    items.forEach(x => x.resolve(null));
    if (e.status === 401) {
      SS.del('sh12_sess'); toast('نشست منقضی شده است؛ دوباره وارد شوید.', 'err');
      setTimeout(() => location.reload(), 1200);
    } else {
      if (e.status === 0 || /Failed to fetch/i.test(e.message || '')) { Net.online = false; syncStatus('err', 'آفلاین'); }
      toastOnce(e.message, () => { items.forEach(x => { UI.pending++; Q.items.push(x); }); plan(); });
      try { const r = await Net.state(null); Net.rev = r.revision; mergeState(r.state); Net.online = true; } catch (_) {}
      repaintVisible();
    }
  } finally {
    UI.pending = Math.max(0, UI.pending - items.length);
    idle();
  }
}
function plan() {
  const n = Date.now(); if (!Q.first) Q.first = n;
  clearTimeout(Q.timer);
  if (Q.items.length >= 40 || n - Q.first > 450) { Q.first = 0; flush(); return; }
  Q.timer = setTimeout(() => { Q.first = 0; flush(); }, 130);
}
function flush() {
  clearTimeout(Q.timer); Q.timer = 0;
  if (!Q.items.length) return;
  const items = Q.items.splice(0, Q.items.length);
  Q.chain = Q.chain.then(() => run(items)).catch(e => console.warn('queue', e));
}

/* ---------- جایگزینی send ---------- */
send = function (type, payload, patch, opts) {
  opts = opts || {};
  if (!Net.online && Net.mode === 'server') {
    toast('اتصال به سرور برقرار نیست؛ تغییر ثبت نشد.', 'err', { label: 'تلاش مجدد', cb: () => send(type, payload, patch, opts) }, 8000);
    return Promise.resolve(null);
  }
  const cmd = Object.assign({ type, cid: uid() }, payload);
  const before = opts.undo ? clone(ST) : null;
  if (patch) { try { patch(ST); } catch (e) { console.warn('patch', e); } }
  Q.lastEdit = Date.now();

  if (FAST.has(type)) {
    if (type === 'grade.set') paintGrade(payload.aid, payload.sub, payload.sid);
    else paintAtt(payload.sid);
  } else scheduleRender();

  let resolve; const promise = new Promise(r => resolve = r);
  const key = keyOf(cmd);
  if (key) {
    const i = Q.items.findIndex(x => x.key === key);
    if (i > -1) {
      const old = Q.items[i];
      Q.items[i] = { cmd, patch, opts, key, before: old.before, resolve: old.resolve };
      plan(); return old.promise;
    }
  }
  Q.items.push({ cmd, patch, opts, key, before, resolve });
  UI.pending++; syncStatus('busy', 'در حال ثبت…');
  plan();
  return promise;
};

/* ---------- جایگزینی render: هنگام ویرایش، رفرش ممنوع ---------- */
render = function (keep) {
  if (keep === undefined) keep = true;
  if (Q.raf) { cancelAnimationFrame(Q.raf); Q.raf = 0; }
  if (keep && isEditing()) {
    if (UI.section === 'grades' && repaintGrid()) return;
    if (repaintAtt()) return;
    Q.deferred = true; return;
  }
  Q.deferred = false;
  return _render(keep);
};
document.addEventListener('focusout', () => {
  if (!Q.deferred) return;
  setTimeout(() => { if (Q.deferred && !isEditing()) { Q.deferred = false; try { _render(true); } catch (e) {} } }, 0);
}, true);

/* ---------- جایگزینی pull: هنگام ثبت، همگام‌سازی متوقف ---------- */
pull = async function (force) {
  if (UI.pending || Q.items.length) return;
  if (!force && Date.now() - Q.lastEdit < 1500) return;
  return _pull(force);
};

/* ---------- خروج اضطراری تغییرات هنگام بستن صفحه ---------- */
window.addEventListener('beforeunload', () => { if (Q.items.length) flush(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && Q.items.length) flush(); });

})();
