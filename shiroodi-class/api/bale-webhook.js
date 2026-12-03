// api/bale-webhook.js — توصیفی/عددی مقاوم + امکانات اختیاری از meta.bale
const U = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const K = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_ANON_KEY;
const T = process.env.BALE_BOT_TOKEN;
const H = () => ({ apikey: K, Authorization: 'Bearer ' + K, 'Content-Type': 'application/json' });
const TABLES = ['class_store', 'class_state', 'state', 'app_state'];

async function rq(url, opt = {}, ms = 7000) {
  const c = new AbortController(); const t = setTimeout(() => c.abort(), ms);
  try { const r = await fetch(url, { ...opt, signal: c.signal }); const txt = await r.text(); let j = null; try { j = JSON.parse(txt); } catch {} return { ok: r.ok, status: r.status, j, txt }; }
  catch (e) { return { ok: false, status: 0, txt: String(e.message || e) }; }
  finally { clearTimeout(t); }
}
const sbGet = (tb, q) => rq(`${U}/rest/v1/${tb}?${q}`, { headers: H() });
const bale = (m, p) => rq(`https://tapi.bale.ai/bot${T}/${m}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(p || {}) });
const send = (chat, text, kb) => bale('sendMessage', { chat_id: chat, text, parse_mode: 'HTML', reply_markup: kb ? { inline_keyboard: kb } : undefined });

/* ---------- داده ---------- */
function pick(row) {
  if (!row || typeof row !== 'object') return null;
  if (Array.isArray(row.students)) return row;
  for (const k of Object.keys(row)) {
    const v = row[k];
    if (v && typeof v === 'object' && Array.isArray(v.students)) return v;
    if (typeof v === 'string' && v.length > 50) { try { const p = JSON.parse(v); if (p && Array.isArray(p.students)) return p; } catch {} }
  }
  return null;
}
let CT = null;
async function getState() {
  for (const tb of (CT ? [CT, ...TABLES.filter(x => x !== CT)] : TABLES)) {
    let r = await sbGet(tb, 'select=*&order=id.desc&limit=1');
    if (!r.ok) r = await sbGet(tb, 'select=*&limit=1');
    const rows = Array.isArray(r.j) ? r.j : [];
    if (!rows.length) continue;
    const st = pick(rows[0]); if (st) { CT = tb; return st; }
  }
  return null;
}
async function getReg(chat) {
  const r = await sbGet('bale_registrations', `select=*&chat_id=eq.${encodeURIComponent(String(chat))}&limit=1`);
  return (Array.isArray(r.j) && r.j[0]) || null;
}
async function allRegs() { const r = await sbGet('bale_registrations', 'select=*&limit=500'); return Array.isArray(r.j) ? r.j : []; }
async function register(chat, code, name, role, sid, username) {
  await rq(`${U}/rest/v1/bale_registrations?or=(chat_id.eq.${encodeURIComponent(String(chat))},code.eq.${encodeURIComponent(code)})`, { method: 'DELETE', headers: H() });
  const r = await rq(`${U}/rest/v1/bale_registrations`, { method: 'POST', headers: { ...H(), Prefer: 'return=representation' }, body: JSON.stringify({ code, name, role, sid: sid || null, chat_id: String(chat), username: username || null, updated_at: new Date().toISOString() }) });
  return { ok: r.ok && Array.isArray(r.j) && !!r.j[0], err: r.ok ? '' : `HTTP ${r.status} ${r.txt.slice(0, 160)}` };
}

/* ---------- امکانات اختیاری ---------- */
const DEF = {
  student: { report: true, rank: true, att: true, grades: true, subs: true, pts: true, court: true, grp: true, role: true, ai: true, quiz: true, poll: true, news: true, info: true, msg: true, unreg: true },
  teacher: { today: true, absent: true, week: true, top: true, risk: true, groups: true, asmt: true, regs: true, bcnews: true, bc: true, search: true },
  auto: { absent: true, lowGrade: true, discipline: true, daily: false, weekly: false, welcome: true },
  privacy: { showRank: true, showClassAvg: true, showMembers: true },
  targets: { teacherChat: '', principalChat: '' }
};
function opts(st) {
  const b = (st && st.meta && st.meta.bale) || {};
  const mg = (a, x) => Object.assign({}, a, x || {});
  return { student: mg(DEF.student, b.student), teacher: mg(DEF.teacher, b.teacher), auto: mg(DEF.auto, b.auto), privacy: mg(DEF.privacy, b.privacy), targets: mg(DEF.targets, b.targets) };
}
const rows2 = arr => { const out = []; for (let i = 0; i < arr.length; i += 2) out.push(arr.slice(i, i + 2)); return out; };
function menuStudent(O) {
  const b = [], add = (k, t, c) => { if (O.student[k] !== false) b.push({ text: t, callback_data: c }); };
  add('report', '📊 کارنامه من', 'report'); add('rank', '🏆 رتبه من', 'rank');
  add('att', '📅 حضور من', 'att'); add('grades', '📝 نمرات من', 'grades');
  add('pts', '⭐ امتیاز من', 'pts'); add('court', '⚖️ احکام من', 'court');
  add('grp', '🧩 گروه من', 'grp'); add('role', '🏅 مسئولیت من', 'role');
  add('ai', '🧠 تحلیل من', 'ai'); add('subs', '📚 درس‌های من', 'subs');
  add('quiz', '🧠 آزمون‌ها', 'quiz'); add('poll', '🗳️ نظرسنجی', 'poll');
  add('news', '📰 اخبار', 'news'); add('info', '🏫 کلاس', 'info');
  add('msg', '📞 پیام به معلم', 'msg'); add('report', '🔄 به‌روزرسانی', 'report');
  b.push({ text: '❓ راهنما', callback_data: 'help' });
  if (O.student.unreg !== false) b.push({ text: '🚪 لغو ثبت‌نام', callback_data: 'unreg' });
  return rows2(b);
}
function menuTeacher(O) {
  const b = [], add = (k, t, c) => { if (O.teacher[k] !== false) b.push({ text: t, callback_data: c }); };
  add('today', '📊 امروز کلاس', 't_today'); add('absent', '🚨 غایبین امروز', 't_absent');
  add('week', '📈 گزارش هفتگی', 't_week'); add('top', '🏆 برترین‌ها', 't_top');
  add('risk', '⚠️ نیازمند توجه', 't_risk'); add('groups', '🧩 گروه‌ها', 't_groups');
  add('asmt', '📝 آخرین ارزشیابی', 't_asmt'); add('regs', '📱 ثبت‌نام‌ها', 't_regs');
  add('bcnews', '📢 خبر آخر → همه', 't_bcnews'); add('bc', '📨 پیام همگانی', 't_bc');
  add('search', '🔍 جستجوی دانش‌آموز', 't_search');
  b.push({ text: '🏫 کلاس', callback_data: 'info' }, { text: '❓ راهنما', callback_data: 'help' });
  return rows2(b);
}
const menuOf = (role, O) => (role === 'teacher' || role === 'principal') ? menuTeacher(O) : menuStudent(O);
const BACK = [[{ text: '⬅️ منوی اصلی', callback_data: 'menu' }]];
const OFF = '⛔ این قابلیت توسط معلم غیرفعال شده است.';

/* ---------- ابزار ---------- */
function toJ(gy, gm, gd) {
  const g = [0,31,59,90,120,151,181,212,243,273,304,334];
  let jy = gy <= 1600 ? 0 : 979; gy -= gy <= 1600 ? 621 : 1600;
  const y2 = gm > 2 ? gy + 1 : gy;
  let d = 365*gy + Math.floor((y2+3)/4) - Math.floor((y2+99)/100) + Math.floor((y2+399)/400) - 80 + gd + g[gm-1];
  jy += 33*Math.floor(d/12053); d %= 12053; jy += 4*Math.floor(d/1461); d %= 1461;
  if (d > 365) { jy += Math.floor((d-1)/365); d = (d-1)%365; }
  const jm = d < 186 ? 1+Math.floor(d/31) : 7+Math.floor((d-186)/30);
  return { jy, jm, jd: 1+(d < 186 ? d%31 : (d-186)%30) };
}
const JM = ['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
const fa = n => String(n ?? '').replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d]);
const iso = d => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
const today = () => iso(new Date());
const shift = (s, n) => { const d = new Date(s + 'T00:00:00'); d.setDate(d.getDate() + n); return iso(d); };
const jl = s => { const [y,m,d] = String(s).slice(0,10).split('-').map(Number); const j = toJ(y,m,d); return `${fa(j.jd)} ${JM[j.jm-1]} ${fa(j.jy)}`; };
const toEn = s => String(s ?? '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const NM = st => Number(st.meta?.numericMax) || 20;

/* ★ خواندن نمرهٔ توصیفی: فیلد mid (هستهٔ سامانه) و سایر نام‌ها ★ */
function LVI(st) {
  const ls = Array.isArray(st.levels) ? st.levels : [];
  const vals = ls.map((l, i) => {
    for (const k of ['mid', 'score', 'value', 'val', 'points', 'weight', 'n', 'v']) { const x = Number(l?.[k]); if (Number.isFinite(x)) return x; }
    return ls.length - i;
  });
  return { ls, vals, max: Math.max(1, ...vals) };
}
function fracOf(st, g) {
  if (g == null || g === '') return null;
  const { ls, vals, max } = LVI(st);
  if (typeof g === 'number') return Math.max(0, Math.min(1, g / NM(st)));
  const i = ls.findIndex(x => String(x.key) === String(g));
  if (i > -1) return Math.max(0, Math.min(1, vals[i] / max));
  const t = toEn(g).trim();
  if (t !== '' && Number.isFinite(Number(t))) return Math.max(0, Math.min(1, Number(t) / NM(st)));
  const j = ls.findIndex(x => String(x.label) === String(g));
  if (j > -1) return Math.max(0, Math.min(1, vals[j] / max));
  return null;
}
function lvLabel(st, g) {
  if (g == null || g === '') return '—';
  const { ls } = LVI(st);
  const i = ls.findIndex(x => String(x.key) === String(g));
  if (i > -1) return `${ls[i].icon || ''} ${ls[i].label || ''}`.trim();
  const t = toEn(g).trim();
  if (t !== '' && Number.isFinite(Number(t))) return fa(Number(t));
  return String(g);
}
function labelOfFrac(st, f) {
  const { ls, vals, max } = LVI(st);
  if (!ls.length || f == null) return '—';
  const target = f * max; let bi = 0, bd = Infinity;
  vals.forEach((v, i) => { const d = Math.abs(v - target); if (d < bd) { bd = d; bi = i; } });
  return `${ls[bi].icon || ''} ${ls[bi].label || ''}`.trim();
}
const n20 = (st, f) => f == null ? '—' : (f * NM(st)).toFixed(1);
const isNum = st => st.meta?.gradingMode === 'numeric';
const shown = (st, f) => isNum(st) ? n20(st, f) : labelOfFrac(st, f);

function calc(st, sid) {
  const s = (st.students || []).find(x => x.id === sid); if (!s) return null;
  let p = 0, l = 0, a = 0, e = 0, t = 0;
  for (const d in st.attendance || {}) { const v = st.attendance[d]?.[sid]; if (v) { t++; if (v === 'present') p++; else if (v === 'late') l++; else if (v === 'absent') a++; else if (v === 'excused') e++; } }
  let sum = 0, c = 0; const per = {};
  for (const aid in st.grades || {}) for (const sub in st.grades[aid]) {
    const f = fracOf(st, st.grades[aid][sub]?.[sid]);
    if (f != null) { sum += f; c++; (per[sub] ||= []).push({ f, d: (st.assessments || []).find(x => x.id === aid)?.date || '', g: st.grades[aid][sub][sid] }); }
  }
  const pts = (st.discipline || []).filter(r => r.sid === sid).reduce((x, r) => x + (r.points || 0), 0);
  const g = (st.groups || []).find(x => (x.members || []).includes(sid));
  const f = c ? sum / c : null;
  const risk = Math.round(Math.min(100, (f != null ? (1 - f) * 55 : 20) + (t ? (a / t) * 35 : 10) + Math.max(0, -pts) * 2));
  return { s, p, l, a, e, t, rate: t ? Math.round((p + l) / t * 100) : 0, f, c, pts, g, per, risk };
}
const riskIcon = r => r >= 70 ? '🔴' : r >= 45 ? '🟠' : r >= 25 ? '🟡' : '🟢';
const ranked = st => (st.students || []).map(s => calc(st, s.id)).filter(b => b && b.c).sort((a, b) => b.f - a.f);
const classF = st => { const r = ranked(st); return r.length ? r.reduce((a, b) => a + b.f, 0) / r.length : null; };

/* ---------- پیام‌های دانش‌آموز ---------- */
function mReport(st, sid, O) {
  const b = calc(st, sid); if (!b) return '❌ یافت نشد.';
  const rk = ranked(st), pos = rk.findIndex(x => x.s.id === sid) + 1;
  let t = `📊 <b>کارنامهٔ ${b.s.name}</b>\n━━━━━━━━━━\n🏫 ${st.meta?.school || ''}\n🎓 ${st.meta?.className || ''}\n\n`;
  if (b.g) t += `👥 گروه: <b>${b.g.name}</b>\n`;
  t += `📚 نتیجهٔ کل: <b>${shown(st, b.f)}</b>\n`;
  if (isNum(st)) t += `🔢 نمره: <b>${n20(st, b.f)}</b> از ${fa(NM(st))}\n`;
  if (O.privacy.showRank !== false && pos) t += `🏆 رتبه: <b>${fa(pos)}</b> از ${fa(rk.length)}\n`;
  t += `📅 حضور: <b>${fa(b.rate)}٪</b>\n⭐ امتیاز: <b>${b.pts > 0 ? '+' : ''}${fa(b.pts)}</b>\n📝 تعداد نمره: <b>${fa(b.c)}</b>\n${riskIcon(b.risk)} شاخص توجه: ${fa(b.risk)}/۱۰۰`;
  return t;
}
function mRank(st, sid, O) {
  if (O.privacy.showRank === false) return '🔒 نمایش رتبه توسط معلم غیرفعال شده است.';
  const rk = ranked(st), i = rk.findIndex(x => x.s.id === sid);
  if (i < 0) return '🏆 هنوز نمره‌ای ثبت نشده.';
  const me = rk[i], cf = classF(st);
  let t = `🏆 <b>رتبهٔ ${me.s.name}</b>\n━━━━━━━━━━\nرتبه: <b>${fa(i + 1)}</b> از ${fa(rk.length)}\nنتیجهٔ من: <b>${shown(st, me.f)}</b>\n`;
  if (O.privacy.showClassAvg !== false && cf != null) t += `میانگین کلاس: <b>${shown(st, cf)}</b>\n${me.f >= cf ? '📈 بالاتر از کلاس ✅' : '📉 پایین‌تر از کلاس'}`;
  return t;
}
function mAtt(st, sid) {
  const b = calc(st, sid); if (!b) return '❌';
  const v = st.attendance?.[today()]?.[sid], L = { present: '✅ حاضر', late: '⏰ تأخیر', absent: '❌ غایب', excused: '📋 موجه' };
  const last = Object.keys(st.attendance || {}).sort().reverse().map(d => { const x = st.attendance[d][sid]; return x ? `${jl(d)}: ${L[x]}` : null; }).filter(Boolean).slice(0, 7);
  return `📅 <b>حضور ${b.s.name}</b>\n━━━━━━━━━━\nامروز: <b>${v ? L[v] : 'ثبت نشده'}</b>\n\n✅ ${fa(b.p)} • ⏰ ${fa(b.l)} • ❌ ${fa(b.a)} • 📋 ${fa(b.e)}\n📊 نرخ: <b>${fa(b.rate)}٪</b> از ${fa(b.t)} روز\n\n<b>روزهای اخیر:</b>\n${last.join('\n') || '—'}`;
}
function mGrades(st, sid) {
  const b = calc(st, sid); if (!b) return '❌';
  const en = Object.entries(b.per).map(([sub, arr]) => { arr.sort((x, y) => String(y.d).localeCompare(String(x.d))); return [sub, arr[0]]; });
  if (!en.length) return `📝 <b>${b.s.name}</b>\n\nهنوز نمره‌ای ثبت نشده.`;
  return `📝 <b>آخرین نمرات ${b.s.name}</b>\n━━━━━━━━━━\n` + en.map(([sub, x]) => `▫️ <b>${sub}</b>: ${lvLabel(st, x.g)}${isNum(st) ? '' : ` (${n20(st, x.f)})`} • ${jl(x.d)}`).join('\n');
}
function mSubs(st, sid) {
  const b = calc(st, sid); if (!b) return '❌';
  const rows = Object.entries(b.per).map(([sub, arr]) => {
    const f = arr.reduce((a, x) => a + x.f, 0) / arr.length;
    return `▫️ <b>${sub}</b>\n   ${shown(st, f)} • ${fa(arr.length)} نمره`;
  });
  return `📚 <b>درس‌های ${b.s.name}</b>\n━━━━━━━━━━\n${rows.join('\n') || 'درسی ثبت نشده.'}`;
}
function mPts(st, sid) {
  const b = calc(st, sid); if (!b) return '❌';
  const ev = (st.discipline || []).filter(r => r.sid === sid).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  return `⭐ <b>امتیاز ${b.s.name}</b>\n━━━━━━━━━━\nجمع: <b>${b.pts > 0 ? '+' : ''}${fa(b.pts)}</b>\n\n` + (ev.length ? ev.slice(0, 8).map(r => `${r.points > 0 ? '🟢' : '🔴'} ${r.points > 0 ? '+' : ''}${fa(r.points)} • ${r.reason || ''} • ${jl(r.date)}`).join('\n') : 'رویدادی نیست 🌱');
}
function mCourt(st, sid) {
  const rs = (st.reports || []).filter(r => r.target === sid && r.status === 'approved').sort((a, b) => String(b.date).localeCompare(String(a.date)));
  if (!rs.length) return '🕊️ <b>رأیی علیه شما نیست</b>\nآفرین!';
  return `⚖️ <b>احکام</b>\n━━━━━━━━━━\n` + rs.slice(0, 5).map(r => `${r.verdict?.type === 'acquittal' ? '🕊️ برائت' : '🔨 محکومیت'} <b>${r.title}</b>\n${r.verdict?.text || ''}\n${jl(r.verdict?.date || r.date)}`).join('\n\n');
}
function mGrp(st, sid, O) {
  const g = (st.groups || []).find(x => (x.members || []).includes(sid));
  if (!g) return '🧩 در گروهی نیستید.';
  const ld = (st.students || []).find(s => s.id === g.leader);
  const bs = (g.members || []).map(m => calc(st, m)).filter(Boolean).filter(b => b.c);
  const gf = bs.length ? bs.reduce((a, b) => a + b.f, 0) / bs.length : null;
  let t = `🧩 <b>گروه ${g.name}</b>\n━━━━━━━━━━\n👥 ${fa((g.members || []).length)} عضو\n📚 نتیجهٔ گروه: <b>${shown(st, gf)}</b>\n`;
  if (ld) t += `🏅 سرگروه: <b>${ld.name}</b>\n`;
  if (O.privacy.showMembers !== false) t += '\n' + (g.members || []).map(m => { const s = (st.students || []).find(x => x.id === m); return s ? `▫️ ${s.name}${g.leader === m ? ' 🏅' : ''}${m === sid ? ' ⭐' : ''}` : ''; }).filter(Boolean).join('\n');
  return t;
}
function mRole(st, sid) {
  const R = st.roles || {}, names = { rep: '🎖️ نماینده', judge: '⚖️ قاضی', mayor: '🏙️ شهردار' };
  const mine = Object.keys(names).filter(k => R[k] === sid);
  const lead = (st.groups || []).filter(g => g.leader === sid).map(g => g.name);
  if (!mine.length && !lead.length) return '🏅 فعلاً مسئولیتی ندارید.';
  return `🏅 <b>مسئولیت‌های من</b>\n━━━━━━━━━━\n${mine.map(k => names[k]).join('\n')}${lead.length ? `\n🏅 سرگروه: ${lead.join('، ')}` : ''}`;
}
function mAI(st, sid, O) {
  const b = calc(st, sid); if (!b) return '❌';
  const subs = Object.entries(b.per).map(([sub, arr]) => ({ sub, f: arr.reduce((a, x) => a + x.f, 0) / arr.length })).sort((a, b) => b.f - a.f);
  const best = subs.slice(0, 2), weak = subs.slice(-2).reverse();
  let t = `🧠 <b>تحلیل ${b.s.name}</b>\n━━━━━━━━━━\n${riskIcon(b.risk)} شاخص توجه ${fa(b.risk)}/۱۰۰\n\n💪 قوت: ${best.map(x => x.sub).join('، ') || '—'}\n🎯 ضعف: ${weak.map(x => x.sub).join('، ') || '—'}\n📅 حضور ${fa(b.rate)}٪ • ⭐ ${fa(b.pts)}\n`;
  if (O.privacy.showClassAvg !== false) { const cf = classF(st); if (cf != null) t += `📊 میانگین کلاس: ${shown(st, cf)}\n`; }
  t += `\n🗺️ توصیه: ${weak[0] ? `روی «${weak[0].sub}» روزی ۱۵ دقیقه تمرین کن.` : 'روندت پایدار است، ادامه بده.'}`;
  return t;
}
function mQuiz(st, sid) {
  const now = Date.now();
  const qs = (st.quizzes || []).map(q => {
    const s = new Date(q.startAt).getTime(), e = new Date(q.endAt).getTime();
    const stt = q.forceClosed || now > e ? '⚪ پایان' : now < s ? '⏳ در انتظار' : '🟢 فعال';
    const my = q.submissions?.[sid];
    return `${stt} <b>${q.title}</b>\n${jl(String(q.startAt).slice(0, 10))} • ${fa(q.durationMin)} دقیقه${my ? `\n🎯 نمره: ${fa(my.score)}٪` : ''}`;
  });
  return `🧠 <b>آزمون‌ها</b>\n━━━━━━━━━━\n${qs.slice(0, 6).join('\n\n') || 'آزمونی نیست.'}`;
}
function mPoll(st, sid) {
  const ps = (st.polls || []).filter(p => p.status === 'active');
  if (!ps.length) return '🗳️ نظرسنجی فعالی نیست.';
  return `🗳️ <b>نظرسنجی‌های فعال</b>\n━━━━━━━━━━\n` + ps.slice(0, 5).map(p => `▫️ ${p.question}\n${p.votes?.[sid] !== undefined ? '✅ رأی دادی' : '⬜ رأی نداده‌ای'}`).join('\n\n');
}
function mNews(st) {
  const n = [...(st.news || [])].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || String(b.date).localeCompare(String(a.date))).slice(0, 3);
  return n.length ? `📰 <b>اخبار کلاس</b>\n━━━━━━━━━━\n\n` + n.map(x => `${x.pinned ? '📌' : '🔹'} <b>${x.title}</b>\n${(x.body || '').slice(0, 150)}\n${jl(x.date)}`).join('\n\n') : '📰 خبری نیست.';
}
const mInfo = st => `🏫 <b>اطلاعات کلاس</b>\n━━━━━━━━━━\n🏫 ${st.meta?.school || ''}\n🎓 ${st.meta?.className || ''}\n👨‍🏫 ${st.meta?.teacher || ''}\n📆 ${st.meta?.year || ''}\n👦 ${fa((st.students || []).length)} دانش‌آموز\n🧩 ${fa((st.groups || []).length)} گروه\n🧮 شیوه: ${isNum(st) ? 'عددی' : 'توصیفی'}`;
const mHelp = () => `❓ <b>راهنما</b>\n━━━━━━━━━━\nهمه‌چیز با دکمه‌ها کار می‌کند.\n📊 کارنامه • 🏆 رتبه • 📅 حضور\n📝 نمرات • ⭐ امتیاز • ⚖️ احکام\n🧩 گروه • 🏅 مسئولیت • 🧠 تحلیل\n📚 درس‌ها • 🧠 آزمون • 🗳️ نظرسنجی\n\n📞 پیام به معلم: دکمهٔ مربوطه\n🔑 ثبت‌نام: فقط کد ۶ رقمی را بفرست`;

/* ---------- پیام‌های معلم ---------- */
function dayCounts(st, d) {
  const rec = st.attendance?.[d] || {}, c = { present: 0, late: 0, absent: 0, excused: 0 };
  Object.values(rec).forEach(v => { if (c[v] != null) c[v]++; });
  const t = Object.values(rec).length;
  return { c, t, rate: t ? Math.round((c.present + c.late) / t * 100) : 0, absent: Object.entries(rec).filter(([, v]) => v === 'absent').map(([s]) => (st.students || []).find(x => x.id === s)?.name).filter(Boolean) };
}
function tToday(st) { const d = today(), x = dayCounts(st, d); return `📊 <b>امروز کلاس</b>\n${jl(d)}\n━━━━━━━━━━\n✅ ${fa(x.c.present)} • ⏰ ${fa(x.c.late)} • ❌ ${fa(x.c.absent)} • 📋 ${fa(x.c.excused)}\n📈 نرخ: <b>${fa(x.rate)}٪</b>\n👦 ${fa(x.t)} از ${fa((st.students || []).length)}`; }
function tAbsent(st) { const x = dayCounts(st, today()); return `🚨 <b>غایبین امروز</b>\n${jl(today())}\n━━━━━━━━━━\n${x.absent.length ? x.absent.map((n, i) => `${fa(i + 1)}. ${n}`).join('\n') : '🎉 غایبی نداریم!'}`; }
function tWeek(st) {
  const end = today(), start = shift(end, -6);
  const ds = Object.keys(st.attendance || {}).filter(d => d >= start && d <= end);
  let p = 0, t = 0; ds.forEach(d => Object.values(st.attendance[d]).forEach(v => { t++; if (v === 'present' || v === 'late') p++; }));
  const rk = ranked(st).slice(0, 3);
  return `📈 <b>گزارش هفتگی</b>\n${jl(start)} تا ${jl(end)}\n━━━━━━━━━━\n📅 روزها: ${fa(ds.length)}\n📊 حضور: <b>${t ? fa(Math.round(p / t * 100)) : 0}٪</b>\n📝 ارزشیابی: ${fa((st.assessments || []).length)}\n⭐ رویدادها: ${fa((st.discipline || []).length)}\n\n🏆 برترین‌ها:\n${rk.map((b, i) => `${['🥇','🥈','🥉'][i]} ${b.s.name} — ${shown(st, b.f)}`).join('\n') || '—'}`;
}
function tTop(st) { const rk = ranked(st).slice(0, 8); return `🏆 <b>برترین‌ها</b>\n━━━━━━━━━━\n${rk.map((b, i) => `${fa(i + 1)}. <b>${b.s.name}</b> — ${shown(st, b.f)} • حضور ${fa(b.rate)}٪`).join('\n') || '—'}`; }
function tRisk(st) {
  const all = (st.students || []).map(s => calc(st, s.id)).filter(Boolean);
  if (!all.length) return '👦 دانش‌آموزی نیست.';
  const hot = all.filter(b => b.risk >= 45).sort((a, b) => b.risk - a.risk);
  const list = (hot.length ? hot : all.slice().sort((a, b) => b.risk - a.risk)).slice(0, 10);
  return `${hot.length ? `⚠️ <b>نیازمند توجه (${fa(hot.length)})</b>` : '🌿 <b>کلاس پایدار — بیشترین شاخص‌ها</b>'}\n━━━━━━━━━━\n` +
    list.map(b => `${riskIcon(b.risk)} <b>${b.s.name}</b> — ${fa(b.risk)}\n   📚 ${b.c ? shown(st, b.f) : 'بدون نمره'} • 📅 ${fa(b.rate)}٪ • ⭐ ${fa(b.pts)}`).join('\n');
}
function tGroups(st) {
  const gs = (st.groups || []).map(g => {
    const bs = (g.members || []).map(m => calc(st, m)).filter(Boolean);
    const gr = bs.filter(b => b.c);
    const f = gr.length ? gr.reduce((a, b) => a + b.f, 0) / gr.length : null;
    const att = bs.length ? Math.round(bs.reduce((a, b) => a + b.rate, 0) / bs.length) : 0;
    const ld = (st.students || []).find(s => s.id === g.leader);
    return { g, f, att, n: (g.members || []).length, gr: gr.length, pts: bs.reduce((a, b) => a + b.pts, 0), ld };
  }).sort((a, b) => (b.f || 0) - (a.f || 0));
  if (!gs.length) return '🧩 گروهی نیست.';
  return '🧩 <b>گروه‌ها و نمرات</b>\n━━━━━━━━━━\n' + gs.map((x, i) =>
    `${i === 0 ? '👑' : fa(i + 1) + '.'} <b>${x.g.name}</b>\n   📚 <b>${shown(st, x.f)}</b> (${fa(x.gr)} نمره‌دار)\n   👥 ${fa(x.n)} • 📅 ${fa(x.att)}٪ • ⭐ ${fa(x.pts)}${x.ld ? `\n   🏅 ${x.ld.name}` : ''}`).join('\n\n');
}
function tAsmt(st) {
  const list = [...(st.assessments || [])].sort((x, y) => String(y.date).localeCompare(String(x.date)));
  if (!list.length) return '📝 ارزشیابی‌ای نیست.';
  const out = [];
  for (const a of list.slice(0, 2)) {
    const subs = (a.subjects && a.subjects.length) ? a.subjects : Object.keys(st.grades?.[a.id] || {});
    let sum = 0, c = 0; const per = [];
    for (const sub of subs) {
      const col = st.grades?.[a.id]?.[sub] || {};
      let s = 0, n = 0;
      for (const sid in col) { const f = fracOf(st, col[sid]); if (f != null) { s += f; n++; sum += f; c++; } }
      per.push(`▫️ ${sub}: <b>${n ? shown(st, s / n) : '—'}</b> (${fa(n)} نمره)`);
    }
    out.push(`📝 <b>${a.title}</b>\n📆 ${jl(a.date)}\n🧾 نمرات: <b>${fa(c)}</b> • 📊 میانگین: <b>${c ? shown(st, sum / c) : '—'}</b>\n${per.join('\n') || '▫️ درسی نیست'}`);
  }
  return out.join('\n\n━━━━━━━━━━\n\n');
}
async function tRegs(st) {
  const regs = await allRegs(), stu = regs.filter(r => r.role === 'student');
  const total = (st.students || []).length;
  const pend = (st.students || []).filter(s => !stu.some(r => String(r.code) === String(s.code)));
  return `📱 <b>ثبت‌نام ربات</b>\n━━━━━━━━━━\n✅ ${fa(stu.length)} از ${fa(total)} (${fa(total ? Math.round(stu.length / total * 100) : 0)}٪)\n👨‍🏫 معلم/مدیر: ${fa(regs.length - stu.length)}\n\n⏳ در انتظار (${fa(pend.length)}):\n${pend.slice(0, 12).map(s => `▫️ ${s.name} — <code>${s.code}</code>`).join('\n') || '🎉 همه ثبت‌نام کرده‌اند'}`;
}

/* ---------- هندلر ---------- */
export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      if (req.query.debug === '1') {
        const st = await getState(); const regs = await allRegs();
        let gc = 0, sample = null;
        for (const aid in st?.grades || {}) for (const sub in st.grades[aid]) for (const sid in st.grades[aid][sub]) { gc++; if (!sample) sample = { g: st.grades[aid][sub][sid], sub }; }
        return res.status(200).json({ TOKEN: !!T, SB_URL: !!U, SB_KEY: !!K, table: CT, students: st?.students?.length ?? 0, regs: regs.length, mode: st?.meta?.gradingMode, levels: (st?.levels || []).map(l => ({ key: l.key, mid: l.mid, score: l.score })), gradesCount: gc, sample, sampleFrac: sample ? fracOf(st, sample.g) : null, opts: st?.meta?.bale || 'defaults' });
      }
      if (!T) return res.status(200).json({ ok: false, description: 'BALE_BOT_TOKEN نیست' });
      if (req.query.set === '1') return res.status(200).json((await bale('setWebhook', { url: `https://${req.headers.host}/api/bale-webhook` })).j);
      if (req.query.del === '1') return res.status(200).json((await bale('deleteWebhook', {})).j);
      if (req.query.cmds === '1') return res.status(200).json((await bale('setMyCommands', { commands: [{ command: 'start', description: 'منوی اصلی' }, { command: 'register', description: 'ثبت‌نام با کد' }, { command: 'menu', description: 'نمایش منو' }, { command: 'help', description: 'راهنما' }, { command: 'unreg', description: 'لغو ثبت‌نام' }] })).j);
      return res.status(200).json({ ok: true, service: 'bale-webhook' });
    }
    if (req.method !== 'POST') return res.status(405).json({ ok: false });
    if (!T || !U || !K) return res.status(200).json({ ok: false, description: 'env ناقص' });

    const u = req.body || {};

    if (u.callback_query) {
      const cq = u.callback_query, chat = cq.message?.chat?.id, act = String(cq.data || '');
      await bale('answerCallbackQuery', { callback_query_id: cq.id });
      if (!chat) return res.status(200).json({ ok: true });
      const st0 = await getState(); const O = opts(st0);

      if (act === 'unreg') {
        if (O.student.unreg === false) return res.status(200).json(await send(chat, OFF, BACK));
        return res.status(200).json(await send(chat, '🚪 ثبت‌نام لغو شود؟', [[{ text: '✅ بله', callback_data: 'unreg_yes' }, { text: '❌ انصراف', callback_data: 'menu' }]]));
      }
      if (act === 'unreg_yes') {
        await rq(`${U}/rest/v1/bale_registrations?chat_id=eq.${encodeURIComponent(String(chat))}`, { method: 'DELETE', headers: H() });
        return res.status(200).json(await send(chat, '✅ لغو شد. برای شروع، کد خود را بفرست.'));
      }
      const reg = await getReg(chat);
      if (act === 'menu') return res.status(200).json(await send(chat, reg ? `🏠 <b>منوی اصلی</b>\n👤 ${reg.name}` : '🔑 کد ۶ رقمی خود را بفرست.', reg ? menuOf(reg.role, O) : undefined));
      if (!reg) return res.status(200).json(await send(chat, '🔑 کد خود را بفرست (۶ رقم).'));
      if (!st0) return res.status(200).json(await send(chat, '❌ دادهٔ کلاس خوانده نشد.'));

      const isTch = reg.role === 'teacher' || reg.role === 'principal';
      const sid = reg.sid || (st0.students || []).find(x => String(x.code) === String(reg.code))?.id;
      const gate = isTch ? O.teacher : O.student;
      const keyOf = { report: 'report', rank: 'rank', att: 'att', grades: 'grades', subs: 'subs', pts: 'pts', court: 'court', grp: 'grp', role: 'role', ai: 'ai', quiz: 'quiz', poll: 'poll', news: 'news', info: 'info', msg: 'msg', t_today: 'today', t_absent: 'absent', t_week: 'week', t_top: 'top', t_risk: 'risk', t_groups: 'groups', t_asmt: 'asmt', t_regs: 'regs', t_bcnews: 'bcnews', t_bc: 'bc', t_search: 'search' };
      if (keyOf[act] && gate[keyOf[act]] === false) return res.status(200).json(await send(chat, OFF, BACK));

      let txt = mHelp();
      if (act === 'report') txt = sid ? mReport(st0, sid, O) : '❌ کد نامعتبر';
      else if (act === 'rank') txt = sid ? mRank(st0, sid, O) : '❌';
      else if (act === 'att') txt = sid ? mAtt(st0, sid) : '❌';
      else if (act === 'grades') txt = sid ? mGrades(st0, sid) : '❌';
      else if (act === 'subs') txt = sid ? mSubs(st0, sid) : '❌';
      else if (act === 'pts') txt = sid ? mPts(st0, sid) : '❌';
      else if (act === 'court') txt = sid ? mCourt(st0, sid) : '❌';
      else if (act === 'grp') txt = sid ? mGrp(st0, sid, O) : '❌';
      else if (act === 'role') txt = sid ? mRole(st0, sid) : '❌';
      else if (act === 'ai') txt = sid ? mAI(st0, sid, O) : '❌';
      else if (act === 'quiz') txt = sid ? mQuiz(st0, sid) : '❌';
      else if (act === 'poll') txt = sid ? mPoll(st0, sid) : '❌';
      else if (act === 'news') txt = mNews(st0);
      else if (act === 'info') txt = mInfo(st0);
      else if (act === 'msg') txt = '📞 پیام خود را با این قالب بفرست:\n<code>/msg متن پیام</code>';
      else if (act.startsWith('rep:')) txt = isTch ? mReport(st0, act.slice(4), O) : OFF;
      else if (isTch) {
        if (act === 't_today') txt = tToday(st0);
        else if (act === 't_absent') txt = tAbsent(st0);
        else if (act === 't_week') txt = tWeek(st0);
        else if (act === 't_top') txt = tTop(st0);
        else if (act === 't_risk') txt = tRisk(st0);
        else if (act === 't_groups') txt = tGroups(st0);
        else if (act === 't_asmt') txt = tAsmt(st0);
        else if (act === 't_regs') txt = await tRegs(st0);
        else if (act === 't_search') txt = '🔍 بفرست:\n<code>/s نام یا کد</code>';
        else if (act === 't_bc') txt = '📨 بفرست:\n<code>/bc متن پیام</code>';
        else if (act === 't_bcnews') {
          const n = [...(st0.news || [])].sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
          if (!n) txt = '📰 خبری نیست.';
          else { const regs = (await allRegs()).filter(r => r.role === 'student'); let ok = 0; for (const r of regs) { const x = await send(r.chat_id, `📢 <b>${n.title}</b>\n\n${n.body}`); if (x.ok) ok++; await new Promise(z => setTimeout(z, 120)); } txt = `✅ خبر به ${fa(ok)} نفر ارسال شد.`; }
        }
      }
      return res.status(200).json(await send(chat, txt, BACK));
    }

    const msg = u.message;
    if (!msg || !msg.text) return res.status(200).json({ ok: true });
    const chat = msg.chat.id, text = msg.text.trim(), nm = msg.from?.first_name || 'کاربر', un = msg.from?.username || '';
    const st = await getState(); const O = opts(st);

    if (text.startsWith('/start') || text.startsWith('/menu')) {
      const reg = await getReg(chat);
      if (reg) return res.status(200).json(await send(chat, `👋 سلام <b>${reg.name}</b>!\nاز منو انتخاب کن:`, menuOf(reg.role, O)));
      return res.status(200).json(await send(chat, `👋 سلام ${nm}!\n\n🔑 فقط <b>کد ۶ رقمی</b> خودت را بفرست.\nمثلاً:\n<code>123456</code>`));
    }
    if (text.startsWith('/help')) { const reg = await getReg(chat); return res.status(200).json(await send(chat, mHelp(), reg ? BACK : undefined)); }
    if (text.startsWith('/unreg')) {
      await rq(`${U}/rest/v1/bale_registrations?chat_id=eq.${encodeURIComponent(String(chat))}`, { method: 'DELETE', headers: H() });
      return res.status(200).json(await send(chat, '✅ لغو شد.'));
    }

    const code = toEn(text.replace(/^\/register@?\S*/i, '')).replace(/[\s\-ـ_.]/g, '').replace(/\D/g, '');
    if (/^\d{4,12}$/.test(code)) {
      if (!st) return res.status(200).json(await send(chat, '❌ دادهٔ کلاس خوانده نشد.'));
      let name = '', role = 'student', sid = null;
      if (String(st.meta?.teacherCode || '') === code) { name = st.meta?.teacher || 'معلم'; role = 'teacher'; }
      else if (String(st.meta?.principalCode || '') === code) { name = st.meta?.principal || 'مدیر'; role = 'principal'; }
      else { const s = (st.students || []).find(x => String(x.code) === code); if (!s) return res.status(200).json(await send(chat, '❌ این کد در سامانه نیست.')); name = s.name; sid = s.id; }
      const w = await register(chat, code, name, role, sid, un);
      if (!w.ok) return res.status(200).json(await send(chat, '❌ ذخیره نشد:\n<code>' + w.err + '</code>'));
      const extra = O.auto.welcome !== false ? '\nاز این به بعد پیام‌های مهمت همین‌جا می‌آید.' : '';
      return res.status(200).json(await send(chat, `✅ <b>ثبت‌نام شد!</b>\n\n👤 ${name}${extra}\nاز دکمه‌ها انتخاب کن 👇`, menuOf(role, O)));
    }

    const reg = await getReg(chat);
    if (!reg) return res.status(200).json(await send(chat, '🔑 کد ۶ رقمی خود را بفرست.'));
    if (text.startsWith('/msg')) {
      if (O.student.msg === false) return res.status(200).json(await send(chat, OFF, BACK));
      const body = text.replace('/msg', '').trim();
      if (!body) return res.status(200).json(await send(chat, '⚠️ متن خالی است.'));
      const tchs = (await allRegs()).filter(r => r.role === 'teacher' || r.role === 'principal');
      const extra = O.targets.teacherChat ? [{ chat_id: O.targets.teacherChat }] : [];
      if (!tchs.length && !extra.length) return res.status(200).json(await send(chat, '⚠️ معلم در ربات ثبت‌نام نکرده.'));
      for (const t of [...tchs, ...extra]) await send(t.chat_id, `📞 <b>پیام از ${reg.name}</b>\n\n${body}`);
      return res.status(200).json(await send(chat, '✅ پیام به معلم ارسال شد.', BACK));
    }
    if (text.startsWith('/bc') && (reg.role === 'teacher' || reg.role === 'principal')) {
      if (O.teacher.bc === false) return res.status(200).json(await send(chat, OFF, BACK));
      const body = text.replace('/bc', '').trim(); if (!body) return res.status(200).json(await send(chat, '⚠️ متن خالی است.'));
      const regs = (await allRegs()).filter(r => r.role === 'student'); let ok = 0;
      for (const r of regs) { const x = await send(r.chat_id, `📨 <b>پیام معلم</b>\n\n${body}`); if (x.ok) ok++; await new Promise(z => setTimeout(z, 120)); }
      return res.status(200).json(await send(chat, `✅ به ${fa(ok)} نفر ارسال شد.`, BACK));
    }
    if (text.startsWith('/s') && (reg.role === 'teacher' || reg.role === 'principal') && st) {
      if (O.teacher.search === false) return res.status(200).json(await send(chat, OFF, BACK));
      const q = toEn(text.replace('/s', '')).trim();
      const found = (st.students || []).filter(s => s.name.includes(q) || String(s.code).includes(q)).slice(0, 6);
      if (!found.length) return res.status(200).json(await send(chat, '❌ یافت نشد.', BACK));
      return res.status(200).json(await send(chat, '🔍 نتایج:', found.map(s => [{ text: `📊 ${s.name}`, callback_data: 'rep:' + s.id }])));
    }
    return res.status(200).json(await send(chat, 'از منو انتخاب کن:', menuOf(reg.role, O)));
  } catch (e) {
    return res.status(200).json({ ok: false, description: String(e && e.message || e) });
  }
}
