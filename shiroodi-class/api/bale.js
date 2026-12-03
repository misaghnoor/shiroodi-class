// api/bale.js — پروکسی درخواست‌های بله
export default async function handler(req, res) {
  // CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  
  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ ok: false, description: 'فقط POST' });

  try {
    const { token, method, payload, photo } = req.body || {};
    
    // اعتبارسنجی
    if (!token || typeof token !== 'string' || token.length < 20) {
      return res.status(400).json({ ok: false, description: 'توکن نامعتبر' });
    }
    if (!method || typeof method !== 'string') {
      return res.status(400).json({ ok: false, description: 'متد نامعتبر' });
    }

    const url = 'https://tapi.bale.ai/bot' + token + '/' + method;
    let fetchRes;

    // اگر عکس هست، FormData بساز
    if (photo && method === 'sendPhoto') {
      const formData = new FormData();
      formData.append('chat_id', String(payload?.chat_id || ''));
      formData.append('photo', Buffer.from(photo.data, 'base64'), 'report.png');
      if (payload?.caption) formData.append('caption', payload.caption);
      
      fetchRes = await fetch(url, { method: 'POST', body: formData });
    } else {
      fetchRes = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload || {})
      });
    }

    const json = await fetchRes.json();
    res.status(fetchRes.status).json(json);
  } catch (e) {
    console.error('bale proxy error:', e);
    res.status(500).json({ ok: false, description: 'خطای سرور: ' + e.message });
  }
}
