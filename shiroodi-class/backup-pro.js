/* backup-pro.js — پشتیبان کامل و دقیق سامانه (خروجی/ورودی JSON) — ویژهٔ معلم */
(function () {
'use strict';
const C = globalThis.ClassCore;
if (!C || typeof navItems !== 'function' || typeof renderView !== 'function') return;

/* ---------- ابزارهای کمکی ---------- */
const faS = n => String(n == null ? '' : n).replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d]);
function fmtSize(bytes) {
  if (bytes < 1024) return faS(bytes) + ' بایت';
  if (bytes < 1048576) return faS((bytes / 1024).toFixed(1)) + ' کیلوبایت';
  return faS((bytes / 1048576).toFixed(2)) + ' مگابایت';
}
function lastBackup() { return localStorage.getItem('sh_last_backup') || null; }
function jalaliNow() { try { return jLabel(todayISO()); } catch (e) { return todayISO(); } }

/* ---------- شمارش دقیق رکوردها ---------- */
function countRecords(st) {
  const c = {};
  c['دانش‌آموزان'] = (st.students || []).length;
  c['گروه‌ها'] = (st.groups || []).length;
  c['درس‌ها'] = (st.subjects || []).length;
  c['ارزشیابی‌ها'] = (st.assessments || []).length;
  let grades = 0;
  for (const aid in (st.grades || {})) for (const sub in st.grades[aid]) grades += Object.keys(st.grades[aid][sub] || {}).length;
  c['نمرات ثبت‌شده'] = grades;
  c['روزهای حضور و غیاب'] = Object.keys(st.attendance || {}).length;
  c['رویدادهای انضباطی'] = (st.discipline || []).length;
  c['اخبار و اطلاعیه‌ها'] = (st.news || []).length;
  c['نظرسنجی‌ها'] = (st.polls || []).length;
  c['آزمون‌های زمان‌دار'] = (st.quizzes || []).length;
  c['پرونده‌ها و گزارش‌ها'] = (st.reports || []).length;
  c['بازرسی‌های شهردار'] = (st.inspections || []).length;
  c['گزارش سرگروه‌ها'] = (st.leaderLogs || []).length;
  c['نماهای ذخیره‌شده'] = (st.savedViews || []).length;
  /* ماژول‌های افزودنی — فقط اگر موجود باشند */
  if (st.homework) c['تکالیف'] = (st.homework.assignments || []).length;
  if (st.growth) { c['چالش‌های رشد'] = (st.growth.quests || []).length; c['جعبه‌های شانس'] = (st.growth.boxes || []).length; }
  if (st.skills) c['غول‌های مرحله'] = (st.skills.bosses || []).length;
  if (st.econ) { c['سهام بورس'] = (st.econ.assets || []).length; c['معاملات بورس'] = (st.econ.trades || []).length; }
  if (st.insCo) c['شرکت‌های بیمه'] = (st.insCo.cos || []).length;
  if (st.mktPro) { c['سفارش‌های شرطی'] = (st.mktPro.orders || []).length; c['اسناد درآمد ثابت'] = (st.mktPro.bonds || []).length; }
  if (st.tickets) c['تیکت‌ها'] = Array.isArray(st.tickets) ? st.tickets.length : Object.keys(st.tickets || {}).length;
  return c;
}
function totalOf(counts) { return Object.values(counts).reduce((a, b) => a + (Number(b) || 0), 0); }

/* ---------- ساخت اسنپ‌شات کامل ---------- */
function buildSnapshot() {
  const st = S();
  const snap = JSON.parse(JSON.stringify(st));           /* کپی عمیق و دقیق */
  delete snap.__backup;
  const counts = countRecords(st);
  snap.__backup = {
    generator: 'سامانه مدیریت کلاس — پشتیبان کامل',
    exportedAtISO: new Date().toISOString(),
    exportedAtJalali: jalaliNow(),
    schema: st.schema || C.SCHEMA || null,
    school: st.meta?.school || '',
    className: st.meta?.className || '',
    teacher: st.meta?.teacher || '',
    year: st.meta?.year || '',
    totalTopLevelKeys: Object.keys(st).length,
    totalRecords: totalOf(counts),
    recordCounts: counts
  };
  return snap;
}

/* ---------- اکشن‌ها ---------- */
ACT.exportFullJSON = function () {
  try {
    const snap = buildSnapshot();
    const pretty = document.getElementById('bkPretty') ? document.getElementById('bkPretty').checked : true;
    const text = JSON.stringify(snap, null, pretty ? 2 : 0);
    const fname = `پشتیبان-کلاس-${(typeof jShortEn === 'function' ? jShortEn(todayISO()) : todayISO()).replace(/\//g, '-')}.json`;
    download(fname, text, 'application/json');
    localStorage.setItem('sh_last_backup', new Date().toISOString());
    toast(`✅ پشتیبان کامل دانلود شد — ${fmtSize(text.length)} • ${faS(snap.__backup.totalRecords)} رکورد`, 'ok', null, 8000);
    renderView();
  } catch (e) { console.error('exportFullJSON', e); toast('خطا در ساخت پشتیبان: ' + e.message, 'err'); }
};

ACT.copyFullJSON = async function () {
  try {
    const text = JSON.stringify(buildSnapshot(), null, 2);
    await navigator.clipboard.writeText(text);
    toast('📋 کل داده‌ها در کلیپ‌بورد کپی شد', 'ok');
  } catch (e) { toast('کپی در کلیپ‌بورد ممکن نشد', 'err'); }
};

CHG.restoreJSON = async function (el) {
  const f = el.files && el.files[0]; el.value = ''; if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (!data || !Array.isArray(data.students)) throw new Error('ساختار فایل پشتیبان معتبر نیست');
    const clean = Object.assign({}, data); delete clean.__backup;
    const n = clean.students.length;
    confirmDlg({
      title: '📤 بازیابی پشتیبان کامل',
      body: `این فایل شامل ${faS(n)} دانش‌آموز و ${faS(countRecords(clean).length)} بخش داده است. همهٔ دادهٔ فعلی با این پشتیبان جایگزین می‌شود. ادامه می‌دهید؟`,
      okText: 'بازیابی کن', danger: true,
      onOk: () => send('data.replace', { state: clean }, null, { msg: '✅ پشتیبان کامل بازیابی شد', undo: true, sound: 'win' })
    });
  } catch (e) { toast('❌ فایل نامعتبر: ' + e.message, 'err'); }
};

ACT.openBackupFile = function () {
  const inp = document.getElementById('bkFileInput');
  if (inp) inp.click();
};

/* ---------- نمای بخش پشتیبان ---------- */
function backupView() {
  const st = S();
  const counts = countRecords(st);
  const total = totalOf(counts);
  const size = new Blob([JSON.stringify(st)]).size;
  const lb = lastBackup();
  const chips = Object.entries(counts).filter(([, v]) => v !== 0)
    .map(([k, v]) => `<span class="chip" style="gap:6px"><b style="color:var(--acc)">${faS(v)}</b> ${esc(k)}</span>`).join('');
  return `
  <div class="page-head spread">
    <div><h1>💾 پشتیبان کامل سامانه</h1><p>خروجی دقیق JSON از تمام داده‌ها و اطلاعات کلاس — فقط برای معلم</p></div>
    <div class="row">
      <button type="button" class="btn" data-act="exportFullJSON">📥 دانلود پشتیبان کامل</button>
      <button type="button" class="btn soft" data-act="copyFullJSON">📋 کپی به کلیپ‌بورد</button>
      <button type="button" class="btn ghost" data-act="openBackupFile">📤 بازیابی از فایل</button>
      <input type="file" id="bkFileInput" accept=".json,application/json" class="hidden" data-chg="restoreJSON">
    </div>
  </div>

  <div class="grid g4 stagger mb">
    <div class="card stat" style="--i:0"><span class="si" style="background:linear-gradient(135deg,#0d9488,#1d4ed8)">🗂️</span><div><b>${faS(Object.keys(st).length)}</b><span>بخش داده در سامانه</span></div></div>
    <div class="card stat" style="--i:1"><span class="si" style="background:linear-gradient(135deg,#16a34a,#84cc16)">🧾</span><div><b>${faS(total)}</b><span>کل رکوردهای ثبت‌شده</span></div></div>
    <div class="card stat" style="--i:2"><span class="si" style="background:linear-gradient(135deg,#f59e0b,#e11d48)">📦</span><div><b>${fmtSize(size)}</b><span>حجم تقریبی خروجی</span></div></div>
    <div class="card stat" style="--i:3"><span class="si" style="background:linear-gradient(135deg,#7c3aed,#0ea5e9)">🕒</span><div><b style="font-size:.95rem">${lb ? esc(jalaliNow()) : '—'}</b><span>${lb ? 'آخرین پشتیبان' : 'هنوز پشتیبان نگرفته‌اید'}</span></div></div>
  </div>

  <div class="grid g2" style="align-items:start">
    <div class="card">
      <div class="spread mb"><h3>📋 ریزِ داده‌هایی که در پشتیبان قرار می‌گیرد</h3><span class="chip acc">${faS(Object.keys(counts).length)} دسته</span></div>
      <div class="row" style="gap:8px">${chips || '<span class="chip">داده‌ای ثبت نشده</span>'}</div>
      <div class="divider"></div>
      <label class="row small bold" style="gap:10px;cursor:pointer">
        <span class="switch"><input type="checkbox" id="bkPretty" checked><i></i></span>
        خروجی خوانا و فرمت‌شده (پیشنهاد می‌شود روشن بماند)
      </label>
      <p class="small muted" style="margin-top:12px;line-height:1.9">این پشتیبان <b>همهٔ اطلاعات</b> شامل دانش‌آموزان، کدها، نمرات، حضور، انضباط، گروه‌ها، مسئولیت‌ها، آزمون‌ها، نظرسنجی‌ها، اخبار و تمام ماژول‌های فعال (تکالیف، رشد، بورس، بیمه و…) را یکجا ذخیره می‌کند و با همان فایل قابل بازیابی است.</p>
    </div>

    <div class="card">
      <h3 class="mb">🛡️ نکات مهم</h3>
      <div class="ins good"><span class="ii">🔐</span><span>فایل پشتیبان شامل <b>کدهای ورود دانش‌آموزان و کد مدیریت</b> است؛ آن را فقط در جای امن نگهداری کنید.</span></div>
      <div class="ins"><span class="ii">🔁</span><span>برای انتقال داده بین <b>نسخهٔ آنلاین و نسخهٔ لوکال</b> یا بین دو دستگاه، از همین فایل استفاده کنید (در مقصد: بازیابی از فایل).</span></div>
      <div class="ins"><span class="ii">⚠️</span><span>بازیابی، دادهٔ فعلی را <b>جایگزین</b> می‌کند؛ پیش از بازیابی، یک پشتیبان از وضعیت فعلی هم بگیرید.</span></div>
      <div class="ins"><span class="ii">📅</span><span>پیشنهاد می‌شود در پایان هر هفته یا پس از ثبت نمرات مهم، یک پشتیبان کامل بگیرید.</span></div>
    </div>
  </div>`;
}

/* ---------- نصب: افزودن آیتم منو + رندر ---------- */
const baseNav = navItems, baseRV = renderView;
navItems = function () {
  const items = baseNav();
  try {
    if (isT() && !items.some(x => x[0] === 'backup')) {
      let i = items.findIndex(x => x[0] === 'data');
      if (i === -1) i = items.findIndex(x => x[0] === 'settings');
      items.splice(i > -1 ? i + 1 : items.length, 0, ['backup', '💾', 'پشتیبان کامل']);
    }
  } catch (e) {}
  return items;
};
renderView = function () {
  try { if (UI.section === 'backup' && isT()) { document.getElementById('view').innerHTML = `<div class="ve">${backupView()}</div>`; return; } } catch (e) { console.error(e); }
  return baseRV();
};

/* اگر همین حالا روی این بخش هستیم، تازه‌سازی کن */
try { if (typeof S === 'function' && S() && typeof SESS !== 'undefined' && SESS) render(true); } catch (e) {}
})();
