// api/bale-webhook.js — بدون import • ثبت‌نام تضمینی • منوی کامل دانش‌آموز/معلم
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
/* تبدیل هر شکل کد به عدد خالص: فارسی/عربی، فاصله، خط تیره */
function normCode(s) {
  return String(s || '')
    .replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    .replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d))
    .replace(/[\s\-ـ_.]/g, '')
    .replace(/^\/register@?\S*/i, '')
    .replace(/\D/g, '');
}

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
async function allRegs() {
  const r = await sbGet('bale_registrations', 'select=*&limit=500');
  return Array.isArray(r.j) ? r.j : [];
}
async function register(chat, code, name, role, sid, username) {
  await rq(`${U}/rest/v1/bale_registrations?or=(chat_id.eq.${encodeURIComponent(String(chat))},code.eq.${encodeURIComponent(code)})`, { method: 'DELETE', headers: H() });
  const r = await rq(`${U}/rest/v1/bale_registrations`, {
    method: 'POST', headers: { ...H(), Prefer: 'return=representation' },
    body: JSON.stringify({ code, name, role, sid: sid || null, chat_id: String(chat), username: username || null, updated_at: new Date().toISOString() })
  });
  return { ok: r.ok && Array.isArray(r.j) && !!r.j[0], err: r.ok ? '' : `HTTP ${r.status} ${r.txt.slice(0, 160)}` };
}

/* ---------- منوها ---------- */
const MENU_S = [
  [{ text: '📊 کارنامه من', callback_data: 'report' }, { text: '🏆 رتبه من', callback_data: 'rank' }],
  [{ text: '📅 حضور من', callback_data: 'att' }, { text: '📝 نمرات من', callback_data: 'grades' }],
  [{ text: '⭐ امتیاز من', callback_data: 'pts' }, { text: '⚖️ احکام من', callback_data: 'court' }],
  [{ text: '🧩 گروه من', callback_data: 'grp' }, { text: '🏅 مسئولیت من', callback_data: 'role' }],
  [{ text: '🧠 تحلیل من', callback_data: 'ai' }, { text: '📚 درس‌های من', callback_data: 'subs' }],
  [{ text: '🧠 آزمون‌ها', callback_data: 'quiz' }, { text: '🗳️ نظرسنجی', callback_data: 'poll' }],
  [{ text: '📰 اخبار', callback_data: 'news' }, { text: '🏫 کلاس', callback_data: 'info' }],
  [{ text: '📞 پیام به معلم', callback_data: 'msg' }, { text: '🔄 به‌روزرسانی', callback_data: 'report' }],
  [{ text: '❓ راهنما', callback_data: 'help' }, { text: '🚪 لغو ثبت‌نام', callback_data: 'unreg' }]
];
const MENU_T = [
  [{ text: '📊 امروز کلاس', callback_data: 't_today' }, { text: '🚨 غایبین امروز', callback_data: 't_absent' }],
  [{ text: '📈 گزارش هفتگی', callback_data: 't_week' }, { text: '🏆 برترین‌ها', callback_data: 't_top' }],
  [{ text: '⚠️ نیازمند توجه', callback_data: 't_risk' }, { text: '🧩 گروه‌ها', callback_data: 't_groups' }],
  [{ text: '📝 آخرین ارزشیابی', callback_data: 't_asmt' }, { text: '📱 ثبت‌نام‌ها', callback_data: 't_regs' }],
  [{ text: '📢 خبر آخر → همه', callback_data: 't_bcnews' }, { text: '📨 پیام همگانی', callback_data: 't_bc' }],
  [{ text: '🔍 جستجوی دانش‌آموز', callback_data: 't_search' }, { text: '🏫 کلاس', callback_data: 'info' }],
  [{ text: '❓ راهنما', callback_data: 'help' }]
];
const BACK = [[{ text: '⬅️ منوی اصلی', callback_data: 'menu' }]];
const menuOf = r => (r === 'teacher' || r === 'principal') ? MENU_T : MENU_S;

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
/* ---------- خواندن مقاوم نمره (توصیفی/عددی، هر نام فیلد) ---------- */
const toEn = s => String(s ?? '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d));
const NM = st => Number(st.meta?.numericMax) || 20;
function LVI(st) {
  const ls = Array.isArray(st.levels) ? st.levels : [];
  const vals = ls.map((l, i) => {
    for (const k of ['score', 'mid', 'value', 'val', 'points', 'weight', 'n', 'v']) {
      const x = Number(l?.[k]); if (Number.isFinite(x)) return x;
    }
    return ls.length - i;               // پیش‌فرض: سطح اول بالاترین
  });
  return { ls, vals, max: Math.max(1, ...vals) };
}
const MX = st => LVI(st).max;
function fracOf(st, g) {                 // کسر ۰..۱ از هر نمره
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
const sc = (st, g) => { const f = fracOf(st, g); return f == null ? null : f * MX(st); };
function lv(st, g) {
  if (g == null || g === '') return '—';
  const { ls } = LVI(st);
  const i = ls.findIndex(x => String(x.key) === String(g));
  if (i > -1) return `${ls[i].icon || ''} ${ls[i].label || ''}`.trim();
  const t = toEn(g).trim();
  if (t !== '' && Number.isFinite(Number(t))) return fa(Number(t));
  return String(g);
}
const sidOf = (st, code) => (st.students||[]).find(x => String(x.code) === String(code))?.id;

function calc(st, sid) {
  const s = (st.students||[]).find(x=>x.id===sid); if (!s) return null;
  let p=0,l=0,a=0,e=0,t=0;
  for (const d in st.attendance||{}) { const v = st.attendance[d]?.[sid]; if (v) { t++; if (v==='present')p++; else if (v==='late')l++; else if (v==='absent')a++; else if (v==='excused')e++; } }
  let sum=0,c=0; const per={};
  for (const aid in st.grades||{}) for (const sub in st.grades[aid]) {
    const v = sc(st, st.grades[aid][sub]?.[sid]);
    if (v!=null) { sum+=v; c++; (per[sub] ||= []).push({ v, d: st.assessments?.find(x=>x.id===aid)?.date || '' }); }
  }
  const pts = (st.discipline||[]).filter(r=>r.sid===sid).reduce((x,r)=>x+(r.points||0),0);
  const g = (st.groups||[]).find(x=>(x.members||[]).includes(sid));
  const avg = c ? sum/c : 0;
  const risk = Math.round(Math.min(100, (c ? Math.max(0,(MX(st)-avg)/MX(st))*55 : 20) + (t ? (a/t)*35 : 10) + Math.max(0,-pts)*2));
  return { s,p,l,a,e,t,rate:t?Math.round((p+l)/t*100):0, avg, avgN:c?(avg/MX(st)*NM(st)).toFixed(1):'—', c, pts, g, per, risk };
}
const riskLbl = r => r >= 70 ? '🔴 پرخطر' : r >= 45 ? '🟠 نیازمند توجه' : r >= 25 ? '🟡 قابل بهبود' : '🟢 پایدار';
const ranked = st => (st.students||[]).map(s=>calc(st,s.id)).filter(b=>b&&b.c).sort((a,b)=>b.avg-a.avg);

/* ---------- پیام‌های دانش‌آموز ---------- */
function mReport(st, sid) {
  const b = calc(st, sid); if (!b) return '❌ یافت نشد.';
  const rk = ranked(st), pos = rk.findIndex(x=>x.s.id===sid)+1;
  return `📊 <b>کارنامهٔ ${b.s.name}</b>\n━━━━━━━━━━\n🏫 ${st.meta?.school||''}\n🎓 ${st.meta?.className||''}\n\n`
    + (b.g?`👥 گروه: <b>${b.g.name}</b>\n`:'')
    + `📚 میانگین: <b>${b.avgN}</b> از ${fa(NM(st))}\n🏆 رتبه: <b>${pos?fa(pos):'—'}</b> از ${fa(rk.length)}\n`
    + `📅 حضور: <b>${fa(b.rate)}٪</b>\n⭐ امتیاز: <b>${b.pts>0?'+':''}${fa(b.pts)}</b>\n${riskLbl(b.risk)} (${fa(b.risk)}/۱۰۰)`;
}
function mRank(st, sid) {
  const rk = ranked(st), i = rk.findIndex(x=>x.s.id===sid);
  if (i<0) return '🏆 هنوز نمره‌ای ثبت نشده.';
  const me = rk[i], cls = rk.reduce((a,b)=>a+b.avg,0)/rk.length;
  let t = `🏆 <b>رتبهٔ ${me.s.name}</b>\n━━━━━━━━━━\nرتبه: <b>${fa(i+1)}</b> از ${fa(rk.length)}\nمیانگین من: <b>${me.avgN}</b>\nمیانگین کلاس: <b>${(cls/MX(st)*NM(st)).toFixed(1)}</b>\n`;
  t += me.avg>=cls ? '📈 بالاتر از میانگین کلاس ✅' : '📉 پایین‌تر از میانگین کلاس';
  if (rk[i-1]) t += `\n⬆️ نفر بالاتر: ${rk[i-1].s.name}`;
  return t;
}
function mAtt(st, sid) {
  const b = calc(st, sid); if (!b) return '❌';
  const v = st.attendance?.[today()]?.[sid], L={present:'✅ حاضر',late:'⏰ تأخیر',absent:'❌ غایب',excused:'📋 موجه'};
  const last = Object.keys(st.attendance||{}).sort().slice(-10).reverse()
    .map(d=>{const x=st.attendance[d][sid];return x?`${jl(d)}: ${L[x]}`:null;}).filter(Boolean).slice(0,7);
  return `📅 <b>حضور ${b.s.name}</b>\n━━━━━━━━━━\nامروز: <b>${v?L[v]:'ثبت نشده'}</b>\n\n✅ ${fa(b.p)} • ⏰ ${fa(b.l)} • ❌ ${fa(b.a)} • 📋 ${fa(b.e)}\n📊 نرخ: <b>${fa(b.rate)}٪</b> از ${fa(b.t)} روز\n\n<b>روزهای اخیر:</b>\n${last.join('\n')||'—'}`;
}
function mGrades(st, sid) {
  const b = calc(st, sid); if (!b) return '❌';
  const en = Object.entries(b.per).map(([sub,arr])=>{ arr.sort((x,y)=>String(y.d).localeCompare(String(x.d))); return [sub, arr[0]]; });
  if (!en.length) return `📝 <b>${b.s.name}</b>\n\nهنوز نمره‌ای ثبت نشده.`;
  return `📝 <b>آخرین نمرات ${b.s.name}</b>\n━━━━━━━━━━\n` + en.map(([sub,x])=>{
    const g = Object.keys(st.grades).map(a=>st.grades[a][sub]?.[sid]).filter(v=>v!=null).pop();
    return `▫️ <b>${sub}</b>: ${lv(st,g)} • ${jl(x.d)}`;
  }).join('\n');
}
function mSubs(st, sid) {
  const b = calc(st, sid); if (!b) return '❌';
  const rows = Object.entries(b.per).map(([sub,arr])=>{
    const avg = arr.reduce((a,x)=>a+x.v,0)/arr.length;
    return `▫️ <b>${sub}</b>\n   میانگین ${(avg/MX(st)*NM(st)).toFixed(1)} • ${fa(arr.length)} نمره`;
  });
  return `📚 <b>درس‌های ${b.s.name}</b>\n━━━━━━━━━━\n${rows.join('\n')||'درسی ثبت نشده.'}`;
}
function mPts(st, sid) {
  const b = calc(st, sid); if (!b) return '❌';
  const ev = (st.discipline||[]).filter(r=>r.sid===sid).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  return `⭐ <b>امتیاز ${b.s.name}</b>\n━━━━━━━━━━\nجمع: <b>${b.pts>0?'+':''}${fa(b.pts)}</b>\n\n`
    + (ev.length ? ev.slice(0,8).map(r=>`${r.points>0?'🟢':'🔴'} ${r.points>0?'+':''}${fa(r.points)} • ${r.reason||''} • ${jl(r.date)}`).join('\n') : 'رویدادی نیست 🌱');
}
function mCourt(st, sid) {
  const rs = (st.reports||[]).filter(r=>r.target===sid && r.status==='approved').sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  if (!rs.length) return '🕊️ <b>رأیی علیه شما نیست</b>\nآفرین!';
  return `⚖️ <b>احکام ${st.students.find(x=>x.id===sid)?.name||''}</b>\n━━━━━━━━━━\n`
    + rs.slice(0,5).map(r=>`${r.verdict?.type==='acquittal'?'🕊️ برائت':'🔨 محکومیت'} <b>${r.title}</b>\n${r.verdict?.text||''}\n${jl(r.verdict?.date||r.date)}`).join('\n\n');
}
function mGrp(st, sid) {
  const g = (st.groups||[]).find(x=>(x.members||[]).includes(sid));
  if (!g) return '🧩 در گروهی نیستید.';
  const ld = (st.students||[]).find(s=>s.id===g.leader);
  return `🧩 <b>گروه ${g.name}</b>\n━━━━━━━━━━\n👥 ${fa((g.members||[]).length)} عضو\n${ld?`🏅 سرگروه: <b>${ld.name}</b>\n`:''}\n`
    + (g.members||[]).map(m=>{const s=(st.students||[]).find(x=>x.id===m);return s?`▫️ ${s.name}${g.leader===m?' 🏅':''}${m===sid?' ⭐ (شما)':''}`:'';}).filter(Boolean).join('\n');
}
function mRole(st, sid) {
  const R = st.roles||{}, names={rep:'🎖️ نماینده',judge:'⚖️ قاضی',mayor:'🏙️ شهردار'};
  const mine = Object.keys(names).filter(k=>R[k]===sid);
  const lead = (st.groups||[]).filter(g=>g.leader===sid).map(g=>g.name);
  if (!mine.length && !lead.length) return '🏅 فعلاً مسئولیتی ندارید.';
  return `🏅 <b>مسئولیت‌های من</b>\n━━━━━━━━━━\n${mine.map(k=>names[k]).join('\n')}${lead.length?`\n🏅 سرگروه: ${lead.join('، ')}`:''}`;
}
function mAI(st, sid) {
  const b = calc(st, sid); if (!b) return '❌';
  const subs = Object.entries(b.per).map(([sub,arr])=>({sub,avg:arr.reduce((a,x)=>a+x.v,0)/arr.length})).sort((a,b)=>b.avg-a.avg);
  const best = subs.slice(0,2), weak = subs.slice(-2).reverse();
  return `🧠 <b>تحلیل ${b.s.name}</b>\n━━━━━━━━━━\n${riskLbl(b.risk)} • شاخص ${fa(b.risk)}/۱۰۰\n\n`
    + `💪 قوت: ${best.map(x=>x.sub).join('، ')||'—'}\n🎯 ضعف: ${weak.map(x=>x.sub).join('، ')||'—'}\n`
    + `📅 حضور ${fa(b.rate)}٪ • ⭐ امتیاز ${fa(b.pts)}\n\n🗺️ توصیه: ${weak[0]?`روی «${weak[0].sub}» تمرکز کن؛ روزی ۱۵ دقیقه تمرین.`:'وضعیتت پایدار است، همین روند را ادامه بده.'}`;
}
function mQuiz(st, sid) {
  const now = Date.now();
  const qs = (st.quizzes||[]).map(q=>{
    const s=new Date(q.startAt).getTime(), e=new Date(q.endAt).getTime();
    const stt = q.forceClosed||now>e ? '⚪ پایان' : now<s ? '⏳ در انتظار' : '🟢 فعال';
    const my = q.submissions?.[sid];
    return `${stt} <b>${q.title}</b>\n${jl(String(q.startAt).slice(0,10))} • ${fa(q.durationMin)} دقیقه${my?`\n🎯 نمرهٔ شما: ${fa(my.score)}٪`:''}`;
  });
  return `🧠 <b>آزمون‌ها</b>\n━━━━━━━━━━\n${qs.slice(0,6).join('\n\n')||'آزمونی نیست.'}\n\nبرای شرکت، وارد سامانه شو.`;
}
function mPoll(st, sid) {
  const ps = (st.polls||[]).filter(p=>p.status==='active');
  if (!ps.length) return '🗳️ نظرسنجی فعالی نیست.';
  return `🗳️ <b>نظرسنجی‌های فعال</b>\n━━━━━━━━━━\n` + ps.slice(0,5).map(p=>`▫️ ${p.question}\n${p.votes?.[sid]!==undefined?'✅ رأی دادی':'⬜ رأی نداده‌ای'}`).join('\n\n');
}
function mNews(st) {
  const n = [...(st.news||[])].sort((a,b)=>(b.pinned?1:0)-(a.pinned?1:0)||String(b.date).localeCompare(String(a.date))).slice(0,3);
  return n.length ? `📰 <b>اخبار کلاس</b>\n━━━━━━━━━━\n\n`+n.map(x=>`${x.pinned?'📌':'🔹'} <b>${x.title}</b>\n${(x.body||'').slice(0,150)}\n${jl(x.date)}`).join('\n\n') : '📰 خبری نیست.';
}
const mInfo = st => `🏫 <b>اطلاعات کلاس</b>\n━━━━━━━━━━\n🏫 ${st.meta?.school||''}\n🎓 ${st.meta?.className||''}\n👨‍🏫 ${st.meta?.teacher||''}\n📆 ${st.meta?.year||''}\n👦 ${fa((st.students||[]).length)} دانش‌آموز\n🧩 ${fa((st.groups||[]).length)} گروه`;
const mHelp = r => `❓ <b>راهنما</b>\n━━━━━━━━━━\nهمه‌چیز با دکمه‌ها کار می‌کند؛ نیازی به تایپ نیست.\n\n📊 کارنامه • 🏆 رتبه • 📅 حضور\n📝 نمرات • ⭐ امتیاز • ⚖️ احکام\n🧩 گروه • 🏅 مسئولیت • 🧠 تحلیل\n📚 درس‌ها • 🧠 آزمون • 🗳️ نظرسنجی\n\n📞 برای پیام به معلم: دکمهٔ «پیام به معلم»\n🚪 لغو ثبت‌نام: دکمهٔ مربوطه${r==='teacher'||r==='principal'?'\n\n👨‍🏫 شما دسترسی معلم دارید؛ منوی مدیریتی نمایش داده می‌شود.':''}`;

/* ---------- پیام‌های معلم ---------- */
function dayCounts(st, d) {
  const rec = st.attendance?.[d]||{}, c={present:0,late:0,absent:0,excused:0};
  Object.values(rec).forEach(v=>{if(c[v]!=null)c[v]++;});
  const t=Object.values(rec).length;
  return { c, t, rate: t?Math.round((c.present+c.late)/t*100):0, absent: Object.entries(rec).filter(([,v])=>v==='absent').map(([s])=>(st.students||[]).find(x=>x.id===s)?.name).filter(Boolean) };
}
function tToday(st) {
  const d = today(), x = dayCounts(st, d);
  return `📊 <b>امروز کلاس</b>\n${jl(d)}\n━━━━━━━━━━\n✅ ${fa(x.c.present)} • ⏰ ${fa(x.c.late)} • ❌ ${fa(x.c.absent)} • 📋 ${fa(x.c.excused)}\n📈 نرخ: <b>${fa(x.rate)}٪</b>\n👦 ثبت‌شده: ${fa(x.t)} از ${fa((st.students||[]).length)}`;
}
function tAbsent(st) {
  const x = dayCounts(st, today());
  return `🚨 <b>غایبین امروز</b>\n${jl(today())}\n━━━━━━━━━━\n${x.absent.length?x.absent.map((n,i)=>`${fa(i+1)}. ${n}`).join('\n'):'🎉 غایبی نداریم!'}`;
}
function tWeek(st) {
  const end = today(), start = shift(end,-6);
  const ds = Object.keys(st.attendance||{}).filter(d=>d>=start&&d<=end);
  let p=0,t=0; ds.forEach(d=>Object.values(st.attendance[d]).forEach(v=>{t++;if(v==='present'||v==='late')p++;}));
  const rk = ranked(st).slice(0,3);
  return `📈 <b>گزارش هفتگی</b>\n${jl(start)} تا ${jl(end)}\n━━━━━━━━━━\n📅 روزهای ثبت: ${fa(ds.length)}\n📊 میانگین حضور: <b>${t?fa(Math.round(p/t*100)):0}٪</b>\n📝 ارزشیابی‌ها: ${fa((st.assessments||[]).length)}\n⭐ رویدادها: ${fa((st.discipline||[]).length)}\n\n🏆 برترین‌ها:\n${rk.map((b,i)=>`${['🥇','🥈','🥉'][i]} ${b.s.name} — ${b.avgN}`).join('\n')||'—'}`;
}
function tTop(st) {
  const rk = ranked(st).slice(0,8);
  return `🏆 <b>برترین‌های کلاس</b>\n━━━━━━━━━━\n${rk.map((b,i)=>`${fa(i+1)}. <b>${b.s.name}</b> — ${b.avgN} • حضور ${fa(b.rate)}٪`).join('\n')||'—'}`;
}
function tRisk(st) {
  const list = (st.students||[]).map(s=>calc(st,s.id)).filter(b=>b&&b.risk>=45).sort((a,b)=>b.risk-a.risk).slice(0,10);
  return `⚠️ <b>نیازمند توجه</b>\n━━━━━━━━━━\n${list.length?list.map(b=>`${riskLbl(b.risk).slice(0,2)} <b>${b.s.name}</b> — ${fa(b.risk)} • حضور ${fa(b.rate)}٪`).join('\n'):'🌿 کلاس پایدار است.'}`;
}
function tGroups(st) {
  const gs = (st.groups||[]).map(g=>{
    const bs = (g.members||[]).map(m=>calc(st,m)).filter(Boolean);
    const avg = bs.length?bs.reduce((a,b)=>a+b.avg,0)/bs.length:0;
    const ld = (st.students||[]).find(s=>s.id===g.leader);
    return { g, avg, ld, n: bs.length };
  }).sort((a,b)=>b.avg-a.avg);
  return `🧩 <b>گروه‌ها</b>\n━━━━━━━━━━\n${gs.map((x,i)=>`${i===0?'👑':fa(i+1)+'.'} <b>${x.g.name}</b> — ${(x.avg/MX(st)*NM(st)).toFixed(1)} • ${fa(x.n)} عضو${x.ld?`\n   🏅 ${x.ld.name}`:''}`).join('\n')}`;
}
function tAsmt(st) {
  const a = [...(st.assessments||[])].sort((x,y)=>String(y.date).localeCompare(String(x.date)))[0];
  if (!a) return '📝 ارزشیابی‌ای نیست.';
  let sum=0,c=0; const per={};
  (a.subjects||[]).forEach(sub=>{ let s=0,n=0; for (const sid in st.grades?.[a.id]?.[sub]||{}) { const v=sc(st,st.grades[a.id][sub][sid]); if(v!=null){s+=v;n++;sum+=v;c++;} } if(n)per[sub]=(s/n/MX(st)*NM(st)).toFixed(1); });
  return `📝 <b>${a.title}</b>\n${jl(a.date)}\n━━━━━━━━━━\n🧾 نمرات: ${fa(c)}\n📊 میانگین: <b>${c?(sum/c/MX(st)*NM(st)).toFixed(1):'—'}</b>\n\n${Object.entries(per).map(([s,v])=>`▫️ ${s}: ${v}`).join('\n')}`;
}
async function tRegs(st) {
  const regs = await allRegs();
  const students = regs.filter(r=>r.role==='student');
  const total = (st.students||[]).length;
  const pend = (st.students||[]).filter(s=>!students.some(r=>String(r.code)===String(s.code)));
  return `📱 <b>ثبت‌نام ربات</b>\n━━━━━━━━━━\n✅ ثبت‌نام: <b>${fa(students.length)}</b> از ${fa(total)} (${fa(total?Math.round(students.length/total*100):0)}٪)\n👨‍🏫 معلم/مدیر: ${fa(regs.length-students.length)}\n\n⏳ در انتظار (${fa(pend.length)}):\n${pend.slice(0,12).map(s=>`▫️ ${s.name} — <code>${s.code}</code>`).join('\n')||'🎉 همه ثبت‌نام کرده‌اند'}`;
}

/* ---------- هندلر ---------- */
export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      if (req.query.debug === '1') {
        const st = await getState(); const regs = await allRegs();
        return res.status(200).json({ TOKEN:!!T, SB_URL:!!U, SB_KEY:!!K, table:CT, students:st?.students?.length??0, regs:regs.length, sample:regs.slice(0,3) });
      }
      if (!T) return res.status(200).json({ ok:false, description:'BALE_BOT_TOKEN نیست' });
      if (req.query.set === '1') return res.status(200).json((await bale('setWebhook', { url:`https://${req.headers.host}/api/bale-webhook` })).j);
      if (req.query.del === '1') return res.status(200).json((await bale('deleteWebhook', {})).j);
      if (req.query.cmds === '1') return res.status(200).json((await bale('setMyCommands', { commands:[
        { command:'start', description:'شروع و منوی اصلی' },
        { command:'register', description:'ثبت‌نام با کد' },
        { command:'menu', description:'نمایش منو' },
        { command:'help', description:'راهنما' },
        { command:'unreg', description:'لغو ثبت‌نام' }
      ] })).j);
      return res.status(200).json({ ok:true, service:'bale-webhook' });
    }
    if (req.method !== 'POST') return res.status(405).json({ ok:false });
    if (!T || !U || !K) return res.status(200).json({ ok:false, description:'env ناقص' });

    const u = req.body || {};

    /* ===== دکمه‌ها ===== */
    if (u.callback_query) {
      const cq = u.callback_query, chat = cq.message?.chat?.id, act = String(cq.data||'');
      await bale('answerCallbackQuery', { callback_query_id: cq.id });
      if (!chat) return res.status(200).json({ ok:true });

      if (act === 'unreg') return res.status(200).json(await send(chat, '🚪 ثبت‌نام لغو شود؟', [[{text:'✅ بله، لغو کن',callback_data:'unreg_yes'},{text:'❌ انصراف',callback_data:'menu'}]]));
      if (act === 'unreg_yes') {
        await rq(`${U}/rest/v1/bale_registrations?chat_id=eq.${encodeURIComponent(String(chat))}`, { method:'DELETE', headers:H() });
        return res.status(200).json(await send(chat, '✅ ثبت‌نام لغو شد.\nبرای شروع دوباره: /start'));
      }

      const reg = await getReg(chat);
      if (act === 'menu') return res.status(200).json(await send(chat, reg?`🏠 <b>منوی اصلی</b>\n👤 ${reg.name}`:'⚠️ ابتدا ثبت‌نام کن:\n<code>/register کد</code>', reg?menuOf(reg.role):undefined));
      if (!reg) return res.status(200).json(await send(chat, '⚠️ ثبت‌نام یافت نشد.\nکد خود را بفرست:\n<code>/register 123456</code>'));

      const st = await getState();
      if (!st) return res.status(200).json(await send(chat, '❌ دادهٔ کلاس خوانده نشد.'));
      const sid = reg.sid || sidOf(st, reg.code);
      const isTeacher = reg.role==='teacher' || reg.role==='principal';
      let txt = mHelp(reg.role);

      if (act==='report') txt = sid?mReport(st,sid):'❌ کد نامعتبر';
      else if (act==='rank') txt = sid?mRank(st,sid):'❌';
      else if (act==='att') txt = sid?mAtt(st,sid):'❌';
      else if (act==='grades') txt = sid?mGrades(st,sid):'❌';
      else if (act==='subs') txt = sid?mSubs(st,sid):'❌';
      else if (act==='pts') txt = sid?mPts(st,sid):'❌';
      else if (act==='court') txt = sid?mCourt(st,sid):'❌';
      else if (act==='grp') txt = sid?mGrp(st,sid):'❌';
      else if (act==='role') txt = sid?mRole(st,sid):'❌';
      else if (act==='ai') txt = sid?mAI(st,sid):'❌';
      else if (act==='quiz') txt = sid?mQuiz(st,sid):'❌';
      else if (act==='poll') txt = sid?mPoll(st,sid):'❌';
      else if (act==='news') txt = mNews(st);
      else if (act==='info') txt = mInfo(st);
      else if (act==='help') txt = mHelp(reg.role);
      else if (act==='msg') txt = '📞 پیام خود را با این قالب بفرست:\n<code>/msg متن پیام</code>';
      else if (act.startsWith('rep:')) {
        if (!isTeacher) txt = '⛔ مخصوص معلم';
        else { const s=(st.students||[]).find(x=>x.id===act.slice(4)); txt = s?mReport(st,s.id):'❌ یافت نشد'; }
      }
      else if (isTeacher) {
        if (act==='t_today') txt = tToday(st);
        else if (act==='t_absent') txt = tAbsent(st);
        else if (act==='t_week') txt = tWeek(st);
        else if (act==='t_top') txt = tTop(st);
        else if (act==='t_risk') txt = tRisk(st);
        else if (act==='t_groups') txt = tGroups(st);
        else if (act==='t_asmt') txt = tAsmt(st);
        else if (act==='t_regs') txt = await tRegs(st);
        else if (act==='t_search') txt = '🔍 برای جستجو بفرست:\n<code>/s نام یا کد</code>';
        else if (act==='t_bc') txt = '📨 برای پیام همگانی بفرست:\n<code>/bc متن پیام</code>';
        else if (act==='t_bcnews') {
          const n = [...(st.news||[])].sort((a,b)=>String(b.date).localeCompare(String(a.date)))[0];
          if (!n) txt = '📰 خبری نیست.';
          else {
            const regs = (await allRegs()).filter(r=>r.role==='student');
            let ok=0; for (const r of regs) { const x=await send(r.chat_id, `📢 <b>${n.title}</b>\n\n${n.body}\n\n🏫 ${st.meta?.school||''}`); if (x.ok) ok++; await new Promise(z=>setTimeout(z,120)); }
            txt = `✅ خبر به ${fa(ok)} نفر ارسال شد.`;
          }
        }
      }
      return res.status(200).json(await send(chat, txt, BACK));
    }

    /* ===== پیام متنی ===== */
    const msg = u.message;
    if (!msg || !msg.text) return res.status(200).json({ ok:true });
    const chat = msg.chat.id, text = msg.text.trim(), nm = msg.from?.first_name || 'کاربر';
    const un = msg.from?.username || '';

       if (text.startsWith('/start') || text.startsWith('/menu')) {
      const reg = await getReg(chat);
      if (reg) return res.status(200).json(await send(chat, `👋 سلام <b>${reg.name}</b>!\nاز منو انتخاب کن:`, menuOf(reg.role)));
      return res.status(200).json(await send(chat,
        `👋 سلام ${nm}!\n\n` +
        `🔑 فقط <b>کد ۶ رقمی</b> خودت را همین‌جا بفرست.\n\n` +
        `مثلاً:\n<code>123456</code>\n\n` +
        `کد را از معلم بگیر. همین! 🙂`));
    }

    if (text.startsWith('/help')) { const reg = await getReg(chat); return res.status(200).json(await send(chat, mHelp(reg?.role), reg ? BACK : undefined)); }

    if (text.startsWith('/unreg')) {
      await rq(`${U}/rest/v1/bale_registrations?chat_id=eq.${encodeURIComponent(String(chat))}`, { method: 'DELETE', headers: H() });
      return res.status(200).json(await send(chat, '✅ ثبت‌نام لغو شد.\nبرای شروع دوباره کد خود را بفرست.'));
    }

    /* ★ ثبت‌نام با کد خالی — بدون هیچ دستور ★ */
    const rawCode = normCode(text);
    if (/^\d{4,12}$/.test(rawCode)) {
      const st = await getState();
      if (!st) return res.status(200).json(await send(chat, '❌ دادهٔ کلاس خوانده نشد. کمی بعد دوباره بفرست.'));

      let name = '', role = 'student', sid = null;
      if (String(st.meta?.teacherCode || '') === rawCode) { name = st.meta?.teacher || 'معلم'; role = 'teacher'; }
      else if (String(st.meta?.principalCode || '') === rawCode) { name = st.meta?.principal || 'مدیر'; role = 'principal'; }
      else {
        const s = (st.students || []).find(x => String(x.code) === rawCode);
        if (!s) return res.status(200).json(await send(chat,
          `❌ این کد در سامانه نیست.\n\nکد را دقیق بفرست (۶ رقم).\nاگر مطمئنی درست است، به معلم بگو.`));
        name = s.name; sid = s.id;
      }

      const w = await register(chat, rawCode, name, role, sid, un);
      if (!w.ok) return res.status(200).json(await send(chat, '❌ ذخیره نشد:\n<code>' + w.err + '</code>\nبه معلم اطلاع بده.'));

      return res.status(200).json(await send(chat,
        `✅ <b>ثبت‌نام شد!</b>\n\n👤 ${name}\n\n` +
        `از این به بعد کارنامه، نمرات و حضورت همین‌جا می‌آید.\nاز دکمه‌های زیر انتخاب کن 👇`,
        menuOf(role)));
    }
    const reg = await getReg(chat);
    if (!reg) return res.status(200).json(await send(chat, 'برای شروع:\n<code>/register کد</code>'));
    const st = await getState();

    if (text.startsWith('/msg')) {
      const body = text.replace('/msg','').trim();
      if (!body) return res.status(200).json(await send(chat, '⚠️ متن پیام خالی است.'));
      const teachers = (await allRegs()).filter(r=>r.role==='teacher'||r.role==='principal');
      if (!teachers.length) return res.status(200).json(await send(chat, '⚠️ معلم در ربات ثبت‌نام نکرده.'));
      for (const t of teachers) await send(t.chat_id, `📞 <b>پیام از ${reg.name}</b>\n\n${body}`);
      return res.status(200).json(await send(chat, '✅ پیام به معلم ارسال شد.', BACK));
    }
    if (text.startsWith('/bc') && (reg.role==='teacher'||reg.role==='principal')) {
      const body = text.replace('/bc','').trim();
      if (!body) return res.status(200).json(await send(chat, '⚠️ متن خالی است.'));
      const regs = (await allRegs()).filter(r=>r.role==='student');
      let ok=0; for (const r of regs) { const x=await send(r.chat_id, `📨 <b>پیام معلم</b>\n\n${body}`); if (x.ok) ok++; await new Promise(z=>setTimeout(z,120)); }
      return res.status(200).json(await send(chat, `✅ به ${fa(ok)} نفر ارسال شد.`, BACK));
    }
    if (text.startsWith('/s') && (reg.role==='teacher'||reg.role==='principal') && st) {
      const q = text.replace('/s','').trim().replace(/[۰-۹]/g,d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
      const found = (st.students||[]).filter(s=>s.name.includes(q)||String(s.code).includes(q)).slice(0,6);
      if (!found.length) return res.status(200).json(await send(chat, '❌ یافت نشد.', BACK));
      return res.status(200).json(await send(chat, '🔍 نتایج:', found.map(s=>[{text:`📊 ${s.name}`,callback_data:'rep:'+s.id}])));
    }
    return res.status(200).json(await send(chat, 'از منو انتخاب کن:', menuOf(reg.role)));
  } catch (e) {
    return res.status(200).json({ ok:false, description:String(e && e.message || e) });
  }
}
