// api/bale.js — پروکسی ارسال پیام به بله از سمت فرانت‌اند
export const config = { runtime: 'edge' };

export default async function handler(req) {
  const cors = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Content-Type': 'application/json'
  };
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (req.method !== 'POST') return Response.json({ ok: false, error: 'method' }, { status: 405, headers: cors });

  const token = process.env.BALE_BOT_TOKEN;
  if (!token || token.length < 20) {
    return Response.json({ ok: false, description: 'توکن ربات در متغیرهای محیطی تنظیم نشده' }, { status: 500, headers: cors });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const method = typeof body.method === 'string' ? body.method : 'sendMessage';
    const allowed = ['sendMessage', 'sendPhoto', 'sendDocument', 'getMe', 'getUpdates', 'answerCallbackQuery'];
    if (!allowed.includes(method)) return Response.json({ ok: false, description: 'متد مجاز نیست' }, { status: 400, headers: cors });

    const r = await fetch(`https://tapi.bale.ai/bot${token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body.payload || {})
    });
    const j = await r.json().catch(() => ({ ok: false }));
    return Response.json(j, { status: r.status, headers: cors });
  } catch (e) {
    return Response.json({ ok: false, description: 'خطای پروکسی: ' + e.message }, { status: 500, headers: cors });
  }
}
