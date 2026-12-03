// api/bale-webhook.js — بدون import؛ کشف خودکار جدول + منوی دکمه‌ای
const U = process.env.SUPABASE_URL;
const K = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_ANON_KEY;
const TOKEN = process.env.BALE_BOT_TOKEN;
const REG = 'bale_registrations';
const CANDIDATES = ['class_state','state','app_state','appstate','states','class_data','classdata','school_state',
  'sh_state','sh12_state','sh12','kv','store','settings','data','snapshots','snapshot','classes','class','main','db_state','shiroodi'];
let STATE_LOC = null;

const H = () => ({ apikey: K, Authorization: 'Bearer ' + K, 'Content-Type': 'application/json' });
async function read(table, query) {
  const r = await fetch(`${U}/rest/v1/${table}?${query}`, { headers: H() });
  const t = await r.text();
  let j = null; try { j = JSON.parse(t); } catch {}
  return { ok: r.ok, status: r.status, rows: Array.isArray(j) ? j : null, raw: t };
}
async function bale(method, payload) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 8000);
  try {
    const r = await fetch(`https://tapi.bale.ai/bot${TOKEN}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload || {}),
      signal: ctl.signal
    });
    return await r.json().catch(() => ({ ok: false, description: 'پاسخ نامعتبر' }));
  } catch (e) {
    return { ok: false, description: 'بله جواب نداد: ' + String(e.name || e.message) };
  } finally { clearTimeout(t); }
}
const send = (chat, text, kb) => bale('sendMessage', {
  chat_id: chat, text, parse_mode: 'HTML', reply_markup: kb ? { inline_keyboard: kb } : undefined
});

/* ---------- کشف جدول داده ---------- */
function looks(v) { return v && typeof v === 'object' && Array.isArray(v.students); }
function extract(row) {
  if (!row || typeof row !== 'object') return null;
  for (const k of ['data','state','value','json','payload','content','doc']) {
    let v = row[k];
    if (typeof v === 'string') { try { v = JSON.parse(v); } catch { continue; } }
    if (looks(v)) return v;
  }
  return looks(row) ? row : null;
}
async function discover() {
  if (STATE_LOC) return STATE_LOC;
  const env = process.env.BALE_STATE_TABLE;
  const names = env ? [env, ...CANDIDATES] : CANDIDATES;
  for (const t of names) {
    const r = await read(t, 'select=*&limit=5');
    if (!r.ok || !r.rows || !r.rows.length) continue;
    for (const row of r.rows) if (extract(row)) { STATE_LOC = { table: t }; return STATE_LOC; }
  }
  return null;
}
async function getState() {
  const loc = await discover(); if (!loc) return null;
  const r = await read(loc.table, 'select=*&limit=5');
  if (!r.ok || !r.rows) return null;
  for (const row of r.rows) { const s = extract(row); if (s) return s; }
  return null;
}
async function getReg(chat) {
  const r = await read(REG, `select=*&chat_id=eq.${encodeURIComponent(String(chat))}&limit=1`);
  return r.ok && r.rows ? r.rows[0] || null : null;
}

/* ---------- منو ---------- */
const MENU = [
  [{ text: '📊 کارنامه من', callback_data: 'report' }, { text: '📅 حضور من', callback_data: 'att' }],
  [{ text: '📝 آخرین نمرات', callback_data: 'grades' }, { text: '⭐ امتیاز من', callback_data: 'pts' }],
  [{ text: '📰 اخبار کلاس', callback_data: 'news' }, { text: '🧩 گروه من', callback_data: 'grp' }],
  [{ text: '🏫 اطلاعات کلاس', callback_data: 'info' }, { text: '❓ راهنما', callback_data: 'help' }]
];
const BACK = [[{ text: '⬅️ منوی اصلی', callback_data: 'menu' }]];

/* ---------- شمسی ---------- */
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
const en = s => String(s ?? '').replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d));
const today = () => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,'0')}-${String(n.getDate()).padStart(2,'0')}`; };
const jl = iso => { const [y,m,d] = String(iso).slice(0,10).split('-').map(Number); const j = toJ(y,m,d); return `${fa(j.jd)} ${JM[j.jm-1]} ${fa(j.jy)}`; };

/* ---------- محاسبات ---------- */
const lv = (st,g) => { const l = (st.levels||[]).find(x=>x.key===g); return l ? `${l.icon||''} ${l.label}` : String(g ?? '—'); };
const sc = (st,g) => { if (g==null||g==='') return null; if (typeof g==='number') return g; const l=(st.levels||[]).find(x=>x.key===g); return l?l.score:null; };
function calc(st, sid) {
  const s = (st.students||[]).find(x=>x.id===sid); if (!s) return null;
  let p=0,l=0,a=0,e=0,t=0;
  for (const d in st.attendance||{}) { const v = st.attendance[d]?.[sid]; if (v){t++; if(v==='present')p++; else if(v==='late')l++; else if(v==='absent')a++; else if(v==='excused')e++;} }
  let sum=0,c=0;
  for (const aid in st.grades||{}) for (const sub in st.grades[aid]) { const v=sc(st,st.grades[aid][sub]?.[sid]); if(v!=null){sum+=v;c++;} }
  const mx = Math.max(1, ...(st.levels||[]).map(x=>x.score||4));
  const nm = st.meta?.numericMax || 20;
  const pts = (st.discipline||[]).filter(r=>r.sid===sid).reduce((x,r)=>x+(r.points||0),0);
  const g = (st.groups||[]).find(x=>(x.members||[]).includes(sid));
  return { s,p,l,a,e,t,rate:t?Math.round((p+l)/t*100):0, avg:c?(sum/c/mx*nm).toFixed(1):'—', c, pts, g, nm };
}
function mReport(st,sid){const b=calc(st,sid); if(!b) return '❌ یافت نشد.';
  return `📊 <b>کارنامهٔ ${b.s.name}</b>\n━━━━━━━━━━\n🏫 ${st.meta?.school||''}\n🎓 ${st.meta?.className||''}\n\n`
    +(b.g?`👥 گروه: <b>${b.g.name}</b>\n`:'')+`📚 میانگین: <b>${b.avg}</b> از ${fa(b.nm)}\n📅 حضور: <b>${fa(b.rate)}٪</b>\n⭐ امتیاز: <b>${b.pts>0?'+':''}${fa(b.pts)}</b>\n📝 تعداد نمره: <b>${fa(b.c)}</b>`;}
function mAtt(st,sid){const b=calc(st,sid); if(!b) return '❌ یافت نشد.';
  const v=st.attendance?.[today()]?.[sid], L={present:'✅ حاضر',late:'⏰ تأخیر',absent:'❌ غایب',excused:'📋 موجه'};
  return `📅 <b>حضور ${b.s.name}</b>\n━━━━━━━━━━\nامروز: <b>${v?L[v]:'ثبت نشده'}</b>\n\n✅ حاضر: <b>${fa(b.p)}</b>\n⏰ تأخیر: <b>${fa(b.l)}</b>\n❌ غایب: <b>${fa(b.a)}</b>\n📋 موجه: <b>${fa(b.e)}</b>\n━━━━━━━━━━\n📊 نرخ کل: <b>${fa(b.rate)}٪</b> از ${fa(b.t)} روز`;}
function mGrades(st,sid){const s=(st.students||[]).find(x=>x.id===sid); if(!s) return '❌ یافت نشد.';
  const latest={};
  [...(st.assessments||[])].sort((a,b)=>String(b.date).localeCompare(String(a.date)))
    .forEach(a=>(a.subjects||[]).forEach(sub=>{const g=st.grades?.[a.id]?.[sub]?.[sid]; if(g!=null&&!latest[sub]) latest[sub]={g,d:a.date};}));
  const e=Object.entries(latest);
  if(!e.length) return `📝 <b>${s.name}</b>\n\nهنوز نمره‌ای ثبت نشده.`;
  return `📝 <b>آخرین نمرات ${s.name}</b>\n━━━━━━━━━━\n`+e.slice(0,8).map(([sub,x])=>`▫️ <b>${sub}</b>\n   ${lv(st,x.g)} • ${jl(x.d)}`).join('\n');}
function mPts(st,sid){const s=(st.students||[]).find(x=>x.id===sid); if(!s) return '❌ یافت نشد.';
  const ev=(st.discipline||[]).filter(r=>r.sid===sid).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  const p=ev.reduce((x,r)=>x+(r.points||0),0);
  return `⭐ <b>امتیاز ${s.name}</b>\n━━━━━━━━━━\nجمع: <b>${p>0?'+':''}${fa(p)}</b>\n\n`
    +(ev.length?ev.slice(0,6).map(r=>`${r.points>0?'🟢':'🔴'} ${r.points>0?'+':''}${fa(r.points)} • ${r.reason||''} • ${jl(r.date)}`).join('\n'):'رویدادی ثبت نشده.');}
function mNews(st){const n=[...(st.news||[])].sort((a,b)=>(b.pinned?1:0)-(a.pinned?1:0)||String(b.date).localeCompare(String(a.date))).slice(0,3);
  if(!n.length) return '📰 خبری نیست.';
  return `📰 <b>اخبار کلاس</b>\n━━━━━━━━━━\n\n`+n.map(x=>`${x.pinned?'📌':'🔹'} <b>${x.title}</b>\n${(x.body||'').slice(0,120)}\n${jl(x.date)}`).join('\n\n');}
function mGrp(st,sid){const g=(st.groups||[]).find(x=>(x.members||[]).includes(sid)); if(!g) return '🧩 در گروهی نیستید.';
  const ld=(st.students||[]).find(s=>s.id===g.leader);
  return `🧩 <b>گروه ${g.name}</b>\n━━━━━━━━━━\n👥 اعضا: <b>${fa((g.members||[]).length)}</b>\n`
    +(ld?`🏅 سرگروه: <b>${ld.name}</b>\n`:'')+'\n'+(g.members||[]).map(m=>{const s=(st.students||[]).find(x=>x.id===m);return s?`▫️ ${s.name}${g.leader===m?' 🏅':''}`:'';}).filter(Boolean).join('\n');}
const mInfo = st => `🏫 <b>اطلاعات کلاس</b>\n━━━━━━━━━━\n🏫 ${st.meta?.school||''}\n🎓 ${st.meta?.className||''}\n👨‍🏫 ${st.meta?.teacher||''}\n📆 ${st.meta?.year||''}\n👦 ${fa((st.students||[]).length)} دانش‌آموز\n🧩 ${fa((st.groups||[]).length)} گروه`;
const mHelp = () => `❓ <b>راهنما</b>\n━━━━━━━━━━\n📊 کارنامه: میانگین، حضور، امتیاز\n📅 حضور: وضعیت امروز و آمار\n📝 نمرات: آخرین نمرهٔ هر درس\n⭐ امتیاز: رویدادهای انضباطی\n📰 اخبار: تازه‌های کلاس\n\nبرای بازگشت «⬅️ منوی اصلی» را بزن.`;

/* ---------- handler ---------- */
export default async function handler(req, res) {
  try {
    if (req.method === 'GET') {
      if (req.query.debug === '1') {
        const loc = await discover();
        const st = loc ? await getState() : null;
        const reg = await read(REG, 'select=*&limit=1');
        return res.status(200).json({
          ok: true, TOKEN: !!TOKEN, SB_URL: !!U, SB_KEY: !!K,
          stateTable: loc ? loc.table : null,
          students: st ? (st.students || []).length : 0,
          school: st?.meta?.school || null,
          regTable: reg.ok ? 'ok' : ('HTTP ' + reg.status + ' ' + String(reg.raw).slice(0, 80))
        });
      }
      if (!TOKEN) return res.status(200).json({ ok: false, description: 'BALE_BOT_TOKEN تنظیم نشده' });
      if (req.query.set === '1') return res.status(200).json(await bale('setWebhook', { url: `https://${req.headers.host}/api/bale-webhook` }));
      if (req.query.del === '1') return res.status(200).json(await bale('deleteWebhook', {}));
      return res.status(200).json({ ok: true, service: 'bale-webhook' });
    }
    if (req.method !== 'POST') return res.status(405).json({ ok: false });
    if (!TOKEN || !U || !K) return res.status(200).json({ ok: false, description: 'env ناقص' });

    const u = req.body || {};

    /* دکمه‌ها */
    if (u.callback_query) {
      const cq = u.callback_query, chat = cq.message?.chat?.id, act = cq.data;
      await bale('answerCallbackQuery', { callback_query_id: cq.id });
      if (!chat) return res.status(200).json({ ok: true });
      const reg = await getReg(chat);
      if (act === 'menu') return res.status(200).json(await send(chat, reg ? '🏠 <b>منوی اصلی</b>' : '⚠️ ابتدا ثبت‌نام کن:\n<code>/register کد۶رقمی</code>', reg ? MENU : undefined));
      if (!reg) return res.status(200).json(await send(chat, '⚠️ ابتدا ثبت‌نام کن:\n<code>/register کد۶رقمی</code>'));
      const st = await getState();
      if (!st) return res.status(200).json(await send(chat, '❌ دادهٔ کلاس خوانده نشد. به معلم اطلاع بده.'));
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

    /* پیام متنی */
    const msg = u.message;
    if (!msg || !msg.text) return res.status(200).json({ ok: true });
    const chat = msg.chat.id, text = msg.text.trim(), nm = msg.from?.first_name || 'کاربر';

    if (text.startsWith('/start')) {
      const reg = await getReg(chat);
      if (reg) return res.status(200).json(await send(chat, `👋 سلام <b>${reg.name}</b>!\nاز منو انتخاب کن:`, MENU));
      return res.status(200).json(await send(chat, `👋 سلام ${nm}!\n\nکد ۶ رقمی‌ات را بفرست:\n<code>/register 123456</code>`));
    }
    if (text.startsWith('/help')) return res.status(200).json(await send(chat, mHelp(), BACK));
    if (text.startsWith('/register')) {
      const code = en(text.replace('/register','').replace(/@\S+/,'').trim());
      if (!/^\d{6}$/.test(code)) return res.status(200).json(await send(chat, '⚠️ کد باید ۶ رقم باشد:\n<code>/register 123456</code>'));
      const st = await getState();
      if (!st) return res.status(200).json(await send(chat, '❌ دادهٔ کلاس خوانده نشد. به معلم اطلاع بده.'));
      const stu = (st.students||[]).find(x=>String(x.code)===code);
      if (!stu) return res.status(200).json(await send(chat, '❌ این کد در سامانه نیست.'));
      const r = await fetch(`${U}/rest/v1/${REG}`, {
        method: 'POST',
        headers: { ...H(), Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: JSON.stringify({ code, name: stu.name, role: 'student', chat_id: String(chat) })
      });
      if (!r.ok) return res.status(200).json(await send(chat, '❌ ذخیرهٔ ثبت‌نام ناموفق: ' + (await r.text()).slice(0,100)));
      return res.status(200).json(await send(chat, `✅ <b>ثبت‌نام موفق!</b>\n\n👤 ${stu.name}\n\nاز منو انتخاب کن:`, MENU));
    }
    const reg = await getReg(chat);
    if (!reg) return res.status(200).json(await send(chat, 'برای شروع:\n<code>/register کد۶رقمی</code>'));
    return res.status(200).json(await send(chat, 'از منو انتخاب کن:', MENU));
  } catch (e) {
    return res.status(200).json({ ok: false, description: String(e && e.message || e) });
  }
}
