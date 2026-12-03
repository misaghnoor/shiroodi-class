// api/bale-admin.js — API پنل معلم: لیست، حذف، ارسال تکی/همگانی، وب‌هوک
const U = (process.env.SUPABASE_URL||'').replace(/\/+$/,'');
const K = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_KEY || process.env.SUPABASE_ANON_KEY;
const T = process.env.BALE_BOT_TOKEN;
const H = () => ({ apikey:K, Authorization:'Bearer '+K, 'Content-Type':'application/json' });
const TABLES = ['class_store','class_state','state','app_state'];

async function rq(url, opt={}, ms=8000) {
  const c=new AbortController(); const t=setTimeout(()=>c.abort(),ms);
  try { const r=await fetch(url,{...opt,signal:c.signal}); const txt=await r.text(); let j=null; try{j=JSON.parse(txt)}catch{}; return {ok:r.ok,status:r.status,j,txt}; }
  catch(e){ return {ok:false,status:0,txt:String(e.message||e)}; } finally { clearTimeout(t); }
}
const bale = (m,p) => rq(`https://tapi.bale.ai/bot${T}/${m}`, { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(p||{}) });
function pick(row){ if(!row||typeof row!=='object')return null; if(Array.isArray(row.students))return row;
  for(const k of Object.keys(row)){const v=row[k]; if(v&&typeof v==='object'&&Array.isArray(v.students))return v;
    if(typeof v==='string'&&v.length>50){try{const p=JSON.parse(v);if(p&&Array.isArray(p.students))return p}catch{}}} return null; }
async function getState(){ for(const tb of TABLES){ let r=await rq(`${U}/rest/v1/${tb}?select=*&order=id.desc&limit=1`,{headers:H()});
  if(!r.ok) r=await rq(`${U}/rest/v1/${tb}?select=*&limit=1`,{headers:H()});
  const rows=Array.isArray(r.j)?r.j:[]; if(rows.length){const st=pick(rows[0]); if(st)return st;} } return null; }

export default async function handler(req,res){
  res.setHeader('Access-Control-Allow-Origin','*');
  res.setHeader('Access-Control-Allow-Headers','Content-Type');
  if(req.method==='OPTIONS') return res.status(204).end();
  if(req.method!=='POST') return res.status(405).json({ok:false});
  try{
    const b = req.body||{};
    const st = await getState();
    if(!st) return res.status(200).json({ok:false,error:'دادهٔ کلاس خوانده نشد'});
    const code = String(b.code||'');
    if(!code || (code!==String(st.meta?.teacherCode||'') && code!==String(st.meta?.principalCode||'')))
      return res.status(401).json({ok:false,error:'کد مدیریت نامعتبر'});

    if(b.action==='list'){
      const r = await rq(`${U}/rest/v1/bale_registrations?select=*&limit=500`,{headers:H()});
      return res.status(200).json({ok:true, regs:Array.isArray(r.j)?r.j:[], err:r.ok?'':r.txt.slice(0,150)});
    }
    if(b.action==='remove'){
      const q = b.chat_id ? `chat_id=eq.${encodeURIComponent(String(b.chat_id))}` : `code=eq.${encodeURIComponent(String(b.code||''))}`;
      const r = await rq(`${U}/rest/v1/bale_registrations?${q}`,{method:'DELETE',headers:H()});
      return res.status(200).json({ok:r.ok, error:r.ok?'':r.txt.slice(0,150)});
    }
    if(b.action==='send'){
      const r = await bale('sendMessage',{chat_id:b.chat_id,text:String(b.text||''),parse_mode:'HTML'});
      return res.status(200).json({ok:r.ok && r.j?.ok!==false, error:r.j?.description||r.txt.slice(0,150)});
    }
    if(b.action==='broadcast'){
      const r = await rq(`${U}/rest/v1/bale_registrations?select=*&role=eq.student&limit=500`,{headers:H()});
      const regs = Array.isArray(r.j)?r.j:[];
      let ok=0, fail=0;
      for(const g of regs){ const x=await bale('sendMessage',{chat_id:g.chat_id,text:String(b.text||''),parse_mode:'HTML'}); if(x.ok&&x.j?.ok!==false)ok++; else fail++; await new Promise(z=>setTimeout(z,150)); }
      return res.status(200).json({ok:true, sent:ok, failed:fail, total:regs.length});
    }
    if(b.action==='webhook'){
      const op=b.op;
      if(op==='del') return res.status(200).json({ok:true, r:(await bale('deleteWebhook',{})).j});
      if(op==='cmds') return res.status(200).json({ok:true, r:(await bale('setMyCommands',{commands:[
        {command:'start',description:'شروع و منوی اصلی'},{command:'register',description:'ثبت‌نام با کد'},
        {command:'menu',description:'نمایش منو'},{command:'help',description:'راهنما'},{command:'unreg',description:'لغو ثبت‌نام'}]})).j});
      const url = `https://${req.headers.host}/api/bale-webhook`;
      return res.status(200).json({ok:true, r:(await bale('setWebhook',{url})).j, url});
    }
    return res.status(400).json({ok:false,error:'action نامعتبر'});
  }catch(e){ return res.status(200).json({ok:false,error:String(e&&e.message||e)}); }
}
