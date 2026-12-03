/* bale.js — ارسال پیام به بله + ثبت‌نام دانش‌آموز + ارسال خودکار شخصی */
(function () {
'use strict';
const C = globalThis.ClassCore;
if (!C || typeof navItems !== 'function') return;

const fa = C.fa, esc = C.esc, faNum = C.faNum, jShort = C.jShort, todayISO = C.todayISO;
const jShift = C.jShift || function (iso, days) {
  const d = C.isoToDate(iso); d.setDate(d.getDate() + days); return C.dateToISO(d);
};

/* ---------- وضعیت محلی ---------- */
const BUI = { tab: 'send', sending: false };

/* ---------- توابع ساخت متن (محلی، بدون وابستگی به ماژول دیگر) ---------- */
function buildMsgDaily() {
  const st = S(), today = todayISO();
  const rec = st.attendance?.[today] || {};
  let pr = 0, la = 0, ab = 0, ex = 0;
  Object.values(rec).forEach(v => {
    if (v === 'present') pr++; else if (v === 'late') la++;
    else if (v === 'absent') ab++; else if (v === 'excused') ex++;
  });
  const tot = Object.keys(rec).length;
  const rate = tot ? Math.round((pr + la) / tot * 100) : 0;
  const absentNames = Object.entries(rec)
    .filter(([, v]) => v === 'absent')
    .map(([sid]) => C.stuById(st, sid)?.name).filter(Boolean);

  let txt = `📅 <b>گزارش حضور روزانه</b>\n`;
  txt += `🏫 ${st.meta.school} — ${st.meta.className}\n`;
  txt += `📆 ${C.jLabel(today)} (${C.weekDay(today)})\n\n`;
  txt += `✅ حاضر: <b>${fa(pr)}</b>\n`;
  txt += `⏰ تأخیر: <b>${fa(la)}</b>\n`;
  txt += `❌ غایب: <b>${fa(ab)}</b>\n`;
  txt += `📋 موجه: <b>${fa(ex)}</b>\n`;
  txt += `📊 نرخ حضور: <b>${fa(rate)}٪</b>\n`;
  if (absentNames.length) {
    txt += `\n🚨 <b>غایبین:</b>\n`;
    absentNames.forEach(n => txt += `  • ${n}\n`);
  }
  txt += `\n🤖 ارسال خودکار سامانه`;
  return txt;
}

function buildMsgWeekly() {
  const st = S(), today = todayISO();
  const weekStart = jShift(today, -6);
  const days = Object.keys(st.attendance || {}).filter(d => d >= weekStart && d <= today).sort();
  let totalPr = 0, totalDays = 0;
  days.forEach(d => {
    Object.values(st.attendance[d] || {}).forEach(v => {
      totalDays++;
      if (v === 'present' || v === 'late') totalPr++;
    });
  });
  const rate = totalDays ? Math.round(totalPr / totalDays * 100) : 0;
  const top = st.students.map(s => ({ ...s, ...C.stats(st, s.id) }))
    .filter(s => s.cnt > 0).sort((a, b) => b.avg - a.avg).slice(0, 3);

  let txt = `📊 <b>گزارش هفتگی کلاس</b>\n`;
  txt += `🏫 ${st.meta.school} — ${st.meta.className}\n`;
  txt += `📆 هفتهٔ ${jShort(weekStart)} تا ${jShort(today)}\n\n`;
  txt += `📅 روزهای ثبت‌شده: <b>${fa(days.length)}</b>\n`;
  txt += `📈 میانگین حضور: <b>${fa(rate)}٪</b>\n`;
  txt += `📝 ارزشیابی‌ها: <b>${fa(st.assessments.length)}</b>\n`;
  txt += `⭐ رویدادهای انضباطی: <b>${fa((st.discipline || []).length)}</b>\n`;
  txt += `🧩 گروه‌ها: <b>${fa(st.groups.length)}</b>\n`;
  if (top.length) {
    txt += `\n🏆 <b>برترین‌ها:</b>\n`;
    top.forEach((s, i) => txt += `${['🥇','🥈','🥉'][i]} <b>${s.name}</b>\n`);
  }
  txt += `\n🤖 ارسال خودکار سامانه`;
  return txt;
}

function buildMsgStudentReport(sid) {
  const st = S();
  const s = C.stuById(st, sid);
  if (!s) return 'دانش‌آموز یافت نشد';
  const b = C.stats(st, sid);
  const g = C.groupOf(st, sid);
  const max = st.meta.numericMax || 20;

  let txt = `📋 <b>کارنامهٔ ${s.name}</b>\n`;
  txt += `🏫 ${st.meta.school} — ${st.meta.className}\n\n`;
  if (g) txt += `👥 گروه: ${g.name}\n`;
  txt += `📊 میانگین: <b>${b.cnt ? faNum(b.avg / C.LMAX(st) * max) + ' از ' + fa(max) : '—'}</b>\n`;
  txt += `📅 حضور: <b>${fa(b.attRate)}٪</b>\n`;
  txt += `⭐ امتیاز انضباطی: <b>${b.pts > 0 ? '+' : ''}${fa(b.pts)}</b>\n`;
  if (b.lpts) txt += `🏅 امتیاز مدیریتی: <b>${fa(b.lpts)}</b>\n`;

  // آخرین نمرات
  const latest = {};
  [...st.assessments].sort((a, bb) => String(a.date).localeCompare(String(bb.date)))
    .forEach(a => a.subjects.forEach(sub => {
      const gv = st.grades?.[a.id]?.[sub]?.[sid];
      if (gv != null) latest[sub] = gv;
    }));
  if (Object.keys(latest).length) {
    txt += `\n📚 <b>آخرین وضعیت دروس:</b>\n`;
    Object.entries(latest).forEach(([sub, gv]) => {
      const l = C.levelFor(st, gv);
      txt += `  ${sub}: ${l ? l.icon + ' ' + l.label : gv}\n`;
    });
  }
  txt += `\n🤖 ارسال خودکار سامانه`;
  return txt;
}

function buildMsgAbsence(sid) {
  const st = S();
  const s = C.stuById(st, sid);
  if (!s) return '';
  return `⚠️ <b>غیبت امروز</b>\n`
    + `👤 ${s.name}\n`
    + `📅 ${C.jLabel(todayISO())}\n\n`
    + `متأسفانه امروز در کلاس حضور نداشتید.\n`
    + `لطفاً علت غیبت را به اطلاع معلم برسانید.\n`
    + `\n🤖 ارسال خودکار سامانه`;
}

function buildMsgLowGrade(sid, sub, levelLabel) {
  const st = S();
  const s = C.stuById(st, sid);
  if (!s) return '';
  return `📉 <b>هشدار نمره</b>\n`
    + `👤 ${s.name}\n`
    + `📚 ${sub}: <b>${levelLabel}</b>\n\n`
    + `لطفاً برای بهبود این وضعیت تلاش بیشتری کنید.\n`
    + `\n🤖 ارسال خودکار سامانه`;
}

function buildMsgWelcome(name) {
  return `🎉 <b>ثبت‌نام موفق!</b>\n\n`
    + `سلام ${name} عزیز!\n`
    + `به ربات سامانهٔ مدیریت کلاس خوش آمدی.\n`
    + `از این به بعد پیام‌های مهم مربوط به تو (غیبت، نمره، انضباط) مستقیم اینجا دریافت می‌کنی.\n`
    + `\n🤖 سامانهٔ مدیریت کلاس`;
}

/* ---------- ارسال ---------- */
async function baleSend(text, chatId, opts = {}) {
  const cfg = getBaleCfg();
  if (!cfg.token) return toast('ربات بله تنظیم نشده است', 'err');
  const to = chatId || cfg.chatId;
  if (!to) return toast('شناسهٔ چت تنظیم نشده است', 'err');

  toast('⏳ در حال ارسال به بله…', 'info');
  try {
    await BaleAPI.sendMessage(cfg.token, to, text, { parseMode: 'HTML' });
    const log = getBaleLog();
    log.unshift({ id: Date.now().toString(36), at: new Date().toISOString(), date: todayISO(), ok: true, title: opts.title || 'پیام', to: opts.to || 'گروه کلاس', type: 'متن' });
    if (log.length > 60) log.length = 60;
    localStorage.setItem('sh_bale_log', JSON.stringify(log));
    toast('✅ پیام ارسال شد', 'ok');
  } catch (e) {
    toast('❌ خطا: ' + e.message, 'err');
  }
}

/* ---------- ثبت‌نام دانش‌آموز در ربات ---------- */
const STUDENTS_KEY = 'sh_bale_students';
function getStudents() { try { return JSON.parse(localStorage.getItem(STUDENTS_KEY)) || {}; } catch { return {}; } }
function saveStudents(map) { localStorage.setItem(STUDENTS_KEY, JSON.stringify(map)); }
function getStudentByCode(code) {
  const map = getStudents();
  return Object.values(map).find(s => s.code === code) || null;
}
function getStudentBySid(sid) {
  const map = getStudents();
  return Object.values(map).find(s => s.sid === sid) || null;
}

/* ---------- نمایش ثبت‌نام (برای معلم) ---------- */
function baleStudentsView() {
  const st = S();
  const map = getStudents();
  const registered = Object.values(map);
  const unregistered = st.students.filter(s => !getStudentBySid(s.id));

  return `
  <div class="grid g4 stagger mb">
    <div class="card stat"><span class="si" style="background:linear-gradient(135deg,#16a34a,#84cc16)">✅</span><div><b>${fa(registered.length)}</b><span>ثبت‌نام شده در بله</span></div></div>
    <div class="card stat"><span class="si" style="background:linear-gradient(135deg,#f59e0b,#e11d48)">⏳</span><div><b>${fa(unregistered.length)}</b><span>هنوز ثبت‌نام نکرده‌اند</span></div></div>
    <div class="card stat"><span class="si" style="background:linear-gradient(135deg,#0d9488,#1d4ed8)">👦</span><div><b>${fa(st.students.length)}</b><span>کل دانش‌آموزان</span></div></div>
    <div class="card stat"><span class="si" style="background:linear-gradient(135deg,#7c3aed,#0ea5e9)">📨</span><div><b>${fa(getAutoLog().length)}</b><span>کل پیام‌های خودکار</span></div></div>
  </div>

  <div class="card mb" style="border-color:var(--acc);background:color-mix(in srgb,var(--acc) 5%,var(--surface))">
    <div class="spread mb">
      <h3>📱 راهنمای ثبت‌نام دانش‌آموز در ربات</h3>
      <button type="button" class="btn sm soft" data-act="baleOpenRegCode">📋 کپی کد ثبت‌نام</button>
    </div>
    <p class="small">برای اینکه هر دانش‌آموز پیام‌های شخصی‌اش را در بله دریافت کند:</p>
    <div class="row mt" style="gap:8px;flex-wrap:wrap">
      <span class="badge" style="background:color-mix(in srgb,#16a34a 12%,transparent);color:#16a34a">۱</span>
      <span class="small">ربات را به دانش‌آموز معرفی کن (لینک یا نام کاربری)</span>
    </div>
    <div class="row mt" style="gap:8px;flex-wrap:wrap">
      <span class="badge" style="background:color-mix(in srgb,#16a34a 12%,transparent);color:#16a34a">۲</span>
      <span class="small">دانش‌آموز در بله پیام <b>/register کد۶رقمی</b> را بفرستد</span>
    </div>
    <div class="row mt" style="gap:8px;flex-wrap:wrap">
      <span class="badge" style="background:color-mix(in srgb,#16a34a 12%,transparent);color:#16a34a">۳</span>
      <span class="small">ربات کد را با سامانه چک و شناسهٔ چت او را ذخیره می‌کند</span>
    </div>
    <div class="row mt" style="gap:8px;flex-wrap:wrap">
      <span class="badge" style="background:color-mix(in srgb,#16a34a 12%,transparent);color:#16a34a">۴</span>
      <span class="small">از این به بعد پیام‌های غیبت، نمره و انضباط مستقیم به او می‌رسد</span>
    </div>
  </div>

  <div class="grid g2" style="align-items:start">
    <div class="card">
      <h3 class="mb">✅ ثبت‌نام‌شده‌ها (${fa(registered.length)})</h3>
      ${registered.length ? registered.map(s => {
        const stu = C.stuById(st, s.sid);
        return `<div class="arow"><span class="chip" style="color:#16a34a">✅</span>
          <div style="flex:1"><b class="small">${esc(stu?.name || s.name)}</b>
          <div class="small muted">کد: ${fa(s.code)} • چت: ${esc(s.chatId)}</div></div>
          <button type="button" class="ib sm" data-act="baleRemoveStu" data-sid="${s.sid}">🗑</button></div>`;
      }).join('') : '<p class="small muted">هنوز کسی ثبت‌نام نکرده است.</p>'}
    </div>

    <div class="card">
      <h3 class="mb">⏳ در انتظار ثبت‌نام (${fa(unregistered.length)})</h3>
      ${unregistered.length ? unregistered.map(s =>
        `<div class="arow"><span class="chip" style="color:#f59e0b">⏳</span>
          <div style="flex:1"><b class="small">${esc(s.name)}</b>
          <div class="small muted">کد: ${fa(s.code)}</div></div>
          <button type="button" class="btn sm ghost" data-act="baleSendInvite" data-sid="${s.id}">📨 دعوت</button></div>`
      ).join('') : '<p class="small muted">همه ثبت‌نام کرده‌اند 🎉</p>'}
    </div>
  </div>`;
}

/* ---------- نمای اصلی ---------- */
function baleView() {
  const cfg = getBaleCfg();
  const connected = !!cfg.token;
  const tabs = [
    ['send', '📨 ارسال پیام'],
    ['reports', '📊 گزارش‌ها'],
    ['autonotify', '🤖 ارسال خودکار'],
    ['students', '📱 ثبت‌نام بله'],
    ['history', '📜 تاریخچه'],
    ['settings', '⚙️ تنظیمات']
  ];

  return `
  <div class="page-head spread">
    <div><h1>📱 پیام‌رسان بله</h1><p>ارسال گزارش، ثبت‌نام دانش‌آموزان و ارسال خودکار پیام‌های شخصی</p></div>
    <div class="row"><span class="badge" style="background:${connected?'var(--ok)':'var(--err)'};color:#fff;font-size:.8rem;padding:6px 14px">${connected ? '🟢 متصل' : '🔴 تنظیم نشده'}</span></div>
  </div>
  <div class="tabs">${tabs.map(([k,l])=>`<button type="button" class="${BUI.tab===k?'on':''}" data-act="baleTab" data-tab="${k}">${l}</button>`).join('')}</div>
  <div id="baleBody">${
    BUI.tab === 'send' ? baleSendView(cfg) :
    BUI.tab === 'reports' ? baleReportsView(cfg) :
    BUI.tab === 'autonotify' ? baleAutoView() :
    BUI.tab === 'students' ? baleStudentsView() :
    BUI.tab === 'history' ? baleHistoryView() :
    baleSettingsView(cfg)
  }</div>`;
}

function baleSendView(cfg) {
  if (!cfg.token) return `<div class="card">${empty('🔑', 'ابتدا ربات بله را تنظیم کنید', 'از تب تنظیمات توکن و شناسهٔ چت را وارد کنید.', '<button type="button" class="btn" data-act="baleTab" data-tab="settings">⚙️ رفتن به تنظیمات</button>')}</div>`;
  const st = S();
  return `
  <div class="grid g2" style="align-items:start">
    <div class="card">
      <h3 class="mb">📝 پیام سریع</h3>
      <div class="field"><label class="lbl">متن پیام</label>
        <textarea class="input" id="baleMsg" rows="5" placeholder="متن پیام خود را بنویسید…"></textarea></div>
      <div class="row">
        <button type="button" class="btn" data-act="baleSendMsg">📨 ارسال</button>
        <button type="button" class="btn ghost" data-act="baleSendMsgAll">📢 ارسال به همه</button>
      </div>
    </div>
    <div class="card">
      <h3 class="mb">👦 ارسال کارنامهٔ دانش‌آموز</h3>
      <div class="field"><label class="lbl">دانش‌آموز</label>
        <select class="select" id="baleStuSel">
          <option value="">— انتخاب کنید —</option>
          ${st.students.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('')}
        </select></div>
      <button type="button" class="btn" data-act="baleSendStu" style="width:100%">📤 ارسال کارنامه</button>
      <p class="small muted mt">اگر دانش‌آموز در بله ثبت‌نام کرده باشد، کارنامه مستقیم به چت خصوصی او فرستاده می‌شود.</p>
    </div>
  </div>`;
}

function baleReportsView(cfg) {
  if (!cfg.token) return `<div class="card">${empty('🔑', 'ابتدا ربات بله را تنظیم کنید', '')}</div>`;
  return `
  <div class="grid g3 stagger">
    <div class="card stat"><span class="si" style="background:linear-gradient(135deg,#16a34a,#84cc16)">📅</span>
      <div><b>حضور امروز</b><span>ارسال گزارش حضور و غیاب امروز</span></div>
      <button type="button" class="btn sm soft mt" data-act="baleSendDaily" style="width:100%">📤 ارسال</button></div>
    <div class="card stat"><span class="si" style="background:linear-gradient(135deg,#0d9488,#1d4ed8)">📊</span>
      <div><b>گزارش هفتگی</b><span>آمار کلی، میانگین دروس و برترین‌ها</span></div>
      <button type="button" class="btn sm soft mt" data-act="baleSendWeekly" style="width:100%">📤 ارسال</button></div>
    <div class="card stat"><span class="si" style="background:linear-gradient(135deg,#7c3aed,#0ea5e9)">📋</span>
      <div><b>گزارش ترکیبی</b><span>ترکیب حضور و گزارش کلی</span></div>
      <button type="button" class="btn sm soft mt" data-act="baleSendCombo" style="width:100%">📤 ارسال</button></div>
  </div>`;
}

function baleAutoView() {
  const cfg = getAutoCfg();
  const log = getAutoLog().slice(0, 40);
  const sent = log.filter(l => l.type === 'ok').length;
  const failed = log.filter(l => l.type === 'error').length;
  const baleCfg = getBaleCfg();

  return `
  ${!baleCfg.token ? `<div class="card mb" style="border-color:var(--warn)"><b>⚠️ ربات تنظیم نشده.</b></div>` : ''}
  <div class="grid g4 stagger mb">
    <div class="card stat"><span class="si" style="background:linear-gradient(135deg,${cfg.enabled?'#16a34a':'#7b7261'},${cfg.enabled?'#84cc16':'#9aa0a6'})">${cfg.enabled?'🟢':'⚪'}</span>
      <div><b>${cfg.enabled?'فعال':'غیرفعال'}</b><span>ارسال خودکار</span></div></div>
    <div class="card stat"><span class="si" style="background:linear-gradient(135deg,#16a34a,#84cc16)">✅</span><div><b>${fa(sent)}</b><span>موفق</span></div></div>
    <div class="card stat"><span class="si" style="background:linear-gradient(135deg,#e11d48,#f59e0b)">❌</span><div><b>${fa(failed)}</b><span>ناموفق</span></div></div>
    <div class="card stat"><span class="si" style="background:linear-gradient(135deg,#7c3aed,#0ea5e9)">🕒</span>
      <div><b style="font-size:.95rem">${log[0]?jShort(log[0].date):'—'}</b><span>آخرین ارسال</span></div></div>
  </div>

  <div class="grid g2" style="align-items:start">
    <div class="card">
      <div class="spread mb"><h3>⚙️ تنظیمات ارسال خودکار</h3>
        <span class="switch"><input type="checkbox" ${cfg.enabled?'checked':''} data-chg="baleAutoBool" data-k="enabled"><i></i></span></div>
      <div class="srow"><div><span class="sl">📅 گزارش حضور روزانه</span><span class="ss">بعد از ثبت حضور</span></div>
        <span class="switch"><input type="checkbox" ${cfg.dailyAttendance?'checked':''} data-chg="baleAutoBool" data-k="dailyAttendance"><i></i></span></div>
      <div class="srow"><div><span class="sl">🚨 هشدار غیبت متوالی</span><span class="ss">چند روز پشت سر هم</span></div>
        <span class="switch"><input type="checkbox" ${cfg.absentAlert?'checked':''} data-chg="baleAutoBool" data-k="absentAlert"><i></i></span></div>
      <div class="srow"><div><span class="sl">📊 گزارش هفتگی</span><span class="ss">در روز مشخص</span></div>
        <span class="switch"><input type="checkbox" ${cfg.weeklyReport?'checked':''} data-chg="baleAutoBool" data-k="weeklyReport"><i></i></span></div>
      <div class="srow"><div><span class="sl">📉 هشدار نمرهٔ پایین</span><span class="ss">وقتی «نیاز به تلاش» ثبت شود</span></div>
        <span class="switch"><input type="checkbox" ${cfg.gradeAlert?'checked':''} data-chg="baleAutoBool" data-k="gradeAlert"><i></i></span></div>
      <div class="srow"><div><span class="sl">⚠️ هشدار انضباطی</span><span class="ss">وقتی امتیاز منفی ثبت شود</span></div>
        <span class="switch"><input type="checkbox" ${cfg.disciplineAlert?'checked':''} data-chg="baleAutoBool" data-k="disciplineAlert"><i></i></span></div>
      <div class="srow"><div><span class="sl">📩 ارسال شخصی به دانش‌آموز</span><span class="ss">پیام‌های مربوط به هر نفر به چت خصوصی‌اش</span></div>
        <span class="switch"><input type="checkbox" ${cfg.sendToStudent?'checked':''} data-chg="baleAutoBool" data-k="sendToStudent"><i></i></span></div>
      <div class="srow"><div><span class="sl">👪 ارسال به والدین</span><span class="ss">پیام‌ها به چت ولی</span></div>
        <span class="switch"><input type="checkbox" ${cfg.sendToParents?'checked':''} data-chg="baleAutoBool" data-k="sendToParents"><i></i></span></div>
    </div>

    <div class="card">
      <h3 class="mb">🧪 تست پیام‌ها</h3>
      <div class="grid" style="gap:6px;grid-template-columns:1fr 1fr">
        <button type="button" class="btn sm soft" data-act="baleAutoTest" data-kind="daily">📅 تست حضور</button>
        <button type="button" class="btn sm soft" data-act="baleAutoTest" data-kind="weekly">📊 تست هفتگی</button>
        <button type="button" class="btn sm soft" data-act="baleAutoTest" data-kind="student">👦 تست کارنامه</button>
        <button type="button" class="btn sm soft" data-act="baleAutoTest" data-kind="absence">🚨 تست غیبت</button>
      </div>
      <div class="divider"></div>
      <h3 class="mb">📨 تاریخچهٔ خودکار (${fa(log.length)})</h3>
      ${log.length ? `<div class="hscroll" style="max-height:300px">${log.map(l =>
        `<div class="arow"><span>${l.type==='ok'?'✅':'❌'}</span>
        <div style="flex:1"><b class="small">${esc(l.title||'')}</b>
        <div class="small muted">${esc(l.text||'')}${l.error?' — '+esc(l.error):''}</div></div>
        <span class="chip">${jShort(l.date)}</span></div>`).join('')}</div>` :
        '<p class="small muted">پیامی ارسال نشده.</p>'}
      <button type="button" class="btn sm ghost mt" data-act="baleAutoClearLog" style="width:100%">🗑 پاک کردن</button>
    </div>
  </div>`;
}

function baleHistoryView() {
  const log = getBaleLog();
  if (!log.length) return `<div class="card">${empty('📭', 'پیامی ارسال نشده', '')}</div>`;
  return `<div class="card" style="padding:6px 0">
    <div class="spread" style="padding:12px 16px"><h3>📜 تاریخچهٔ ارسال‌ها</h3>
    <button type="button" class="btn sm ghost" data-act="baleClearLog">🗑 پاک کردن</button></div>
    <div class="hscroll">${log.map(l =>
      `<div class="arow"><span style="font-size:1.2rem">${l.ok?'✅':'❌'}</span>
      <div style="flex:1"><b class="small">${esc(l.title||'پیام')}</b>
      <div class="small muted">${esc(l.to||'')} • ${jShort(l.date)}</div></div>
      <span class="chip">${l.type||'—'}</span></div>`).join('')}</div></div>`;
}

function baleSettingsView(cfg) {
  return `
  <div class="card mb">
    <h3 class="mb">🤖 تنظیمات ربات بله</h3>
    <div class="field"><label class="lbl">توکن ربات</label>
      <input class="input" id="baleToken" value="${esc(cfg.token||'')}" placeholder="از @BotFather بگیرید" dir="ltr"></div>
    <div class="field"><label class="lbl">شناسهٔ چت گروه کلاس</label>
      <input class="input" id="baleChatId" value="${esc(cfg.chatId||'')}" placeholder="-100123456789" dir="ltr"></div>
    <div class="row">
      <button type="button" class="btn" data-act="baleSaveCfg">💾 ذخیره</button>
      <button type="button" class="btn soft" data-act="baleTest">🧪 تست اتصال</button>
      <button type="button" class="btn ghost" data-act="baleClearCfg">🗑 پاک کردن</button>
    </div>
  </div>
  <div class="card">
    <h3 class="mb">📖 راهنمای ساخت ربات بله</h3>
    <div class="ins"><span class="ii">۱</span><span>در بله <b>@BotFather</b> را جستجو و <b>/newbot</b> بفرستید.</span></div>
    <div class="ins"><span class="ii">۲</span><span>نام و نام کاربری انتخاب کنید. <b>توکن</b> دریافت می‌شود.</span></div>
    <div class="ins"><span class="ii">۳</span><span>ربات را به گروه کلاس اضافه و ادمین کنید.</span></div>
    <div class="ins"><span class="ii">۴</span><span>آیدی عددی گروه را با @getids_bot بگیرید.</span></div>
  </div>`;
}

/* ---------- اکشن‌ها ---------- */
ACT.baleTab = el => { BUI.tab = el.dataset.tab; renderView(); };

ACT.baleSaveCfg = () => {
  const token = $('#baleToken')?.value.trim() || '';
  const chatId = $('#baleChatId')?.value.trim() || '';
  if (!token) return toast('توکن ربات را وارد کنید', 'err');
  setBaleCfg({ ...getBaleCfg(), token, chatId });
  toast('✅ تنظیمات بله ذخیره شد', 'ok');
  renderView();
};

ACT.baleClearCfg = () => {
  confirmDlg({ title: 'پاک کردن', body: 'تنظیمات بله پاک شود؟', okText: 'پاک کن', danger: true,
    onOk: () => { localStorage.removeItem('sh_bale_cfg'); toast('پاک شد', 'ok'); renderView(); } });
};

ACT.baleTest = async () => {
  const cfg = getBaleCfg();
  if (!cfg.token) return toast('ابتدا توکن را ذخیره کنید', 'err');
  toast('⏳ در حال تست…', 'info');
  try {
    const me = await BaleAPI.getMe(cfg.token);
    toast('✅ اتصال برقرار! ربات: ' + (me.first_name || me.username || ''), 'ok', null, 6000);
  } catch (e) { toast('❌ خطا: ' + e.message, 'err', null, 8000); }
};

ACT.baleClearLog = () => {
  localStorage.removeItem('sh_bale_log'); toast('تاریخچه پاک شد', 'ok'); renderView();
};

ACT.baleSendMsg = () => {
  const msg = $('#baleMsg')?.value.trim();
  if (!msg) return toast('متن پیام خالی است', 'err');
  baleSend(msg, null, { title: 'پیام سریع' });
};

ACT.baleSendMsgAll = () => {
  const msg = $('#baleMsg')?.value.trim();
  if (!msg) return toast('متن پیام خالی است', 'err');
  const students = getStudents();
  const targets = Object.values(students).filter(s => s.chatId);
  if (!targets.length) return toast('هیچ دانش‌آموزی در بله ثبت‌نام نکرده', 'err');
  confirmDlg({ title: 'ارسال به همه', body: `پیام به ${fa(targets.length)} دانش‌آموز فرستاده شود؟`, okText: 'ارسال',
    onOk: async () => {
      let ok = 0, fail = 0;
      for (const s of targets) {
        try { await BaleAPI.sendMessage(getBaleCfg().token, s.chatId, msg, { parseMode: 'HTML' }); ok++; }
        catch { fail++; }
        await new Promise(r => setTimeout(r, 300));
      }
      toast(`✅ ${fa(ok)} موفق` + (fail ? `، ${fa(fail)} ناموفق` : ''), fail ? 'err' : 'ok', null, 7000);
    }
  });
};

ACT.baleSendStu = async () => {
  const sid = $('#baleStuSel')?.value;
  if (!sid) return toast('یک دانش‌آموز انتخاب کنید', 'err');
  const text = buildMsgStudentReport(sid);
  const reg = getStudentBySid(sid);
  const chatId = reg?.chatId;
  if (chatId) {
    await baleSend(text, chatId, { title: 'کارنامهٔ دانش‌آموز', to: 'چت خصوصی' });
  } else {
    toast('این دانش‌آموز در بله ثبت‌نام نکرده. به گروه کلاس فرستاده شد.', 'info');
    await baleSend(text, null, { title: 'کارنامهٔ دانش‌آموز' });
  }
};

ACT.baleSendDaily = () => baleSend(buildMsgDaily(), null, { title: 'گزارش حضور روزانه' });
ACT.baleSendWeekly = () => baleSend(buildMsgWeekly(), null, { title: 'گزارش هفتگی' });
ACT.baleSendCombo = () => baleSend(buildMsgDaily() + '\n\n' + buildMsgWeekly(), null, { title: 'گزارش ترکیبی' });

/* ---------- ارسال خودکار شخصی ---------- */
async function sendStudentAbsence(sid) {
  const reg = getStudentBySid(sid);
  if (!reg) return;
  const text = buildMsgAbsence(sid);
  if (text) await baleSend(text, reg.chatId, { title: 'غیبت به دانش‌آموز', to: reg.name });
}

async function sendStudentLowGrade(sid, sub, levelLabel) {
  const reg = getStudentBySid(sid);
  if (!reg) return;
  const text = buildMsgLowGrade(sid, sub, levelLabel);
  if (text) await baleSend(text, reg.chatId, { title: 'نمرهٔ پایین به دانش‌آموز', to: reg.name });
}

/* ---------- هوک برای ارسال خودکار ---------- */
const baseSend = window.send;
window.send = async function (type, payload, patch, opts) {
  const result = await baseSend.call(this, type, payload, patch, opts);
  const cfg = getAutoCfg();
  if (!cfg.enabled || !S() || !SESS) return result;

  // بعد از ثبت حضور
  if (type === 'att.set' && cfg.dailyAttendance && payload.status === 'absent' && cfg.sendToStudent) {
    await sendStudentAbsence(payload.sid);
  }

  // بعد از ثبت نمرهٔ پایین
  if (type === 'grade.set' && cfg.gradeAlert && payload.value != null) {
    const level = C.levelFor(S(), payload.value);
    if (level && level.key === 'needs' && cfg.sendToStudent) {
      await sendStudentLowGrade(payload.sid, payload.sub, level.label);
    }
  }

  return result;
};

/* ---------- تنظیمات خودکار ---------- */
const AUTO_KEY = 'sh_bale_auto_cfg';
function getAutoCfg() {
  const defaults = {
    enabled: true, dailyAttendance: true, absentAlert: true,
    weeklyReport: true, gradeAlert: true, disciplineAlert: true,
    sendToStudent: true, sendToParents: false
  };
  try { return Object.assign({}, defaults, JSON.parse(localStorage.getItem(AUTO_KEY) || '{}')); }
  catch { return defaults; }
}
function saveAutoCfg(cfg) { localStorage.setItem(AUTO_KEY, JSON.stringify(cfg)); }

const AUTO_LOG_KEY = 'sh_bale_auto_log';
function getAutoLog() { try { return JSON.parse(localStorage.getItem(AUTO_LOG_KEY) || '[]'); } catch { return []; } }
function clearAutoLog() { localStorage.removeItem(AUTO_LOG_KEY); }

CHG.baleAutoBool = el => {
  const cfg = getAutoCfg();
  cfg[el.dataset.k] = el.checked;
  saveAutoCfg(cfg);
  toast('تنظیم ذخیره شد', 'ok', null, 1500);
};

ACT.baleAutoTest = async el => {
  const kind = el.dataset.kind;
  const cfg = getBaleCfg();
  if (!cfg.token) return toast('ربات تنظیم نشده', 'err');
  let text = '';
  if (kind === 'daily') text = buildMsgDaily();
  else if (kind === 'weekly') text = buildMsgWeekly();
  else if (kind === 'student') {
    const first = S().students[0];
    text = first ? buildMsgStudentReport(first.id) : 'دانش‌آموزی نیست';
  }
  else if (kind === 'absence') {
    const first = S().students[0];
    text = first ? buildMsgAbsence(first.id) : '';
  }
  try {
    await BaleAPI.sendMessage(cfg.token, cfg.chatId, text, { parseMode: 'HTML' });
    toast('✅ پیام تست ارسال شد', 'ok');
  } catch (e) { toast('❌ خطا: ' + e.message, 'err'); }
};

ACT.baleAutoClearLog = () => { clearAutoLog(); toast('پاک شد', 'ok'); renderView(); };

ACT.baleRemoveStu = el => {
  const sid = el.dataset.sid;
  const map = getStudents();
  const key = Object.keys(map).find(k => map[k].sid === sid);
  if (key) { delete map[key]; saveStudents(map); toast('حذف شد', 'ok'); renderView(); }
};

ACT.baleSendInvite = el => {
  const sid = el.dataset.sid;
  const s = C.stuById(S(), sid);
  const cfg = getBaleCfg();
  if (!cfg.token || !cfg.chatId) return toast('ربات تنظیم نشده', 'err');
  const text = `👋 سلام ${s.name}!\n\nبرای دریافت پیام‌های مهم کلاس در بله:\n1️⃣ ربات را باز کن: @YourBotUsername\n2️⃣ پیام بفرست: /register ${s.code}\n\n🤖 سامانهٔ مدیریت کلاس`;
  baleSend(text, cfg.chatId, { title: 'دعوت‌نامه ثبت‌نام', to: 'گروه کلاس' });
};

ACT.baleOpenRegCode = () => {
  const st = S();
  const lines = st.students.map(s => `${s.name}: ${s.code}`).join('\n');
  navigator.clipboard?.writeText(lines);
  toast('📋 کدهای ثبت‌نام کپی شد', 'ok');
};

/* ---------- هوک ثبت‌نام دانش‌آموز (شبیه‌سازی) ---------- */
// در نسخهٔ واقعی با سرور، این بخش از طریق webhook بله پیاده می‌شود
// برای نسخهٔ لوکال، یک فیلد برای وارد کردن دستی کد می‌دهیم

/* ---------- نصب در منو ---------- */
const _nav = navItems, _rv = renderView;
navItems = function () {
  const items = _nav();
  try {
    if (isT() && !items.some(x => x[0] === 'bale')) {
      const i = items.findIndex(x => x[0] === 'news');
      items.splice(i > -1 ? i + 1 : items.length, 0, ['bale', '📱', 'پیام‌رسان بله']);
    }
  } catch (e) {}
  return items;
};
renderView = function () {
  try {
    if (UI.section === 'bale' && isT()) {
      document.getElementById('view').innerHTML = '<div class="ve">' + baleView() + '</div>';
      return;
    }
  } catch (e) { console.error('bale view', e); }
  return _rv();
};

try { if (S() && SESS) render(true); } catch (e) {}
})();
