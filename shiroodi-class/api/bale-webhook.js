// api/bale-webhook.js — وب‌هوک ربات بله: ثبت‌نام + منوی دکمه‌ای + پاسخ‌ها
import sb from '../lib/db.js';

const API = () => `https://tapi.bale.ai/bot${process.env.BALE_BOT_TOKEN}`;

async function call(method, payload) {
  const r = await fetch(`${API()}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  return r.json().catch(() => ({ ok: false }));
}
const send = (chatId, text, kb) => call('sendMessage', {
  chat_id: chatId, text, parse_mode: 'HTML',
  reply_markup: kb ? { inline_keyboard: kb } : undefined
});

/* ---------- منوی اصلی (دکمه‌های شیشه‌ای) ---------- */
const mainMenu = [
  [{ text: '📊 کارنامه من', callback_data: 'report' }, { text: '📅 حضور من', callback_data: 'att' }],
  [{ text: '📝 آخرین نمرات', callback_data: 'grades' }, { text: '⭐ امتیاز من', callback_data: 'pts' }],
  [{ text: '📰 اخبار کلاس', callback_data: 'news' }, { text: '🧩 گروه من', callback_data: 'grp' }],
  [{ text: '🏫 اطلاعات کلاس', callback_data: 'info' }, { text: '🔄 به‌روزرسانی', callback_data: 'report' }],
  [{ text: '❓ راهنما', callback_data: 'help' }]
];
const backBtn = [[{ text: '⬅️ بازگشت به منو', callback_data: 'menu' }]];

/* ---------- داده ---------- */
async function getState() {
  const { data } = await sb.from('class_state').select('data').order('id', { ascending: false }).limit(1).maybeSingle();
  return data?.data || null;
}
async function getReg(chatId) {
  const { data } = await sb.from('bale_registrations').select('*').eq('chat_id', String(chatId)).maybeSingle();
  return data;
}
async function getRegByCode(code) {
  const { data } = await sb.from('bale_registrations').select('*').eq('code', code).maybeSingle();
  return data;
}

/* ---------- تبدیل میلادی به شمسی ---------- */
function toJalali(gy, gm, gd) {
  const gdm = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  let jy = gy <= 1600 ? 0 : 979; gy -= gy <= 1600 ? 621 : 1600;
  const gy2 = gm > 2 ? gy + 1 : gy;
  let days = 365 * gy + Math.floor((gy2 + 3) / 4) - Math.floor((gy2 + 99) / 100) + Math.floor((gy2 + 399) / 400) - 80 + gd + gdm[gm - 1];
  jy += 33 * Math.floor(days / 12053); days %= 12053;
  jy += 4 * Math.floor(days / 1461); days %= 1461;
  if (days > 365) { jy += Math.floor((days - 1) / 365); days = (days - 1) % 365; }
  const jm = days < 186 ? 1 + Math.floor(days / 31) : 7 + Math.floor((days - 186) / 30);
  const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
  return { jy, jm, jd };
}
const JMONTHS = ['فروردین','اردیبهشت','خرداد','تیر','مرداد','شهریور','مهر','آبان','آذر','دی','بهمن','اسفند'];
const fa = n => String(n ?? '').replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d]);
const todayISO = () => { const n = new Date(); return `${n.getFullYear()}-${String(n.getMonth()+1).padStart(2,'0')}-${String(n.getDate()).padStart(2,'0')}`; };
const jLabel = iso => { const [y, m, d] = iso.split('-').map(Number); const j = toJalali(y, m, d); return `${fa(j.jd)} ${JMONTHS[j.jm - 1]} ${fa(j.jy)}`; };

/* ---------- محاسبه آمار دانش‌آموز ---------- */
function scoreOf(st, g) {
  if (g == null || g === '') return null;
  if (typeof g === 'number') return g;
  const l = (st.levels || []).find(x => x.key === g);
  return l ? l.score : null;
}
function levelLabel(st, g) {
  const l = (st.levels || []).find(x => x.key === g);
  return l ? `${l.icon || ''} ${l.label}` : String(g);
}
function studentStats(st, sid) {
  const s = (st.students || []).find(x => x.id === sid);
  if (!s) return null;
  let present = 0, late = 0, absent = 0, excused = 0, total = 0;
  for (const d in st.attendance || {}) {
    const v = st.attendance[d]?.[sid];
    if (v) { total++; if (v === 'present') present++; else if (v === 'late') late++; else if (v === 'absent') absent++; else if (v === 'excused') excused++; }
  }
  const attRate = total ? Math.round((present + late) / total * 100) : 0;
  let sum = 0, cnt = 0;
  for (const aid in st.grades || {}) for (const sub in st.grades[aid]) {
    const sc = scoreOf(st, st.grades[aid][sub]?.[sid]);
    if (sc != null) { sum += sc; cnt++; }
  }
  const maxScore = Math.max(1, ...(st.levels || []).map(l => l.score || 4));
  const avg = cnt ? sum / cnt : 0;
  const numericMax = st.meta?.numericMax || 20;
  const avgDisplay = cnt ? (avg / maxScore * numericMax).toFixed(1) : '—';
  const pts = (st.discipline || []).filter(r => r.sid === sid).reduce((a, r) => a + (r.points || 0), 0);
  const group = (st.groups || []).find(g => (g.members || []).includes(sid));
  return { s, present, late, absent, excused, total, attRate, avg, avgDisplay, cnt, pts, group, numericMax };
}

/* ---------- ساخت پیام‌ها ---------- */
function msgReport(st, sid) {
  const b = studentStats(st, sid); if (!b) return '❌ دانش‌آموز یافت نشد.';
  const overall = b.cnt ? (st.meta?.gradingMode === 'numeric' ? b.avgDisplay : levelLabel(st, st.levels[Math.min(st.levels.length - 1, Math.floor(b.avg))]?.key)) : '—';
  let t = `📊 <b>کارنامهٔ ${b.s.name}</b>\n`;
  t += `━━━━━━━━━━━━━━\n`;
  t += `🏫 ${st.meta?.school || ''}\n`;
  t += `🎓 ${st.meta?.className || ''} • ${st.meta?.year || ''}\n\n`;
  if (b.group) t += `👥 گروه: <b>${b.group.name}</b>\n`;
  t += `📚 میانگین کل: <b>${b.avgDisplay}</b> از ${fa(b.numericMax)}\n`;
  t += `📅 نرخ حضور: <b>${fa(b.attRate)}٪</b>\n`;
  t += `⭐ امتیاز انضباطی: <b>${b.pts > 0 ? '+' : ''}${fa(b.pts)}</b>\n`;
  t += `📝 تعداد نمره: <b>${fa(b.cnt)}</b>\n`;
  return t;
}
function msgAttendance(st, sid) {
  const b = studentStats(st, sid); if (!b) return '❌ یافت نشد.';
  const today = todayISO();
  const todayStatus = st.attendance?.[today]?.[sid];
  const labels = { present: '✅ حاضر', late: '⏰ تأخیر', absent: '❌ غایب', excused: '📋 موجه' };
  let t = `📅 <b>حضور و غیاب ${b.s.name}</b>\n`;
  t += `━━━━━━━━━━━━━━\n`;
  t += `وضعیت امروز: <b>${todayStatus ? labels[todayStatus] : 'ثبت نشده'}</b>\n\n`;
  t += `✅ حاضر: <b>${fa(b.present)}</b>\n`;
  t += `⏰ تأخیر: <b>${fa(b.late)}</b>\n`;
  t += `❌ غایب: <b>${fa(b.absent)}</b>\n`;
  t += `📋 موجه: <b>${fa(b.excused)}</b>\n`;
  t += `━━━━━━━━━━━━━━\n`;
  t += `📊 نرخ حضور کلی: <b>${fa(b.attRate)}٪</b> از ${fa(b.total)} روز`;
  return t;
}
function msgGrades(st, sid) {
  const s = (st.students || []).find(x => x.id === sid); if (!s) return '❌ یافت نشد.';
  const latest = {};
  const sorted = [...(st.assessments || [])].sort((a, b) => String(b.date).localeCompare(String(a.date)));
  for (const a of sorted) for (const sub of a.subjects || []) {
    const g = st.grades?.[a.id]?.[sub]?.[sid];
    if (g != null && !latest[sub]) latest[sub] = { g, date: a.date, title: a.title };
  }
  const entries = Object.entries(latest);
  if (!entries.length) return `📝 <b>${s.name}</b>\n\nهنوز نمره‌ای ثبت نشده است.`;
  let t = `📝 <b>آخرین نمرات ${s.name}</b>\n`;
  t += `━━━━━━━━━━━━━━\n`;
  entries.slice(0, 8).forEach(([sub, x]) => {
    t += `▫️ <b>${sub}</b>\n   ${levelLabel(st, x.g)} • ${jLabel(x.date)}\n`;
  });
  return t;
}
function msgPoints(st, sid) {
  const s = (st.students || []).find(x => x.id === sid); if (!s) return '❌ یافت نشد.';
  const events = (st.discipline || []).filter(r => r.sid === sid).sort((a, b) => String(b.date).localeCompare(String(a.date)));
  const pts = events.reduce((a, r) => a + (r.points || 0), 0);
  let t = `⭐ <b>امتیاز انضباطی ${s.name}</b>\n`;
  t += `━━━━━━━━━━━━━━\n`;
  t += `جمع امتیاز: <b>${pts > 0 ? '+' : ''}${fa(pts)}</b>\n\n`;
  if (events.length) {
    t += `<b>آخرین رویدادها:</b>\n`;
    events.slice(0, 6).forEach(r => {
      t += `${r.points > 0 ? '🟢' : '🔴'} ${r.points > 0 ? '+' : ''}${fa(r.points)} • ${r.reason || ''} • ${jLabel(r.date)}\n`;
    });
  } else t += 'هنوز رویدادی ثبت نشده.';
  return t;
}
function msgNews(st) {
  const news = [...(st.news || [])].sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || String(b.date).localeCompare(String(a.date))).slice(0, 3);
  if (!news.length) return '📰 هنوز خبری منتشر نشده.';
  let t = `📰 <b>اخبار کلاس</b>\n━━━━━━━━━━━━━━\n\n`;
  news.forEach(n => { t += `${n.pinned ? '📌' : '🔹'} <b>${n.title}</b>\n${(n.body || '').slice(0, 120)}\n${jLabel(n.date)}\n\n`; });
  return t;
}
function msgGroup(st, sid) {
  const g = (st.groups || []).find(x => (x.members || []).includes(sid));
  if (!g) return '🧩 شما در هیچ گروهی نیستید.';
  const leader = (st.students || []).find(s => s.id === g.leader);
  let t = `🧩 <b>گروه ${g.name}</b>\n━━━━━━━━━━━━━━\n`;
  t += `👥 تعداد اعضا: <b>${fa((g.members || []).length)}</b>\n`;
  if (leader) t += `🏅 سرگروه: <b>${leader.name}</b>\n`;
  t += `\n<b>اعضا:</b>\n`;
  (g.members || []).forEach(mid => {
    const m = (st.students || []).find(s => s.id === mid);
    if (m) t += `▫️ ${m.name}${g.leader === mid ? ' 🏅' : ''}\n`;
  });
  return t;
}
function msgClassInfo(st) {
  return `🏫 <b>اطلاعات کلاس</b>\n━━━━━━━━━━━━━━\n`
    + `🏫 مدرسه: ${st.meta?.school || ''}\n`
    + `🎓 کلاس: ${st.meta?.className || ''}\n`
    + `👨‍🏫 معلم: ${st.meta?.teacher || ''}\n`
    + `📆 سال تحصیلی: ${st.meta?.year || ''}\n`
    + `👦 دانش‌آموزان: ${fa((st.students || []).length)}\n`
    + `🧩 گروه‌ها: ${fa((st.groups || []).length)}`;
}
function msgHelp(name) {
  return `❓ <b>راهنمای ${name || 'ربات'}</b>\n━━━━━━━━━━━━━━\n\n`
    + `🔹 از دکمه‌های منو برای دیدن اطلاعاتت استفاده کن.\n`
    + `🔹 <b>📊 کارنامه من:</b> میانگین، حضور و امتیاز\n`
    + `🔹 <b>📅 حضور من:</b> وضعیت امروز و آمار کلی\n`
    + `🔹 <b>📝 آخرین نمرات:</b> نمرهٔ هر درس\n`
    + `🔹 <b>⭐ امتیاز من:</b> رویدادهای انضباطی\n\n`
    + `🔁 برای بازگشت به منو دکمهٔ «⬅️ بازگشت» را بزن.`;
}

/* ---------- هندلر اصلی ---------- */
export default async function handler(req, res) {
  if (req.method === 'GET') {
    if (req.query.set === '1') {
      const url = req.query.url || `https://${req.headers.host}/api/bale-webhook`;
      const r = await call('setWebhook', { url });
      return res.json(r);
    }
    if (req.query.del === '1') return res.json(await call('deleteWebhook', {}));
    return res.json({ ok: true, service: 'bale-webhook' });
  }
  if (req.method !== 'POST') return res.status(405).end();

  const token = process.env.BALE_BOT_TOKEN;
  if (!token) return res.status(500).json({ ok: false, description: 'BALE_BOT_TOKEN تنظیم نشده' });

  const update = req.body || {};
  try {
    /* ===== دکمه‌های شیشه‌ای ===== */
    if (update.callback_query) {
      const cq = update.callback_query;
      const chatId = cq.message?.chat?.id;
      const action = cq.data;
      await call('answerCallbackQuery', { callback_query_id: cq.id });
      if (!chatId) return res.json({ ok: true });

      if (action === 'menu') {
        const reg = await getReg(chatId);
        return res.json(await send(chatId, reg ? `🏠 <b>منوی اصلی</b>\nاز دکمه‌های زیر انتخاب کن:` : `🏠 <b>منوی اصلی</b>\nابتدا ثبت‌نام کن:\n<code>/register کد۶رقمی</code>`, reg ? mainMenu : undefined));
      }

      const reg = await getReg(chatId);
      if (!reg) return res.json(await send(chatId, '⚠️ ابتدا ثبت‌نام کن:\n<code>/register کد۶رقمی</code>'));

      const st = await getState();
      if (!st) return res.json(await send(chatId, '❌ دادهٔ کلاس یافت نشد.'));

      const student = (st.students || []).find(x => x.code === reg.code);
      const sid = student?.id;
      let text = '';
      if (action === 'report') text = sid ? msgReport(st, sid) : '❌ ثبت‌نام معتبر نیست.';
      else if (action === 'att') text = sid ? msgAttendance(st, sid) : '❌';
      else if (action === 'grades') text = sid ? msgGrades(st, sid) : '❌';
      else if (action === 'pts') text = sid ? msgPoints(st, sid) : '❌';
      else if (action === 'news') text = msgNews(st);
      else if (action === 'grp') text = sid ? msgGroup(st, sid) : '❌';
      else if (action === 'info') text = msgClassInfo(st);
      else if (action === 'help') text = msgHelp(reg.name);
      else text = msgHelp(reg.name);

      return res.json(await send(chatId, text, backBtn));
    }

    /* ===== پیام متنی ===== */
    const msg = update.message;
    if (!msg || !msg.text) return res.json({ ok: true });
    const chatId = msg.chat.id;
    const text = msg.text.trim();
    const firstName = msg.from?.first_name || 'کاربر';

    /* /start */
    if (text === '/start' || text.startsWith('/start@')) {
      const reg = await getReg(chatId);
      if (reg) return res.json(await send(chatId, `👋 سلام <b>${reg.name}</b>!\nاز منوی زیر انتخاب کن:`, mainMenu));
      return res.json(await send(chatId,
        `👋 سلام ${firstName}!\n\nبه ربات سامانهٔ کلاس خوش آمدی.\n\n` +
        `برای دریافت کارنامه، نمرات و حضور، کد ۶ رقمی‌ات را ثبت کن:\n\n` +
        `<code>/register کد۶رقمی</code>\n\nمثال:\n<code>/register 123456</code>`));
    }

    /* /help */
    if (text === '/help' || text.startsWith('/help@')) {
      const reg = await getReg(chatId);
      return res.json(await send(chatId, msgHelp(reg?.name), reg ? backBtn : undefined));
    }

    /* /register */
    if (text.startsWith('/register')) {
      const code = text.replace('/register', '').replace(/@\S+/, '').trim();
      if (!/^\d{6}$/.test(code)) return res.json(await send(chatId, '⚠️ کد باید دقیقاً ۶ رقم باشد.\nمثال:\n<code>/register 123456</code>'));
      const st = await getState();
      if (!st) return res.json(await send(chatId, '❌ دادهٔ کلاس یافت نشد.'));

      let name = '', role = 'student';
      const student = (st.students || []).find(x => x.code === code);
      if (!student) return res.json(await send(chatId, '❌ این کد در سامانه ثبت نیست.\nکد را چک کن یا با معلم هماهنگ شو.'));
      name = student.name;

      await sb.from('bale_registrations').upsert({ code, name, role, chat_id: String(chatId) }, { onConflict: 'code' });
      return res.json(await send(chatId,
        `✅ <b>ثبت‌نام موفق!</b>\n\n👤 ${name}\n\nاز این به بعد کارنامه، نمرات و حضورت را همین‌جا می‌بینی.\nاز منوی زیر انتخاب کن:`,
        mainMenu));
    }

    /* پیام آزاد */
    const reg = await getReg(chatId);
    if (!reg) return res.json(await send(chatId, `برای شروع ثبت‌نام کن:\n<code>/register کد۶رقمی</code>`));
    return res.json(await send(chatId, `از منوی زیر انتخاب کن:`, mainMenu));
  } catch (e) {
    console.error('bale-webhook:', e);
    return res.status(200).json({ ok: false, description: e.message });
  }
}
