// api/bale-diag.js — تشخیص سریع: نوع کلید + پیدا کردن نام جدول واقعی
const U = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const CAND = ['SUPABASE_SERVICE_ROLE_KEY','SUPABASE_SERVICE_KEY','SUPABASE_SECRET_KEY','SUPABASE_KEY','SUPABASE_ANON_KEY','NEXT_PUBLIC_SUPABASE_ANON_KEY'];
const K = CAND.map(n => process.env[n]).find(Boolean) || '';

function keyRole(k) {
  if (!k) return 'none';
  if (k.startsWith('sb_secret')) return 'secret ✅';
  if (k.startsWith('sb_publishable')) return 'publishable ⚠️ (کافی نیست)';
  try { return JSON.parse(Buffer.from(k.split('.')[1], 'base64url').toString()).role; }
  catch { return 'unknown'; }
}

async function probe(table) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 4000);
  try {
    const r = await fetch(`${U}/rest/v1/${table}?select=*&limit=1`, {
      headers: { apikey: K, Authorization: 'Bearer ' + K }, signal: ctl.signal
    });
    const txt = await r.text();
    let rows = null, keys = null;
    try { const j = JSON.parse(txt); if (Array.isArray(j)) { rows = j.length; keys = j[0] ? Object.keys(j[0]) : []; } } catch {}
    return { status: r.status, rows, keys, raw: rows === null ? txt.slice(0, 140) : undefined };
  } catch (e) { return { timeout: true, msg: String(e.name || e.message) }; }
  finally { clearTimeout(t); }
}

export default async function handler(req, res) {
  const tables = ['class_state','state','app_state','sh_state','kv','store','bale_registrations'];
  const out = await Promise.all(tables.map(async t => [t, await probe(t)]));
  res.status(200).json({
    url: U ? U.replace('https://', '') : 'MISSING',
    envKeys: CAND.filter(n => process.env[n]),
    keyRole: keyRole(K),
    tables: Object.fromEntries(out)
  });
}
