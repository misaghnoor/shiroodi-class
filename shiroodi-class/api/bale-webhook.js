// api/bale-webhook.js — بدون import؛ خودش جدول/ستون داده را پیدا می‌کند
const SB_URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_ANON_KEY;
const TOKEN = process.env.BALE_BOT_TOKEN;
const H = () => ({ apikey: SB_KEY, Authorization: 'Bearer ' + SB_KEY, 'Content-Type': 'application/json' });

async function sbGet(table, query) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 6000);
  try {
    const r = await fetch(`${SB_URL}/rest/v1/${table}?${query}`, { headers: H(), signal: ctl.signal });
    const txt = await r.text();
    if (!r.ok) return { err: r.status, body: txt.slice(0, 160) };
    const j = JSON.parse(txt);
    return { rows: Array.isArray(j) ? j : [] };
  } catch (e) { return { err: 'timeout', body: String(e.name || e.message) }; }
  finally { clearTimeout(t); }
}
async function sbUpsert(table, row) {
  const r = await fetch(`${SB_URL}/rest/v1/${table}`, {
    method: 'POST',
    headers: { ...H(), Prefer: 'resolution=merge-duplicates,return=representation' },
    body: JSON.stringify(row)
  });
  return r.json().catch(() => null);
}

/* ---- پیدا کردن خودکار جدول و ستون داده ---- */
const TABLES = ['class_store', 'class_state', 'state', 'app_state'];
function pickState(row) {
  if (!row || typeof row !== 'object') return null;
  if (Array.isArray(row.students)) return row;
  for (const k of Object.keys(row)) {
    const v = row[k];
    if (v && typeof v === 'object' && Array.isArray(v.students)) return v;
    if (typeof v === 'string' && v.length > 50) {
      try { const p = JSON.parse(v); if (p && Array.isArray(p.students)) return p; } catch {}
    }
  }
  return null;
}
let CACHE = { table: null, at: 0 };
async function getState() {
  const order = CACHE.table ? [CACHE.table, ...TABLES.filter(x => x !== CACHE.table)] : TABLES;
  for (const tb of order) {
    let res = await sbGet(tb, 'select=*&order=id.desc&limit=1');
    if (res.err) res = await sbGet(tb, 'select=*&limit=1');
    if (!res.rows?.length) continue;
    const st = pickState(res.rows[0]);
    if (st) { CACHE = { table: tb, at: Date.now() }; return st; }
  }
  return null;
}
async function getReg(chat) {
  const r = await sbGet('bale_registrations', `select=*&chat_id=eq.${encodeURIComponent(String(chat))}&limit=1`);
  return r.rows?.[0] || null;
}

/* ---- بله ---- */
async function bale(method, payload) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(`https://tapi.bale.ai/bot${TOKEN}/${method}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {}), signal: ctl.signal
    });
    return await r.json().catch(() => ({ ok: false, description: 'پاسخ نامعتبر' }));
  } catch (e) { return { ok: false, description: 'بله جواب نداد: ' + String(e.name || e.message) }; }
  finally { clearTimeout(t); }
}
const send = (chat, text, kb) => bale('sendMessage', {
  chat_id: chat, text, parse_mode: 'HTML',
  reply_markup: kb ? { inline_keyboard: kb } : undefined
});

const MENU = [
  [{ text: '📊 کارنامه من', callback_data: 'report' }, { text: '📅 حضور من', callback_data: 'att' }],
  [{ text: '📝 آخرین نمرات', callback_data: 'grades' }, { text: '⭐ امتیاز من', callback_data: 'pts' }],
  [{ text: '📰 اخبار کلاس', callback_data: 'news' }, { text: '🧩 گروه من', callback_data: 'grp' }],
  [{ text: '🏫 اطلاعات کلاس', callback_data: 'info' }, { text: '❓ راهنما', callback_data: 'help' }]
];
const BACK = [[{ text: '⬅️ منوی اصلی', callback_data: 'menu' }]];

/* ---- شمسی ---- */
function toJ(gy, gm, gd) {
  const gdm = [0,31,59,90,120,151,181,212,243,273,304,334];
  let jy = gy <= 1600 ? 0 : 979; gy -= gy <= 1600 ? 621 : 1600;
  const gy2 = gm > 2 ? gy + 1 : gy;
  let d = 365*gy + Math.floor((gy2+3)/4) - Math.floor((gy2+99)/100) + Math.floor((gy2+399)/400) - 80 + gd + gdm[gm-1];
  jy += 33*Math.floor(d/12053); d %= 12053;
  jy += 4*Math.floor(d/1461); d %= 1461;
  if (d > 365) { jy += Math.floor((d-1)/365); d = (d-1)%365; }
  const jm = d < 186 ? 1+Math.floor(d/31) : 7+Math.floor((d-186)/30);
  return { jy, jm, jd: 1+(d < 186 ? d%31 : (d-186)%30) };
}
const JM = ['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
const fa = n => String(n ?? '').replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d]);
const today = () => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,'0')}-${String(n.getDate()).padStart(2,'0')}`; };
const jl = iso => { const [y,m,d] = String(iso).slice(0,10).split('-').map(Number); const j = toJ(y,m,d); return `${fa(j.jd)} ${JM[j.jm-1]} ${fa(j.jy)}`; };

/* ---- محاسبه ---- */
const sc = (st, g) => { if (g == null || g === '') return null; if (typeof g === 'number') return g; const l = (st.levels||[]).find(x=>x.key===g); return l ? l.score : null; };
const lv = (st, g) => { const l = (st.levels||[]).find(x=>x.key===g); return l ? `${l.icon||''} ${l.label}` : String(g ?? '—'); };
function calc(st, sid) {
  const s = (st.students||[]).find(x=>x.id===sid); if (!s) return null;
  let p=0,l=0,a=0,e=0,t=0;
  for (const d in st.attendance||{}) { const v = st.attendance[d]?.[sid]; if (v) { t++; if (v==='present')p++; else if (v==='late')l++; else if (v==='absent')a++; else if (v==='excused')e++; } }
  let sum=0,c=0;
  for (const aid in st.grades||{}) for (const sub in st.grades[aid]) { const v = sc(st, st.grades[aid][sub]?.[sid]); if (v!=null){sum+=v;c++;} }
  const mx = Math.max(1, ...(st.levels||[]).map(x=>x.score||4));
  const nm = st.meta?.numericMax || 20;
  const pts = (st.discipline||[]).filter(r=>r.sid===sid).reduce((x,r)=>x+(r.points||0),0);
  const g = (st.groups||[]).find(x=>(x.members||[]).includes(sid));
  return { s,p,l,a,e,t,rate:t?Math.round((p+l)/t*100):0, avg:c?(sum/c/mx*nm).toFixed(1):'—', c, pts, g, nm };
}
function mReport(st, sid) {
  const b = calc(st, sid); if (!b) return '❌ یافت نشد.';
  return `📊 <b>کارنامهٔ ${b.s.name}</b>\n━━━━━━━━━━\n🏫 ${st.meta?.school||''}\n🎓 ${st.meta?.className||''}\n\n`
    + (b.g ? `👥 گروه: <b>${b.g.name}</b>\n` : '')
    + `📚 میانگین: <b>${b.avg}</b> از ${fa(b.nm)}\n📅 حضور: <b>${fa(b.rate)}٪</b>\n⭐ امتیاز: <b>${b.pts>0?'+':''}${fa(b.pts)}</b>\n📝 تعداد نمره: <b>${fa(b.c)}</b>`;
}
function mAtt(st, sid) {
  const b = calc(st, sid); if (!b) return '❌ یافت نشد.';
  const v = st.attendance?.[today()]?.[sid];
  const L = { present:'✅ حاضر', late:'⏰ تأخیر', absent:'❌ غایب', excused:'📋 موجه' };
  return `📅 <b>حضور ${b.s.name}</b>\n━━━━━━━━━━\nامروز: <b>${v?L[v]:'ثبت نشده'}</b>\n\n✅ حاضر: <b>${fa(b.p)}</b>\n⏰ تأخیر: <b>${fa(b.l)}</b>\n❌ غایب: <b>${fa(b.a)}</b>\n📋 موجه: <b>${fa(b.e)}</b>\n━━━━━━━━━━\n📊 نرخ کل: <b>${fa(b.rate)}٪</b> از ${fa(b.t)} روز`;
}
function mGrades(st, sid) {
  const s = (st.students||[]).find(x=>x.id===sid); if (!s) return '❌ یافت نشد.';
  const latest = {};
  [...(st.assessments||[])].sort((a,b)=>String(b.date).localeCompare(String(a.date)))
    .forEach(a => (a.subjects||[]).forEach(sub => { const g = st.grades?.[a.id]?.[sub]?.[sid]; if (g!=null && !latest[sub]) latest[sub]={g,d:a.date}; }));
  const en = Object.entries(latest);
  if (!en.length) return `📝 <b>${s.name}</b>\n\nهنوز نمره‌ای ثبت نشده.`;
  return `📝 <b>آخرین نمرات ${s.name}</b>\n━━━━━━━━━━\n` + en.slice(0,8).map(([sub,x])=>`▫️ <b>${sub}</b>\n   ${lv(st,x.g)} • ${jl(x.d)}`).join('\n');
}
function mPts(st, sid) {
  const s = (st.students||[]).find(x=>x.id===sid); if (!s) return '❌ یافت نشد.';
  const ev = (st.discipline||[]).filter(r=>r.sid===sid).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  const p = ev.reduce((x,r)=>x+(r.points||0),0);
  let t = `⭐ <b>امتیاز ${s.name}</b>\n━━━━━━━━━━\nجمع: <b>${p>0?'+':''}${fa(p)}</b>\n\n`;
  t += ev.length ? ev.slice(0,6).map(r=>`${r.points>0?'🟢':'🔴'} ${r.points>0?'+':''}${fa(r.points)} • ${r.reason||''} • ${jl(r.date)}`).join('\n') : 'رویدادی ثبت نشده.';
  return t;
}
function mNews(st) {
  const n = [...(st.news||[])].sort((a,b)=>(b.pinned?1:0)-(a.pinned?1:0)||String(b.date).localeCompare(String(a.date))).slice(0,3);
  if (!n.length) return '📰 خبری نیست.';
  return `📰 <b>اخبار کلاس</b>\n━━━━━━━━━━\n\n` + n.map(x=>`${x.pinned?'📌':'🔹'} <b>${x.title}</b>\n${(x.body||'').slice(0,120)}\n${jl(x.date)}`).join('\n\n');
}
function mGrp(st, sid) {
  const g = (st.groups||[]).find(x=>(x.members||[]).includes(sid));
  if (!g) return '🧩 در گروهی نیستید.';
  const ld = (st.students||[]).find(s=>s.id===g.leader);
  let t = `🧩 <b>گروه ${g.name}</b>\n━━━━━━━━━━\n👥 اعضا: <b>${fa((g.members||[]).length)}</b>\n`;
  if (ld) t += `🏅 سرگروه: <b>${ld.name}</b>\n`;
  t += '\n' + (g.members||[]).map(m=>{const s=(st.students||[]).find(x=>x.id===m);return s?`▫️ ${s.name}${g.leader===m?' 🏅':''}`:'';}).filter(Boolean).join('\n');
  return t;
}
const mInfo = st => `🏫 <b>اطلاعات کلاس</b>\n━━━━━━━━━━\n🏫 ${st.meta?.school||''}\n🎓 ${st.meta?.className||''}\n👨‍🏫 ${st.meta?.teacher||''}\n📆 ${st.meta?.year||''}\n👦 ${fa((st.students||[]).length)} دانش‌آموز\n🧩 ${fa((st.groups||[]).length)} گروه`;
const mHelp = () => `❓ <b>راهنما</b>\n━━━━━━━━━━\n📊 کارنامه: میانگین، حضور، امتیاز\n📅 حضور: وضعیت امروز و آمار\n📝 نمرات: آخرین نمرهٔ هر درس\n⭐ امتیاز: رویدادهای انضباطی\n📰 اخبار: تازه‌های کلاس\n\nبرای بازگشت «⬅️ منوی اصلی» را بزن.`;

/* ---- handler ---- */
export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      if (req.query.debug === '1') {
        const probe = {};
        for (const tb of TABLES) {
          let r = await sbGet(tb, 'select=*&order=id.desc&limit=1');
          if (r.err) r = await sbGet(tb, 'select=*&limit=1');
          probe[tb] = r.err ? ('ERR ' + r.err + ' ' + (r.body||'')) : ('rows:' + r.rows.length + ' state:' + (pickState(r.rows[0]) ? 'FOUND ✅' : 'no') + ' keys:' + (r.rows[0] ? Object.keys(r.rows[0]).join(',') : '-'));
        }
        const st = await getState();
        return res.status(200).json({ TOKEN:!!TOKEN, SB_URL:!!SB_URL, SB_KEY:!!SB_KEY, usedTable: CACHE.table, students: st?.students?.length ?? 0, probe });
      }
      if (!TOKEN) return res.status(200).json({ ok:false, description:'BALE_BOT_TOKEN تنظیم نشده' });
      if (req.query.set === '1') return res.status(200).json(await bale('setWebhook', { url: `https://${req.headers.host}/api/bale-webhook` }));
      if (req.query.del === '1') return res.status(200).json(await bale('deleteWebhook', {}));
      return res.status(200).json({ ok:true, service:'bale-webhook' });
    }
    if (req.method !== 'POST') return res.status(405).json({ ok:false });
    if (!TOKEN || !SB_URL || !SB_KEY) return res.status(200).json({ ok:false, description:'env ناقص' });

    const u = req.body || {};

    if (u.callback_query) {
      const cq = u.callback_query, chat = cq.message?.chat?.id, act = cq.data;
      await bale('answerCallbackQuery', { callback_query_id: cq.id });
      if (!chat) return res.status(200).json({ ok:true });
      const reg = await getReg(chat);
      if (act === 'menu') return res.status(200).json(await send(chat, reg ? '🏠 <b>منوی اصلی</b>' : '⚠️ ابتدا ثبت‌نام کن:\n<code>/register کد۶رقمی</code>', reg ? MENU : undefined));
      if (!reg) return res.status(200).json(await send(chat, '⚠️ ابتدا ثبت‌نام کن:\n<code>/register کد۶رقمی</code>'));
      const st = await getState();
      if (!st) return res.status(200).json(await send(chat, '❌ دادهٔ کلاس خوانده نشد.'));
      const stu = (st.students||[]).find(x=>String(x.code)===String(reg.code)), sid = stu?.id;
      let txt = mHelp();
      if (act==='report') txt = sid ? mReport(st,sid) : '❌ کد نامعتبر';
      else if (act==='att') txt = sid ? mAtt(st,sid) : '❌';
      else if (act==='grades') txt = sid ? mGrades(st,sid) : '❌';
      else if (act==='pts') txt = sid ? mPts(st,sid) : '❌';
      else if (act==='news') txt = mNews(st);
      else if (act==='grp') txt = sid ? mGrp(st,sid) : '❌';
      else if (act==='info') txt = mInfo(st);
      return res.status(200).json(await send(chat, txt, BACK));
    }

    const msg = u.message;
    if (!msg || !msg.text) return res.status(200).json({ ok:true });
    const chat = msg.chat.id, text = msg.text.trim(), nm = msg.from?.first_name || 'کاربر';

    if (text.startsWith('/start')) {
      const reg = await getReg(chat);
      if (reg) return res.status(200).json(await send(chat, `👋 سلام <b>${reg.name}</b>!\nاز منو انتخاب کن:`, MENU));
      return res.status(200).json(await send(chat, `👋 سلام ${nm}!\n\nکد ۶ رقمی‌ات را بفرست:\n<code>/register 123456</code>`));
    }
    if (text.startsWith('/help')) return res.status(200).json(await send(chat, mHelp(), BACK));
    if (text.startsWith('/register')) {
      const code = text.replace('/register','').replace(/@\S+/,'').trim().replace(/[۰-۹]/g, d=>'۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
      if (!/^\d{6}$/.test(code)) return res.status(200).json(await send(chat, '⚠️ کد باید ۶ رقم باشد:\n<code>/register 123456</code>'));
      const st = await getState();
      if (!st) return res.status(200).json(await send(chat, '❌ دادهٔ کلاس خوانده نشد.'));
      const stu = (st.students||[]).find(x=>String(x.code)===code);
      if (!stu) return res.status(200).json(await send(chat, '❌ این کد در سامانه نیست.'));
      await sbUpsert('bale_registrations', { code, name: stu.name, role:'student', chat_id: String(chat) });
      return res.status(200).json(await send(chat, `✅ <b>ثبت‌نام موفق!</b>\n\n👤 ${stu.name}\n\nاز منو انتخاب کن:`, MENU));
    }
    const reg = await getReg(chat);
    if (!reg) return res.status(200).json(await send(chat, 'برای شروع:\n<code>/register کد۶رقمی</code>'));
    return res.status(200).json(await send(chat, 'از منو انتخاب کن:', MENU));
  } catch (e) {
    return res.status(200).json({ ok:false, description: String(e && e.message || e) });
  }
}
