/* bale-core.js v2 — هستهٔ ارتباط با بله (از طریق پروکسی سرور) */
(function () {
'use strict';
const BK = 'sh_bale_cfg';
const LK = 'sh_bale_log';

const BaleAPI = {
  // همهٔ درخواست‌ها از پروکسی سرور رد می‌شوند
  async call(token, method, payload, photo) {
    if (!token) throw new Error('توکن ربات تنظیم نشده است');
    if (!method) throw new Error('متد API مشخص نیست');
    
    const r = await fetch('/api/bale', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token, method, payload: payload || {}, photo })
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok || !j.ok) {
      throw new Error(j.description || 'خطای ارتباط با بله (کد ' + r.status + ')');
    }
    return j.result;
  },

  getMe(token) { return this.call(token, 'getMe', {}); },

  sendMessage(token, chatId, text, opts = {}) {
    return this.call(token, 'sendMessage', {
      chat_id: chatId,
      text: text,
      parse_mode: opts.parseMode || 'HTML',
      disable_web_page_preview: true
    });
  },

  async sendPhoto(token, chatId, dataUrl, caption) {
    const base64 = dataUrl.split(',')[1];
    return this.call(token, 'sendPhoto', { chat_id: chatId, caption }, { data: base64 });
  },

  async getUpdates(token) {
    return this.call(token, 'getUpdates', {});
  }
};

function dataURLtoBlob(dataURL) {
  const parts = dataURL.split(',');
  const mime = parts[0].match(/:(.*?);/)[1];
  const bstr = atob(parts[1]);
  const arr = new Uint8Array(bstr.length);
  for (let i = 0; i < bstr.length; i++) arr[i] = bstr.charCodeAt(i);
  return new Blob([arr], { type: mime });
}

/* ---------- تنظیمات بله ---------- */
function getBaleCfg() {
  try { return JSON.parse(localStorage.getItem(BK)) || {}; } catch { return {}; }
}
function setBaleCfg(cfg) {
  localStorage.setItem(BK, JSON.stringify(cfg));
}

/* ---------- تاریخچهٔ ارسال ---------- */
function getBaleLog() {
  try { return JSON.parse(localStorage.getItem(LK)) || []; } catch { return []; }
}
function addBaleLog(entry) {
  const log = getBaleLog();
  log.unshift({
    id: Date.now().toString(36),
    ...entry,
    at: new Date().toISOString(),
    date: (typeof C !== 'undefined' && C.todayISO) ? C.todayISO() : new Date().toISOString().slice(0, 10)
  });
  if (log.length > 60) log.length = 60;
  localStorage.setItem(LK, JSON.stringify(log));
}

/* ---------- ساخت عکس کارنامه ---------- */
function buildReportImage(st, sid) {
  const C = globalThis.ClassCore;
  if (!C) return null;
  const s = C.stuById(st, sid);
  if (!s) return null;
  const b = C.stats(st, sid);
  const g = C.groupOf(st, sid);

  const W = 700, H = 520;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const x = cv.getContext('2d');

  const grad = x.createLinearGradient(0, 0, W, H);
  grad.addColorStop(0, '#0b3b3c');
  grad.addColorStop(1, '#0d9488');
  x.fillStyle = grad;
  x.fillRect(0, 0, W, H);

  x.fillStyle = 'rgba(255,255,255,.1)';
  x.fillRect(0, 0, W, 90);
  x.fillStyle = '#fff';
  x.font = 'bold 22px Vazirmatn, Tahoma';
  x.textAlign = 'right';
  x.fillText(st.meta.school, W - 30, 40);
  x.font = '14px Vazirmatn, Tahoma';
  x.fillStyle = 'rgba(255,255,255,.8)';
  x.fillText(st.meta.className + ' • ' + st.meta.year, W - 30, 68);

  x.fillStyle = '#ffe9c2';
  x.font = 'bold 26px Vazirmatn, Tahoma';
  x.textAlign = 'center';
  x.fillText('📋 کارنامهٔ ' + s.name, W / 2, 130);

  x.font = '16px Vazirmatn, Tahoma';
  x.fillStyle = '#fff';
  x.textAlign = 'right';
  const lines = [
    ['گروه', g ? g.name : '—'],
    ['میانگین کل', b.cnt ? (b.avg / C.LMAX(st) * (st.meta.numericMax || 20)).toFixed(1) + ' از ' + (st.meta.numericMax || 20) : '—'],
    ['نرخ حضور', b.attRate + '٪'],
    ['امتیاز انضباطی', (b.pts > 0 ? '+' : '') + b.pts],
    ['تعداد ارزشیابی', b.cnt + ' مورد']
  ];
  let y = 175;
  lines.forEach(([label, val]) => {
    x.fillStyle = 'rgba(255,255,255,.1)';
    x.fillRect(30, y - 22, W - 60, 34);
    x.fillStyle = 'rgba(255,255,255,.85)';
    x.fillText(label, W - 50, y);
    x.fillStyle = '#ffe9c2';
    x.textAlign = 'left';
    x.font = 'bold 16px Vazirmatn, Tahoma';
    x.fillText(val, 50, y);
    x.textAlign = 'right';
    x.font = '16px Vazirmatn, Tahoma';
    y += 46;
  });

  x.textAlign = 'center';
  x.fillStyle = 'rgba(255,255,255,.6)';
  x.font = '12px Vazirmatn, Tahoma';
  x.fillText('سامانهٔ مدیریت کلاس — ' + st.meta.teacher, W / 2, H - 20);

  return cv.toDataURL('image/png');
}

/* ---------- ساخت متن گزارش ---------- */
function buildTextReport(st, type, opts = {}) {
  const C = globalThis.ClassCore;
  if (!C) return '';
  const fa = C.fa || (n => String(n));
  const today = C.todayISO();
  const L = [];
  const p = s => L.push(s);

  if (type === 'attendance') {
    const rec = st.attendance?.[today] || {};
    let pr = 0, la = 0, ab = 0, ex = 0;
    Object.values(rec).forEach(v => {
      if (v === 'present') pr++;
      else if (v === 'late') la++;
      else if (v === 'absent') ab++;
      else if (v === 'excused') ex++;
    });
    const tot = Object.keys(rec).length;
    const rate = tot ? Math.round((pr + la) / tot * 100) : 0;

    p('📅 <b>گزارش حضور و غیاب</b>');
    p('🏫 ' + st.meta.school + ' — ' + st.meta.className);
    p('📆 ' + C.jLabel(today));
    p('');
    p('✅ حاضر: <b>' + fa(pr) + '</b>');
    p('⏰ تأخیر: <b>' + fa(la) + '</b>');
    p('❌ غایب: <b>' + fa(ab) + '</b>');
    p('📋 موجه: <b>' + fa(ex) + '</b>');
    p('📊 نرخ حضور: <b>' + fa(rate) + '٪</b>');
    if (ab > 0) {
      const absentees = Object.entries(rec)
        .filter(([, v]) => v === 'absent')
        .map(([sid]) => C.stuById(st, sid)?.name)
        .filter(Boolean);
      if (absentees.length) {
        p('');
        p('🚨 <b>غایبین:</b>');
        absentees.forEach(n => p('  • ' + n));
      }
    }
  }
  else if (type === 'classReport') {
    p('📊 <b>گزارش کلی کلاس</b>');
    p('🏫 ' + st.meta.school + ' — ' + st.meta.className);
    p('📆 ' + C.jLabel(today));
    p('');
    p('👦 تعداد دانش‌آموزان: <b>' + fa(st.students.length) + '</b>');
    p('📝 تعداد ارزشیابی‌ها: <b>' + fa(st.assessments.length) + '</b>');
    p('📅 روزهای ثبت حضور: <b>' + fa(Object.keys(st.attendance || {}).length) + '</b>');
    p('⭐ رویدادهای انضباطی: <b>' + fa((st.discipline || []).length) + '</b>');
    p('🧩 گروه‌ها: <b>' + fa(st.groups.length) + '</b>');
  }
  else if (type === 'studentReport' && opts.sid) {
    const s = C.stuById(st, opts.sid);
    if (!s) return 'دانش‌آموز یافت نشد';
    const b = C.stats(st, opts.sid);
    const g = C.groupOf(st, opts.sid);
    const max = st.meta.numericMax || 20;

    p('📋 <b>کارنامهٔ ' + s.name + '</b>');
    p('🏫 ' + st.meta.school + ' — ' + st.meta.className);
    p('');
    if (g) p('👥 گروه: ' + g.name);
    p('📊 میانگین: <b>' + (b.cnt ? faNum2(b.avg / C.LMAX(st) * max, 1) + ' از ' + fa(max) : '—') + '</b>');
    p('📅 حضور: <b>' + b.attRate + '٪</b>');
    p('⭐ امتیاز انضباطی: <b>' + (b.pts > 0 ? '+' : '') + fa(b.pts) + '</b>');
  }

  p('');
  p('━━━━━━━━━━━━━━');
  p('🤖 ارسال خودکار از سامانهٔ مدیریت کلاس');
  return L.join('\n');
}

function faNum2(v, d) {
  return Number(v).toFixed(d).replace(/\d/g, dd => '۰۱۲۳۴۵۶۷۸۹'[dd]);
}

/* ---------- خروجی‌ها ---------- */
window.BaleAPI = BaleAPI;
window.getBaleCfg = getBaleCfg;
window.setBaleCfg = setBaleCfg;
window.getBaleLog = getBaleLog;
window.addBaleLog = addBaleLog;
window.buildReportImage = buildReportImage;
window.buildTextReport = buildTextReport;
})();
