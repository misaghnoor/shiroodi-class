/* api/mutate.js — تنها مسیر تغییر داده؛ معلم و دانش‌آموز با بررسی نقش + پشتیبانی batch */
import '../core.js';
import { getSession } from '../lib/db.js';
import { mutateStore } from '../lib/store.js';

const C = globalThis.ClassCore;
const MAX_BATCH = 60;

function isCmd(c) {
  return c && typeof c === 'object' && typeof c.type === 'string';
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'method_not_allowed', message: 'فقط POST مجاز است.' });
  }

  const a = req.headers.authorization || '';
  const token = a.startsWith('Bearer ') ? a.slice(7) : null;

  try {
    const session = await getSession(token);
    if (!session) {
      return res.status(401).json({
        error: 'unauthorized',
        message: 'نشست نامعتبر است؛ دوباره وارد شوید.'
      });
    }

    const raw = req.body?.cmd;
    if (!isCmd(raw)) {
      return res.status(400).json({ error: 'bad_command', message: 'فرمان نامعتبر.' });
    }

    const isBatch = raw.type === 'batch' && Array.isArray(raw.cmds);
    const cmds = (isBatch ? raw.cmds : [raw]).filter(isCmd).slice(0, MAX_BATCH);

    if (!cmds.length) {
      return res.status(400).json({ error: 'bad_command', message: 'هیچ فرمان معتبری ارسال نشده.' });
    }

    let out = null;
    let results = [];

    /* اگر store خودش batch را پشتیبانی کند، یک‌جا اعمال می‌شود */
    if (isBatch) {
      try {
        out = await mutateStore({ type: 'batch', cid: raw.cid, cmds }, session);
        results = Array.isArray(out?.result?.results) ? out.result.results : [out?.result ?? null];
      } catch (e) {
        /* اگر batch پشتیبانی نشد، امن و پشت‌سرهم اعمال کن */
        const msg = String(e?.message || e?.code || '');
        const unknown = e?.status === 400 || e?.status === 422 || /unknown|نامعتبر|batch|command/i.test(msg);
        if (!unknown) throw e;

        results = [];
        for (const c of cmds) {
          out = await mutateStore(c, session);
          results.push(out?.result ?? null);
        }
      }
    } else {
      out = await mutateStore(cmds[0], session);
      results = [out?.result ?? null];
    }

    if (!out?.state) {
      return res.status(500).json({ error: 'no_state', message: 'داده پس از تغییر برنگشت.' });
    }

    const state = C.viewFor(out.state, session);
    if (!state) {
      return res.status(404).json({ error: 'student_not_found', message: 'دانش‌آموز یافت نشد.' });
    }

    return res.status(200).json({
      revision: out.revision,
      state,
      role: session.role,
      result: isBatch ? { ok: true, count: cmds.length, results } : out.result
    });

  } catch (e) {
    const status = e.status || 500;
    if (status >= 500) console.error('mutate', e);
    return res.status(status).json({
      error: e.code || 'server_error',
      message: status >= 500 ? 'خطای سرور؛ دوباره تلاش کنید.' : (e.message || 'ثبت تغییر ناموفق بود.')
    });
  }
}
