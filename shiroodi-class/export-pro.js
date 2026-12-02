/* export-pro.js — خروجی‌های پیشرفتهٔ کامل سامانه: ZIP، اکسل، گزارش، SQL، JSON — ویژهٔ معلم */
(function () {
'use strict';
const C = globalThis.ClassCore;
if (!C || typeof navItems !== 'function' || typeof renderView !== 'function' || typeof ACT === 'undefined') return;

/* ══════════ ابزارهای ساخت فایل ══════════ */
const CRC_TABLE = (function () {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(u8) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < u8.length; i++) crc = CRC_TABLE[(crc ^ u8[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}
/* زیپ‌ساز خالص (بدون کتابخانه، روش stored) */
function buildZip(entries) {
  const te = new TextEncoder();
  const parts = [], centrals = [];
  let offset = 0;
  const now = new Date();
  const dTime = ((now.getHours() << 11) | (now.getMinutes() << 5) | (Math.floor(now.getSeconds() / 2))) & 0xFFFF;
  const dDate = (((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate()) & 0xFFFF;
  for (const e of entries) {
    const nameB = te.encode(e.name);
    const data = e.uint8;
    const crc = crc32(data);
    const lh = new Uint8Array(30 + nameB.length);
    const lv = new DataView(lh.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(4, 20, true); lv.setUint16(6, 0x0800, true);
    lv.setUint16(8, 0, true); lv.setUint16(10, dTime, true); lv.setUint16(12, dDate, true);
    lv.setUint32(14, crc, true); lv.setUint32(18, data.length, true); lv.setUint32(22, data.length, true);
    lv.setUint16(26, nameB.length, true); lv.setUint16(28, 0, true);
    lh.set(nameB, 30);
    parts.push(lh, data);
    const ch = new Uint8Array(46 + nameB.length);
    const cv = new DataView(ch.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(4, 20, true); cv.setUint16(6, 20, true);
    cv.setUint16(8, 0x0800, true); cv.setUint16(10, 0, true); cv.setUint16(12, dTime, true); cv.setUint16(14, dDate, true);
    cv.setUint32(16, crc, true); cv.setUint32(20, data.length, true); cv.setUint32(24, data.length, true);
    cv.setUint16(28, nameB.length, true); cv.setUint16(30, 0, true); cv.setUint16(32, 0, true);
    cv.setUint16(34, 0, true); cv.setUint16(36, 0, true); cv.setUint32(38, 0, true); cv.setUint32(42, offset, true);
    ch.set(nameB, 46);
    centrals.push(ch);
    offset += lh.length + data.length;
  }
  const centralSize = centrals.reduce((a, c) => a + c.length, 0);
  const eocd = new Uint8Array(22);
  const ev = new DataView(eocd.buffer);
  ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, entries.length, true); ev.setUint16(10, entries.length, true);
  ev.setUint32(12, centralSize, true); ev.setUint32(16, offset, true); ev.setUint16(20, 0, true);
  const out = new Uint8Array(offset + centralSize + eocd.length);
  let p = 0;
  for (const part of parts) { out.set(part, p); p += part.length; }
  for (const c of centrals) { out.set(c, p); p += c.length; }
  out.set(eocd, p);
  return out;
}
function downloadBytes(name, u8, mime) {
  const blob = new Blob([u8], { type: mime });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 3000);
}
function todayStamp() { try { return jShortEn(todayISO()).replace(/\//g, '-'); } catch (e) { return todayISO(); } }
function xmlEsc(s) { return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
function toCSV(headers, rows) {
  const esc = v => { const s = String(v ?? ''); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const lines = [headers.map(esc).join(',')];
  for (const r of rows) lines.push(r.map(esc).join(','));
  return '\uFEFF' + lines.join('\r\n');
}
/* کارپوشهٔ اکسل با چند شیت (فرمت SpreadsheetML که اکسل/گوگل‌شیت باز می‌کند) */
function buildExcel(sheets) {
  let xml = '<?xml version="1.0"?>\n<?mso-application progid="Excel.Sheet"?>\n';
  xml += '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">\n';
  xml += '<Styles><Style ss:ID="hdr"><Font ss:Bold="1" ss:Color="#0B3B3C"/><Interior ss:Color="#DFF3F1" ss:Pattern="Solid"/></Style></Styles>\n';
  for (const sh of sheets) {
    xml += '<Worksheet ss:Name="' + xmlEsc(sh.name) + '"><Table>\n';
    xml += '<Row>';
    for (const h of sh.headers) xml += '<Cell ss:StyleID="hdr"><Data ss:Type="String">' + xmlEsc(h) + '</Data></Cell>';
    xml += '</Row>\n';
    for (const r of sh.rows) {
      xml += '<Row>';
      for (const cell of r) {
        if (cell == null || cell === '') { xml += '<Cell/>'; continue; }
        if (typeof cell === 'number') xml += '<Cell><Data ss:Type="Number">' + cell + '</Data></Cell>';
        else xml += '<Cell><Data ss:Type="String">' + xmlEsc(cell) + '</Data></Cell>';
      }
      xml += '</Row>\n';
    }
    xml += '</Table></Worksheet>\n';
  }
  xml += '</Workbook>';
  return xml;
}
function gradeText(st, g) {
  if (g == null || g === '') return '';
  if (st.meta && st.meta.gradingMode === 'numeric' && typeof g === 'number') return g;
  try { const l = levelFor(st, g); if (l) return l.label; } catch (e) {}
  return String(g);
}

/* ══════════ جمع‌آوری داده به شیت ══════════ */
function sheetStudents(st) {
  const headers = ['ردیف', 'نام', 'کد', 'گروه', 'نمره از ۲۰', 'سطح', 'نرخ حضور٪', 'امتیاز انضباطی'];
  const rows = st.students.map((s, i) => {
    let b = { cnt: 0, avg: 0, total: 0, attRate: 0, pts: 0 };
    try { b = stats(st, s.id); } catch (e) {}
    let g = null; try { g = groupOf(st, s.id); } catch (e) {}
    let score20 = null, lvl = '';
    if (b.cnt) {
      try { score20 = +(b.avg / LMAX(st) * ((st.meta && st.meta.numericMax) || 20)).toFixed(2); } catch (e) {}
      try { lvl = (st.levels[levelIdxOfScore(st, b.avg)] || {}).label || ''; } catch (e) {}
    }
    return [i + 1, s.name, s.code, g ? g.name : '', score20, lvl, b.total ? b.attRate : null, b.pts];
  });
  return { name: 'دانش‌آموزان', headers, rows };
}
function sheetGrades(st) {
  const headers = ['ارزشیابی', 'تاریخ', 'درس', 'دانش‌آموز', 'نمره'];
  const rows = [];
  for (const a of st.assessments || []) {
    const g = st.grades[a.id] || {};
    for (const sub of a.subjects || []) {
      const col = g[sub] || {};
      for (const sid in col) {
        let stu = null; try { stu = stuById(st, sid); } catch (e) {}
        if (!stu) continue;
        rows.push([a.title, jShort(a.date), sub, stu.name, gradeText(st, col[sid])]);
      }
    }
  }
  return { name: 'نمرات', headers, rows };
}
function sheetAttendance(st) {
  const headers = ['تاریخ', 'دانش‌آموز', 'وضعیت'];
  const rows = [];
  for (const date of Object.keys(st.attendance || {}).sort()) {
    for (const sid in st.attendance[date]) {
      let stu = null; try { stu = stuById(st, sid); } catch (e) {}
      if (!stu) continue;
      const v = st.attendance[date][sid];
      rows.push([jShort(date), stu.name, (ATT && ATT[v]) ? ATT[v].label : v]);
    }
  }
  return { name: 'حضور و غیاب', headers, rows };
}
function sheetDiscipline(st) {
  const headers = ['تاریخ', 'دانش‌آموز', 'امتیاز', 'دلیل'];
  const rows = (st.discipline || []).map(d => {
    let stu = null; try { stu = stuById(st, d.sid); } catch (e) {}
    return [jShort(d.date), stu ? stu.name : '', d.points, d.reason || ''];
  });
  return { name: 'انضباط', headers, rows };
}
function sheetGroups(st) {
  const headers = ['گروه', 'عضو', 'سرگروه است'];
  const rows = [];
  for (const g of st.groups || []) {
    if (!(g.members || []).length) { rows.push([g.name, '(خالی)', '']); continue; }
    for (const mid of g.members) {
      let stu = null; try { stu = stuById(st, mid); } catch (e) {}
      if (!stu) continue;
      rows.push([g.name, stu.name, g.leader === mid ? 'بله' : '']);
    }
  }
  return { name: 'گروه‌ها', headers, rows };
}
function collectSheets(st) {
  return [
    { file: 'students.csv', ...sheetStudents(st) },
    { file: 'grades.csv', ...sheetGrades(st) },
    { file: 'attendance.csv', ...sheetAttendance(st) },
    { file: 'discipline.csv', ...sheetDiscipline(st) },
    { file: 'groups.csv', ...sheetGroups(st) }
  ];
}
function buildReportText(st) {
  const m = st.meta || {};
  const L = [];
  const line = c => L.push(c);
  line('════════════════════════════════════════');
  line('   گزارش کامل کلاس — ' + jLabel(todayISO()));
  line('════════════════════════════════════════');
  line('مدرسه       : ' + (m.school || ''));
  line('کلاس        : ' + (m.className || ''));
  line('معلم        : ' + (m.teacher || ''));
  line('سال تحصیلی  : ' + (m.year || ''));
  line('────────────────────────────────────────');
  line('دانش‌آموزان          : ' + fa((st.students || []).length) + ' نفر');
  line('ارزشیابی‌ها          : ' + fa((st.assessments || []).length));
  line('روزهای حضور ثبت‌شده : ' + fa(Object.keys(st.attendance || {}).length));
  line('رویدادهای انضباطی   : ' + fa((st.discipline || []).length));
  line('گروه‌ها              : ' + fa((st.groups || []).length));
  line('────────────────────────────────────────');
  line('این بسته شامل فایل‌های زیر است:');
  line('  • backup.json    — کل داده‌ها به صورت ساختار اصلی');
  line('  • students.csv   — فهرست دانش‌آموزان و آمار آنان');
  line('  • grades.csv     — همهٔ نمرات به تفکیک ارزشیابی');
  line('  • attendance.csv — حضور و غیاب روزانه');
  line('  • discipline.csv — رویدادهای انضباطی');
  line('  • groups.csv     — اعضا و سرگروه هر گروه');
  line('════════════════════════════════════════');
  return L.join('\r\n');
}
function sqlVal(v) {
  if (v == null) return 'NULL';
  if (typeof v === 'number') return String(v);
  return "'" + String(v).replace(/'/g, "''") + "'";
}

/* ══════════ اکشن‌ها ══════════ */
ACT.epZip = () => {
  try {
    const st = S();
    const sheets = collectSheets(st);
    const enc = new TextEncoder();
    const entries = [{ name: 'backup.json', uint8: enc.encode(JSON.stringify(st, null, 2)) }];
    for (const sh of sheets) entries.push({ name: sh.file, uint8: enc.encode(toCSV(sh.headers, sh.rows)) });
    entries.push({ name: 'report.txt', uint8: enc.encode('\uFEFF' + buildReportText(st)) });
    const zip = buildZip(entries);
    downloadBytes('پشتیبان-کامل-' + todayStamp() + '.zip', zip, 'application/zip');
    toast('📦 بستهٔ کامل (' + fa(entries.length) + ' فایل) دانلود شد', 'ok');
  } catch (e) { console.error(e); toast('خطا در ساخت بسته: ' + e.message, 'err'); }
};
ACT.epExcel = () => {
  try {
    const xml = buildExcel(collectSheets(S()));
    download('کارپوشه-کلاس-' + todayStamp() + '.xls', xml, 'application/vnd.ms-excel');
    toast('📊 کارپوشهٔ اکسل با ۵ شیت دانلود شد', 'ok');
  } catch (e) { toast('خطا در ساخت اکسل: ' + e.message, 'err'); }
};
ACT.epReport = () => {
  try {
    download('گزارش-' + todayStamp() + '.txt', '\uFEFF' + buildReportText(S()), 'text/plain');
    toast('📄 گزارش خوانا دانلود شد', 'ok');
  } catch (e) { toast('خطا: ' + e.message, 'err'); }
};
ACT.epSQL = () => {
  try {
    const st = S();
    let sql = '-- خروجی پایگاه دادهٔ سامانهٔ کلاس — ' + todayISO() + '\n\n';
    sql += 'CREATE TABLE IF NOT EXISTS students (id TEXT, name TEXT, code TEXT, group_id TEXT);\n';
    for (const s of st.students) {
      let g = null; try { g = groupOf(st, s.id); } catch (e) {}
      sql += 'INSERT INTO students VALUES (' + sqlVal(s.id) + ', ' + sqlVal(s.name) + ', ' + sqlVal(s.code) + ', ' + sqlVal(g ? g.id : null) + ');\n';
    }
    sql += '\nCREATE TABLE IF NOT EXISTS attendance (date TEXT, sid TEXT, status TEXT);\n';
    for (const date of Object.keys(st.attendance || {}))
      for (const sid in st.attendance[date])
        sql += 'INSERT INTO attendance VALUES (' + sqlVal(date) + ', ' + sqlVal(sid) + ', ' + sqlVal(st.attendance[date][sid]) + ');\n';
    sql += '\nCREATE TABLE IF NOT EXISTS discipline (date TEXT, sid TEXT, points INT, reason TEXT);\n';
    for (const d of st.discipline || [])
      sql += 'INSERT INTO discipline VALUES (' + sqlVal(d.date) + ', ' + sqlVal(d.sid) + ', ' + sqlVal(d.points) + ', ' + sqlVal(d.reason) + ');\n';
    download('database-' + todayStamp() + '.sql', sql, 'text/plain');
    toast('🗄️ خروجی پایگاه داده دانلود شد', 'ok');
  } catch (e) { toast('خطا: ' + e.message, 'err'); }
};
ACT.epJSON = () => {
  try {
    download('پشتیبان-' + todayStamp() + '.json', JSON.stringify(S(), null, 2), 'application/json');
    toast('💾 خروجی JSON خام دانلود شد', 'ok');
  } catch (e) { toast('خطا: ' + e.message, 'err'); }
};
ACT.epPrint = () => {
  try {
    if (typeof previewSheet === 'function' && typeof sheetClass === 'function') previewSheet('📋 گزارش جامع کلاس', sheetClass());
    else if (typeof printSheet === 'function' && typeof sheetClass === 'function') printSheet(sheetClass());
    else toast('قابلیت چاپ در دسترس نیست', 'err');
  } catch (e) { toast('خطا در چاپ: ' + e.message, 'err'); }
};

/* ══════════ نما ══════════ */
function expCard(icon, title, desc, act, btn) {
  return '<div class="card" style="display:flex;flex-direction:column;gap:10px">'
    + '<div class="row"><span style="font-size:1.8rem">' + icon + '</span><b>' + title + '</b></div>'
    + '<p class="small muted" style="flex:1;line-height:1.9">' + desc + '</p>'
    + '<button type="button" class="btn soft" data-act="' + act + '">⬇️ ' + btn + '</button>'
    + '</div>';
}
function exportProView() {
  const st = S();
  let cGrades = 0;
  for (const a of st.assessments || []) { const g = st.grades[a.id] || {}; for (const sub in g) for (const sid in g[sub]) cGrades++; }
  let cAtt = 0; for (const d of Object.keys(st.attendance || {})) cAtt += Object.keys(st.attendance[d]).length;
  return '<div class="page-head spread">'
    + '<div><h1>📤 خروجی کامل و پیشرفته</h1><p>همهٔ داده‌های کلاس در فرمت‌های مختلف — برای اکسل، آرشیو، چاپ و انتقال به پایگاه داده</p></div>'
    + '<div class="row"><button type="button" class="btn" data-act="epZip">📦 دانلود بستهٔ کامل</button></div></div>'
    + '<div class="grid g4 stagger mb">'
    + '<div class="card stat"><span class="si" style="background:linear-gradient(135deg,#0d9488,#1d4ed8)">👦</span><div><b>' + fa(st.students.length) + '</b><span>دانش‌آموز</span></div></div>'
    + '<div class="card stat"><span class="si" style="background:linear-gradient(135deg,#16a34a,#84cc16)">📝</span><div><b>' + fa(cGrades) + '</b><span>نمرهٔ ثبت‌شده</span></div></div>'
    + '<div class="card stat"><span class="si" style="background:linear-gradient(135deg,#f59e0b,#e11d48)">📅</span><div><b>' + fa(cAtt) + '</b><span>رکورد حضور</span></div></div>'
    + '<div class="card stat"><span class="si" style="background:linear-gradient(135deg,#7c3aed,#0ea5e9)">⭐</span><div><b>' + fa((st.discipline || []).length) + '</b><span>رویداد انضباطی</span></div></div>'
    + '</div>'
    + '<div class="grid g3">'
    + expCard('📦', 'بستهٔ کامل (ZIP)', 'همهٔ داده‌ها در یک فایل فشرده: JSON کامل + ۵ فایل CSV جدا + گزارش متنی. بهترین گزینه برای آرشیو و انتقال کامل به سیستم دیگر.', 'epZip', 'دانلود بسته')
    + expCard('📊', 'کارپوشهٔ اکسل', 'دانش‌آموزان، نمرات، حضور، انضباط و گروه‌ها هرکدام در یک شیت جدا — قابل فیلتر، مرتب‌سازی و نمودار در اکسل و گوگل‌شیت.', 'epExcel', 'دانلود اکسل')
    + expCard('📄', 'گزارش خوانا', 'یک سند متنی مرتب و خلاصه از وضعیت کلاس برای مطالعه و آرشیو سریع، بدون نیاز به هیچ نرم‌افزاری.', 'epReport', 'دانلود گزارش')
    + expCard('🗄️', 'خروجی پایگاه داده (SQL)', 'دستورات ساخت جدول و درج داده برای انتقال به هر پایگاه دادهٔ استاندارد مثل MySQL یا SQLite.', 'epSQL', 'دانلود SQL')
    + expCard('💾', 'JSON خام', 'کل داده‌ها به همان ساختار اصلی سامانه — مناسب برای بازیابی مجدد در خود سامانه از بخش پشتیبان.', 'epJSON', 'دانلود JSON')
    + expCard('🖨️', 'چاپ گزارش کلاس', 'گزارش جامع کلاس در قالب برگهٔ A4 آمادهٔ چاپ، با جدول همهٔ دانش‌آموزان و وضعیت آنان.', 'epPrint', 'پیش‌نمایش چاپ')
    + '</div>'
    + '<div class="card mt"><h3 class="mb">💡 کدام فرمت برای چه کاری؟</h3>'
    + '<div class="ins"><span class="ii">📦</span><span><b>ZIP کامل:</b> وقتی می‌خواهید همه‌چیز را یکجا آرشیو کنید یا به کامپیوتر دیگری ببرید.</span></div>'
    + '<div class="ins"><span class="ii">📊</span><span><b>اکسل:</b> وقتی می‌خواهید روی داده‌ها فیلتر بزنید، مرتب کنید یا نمودار بکشید.</span></div>'
    + '<div class="ins"><span class="ii">📄</span><span><b>گزارش خوانا:</b> برای مرور سریع و چاپ ساده بدون نرم‌افزار خاص.</span></div>'
    + '<div class="ins"><span class="ii">🗄️</span><span><b>SQL:</b> برای وارد کردن داده‌ها به یک پایگاه دادهٔ واقعی.</span></div>'
    + '<div class="ins"><span class="ii">💾</span><span><b>JSON خام:</b> فقط برای بازیابی مجدد در همین سامانه (نه برای انسان).</span></div>'
    + '</div>';
}

/* ══════════ نصب در منو و رندر ══════════ */
const baseNav = navItems, baseRV = renderView;
navItems = function () {
  const items = baseNav();
  try {
    if (isT() && !items.some(x => x[0] === 'exportpro')) {
      const i = items.findIndex(x => x[0] === 'data');
      items.splice(i > -1 ? i + 1 : items.length, 0, ['exportpro', '📤', 'خروجی کامل']);
    }
  } catch (e) {}
  return items;
};
renderView = function () {
  try {
    if (UI.section === 'exportpro' && isT()) {
      document.getElementById('view').innerHTML = '<div class="ve">' + exportProView() + '</div>';
      return;
    }
  } catch (e) { console.error(e); }
  return baseRV();
};
try { if (S() && typeof SESS !== 'undefined' && SESS) render(true); } catch (e) {}
})();
