// api/bale-diag.js — تشخیص نام جدول‌ها و نوع کلید سوپابیس
export default async function handler(req, res) {
  const U = process.env.SUPABASE_URL;
  const names = ['SUPABASE_SERVICE_ROLE_KEY','SUPABASE_SERVICE_KEY','SUPABASE_SECRET_KEY','SUPABASE_KEY','SUPABASE_ANON_KEY','NEXT_PUBLIC_SUPABASE_ANON_KEY'];
  const found = names.filter(n => !!process.env[n]);
  const K = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_ANON_KEY;

  const keyRole = k => {
    if (!k) return 'none';
    if (k.startsWith('sb_secret')) return 'secret (جدید)';
    if (k.startsWith('sb_publishable')) return 'publishable (عمومی — کافی نیست)';
    try { return JSON.parse(Buffer.from(k.split('.')[1], 'base64').toString('utf8')).role || 'unknown'; }
    catch { return 'unknown'; }
  };

  const H = { apikey: K, Authorization: 'Bearer ' + K };
  const out = { envKeys: found, keyRole: keyRole(K), tables: null, probes: {} };

  try {
    const r = await fetch(U + '/rest/v1/', { headers: H });
    const j = await r.json().catch(() => ({}));
    out.rootStatus = r.status;
    out.tables = Object.keys(j.definitions || j.components?.schemas || {});
  } catch (e) { out.tablesErr = String(e.message); }

  const qs = [
    'class_state?select=*&limit=1',
    'class_state?select=*&order=id.desc&limit=1',
    'bale_registrations?select=*&limit=1'
  ];
  for (const q of qs) {
    try {
      const r = await fetch(U + '/rest/v1/' + q, { headers: H });
      const t = await r.text();
      out.probes[q] = { status: r.status, body: t.slice(0, 300) };
    } catch (e) { out.probes[q] = { err: String(e.message) }; }
  }
  res.status(200).json(out);
}
