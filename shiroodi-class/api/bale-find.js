// api/bale-find.js — جدول واقعی دادهٔ کلاس را پیدا می‌کند
const U = process.env.SUPABASE_URL;
const K = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_ANON_KEY;
const H = () => ({ apikey: K, Authorization: 'Bearer ' + K });
const NAMES = ['class_state','state','app_state','appstate','states','class_data','classdata','school_state',
  'sh_state','sh12_state','sh12','kv','store','settings','data','snapshots','snapshot','classes','class','main','db_state','shiroodi'];

export default async function handler(req, res) {
  if (!U || !K) return res.status(200).json({ ok: false, error: 'متغیرهای سوپابیس تنظیم نیست' });
  const out = [];
  for (const n of NAMES) {
    try {
      const r = await fetch(`${U}/rest/v1/${n}?select=*&limit=2`, { headers: H() });
      const t = await r.text();
      let j = null; try { j = JSON.parse(t); } catch {}
      if (Array.isArray(j)) {
        out.push({
          table: n, http: r.status, rows: j.length,
          columns: j[0] ? Object.keys(j[0]) : [],
          hasStudents: j.some(x => x && typeof x === 'object' && JSON.stringify(x).includes('"students"'))
        });
      } else {
        out.push({ table: n, http: r.status, error: String(t).slice(0, 90) });
      }
    } catch (e) { out.push({ table: n, error: String(e.message || e) }); }
  }
  res.status(200).json({ ok: true, found: out.filter(x => x.rows > 0), all: out });
}
