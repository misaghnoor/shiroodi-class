/* bale.js — رابط کاربری ارسال پیام به بله + ارسال خودکار پیام‌های مهم */
(function () {
'use strict';
const C = globalThis.ClassCore;
if (!C || typeof navItems !== 'function') return;

const fa = C.fa, esc = C.esc, faNum = C.faNum, jShort = C.jShort, todayISO = C.todayISO, jLabel = C.jLabel, weekDay = C.weekDay;

/* تابع محلی — چون در ClassCore نیست */
function shiftISO(iso, days) {
  const d = C.isoToDate(iso);
  d.setDate(d.getDate() + days);
  return C.dateToISO(d);
}

/* ---------- وضعیت محلی ---------- */
const BUI = { tab: 'send', selStu: '', selNews: '', sending: false };

/* ---------- تنظیمات ارسال خودکار ---------- */
const AUTO_KEY = 'sh_bale_auto_cfg';
function getAutoCfg() {
  const defaults = {
    enabled: true,
    dailyAttendance: true,       // گزارش حضور روزانه به معلم
    absentAlert: true,           // هشدار غیبت متوالی
    absentAlertDays: 2,          // چند روز غیبت = هشدار
    weeklyReport: true,          // گزارش هفتگی
    weeklyReportDay: 6,          // روز هفته (شنبه=1 ... پنجشنبه=6)
    gradeAlert: true,            // نمرهٔ پایین (نیاز به تلاش)
    disciplineAlert: true,       // رویداد انضباطی منفی
    quizReminder: true,          // یادآوری آزمون
    quizReminderHours: 24,       // چند ساعت قبل
    welcomeNew: false,           // خوش‌آمدگویی (اختیاری)
    /* گیرندگان */
    sendToTeacher: true,
    sendToPrincipal: false,
    principalChatId: '',
    sendToParents: true
  };
  try { return Object.assign({}, defaults, JSON.parse(localStorage.getItem(AUTO_KEY) || '{}')); }
  catch { return defaults; }
}
function saveAutoCfg(cfg) { localStorage.setItem(AUTO_KEY, JSON.stringify(cfg)); }

/* ---------- لاگ ارسال‌های خودکار ---------- */
const AUTO_LOG_KEY = 'sh_bale_auto_log';
function getAutoLog() { try { return JSON.parse(localStorage.getItem(AUTO_LOG_KEY) || '[]'); } catch { return []; } }
function addAutoLog(entry) {
  const log = getAutoLog();
  log.unshift({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: new Date().toISOString(), date: todayISO(), ...entry });
  if (log.length > 100) log.length = 100;
  localStorage.setItem(AUTO_LOG_KEY, JSON.stringify(log));
}
function clearAutoLog() { localStorage.removeItem(AUTO_LOG_KEY); }

/* ---------- کنترل deduplication (جلوگیری از ارسال تکراری) ---------- */
const SENT_KEY = 'sh_bale_auto_sent';
function getSentKeys() { try { return JSON.parse(localStorage.getItem(SENT_KEY) || '{}'); } catch { return {}; } }
function markSent(key) { const s = getSentKeys(); s[key] = Date.now(); localStorage.setItem(SENT_KEY, JSON.stringify(s)); }
function isSent(key, maxAgeMs = 0) { const s = getSentKeys(); if (!s[key]) return false; if (maxAgeMs > 0 && Date.now() - s[key] > maxAgeMs) { delete s[key]; localStorage.setItem(SENT_KEY, JSON.stringify(s)); return false; } return true; }

/* ---------- ساخت پیام‌های خودکار ---------- */
function buildDailyAttendance() {
  const st = S(), today = todayISO();
  const rec = st.attendance?.[today] || {};
  let pr = 0, la = 0, ab = 0, ex = 0;
  Object.values(rec).forEach(v => {
    if (v === 'present') pr++; else if (v === 'late') la++;
    else if (v === 'absent') ab++; else if (v === 'excused') ex++;
  });
  const tot = Object.keys(rec).length, rate = tot ? Math.round((pr + la) / tot * 100) : 0;
  const absentNames = Object.entries(rec)
    .filter(([, v]) => v === 'absent')
    .map(([sid]) => C.stuById(st, sid)?.name).filter(Boolean);

  let txt = `📅 <b>گزارش حضور روزانه</b>\n`;
  txt += `🏫 ${st.meta.school} — ${st.meta.className}\n`;
  txt += `📆 ${jLabel(today)} (${weekDay(today)})\n\n`;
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

function buildAbsentAlert(absentMap) {
  const st = S();
  let txt = `🚨 <b>هشدار غیبت متوالی</b>\n`;
  txt += `🏫 ${st.meta.school} — ${st.meta.className}\n`;
  txt += `📆 ${jLabel(todayISO())}\n\n`;
  txt += `دانش‌آموزان زیر بیش از حد مجاز غیبت داشته‌اند:\n\n`;
  Object.entries(absentMap).forEach(([sid, count]) => {
    const s = C.stuById(st, sid);
    if (s) txt += `⚠️ <b>${s.name}</b>: ${fa(count)} روز غیبت متوالی\n`;
  });
  txt += `\nلطفاً پیگیری کنید.`;
  return txt;
}

function buildWeeklyReport() {
  const st = S();
  const today = todayISO();
  const weekStart = C.shiftISO(today, -6);
  const days = Object.keys(st.attendance || {}).filter(d => d >= weekStart && d <= today).sort();
  let totalPr = 0, totalDays = 0;
  days.forEach(d => {
    const rec = st.attendance[d] || {};
    Object.values(rec).forEach(v => {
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
  txt += `📝 تعداد ارزشیابی: <b>${fa(st.assessments.length)}</b>\n`;
  txt += `⭐ رویدادهای انضباطی: <b>${fa((st.discipline || []).length)}</b>\n`;
  if (top.length) {
    txt += `\n🏆 <b>برترین‌های هفته:</b>\n`;
    top.forEach((s, i) => txt += `${['🥇', '🥈', '🥉'][i]} <b>${s.name}</b> — میانگین ${faNum(s.avg / C.LMAX(st) * 20)}\n`);
  }
  txt += `\n🤖 ارسال خودکار سامانه`;
  return txt;
}

function buildDisciplineAlert(event) {
  const st = S();
  const s = C.stuById(st, event.sid);
  let txt = `⚠️ <b>رویداد انضباطی ثبت شد</b>\n`;
  txt += `🏫 ${st.meta.school}\n`;
  txt += `👤 <b>${s?.name || '—'}</b>\n`;
  txt += `📅 ${jLabel(event.date)}\n`;
  txt += `📝 ${event.reason}\n`;
  txt += `💰 امتیاز: ${event.points > 0 ? '+' : ''}${fa(event.points)}\n`;
  txt += `\n🤖 ارسال خودکار`;
  return txt;
}

function buildGradeAlert(item) {
  const st = S();
  let txt = `📉 <b>هشدار نمرهٔ پایین</b>\n`;
  txt += `🏫 ${st.meta.school} — ${st.meta.className}\n\n`;
  txt += `⚠️ <b>${item.name}</b> در ${item.subject}: ${item.level}\n\n`;
  txt += `لطفاً رسیدگی کنید.`;
  return txt;
}

function buildQuizReminder(quiz) {
  const st = S();
  let txt = `🧠 <b>یادآوری آزمون</b>\n`;
  txt += `🏫 ${st.meta.school} — ${st.meta.className}\n\n`;
  txt += `📝 <b>${quiz.title}</b>\n`;
  txt += `📅 ${jLabel(C.iranISO(new Date(quiz.startAt)))}\n`;
  txt += `🕐 ساعت ${C.iranHM(new Date(quiz.startAt)).join(':')}\n`;
  txt += `⏱ مدت: ${fa(quiz.durationMin)} دقیقه\n`;
  txt += `📚 تعداد سؤال: ${fa(quiz.questions.length)}\n`;
  if (quiz.negative) txt += `⚠️ نمرهٔ منفی دارد\n`;
  txt += `\nلطفاً آماده باشید. 📖`;
  return txt;
}

/* ---------- ارسال پیام خودکار ---------- */
async function autoSend(text, chatId, title, type = 'متن') {
  const cfg = getBaleCfg();
  if (!cfg.token || !chatId) return false;
  try {
    await BaleAPI.sendMessage(cfg.token, chatId, text, { parseMode: 'HTML' });
    addAutoLog({ type: 'ok', title, to: chatId, kind: type, text: text.slice(0, 80) + '…' });
    return true;
  } catch (e) {
    addAutoLog({ type: 'error', title, to: chatId, kind: type, error: e.message });
    return false;
  }
}

/* ---------- موتور بررسی خودکار ---------- */
let lastState = null;
function checkAutoEvents() {
  if (!S() || !SESS || !isT()) return;
  const cfg = getAutoCfg();
  if (!cfg.enabled) return;
  const baleCfg = getBaleCfg();
  if (!baleCfg.token) return;
  const st = S();
  const today = todayISO();

  /* ۱. گزارش حضور روزانه (فقط بعد از ثبت حضور امروز) */
  if (cfg.dailyAttendance && cfg.sendToTeacher && baleCfg.chatId) {
    const day = st.attendance?.[today];
    if (day && Object.keys(day).length > 0) {
      const sentKey = 'att:' + today;
      if (!isSent(sentKey, 24 * 3600 * 1000)) {
        markSent(sentKey);
        autoSend(buildDailyAttendance(), baleCfg.chatId, 'حضور روزانه');
      }
    }
  }

  /* ۲. هشدار غیبت متوالی */
  if (cfg.absentAlert && cfg.sendToTeacher && baleCfg.chatId) {
    const sentKey = 'absent:' + today;
    if (!isSent(sentKey, 24 * 3600 * 1000)) {
      const absentMap = {};
      st.students.forEach(s => {
        let count = 0, d = today;
        for (let i = 0; i < 30; i++) {
          const v = st.attendance?.[d]?.[s.id];
          if (v === 'absent') count++;
          else if (v && v !== 'excused') break;
          d = C.shiftISO(d, -1);
        }
        if (count >= cfg.absentAlertDays) absentMap[s.id] = count;
      });
      if (Object.keys(absentMap).length > 0) {
        markSent(sentKey);
        autoSend(buildAbsentAlert(absentMap), baleCfg.chatId, 'هشدار غیبت متوالی');
      }
    }
  }

  /* ۳. گزارش هفتگی */
  if (cfg.weeklyReport && cfg.sendToTeacher && baleCfg.chatId) {
    const dow = (C.isoToDate(today).getUTCDay() + 1) % 7; // شنبه=0، پنج‌شنبه=5
    // تبدیل به 1-based: شنبه=1 ... پنجشنبه=6
    const dowLocal = dow + 1;
    if (dowLocal === cfg.weeklyReportDay) {
      const sentKey = 'weekly:' + today;
      if (!isSent(sentKey, 7 * 24 * 3600 * 1000)) {
        markSent(sentKey);
        autoSend(buildWeeklyReport(), baleCfg.chatId, 'گزارش هفتگی');
        /* ارسال به مدیر اگر فعال باشد */
        if (cfg.sendToPrincipal && cfg.principalChatId) {
          autoSend(buildWeeklyReport(), cfg.principalChatId, 'گزارش هفتگی (مدیر)');
        }
      }
    }
  }

  /* ۴. یادآوری آزمون */
  if (cfg.quizReminder) {
    const now = Date.now();
    (st.quizzes || []).forEach(q => {
      const start = new Date(q.startAt).getTime();
      const diff = start - now;
      const hours = diff / 3600000;
      if (hours > 0 && hours <= cfg.quizReminderHours) {
        const sentKey = 'quiz:' + q.id;
        if (!isSent(sentKey, 24 * 3600 * 1000)) {
          markSent(sentKey);
          if (cfg.sendToTeacher && baleCfg.chatId) {
            autoSend(buildQuizReminder(q), baleCfg.chatId, 'یادآوری آزمون: ' + q.title);
          }
          if (cfg.sendToParents) {
            st.students.forEach(s => {
              const pc = baleCfg['stu_' + s.id];
              if (pc) autoSend(buildQuizReminder(q), pc, 'یادآوری آزمون برای ولیِ ' + s.name);
            });
          }
        }
      }
    });
  }
}

/* ---------- بررسی رویدادهای آنی (anضباط/نمره) ---------- */
let prevDisciplineLen = -1;
let prevGradesHash = '';

function checkInstantEvents() {
  if (!S() || !SESS || !isT()) return;
  const cfg = getAutoCfg();
  if (!cfg.enabled) return;
  const baleCfg = getBaleCfg();
  if (!baleCfg.token) return;
  const st = S();

  /* ۵. رویداد انضباطی منفی جدید */
  if (cfg.disciplineAlert) {
    const curLen = (st.discipline || []).length;
    if (prevDisciplineLen >= 0 && curLen > prevDisciplineLen) {
      const newest = [...st.discipline].sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
      if (newest && newest.points < 0) {
        const sentKey = 'disc:' + newest.id;
        if (!isSent(sentKey)) {
          markSent(sentKey);
          if (cfg.sendToTeacher && baleCfg.chatId) {
            autoSend(buildDisciplineAlert(newest), baleCfg.chatId, 'رویداد انضباطی');
          }
          if (cfg.sendToParents) {
            const pc = baleCfg['stu_' + newest.sid];
            if (pc) autoSend(buildDisciplineAlert(newest), pc, 'رویداد انضباطی برای ولی');
          }
        }
      }
    }
    prevDisciplineLen = curLen;
  }

  /* ۶. نمرهٔ پایین جدید (نیاز به تلاش) */
  if (cfg.gradeAlert) {
    const hash = JSON.stringify(st.grades).length; // proxy ساده
    if (prevGradesHash && hash !== prevGradesHash) {
      // بررسی آخرین نمرات برای نمرات پایین
      for (const aid in st.grades) {
        for (const sub in st.grades[aid]) {
          for (const sid in st.grades[aid][sub]) {
            const g = st.grades[aid][sub][sid];
            const l = C.levelFor(st, g);
            if (l && l.key === 'needs') {
              const sentKey = 'grade:' + aid + ':' + sub + ':' + sid;
              if (!isSent(sentKey)) {
                markSent(sentKey);
                const s = C.stuById(st, sid);
                const item = { name: s?.name || '—', subject: sub, level: l.label };
                if (cfg.sendToTeacher && baleCfg.chatId) {
                  autoSend(buildGradeAlert(item), baleCfg.chatId, 'نمرهٔ پایین: ' + s?.name);
                }
                if (cfg.sendToParents) {
                  const pc = baleCfg['stu_' + sid];
                  if (pc) autoSend(buildGradeAlert(item), pc, 'نمرهٔ پایین برای ولی');
                }
              }
            }
          }
        }
      }
    }
    prevGradesHash = hash;
  }
}

/* ---------- نمای ارسال خودکار ---------- */
function baleAutoView() {
  const cfg = getAutoCfg();
  const log = getAutoLog().slice(0, 40);
  const sent = log.filter(l => l.type === 'ok').length;
  const failed = log.filter(l => l.type === 'error').length;
  const baleCfg = getBaleCfg();
  const baleReady = !!baleCfg.token;
  const days = [['1', 'شنبه'], ['2', 'یک‌شنبه'], ['3', 'دوشنبه'], ['4', 'سه‌شنبه'], ['5', 'چهارشنبه'], ['6', 'پنج‌شنبه'], ['7', 'جمعه']];

  return `
  ${!baleReady ? `<div class="card mb" style="border-color:var(--warn);background:color-mix(in srgb,var(--warn) 8%,var(--surface))">
    <div class="row"><span style="font-size:1.4rem">⚠️</span><div style="flex:1"><b>ربات بله تنظیم نشده است</b><div class="small muted">ابتدا از تب «⚙️ تنظیمات» توکن و شناسهٔ چت را وارد کنید.</div></div>
    <button type="button" class="btn sm" data-act="baleTab" data-tab="settings">رفتن به تنظیمات</button></div></div>` : ''}

  <div class="grid g4 stagger mb">
    <div class="card stat"><span class="si" style="background:linear-gradient(135deg,${cfg.enabled?'#16a34a':'#7b7261'},${cfg.enabled?'#84cc16':'#9aa0a6'})">${cfg.enabled?'🟢':'⚪'}</span><div><b>${cfg.enabled?'فعال':'غیرفعال'}</b><span>وضعیت ارسال خودکار</span></div></div>
    <div class="card stat"><span class="si" style="background:linear-gradient(135deg,#16a34a,#84cc16)">✅</span><div><b>${fa(sent)}</b><span>پیام موفق</span></div></div>
    <div class="card stat"><span class="si" style="background:linear-gradient(135deg,#e11d48,#f59e0b)">❌</span><div><b>${fa(failed)}</b><span>ناموفق</span></div></div>
    <div class="card stat"><span class="si" style="background:linear-gradient(135deg,#7c3aed,#0ea5e9)">🕒</span><div><b style="font-size:.95rem">${log[0] ? jShort(log[0].date) : '—'}</b><span>آخرین ارسال</span></div></div>
  </div>

  <div class="grid g2" style="align-items:start">
    <div class="card">
      <div class="spread mb"><h3>⚙️ تنظیمات ارسال خودکار</h3>
        <span class="switch"><input type="checkbox" ${cfg.enabled?'checked':''} data-chg="baleAutoBool" data-k="enabled"><i></i></span></div>

      <div class="srow">
        <div><span class="sl">📅 گزارش حضور روزانه</span><span class="ss">بعد از ثبت حضور، به گروه کلاس فرستاده شود</span></div>
        <span class="switch"><input type="checkbox" ${cfg.dailyAttendance?'checked':''} data-chg="baleAutoBool" data-k="dailyAttendance"><i></i></span>
      </div>
      <div class="srow">
        <div><span class="sl">🚨 هشدار غیبت متوالی</span><span class="ss">اگر دانش‌آموز چند روز پشت سر هم غایب بود</span></div>
        <span class="switch"><input type="checkbox" ${cfg.absentAlert?'checked':''} data-chg="baleAutoBool" data-k="absentAlert"><i></i></span>
      </div>
      ${cfg.absentAlert ? `<div class="field mt"><label class="lbl">حداقل تعداد روز غیبت برای هشدار</label>
        <select class="select" data-chg="baleAutoNum" data-k="absentAlertDays" style="max-width:120px">
          <option value="2" ${cfg.absentAlertDays===2?'selected':''}>۲ روز</option>
          <option value="3" ${cfg.absentAlertDays===3?'selected':''}>۳ روز</option>
          <option value="5" ${cfg.absentAlertDays===5?'selected':''}>۵ روز</option>
        </select></div>` : ''}
      <div class="srow">
        <div><span class="sl">📊 گزارش هفتگی کلاس</span><span class="ss">آمار هفته در روز مشخص فرستاده شود</span></div>
        <span class="switch"><input type="checkbox" ${cfg.weeklyReport?'checked':''} data-chg="baleAutoBool" data-k="weeklyReport"><i></i></span>
      </div>
      ${cfg.weeklyReport ? `<div class="field mt"><label class="lbl">روز ارسال گزارش هفتگی</label>
        <select class="select" data-chg="baleAutoNum" data-k="weeklyReportDay" style="max-width:140px">
          ${days.map(([v,l])=>`<option value="${v}" ${cfg.weeklyReportDay===+v?'selected':''}>${l}</option>`).join('')}
        </select></div>` : ''}
      <div class="srow">
        <div><span class="sl">📉 هشدار نمرهٔ پایین</span><span class="ss">وقتی «نیاز به تلاش» ثبت شود</span></div>
        <span class="switch"><input type="checkbox" ${cfg.gradeAlert?'checked':''} data-chg="baleAutoBool" data-k="gradeAlert"><i></i></span>
      </div>
      <div class="srow">
        <div><span class="sl">⚠️ هشدار رویداد انضباطی</span><span class="ss">وقتی امتیاز منفی ثبت شود</span></div>
        <span class="switch"><input type="checkbox" ${cfg.disciplineAlert?'checked':''} data-chg="baleAutoBool" data-k="disciplineAlert"><i></i></span>
      </div>
      <div class="srow">
        <div><span class="sl">🧠 یادآوری آزمون</span><span class="ss">قبل از شروع آزمون به معلم و والدین</span></div>
        <span class="switch"><input type="checkbox" ${cfg.quizReminder?'checked':''} data-chg="baleAutoBool" data-k="quizReminder"><i></i></span>
      </div>
      ${cfg.quizReminder ? `<div class="field mt"><label class="lbl">چند ساعت قبل یادآوری شود؟</label>
        <select class="select" data-chg="baleAutoNum" data-k="quizReminderHours" style="max-width:120px">
          <option value="1" ${cfg.quizReminderHours===1?'selected':''}>۱ ساعت</option>
          <option value="6" ${cfg.quizReminderHours===6?'selected':''}>۶ ساعت</option>
          <option value="12" ${cfg.quizReminderHours===12?'selected':''}>۱۲ ساعت</option>
          <option value="24" ${cfg.quizReminderHours===24?'selected':''}>۲۴ ساعت</option>
        </select></div>` : ''}
    </div>

    <div class="card">
      <h3 class="mb">👥 گیرندگان پیام</h3>
      <div class="srow">
        <div><span class="sl">👨‍🏫 ارسال به گروه کلاس (معلم)</span><span class="ss">همهٔ پیام‌ها به چت اصلی کلاس</span></div>
        <span class="switch"><input type="checkbox" ${cfg.sendToTeacher?'checked':''} data-chg="baleAutoBool" data-k="sendToTeacher"><i></i></span>
      </div>
      <div class="srow">
        <div><span class="sl">🏛️ ارسال به مدیر</span><span class="ss">گزارش‌ها به مدیر مدرسه هم فرستاده شوند</span></div>
        <span class="switch"><input type="checkbox" ${cfg.sendToPrincipal?'checked':''} data-chg="baleAutoBool" data-k="sendToPrincipal"><i></i></span>
      </div>
      ${cfg.sendToPrincipal ? `<div class="field mt"><label class="lbl">شناسهٔ چت مدیر</label>
        <input class="input" value="${esc(cfg.principalChatId)}" data-inp="baleAutoText" data-k="principalChatId" placeholder="-1001234567890" dir="ltr"></div>` : ''}
      <div class="srow">
        <div><span class="sl">👪 ارسال به والدین</span><span class="ss">پیام‌های مربوط به هر دانش‌آموز به ولی او</span></div>
        <span class="switch"><input type="checkbox" ${cfg.sendToParents?'checked':''} data-chg="baleAutoBool" data-k="sendToParents"><i></i></span>
      </div>
      <p class="small muted mt">💡 برای ارسال به والدین، از تب «⚙️ تنظیمات» شناسهٔ چت ولیِ هر دانش‌آموز را وارد کنید.</p>

      <div class="divider"></div>
      <h3 class="mb">🧪 تست پیام‌ها</h3>
      <div class="grid" style="gap:6px;grid-template-columns:1fr 1fr">
        <button type="button" class="btn sm soft" data-act="baleAutoTest" data-kind="attendance">📅 تست حضور</button>
        <button type="button" class="btn sm soft" data-act="baleAutoTest" data-kind="weekly">📊 تست هفتگی</button>
        <button type="button" class="btn sm soft" data-act="baleAutoTest" data-kind="absent">🚨 تست غیبت</button>
        <button type="button" class="btn sm soft" data-act="baleAutoTest" data-kind="quiz">🧠 تست آزمون</button>
      </div>
      <div class="divider"></div>
      <button type="button" class="btn sm ghost" data-act="baleAutoClearLog" style="width:100%">🗑️ پاک کردن تاریخچه</button>
    </div>
  </div>

  <div class="card mt">
    <div class="spread mb"><h3>📜 تاریخچهٔ ارسال‌های خودکار</h3><span class="chip acc">${fa(getAutoLog().length)} پیام</span></div>
    ${log.length ? `<div class="hscroll" style="max-height:400px">${log.map(l => `
      <div class="arow">
        <span>${l.type==='ok'?'✅':'❌'}</span>
        <div style="flex:1">
          <b class="small">${esc(l.title || 'پیام خودکار')}</b>
          <div class="small muted">${esc(l.text || '')}${l.error ? ' — ' + esc(l.error) : ''}</div>
        </div>
        <span class="chip">${jShort(l.date)} ${new Date(l.at).toLocaleTimeString('fa-IR',{hour:'2-digit',minute:'2-digit'})}</span>
      </div>`).join('')}</div>` :
      `<div class="empty"><span class="ei">📭</span><h3>هنوز پیامی ارسال نشده</h3><p class="small">پس از فعال‌سازی و ثبت رویدادهای مربوطه، پیام‌ها خودکار فرستاده می‌شوند.</p></div>`}
  </div>`;
}

/* ---------- نمای اصلی بله ---------- */
function baleView() {
  const cfg = getBaleCfg();
  const connected = !!cfg.token;
  const autoCfg = getAutoCfg();
  const tabs = [
    ['send', '📨 ارسال پیام'],
    ['reports', '📊 گزارش‌ها'],
    ['autonotify', `🤖 ارسال خودکار${autoCfg.enabled?' <span class="chip" style="color:#16a34a;font-size:.6rem">فعال</span>':''}`],
    ['history', '📜 تاریخچه'],
    ['settings', '⚙️ تنظیمات']
  ];

  return `
  <div class="page-head spread">
    <div>
      <h1>📱 پیام‌رسان بله</h1>
      <p>ارسال گزارش، کارنامه و اطلاعیه به گروه یا اولیا + ارسال خودکار پیام‌های مهم</p>
    </div>
    <div class="row">
      <span class="badge" style="background:${connected?'var(--ok)':'var(--err)'};color:#fff;font-size:.8rem;padding:6px 14px">
        ${connected ? '🟢 متصل به بله' : '🔴 تنظیم نشده'}
      </span>
    </div>
  </div>
  <div class="tabs">
    ${tabs.map(([k, l]) => `<button type="button" class="${BUI.tab===k?'on':''}" data-act="baleTab" data-tab="${k}">${l}</button>`).join('')}
  </div>
  <div id="baleBody">${
    BUI.tab === 'send' ? baleSend(cfg) :
    BUI.tab === 'reports' ? baleReports(cfg) :
    BUI.tab === 'autonotify' ? baleAutoView() :
    BUI.tab === 'history' ? baleHistory() :
    baleSettings(cfg)
  }</div>`;
}

/* ---------- بقیه نماها همان قبل ---------- */
function baleSend(cfg) {
  const st = S();
  if (!cfg.token) return `<div class="card">${empty('🔑', 'ابتدا ربات بله را تنظیم کنید', 'از تب تنظیمات، توکن ربات و شناسهٔ چت را وارد کنید.', '<button type="button" class="btn" data-act="baleTab" data-tab="settings">⚙️ رفتن به تنظیمات</button>')}</div>`;

  return `
  <div class="grid g2" style="align-items:start">
    <div class="card">
      <h3 class="mb">📝 پیام سریع</h3>
      <div class="field">
        <label class="lbl">متن پیام</label>
        <textarea class="input" id="baleMsg" rows="5" placeholder="متن پیام خود را بنویسید…"></textarea>
      </div>
      <div class="row">
        <button type="button" class="btn" data-act="baleSendMsg">📨 ارسال پیام</button>
        <button type="button" class="btn ghost" data-act="baleSendMsgAll">📢 ارسال به همه</button>
      </div>
    </div>

    <div class="card">
      <h3 class="mb">📢 ارسال خبر</h3>
      <div class="field">
        <label class="lbl">انتخاب خبر</label>
        <select class="select" id="baleNewsSel">
          <option value="">— انتخاب کنید —</option>
          ${(st.news||[]).map(n=>`<option value="${n.id}">${esc(n.title)}</option>`).join('')}
        </select>
      </div>
      <button type="button" class="btn soft" data-act="baleSendNews" style="width:100%">📢 ارسال خبر به بله</button>
    </div>
  </div>

  <div class="card mt">
    <h3 class="mb">👦 ارسال کارنامهٔ دانش‌آموز</h3>
    <div class="grid g2" style="align-items:start">
      <div>
        <div class="field">
          <label class="lbl">دانش‌آموز</label>
          <select class="select" id="baleStuSel">
            <option value="">— انتخاب کنید —</option>
            ${st.students.map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label class="lbl">نوع ارسال</label>
          <select class="select" id="baleStuType">
            <option value="text">📝 متن</option>
            <option value="image">🖼️ عکس کارنامه</option>
            <option value="both">📎 متن + عکس</option>
          </select>
        </div>
        <button type="button" class="btn" data-act="baleSendStu" style="width:100%">📤 ارسال کارنامه</button>
      </div>
      <div class="small muted" style="line-height:2.2">
        💡 <b>راهنما:</b><br>
        • <b>متن:</b> گزارش متنی کارنامه ارسال می‌شود.<br>
        • <b>عکس:</b> تصویر گرافیکی کارنامه ارسال می‌شود.<br>
        • <b>متن + عکس:</b> هر دو ارسال می‌شود.<br>
        • برای ارسال به ولیِ هر دانش‌آموز، شناسهٔ چت او را در تنظیمات وارد کنید.
      </div>
    </div>
  </div>`;
}

function baleReports(cfg) {
  if (!cfg.token) return `<div class="card">${empty('🔑', 'ابتدا ربات بله را تنظیم کنید', '')}</div>`;
  const st = S();
  const today = todayISO();
  const hasAtt = !!st.attendance?.[today];

  return `
  <div class="grid g3 stagger">
    <div class="card stat" style="--i:0">
      <span class="si" style="background:linear-gradient(135deg,#16a34a,#84cc16)">📅</span>
      <div><b>حضور امروز</b><span>ارسال گزارش حضور و غیاب امروز</span></div>
      <button type="button" class="btn sm soft mt" data-act="baleSendAtt" style="width:100%">📤 ارسال</button>
    </div>
    <div class="card stat" style="--i:1">
      <span class="si" style="background:linear-gradient(135deg,#0d9488,#1d4ed8)">📊</span>
      <div><b>گزارش کلی کلاس</b><span>آمار کلی، میانگین دروس و برترین‌ها</span></div>
      <button type="button" class="btn sm soft mt" data-act="baleSendClass" style="width:100%">📤 ارسال</button>
    </div>
    <div class="card stat" style="--i:2">
      <span class="si" style="background:linear-gradient(135deg,#7c3aed,#0ea5e9)">📋</span>
      <div><b>گزارش ترکیبی</b><span>ترکیب حضور و گزارش کلی</span></div>
      <button type="button" class="btn sm soft mt" data-act="baleSendCombo" style="width:100%">📤 ارسال</button>
    </div>
  </div>
  ${!hasAtt ? '<div class="card mt" style="border-color:var(--warn)"><b>⚠️</b> <span class="small">حضور امروز هنوز ثبت نشده است.</span></div>' : ''}`;
}

function baleHistory() {
  const log = getBaleLog();
  if (!log.length) return `<div class="card">${empty('📭', 'پیامی ارسال نشده', 'اولین پیام خود را از تب ارسال بفرستید.')}</div>`;

  return `
  <div class="card" style="padding:6px 0">
    <div class="spread" style="padding:12px 16px">
      <h3>📜 تاریخچهٔ ارسال‌ها</h3>
      <button type="button" class="btn sm ghost" data-act="baleClearLog">🗑 پاک کردن</button>
    </div>
    <div class="hscroll">
      ${log.map(l => `
      <div class="arow">
        <span style="font-size:1.2rem">${l.ok?'✅':'❌'}</span>
        <div style="flex:1">
          <b class="small">${esc(l.title||'پیام')}</b>
          <div class="small muted">${esc(l.to||'')} • ${jShort(l.date)}${l.error?' • '+esc(l.error):''}</div>
        </div>
        <span class="chip">${l.type||'—'}</span>
      </div>`).join('')}
    </div>
  </div>`;
}

function baleSettings(cfg) {
  const st = S();
  return `
  <div class="grid g2" style="align-items:start">
    <div class="card">
      <h3 class="mb">🤖 تنظیمات ربات بله</h3>
      <div class="field">
        <label class="lbl">توکن ربات</label>
        <input class="input" id="baleToken" value="${esc(cfg.token||'')}" placeholder="مثال: 123456789:ABCdefGHI..." dir="ltr">
        <p class="small muted mt">از @BotFather بله توکن بگیرید.</p>
      </div>
      <div class="field">
        <label class="lbl">شناسهٔ چت پیش‌فرض (گروه کلاس)</label>
        <input class="input" id="baleChatId" value="${esc(cfg.chatId||'')}" placeholder="مثال: -100123456789" dir="ltr">
        <p class="small muted mt">آیدی عددی گروه بله. با @getids_bot بگیرید.</p>
      </div>
      <div class="row">
        <button type="button" class="btn" data-act="baleSaveCfg">💾 ذخیره</button>
        <button type="button" class="btn soft" data-act="baleTest">🧪 تست اتصال</button>
        <button type="button" class="btn ghost" data-act="baleClearCfg">🗑 پاک کردن</button>
      </div>
    </div>

    <div class="card">
      <h3 class="mb">👥 شناسهٔ چت والدین</h3>
      <p class="small muted mb">برای ارسال کارنامهٔ هر دانش‌آموز به ولیِ او، شناسهٔ چت خصوصی ولی را وارد کنید.</p>
      <div class="hscroll" style="max-height:400px">
        ${st.students.map(s => {
          const key = 'stu_' + s.id;
          return `
          <div class="arow">
            <span class="small bold" style="min-width:120px">${esc(s.name)}</span>
            <input class="input bale-stu-chat" data-sid="${s.id}" value="${esc(cfg[key]||'')}" placeholder="شناسهٔ چت ولی" dir="ltr" style="flex:1;font-size:.78rem">
          </div>`;
        }).join('')}
      </div>
      <button type="button" class="btn sm soft mt" data-act="baleSaveStuChats" style="width:100%">💾 ذخیرهٔ شناسه‌ها</button>
    </div>
  </div>

  <div class="card mt">
    <h3 class="mb">📖 راهنمای ساخت ربات بله</h3>
    <div class="ins"><span class="ii">۱</span><span>در بله، <b>@BotFather</b> را جستجو و پیام <b>/newbot</b> بفرستید.</span></div>
    <div class="ins"><span class="ii">۲</span><span>یک نام و نام کاربری برای ربات انتخاب کنید. <b>توکن</b> دریافت می‌شود.</span></div>
    <div class="ins"><span class="ii">۳</span><span>ربات را به <b>گروه کلاس</b> اضافه کنید و ادمین کنید.</span></div>
    <div class="ins"><span class="ii">۴</span><span>برای گرفتن <b>آیدی عددی</b> گروه، ربات @getids_bot را به گروه اضافه کنید.</span></div>
    <div class="ins"><span class="ii">۵</span><span>توکن و آیدی را در فرم بالا وارد و <b>ذخیره</b> کنید.</span></div>
  </div>`;
}

/* ---------- اکشن‌ها ---------- */
ACT.baleTab = el => {
  BUI.tab = el.dataset.tab;
  renderView();
};

ACT.baleSaveCfg = () => {
  const token = $('#baleToken')?.value.trim() || '';
  const chatId = $('#baleChatId')?.value.trim() || '';
  if (!token) return toast('توکن ربات را وارد کنید', 'err');
  const cfg = getBaleCfg();
  cfg.token = token; cfg.chatId = chatId;
  setBaleCfg(cfg);
  toast('✅ تنظیمات بله ذخیره شد', 'ok');
  renderView();
};

ACT.baleSaveStuChats = () => {
  const cfg = getBaleCfg();
  $$('.bale-stu-chat').forEach(inp => { cfg['stu_' + inp.dataset.sid] = inp.value.trim(); });
  setBaleCfg(cfg);
  toast('✅ شناسهٔ چت والدین ذخیره شد', 'ok');
};

ACT.baleClearCfg = () => {
  confirmDlg({
    title: 'پاک کردن تنظیمات', body: 'تنظیمات بله پاک شود؟', okText: 'پاک کن', danger: true,
    onOk: () => { localStorage.removeItem('sh_bale_cfg'); toast('تنظیمات پاک شد', 'ok'); renderView(); }
  });
};

ACT.baleTest = async () => {
  const cfg = getBaleCfg();
  if (!cfg.token) return toast('ابتدا توکن را ذخیره کنید', 'err');
  toast('⏳ در حال تست اتصال…', 'info');
  try {
    const me = await BaleAPI.getMe(cfg.token);
    toast('✅ اتصال برقرار! ربات: ' + (me.first_name || me.username || ''), 'ok', null, 6000);
  } catch (e) { toast('❌ خطا: ' + e.message, 'err', null, 8000); }
};

ACT.baleClearLog = () => {
  confirmDlg({
    title: 'پاک کردن تاریخچه', body: 'تاریخچهٔ ارسال‌ها پاک شود؟', okText: 'پاک کن', danger: true,
    onOk: () => { localStorage.removeItem('sh_bale_log'); toast('تاریخچه پاک شد', 'ok'); renderView(); }
  });
};

/* ---------- اکشن‌های ارسال خودکار ---------- */
CHG.baleAutoBool = el => {
  const cfg = getAutoCfg();
  cfg[el.dataset.k] = el.checked;
  saveAutoCfg(cfg);
  toast('تنظیم ذخیره شد', 'ok', null, 1500);
  renderView();
};

CHG.baleAutoNum = el => {
  const cfg = getAutoCfg();
  cfg[el.dataset.k] = Number(el.value);
  saveAutoCfg(cfg);
  toast('تنظیم ذخیره شد', 'ok', null, 1500);
};

INP.baleAutoText = el => {
  const cfg = getAutoCfg();
  cfg[el.dataset.k] = el.value.trim();
  saveAutoCfg(cfg);
};

ACT.baleAutoTest = async el => {
  const kind = el.dataset.kind;
  const cfg = getBaleCfg();
  if (!cfg.token) return toast('ابتدا ربات بله را تنظیم کنید', 'err');
  const st = S();
  let text = '', title = '';
  if (kind === 'attendance') { text = buildDailyAttendance(); title = 'تست — حضور روزانه'; }
  else if (kind === 'weekly') { text = buildWeeklyReport(); title = 'تست — گزارش هفتگی'; }
  else if (kind === 'absent') {
    const map = {};
    st.students.slice(0, 2).forEach(s => map[s.id] = 3);
    text = buildAbsentAlert(map); title = 'تست — هشدار غیبت';
  }
  else if (kind === 'quiz') {
    const q = st.quizzes?.[0];
    if (!q) return toast('آزمونی برای تست نیست', 'info');
    text = buildQuizReminder(q); title = 'تست — یادآوری آزمون';
  }
  if (!text) return;
  toast('⏳ در حال ارسال تست…', 'info');
  try {
    await BaleAPI.sendMessage(cfg.token, cfg.chatId, text, { parseMode: 'HTML' });
    addAutoLog({ type: 'ok', title, to: cfg.chatId, kind: 'تست' });
    toast('✅ پیام تست ارسال شد', 'ok');
    renderView();
  } catch (e) { toast('❌ خطا: ' + e.message, 'err'); }
};

ACT.baleAutoClearLog = () => {
  confirmDlg({
    title: 'پاک کردن تاریخچهٔ خودکار', body: 'تاریخچهٔ ارسال‌های خودکار پاک شود؟', okText: 'پاک کن', danger: true,
    onOk: () => { clearAutoLog(); toast('تاریخچه پاک شد', 'ok'); renderView(); }
  });
};

/* ---------- ارسال‌های دستی ---------- */
async function baleSend(text, opts = {}) {
  const cfg = getBaleCfg();
  if (!cfg.token) return toast('ربات بله تنظیم نشده است', 'err');
  const chatId = opts.chatId || cfg.chatId;
  if (!chatId) return toast('شناسهٔ چت تنظیم نشده است', 'err');

  toast('⏳ در حال ارسال به بله…', 'info');
  try {
    await BaleAPI.sendMessage(cfg.token, chatId, text, { parseMode: 'HTML' });
    const logEntry = { ok: true, title: opts.title || 'پیام', to: opts.to || 'گروه کلاس', type: 'متن' };
    const log = getBaleLog();
    log.unshift({ id: Date.now().toString(36), at: new Date().toISOString(), date: todayISO(), ...logEntry });
    if (log.length > 60) log.length = 60;
    localStorage.setItem('sh_bale_log', JSON.stringify(log));
    toast('✅ پیام با موفقیت به بله ارسال شد', 'ok', null, 6000);
  } catch (e) {
    toast('❌ خطا در ارسال: ' + e.message, 'err', null, 8000);
  }
}

async function baleSendPhoto(imgData, caption, opts = {}) {
  const cfg = getBaleCfg();
  if (!cfg.token) return toast('ربات بله تنظیم نشده است', 'err');
  const chatId = opts.chatId || cfg.chatId;
  if (!chatId) return toast('شناسهٔ چت تنظیم نشده است', 'err');

  toast('⏳ در حال ارسال عکس به بله…', 'info');
  try {
    await BaleAPI.sendPhoto(cfg.token, chatId, imgData, caption);
    toast('✅ عکس با موفقیت ارسال شد', 'ok');
  } catch (e) { toast('❌ خطا در ارسال عکس: ' + e.message, 'err', null, 8000); }
}

ACT.baleSendMsg = () => {
  const msg = $('#baleMsg')?.value.trim();
  if (!msg) return toast('متن پیام خالی است', 'err');
  baleSend(msg, { title: 'پیام سریع' });
};

ACT.baleSendMsgAll = () => {
  const msg = $('#baleMsg')?.value.trim();
  if (!msg) return toast('متن پیام خالی است', 'err');
  const cfg = getBaleCfg();
  const st = S();
  const targets = st.students.map(s => cfg['stu_' + s.id]).filter(Boolean);
  if (!targets.length) return toast('شناسهٔ چت والدین تنظیم نشده', 'err');

  confirmDlg({
    title: 'ارسال به همهٔ والدین', body: 'پیام به ' + fa(targets.length) + ' ولی ارسال شود؟',
    okText: 'ارسال',
    onOk: async () => {
      toast('⏳ در حال ارسال به ' + fa(targets.length) + ' نفر…', 'info');
      let ok = 0, fail = 0;
      for (const cid of targets) {
        try { await BaleAPI.sendMessage(cfg.token, cid, msg, { parseMode: 'HTML' }); ok++; }
        catch { fail++; }
        await new Promise(r => setTimeout(r, 300));
      }
      toast('✅ ارسال شد: ' + fa(ok) + ' موفق' + (fail ? '، ' + fa(fail) + ' ناموفق' : ''), fail ? 'err' : 'ok', null, 7000);
    }
  });
};

ACT.baleSendNews = () => {
  const newsId = $('#baleNewsSel')?.value;
  if (!newsId) return toast('یک خبر انتخاب کنید', 'err');
  const st = S();
  const n = (st.news || []).find(x => x.id === newsId);
  if (!n) return;
  let txt = `📢 <b>${n.title}</b>\n\n${n.body}\n\n🏫 ${st.meta.school} • ${jLabel(n.date)}\n\n🤖 سامانهٔ مدیریت کلاس`;
  baleSend(txt, { title: 'ارسال خبر: ' + n.title });
};

ACT.baleSendAtt = () => { baleSend(buildDailyAttendance(), { title: 'گزارش حضور امروز' }); };
ACT.baleSendClass = () => {
  const st = S();
  let txt = `📊 <b>گزارش کلی کلاس</b>\n🏫 ${st.meta.school} — ${st.meta.className}\n📆 ${jLabel(todayISO())}\n\n`;
  txt += `👦 دانش‌آموزان: <b>${fa(st.students.length)}</b>\n`;
  txt += `📝 ارزشیابی‌ها: <b>${fa(st.assessments.length)}</b>\n`;
  txt += `📅 روزهای حضور: <b>${fa(Object.keys(st.attendance||{}).length)}</b>\n`;
  txt += `⭐ رویدادهای انضباطی: <b>${fa((st.discipline||[]).length)}</b>\n`;
  txt += `\n🤖 ارسال خودکار از سامانهٔ کلاس`;
  baleSend(txt, { title: 'گزارش کلی کلاس' });
};
ACT.baleSendCombo = () => {
  const st = S();
  const att = buildDailyAttendance();
  let cls = `\n\n📊 <b>گزارش کلی کلاس</b>\n`;
  cls += `👦 ${fa(st.students.length)} دانش‌آموز • 📝 ${fa(st.assessments.length)} ارزشیابی\n`;
  cls += `📅 ${fa(Object.keys(st.attendance||{}).length)} روز حضور • ⭐ ${fa((st.discipline||[]).length)} رویداد`;
  baleSend(att + cls, { title: 'گزارش ترکیبی' });
};

ACT.baleSendStu = async () => {
  const sid = $('#baleStuSel')?.value;
  const type = $('#baleStuType')?.value || 'text';
  if (!sid) return toast('یک دانش‌آموز انتخاب کنید', 'err');

  const st = S(), s = C.stuById(st, sid);
  const cfg = getBaleCfg();
  const parentChat = cfg['stu_' + sid];

  if (typeof buildTextReport === 'function') {
    const text = buildTextReport(st, 'studentReport', { sid });
    if (type === 'text') baleSend(text, { title: 'کارنامهٔ ' + s.name, chatId: parentChat || undefined });
    else if (type === 'image') {
      const img = typeof buildReportImage === 'function' ? buildReportImage(st, sid) : null;
      if (img) await baleSendPhoto(img, '📋 کارنامهٔ ' + s.name, { chatId: parentChat || undefined });
      else toast('خطا در ساخت تصویر', 'err');
    } else {
      await baleSend(text, { title: 'کارنامهٔ ' + s.name, chatId: parentChat || undefined });
      const img = typeof buildReportImage === 'function' ? buildReportImage(st, sid) : null;
      if (img) await baleSendPhoto(img, '', { chatId: parentChat || undefined });
    }
  } else {
    toast('تابع گزارش‌گیری در دسترس نیست', 'err');
  }
};

/* ---------- نصب در منو و رندر ---------- */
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

/* ---------- هوک روی render برای بررسی خودکار رویدادها ---------- */
const baseRender = window.render;
let renderCounter = 0;
window.render = function (keep) {
  const result = baseRender.call(this, keep);
  try {
    /* هر ۳ رندر، یک بررسی خودکار انجام شود (بهینه‌سازی) */
    if (++renderCounter % 3 === 0) checkAutoEvents();
    /* هر رندر، بررسی رویدادهای آنی (انضباط/نمره) */
    checkInstantEvents();
  } catch (e) { console.warn('bale auto-check:', e); }
  return result;
};

/* ---------- شروع اولیه ---------- */
try { if (S() && SESS) { prevDisciplineLen = (S().discipline || []).length; render(true); } } catch (e) {}
})();
