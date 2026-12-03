/* bale-panel.js — پنل کامل ربات بله در پنل معلم */
(function () {
'use strict';
const C = globalThis.ClassCore;
if (!C || typeof navItems !== 'function') return;
const { fa, esc, todayISO, jLabel, jShort, stats, groupOf, stuById, LMAX, aiStudent } = C;
const BP = { tab: 'home', regs: [], loaded: false, err: '' };
const code = () => String(S()?.meta?.teacherCode || S()?.meta?.principalCode || '');
async function api(action, extra = {}) {
  const r = await fetch('api/bale-admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: code(), action, ...extra }) });
  return r.json().catch(() => ({ ok: false, error: 'پاسخ نامعتبر' }));
}
async function loadRegs() { const r = await api('list'); BP.loaded = true; BP.regs = r.regs || []; BP.err = r.error || r.err || ''; }

function panelView() {
  const st = S(), regs = BP.regs.filter(r => r.role === 'student');
  const total = st.students.length, done = regs.length;
  const tabs = [['home','🏠 نمای کلی'],['regs',`✅ ثبت‌نام‌ها (${fa(done)})`],['pending',`⏳ در انتظار (${fa(total-done)})`],['bc','📢 پیام همگانی'],['reports','📊 گزارش‌ها'],['settings','⚙️ ربات']];
  return pageHead('📱 ربات بله کلاس', 'ثبت‌نام دانش‌آموزان، ارسال پیام و گزارش، مدیریت منوی ربات',
    `<button type="button" class="btn sm soft" data-act="bpReload">🔄 تازه‌سازی</button>`) +
  `<div class="tabs">${tabs.map(([k,l])=>`<button type="button" class="${BP.tab===k?'on':''}" data-act="bpTab" data-tab="${k}">${l}</button>`).join('')}</div>
  ${BP.err?`<div class="card mb" style="border-color:var(--anar)"><b class="small">⚠️ ${esc(BP.err)}</b></div>`:''}
  <div id="bpBody">${BP.tab==='home'?bpHome():BP.tab==='regs'?bpRegs():BP.tab==='pending'?bpPending():BP.tab==='bc'?bpBC():BP.tab==='reports'?bpReports():bpSettings()}</div>`;
}
function bpHome() {
  const st = S(), regs = BP.regs.filter(r=>r.role==='student');
  const done = regs.length, total = st.students.length, pct = total?Math.round(done/total*100):0;
  return `<div class="grid g4 stagger mb">
    <div class="card stat" style="--i:0"><span class="si" style="background:linear-gradient(135deg,#16a34a,#84cc16)">✅</span><div><b>${fa(done)}</b><span>ثبت‌نام‌شده</span></div></div>
    <div class="card stat" style="--i:1"><span class="si" style="background:linear-gradient(135deg,#f59e0b,#e11d48)">⏳</span><div><b>${fa(total-done)}</b><span>در انتظار</span></div></div>
    <div class="card stat" style="--i:2"><span class="si" style="background:linear-gradient(135deg,#0d9488,#1d4ed8)">📈</span><div><b>${fa(pct)}٪</b><span>پوشش کلاس</span></div></div>
    <div class="card stat" style="--i:3"><span class="si" style="background:linear-gradient(135deg,#7c3aed,#0ea5e9)">👨‍🏫</span><div><b>${fa(BP.regs.length-done)}</b><span>معلم/مدیر</span></div></div></div>
  <div class="grid g2">
    <div class="card"><h3 class="mb">🚀 شروع سریع</h3>
      <div class="ins"><span class="ii">۱</span><span>در تب <b>⚙️ ربات</b> وب‌هوک را فعال کن.</span></div>
      <div class="ins"><span class="ii">۲</span><span>لینک ربات را به دانش‌آموزان بده؛ هر نفر <code>/register کد</code> بفرستد.</span></div>
      <div class="ins"><span class="ii">۳</span><span>خودت هم با <b>کد مدیریت</b> ثبت‌نام کن تا منوی مدیریتی بگیری.</span></div>
      <div class="divider"></div>
      <div class="row"><button type="button" class="btn sm soft" data-act="bpCopyInvite">📋 کپی متن دعوت</button><button type="button" class="btn sm ghost" data-act="bpCopyCodes">🔑 کپی کدها</button></div></div>
    <div class="card"><h3 class="mb">🤖 امکانات ربات</h3>
      <div class="grid g2">
        <div class="ins good"><span class="ii">👦</span><span><b>دانش‌آموز:</b> کارنامه، رتبه، حضور، نمرات، امتیاز، احکام، گروه، مسئولیت، تحلیل، درس‌ها، آزمون، نظرسنجی، اخبار، پیام به معلم</span></div>
        <div class="ins"><span class="ii">👨‍🏫</span><span><b>معلم/مدیر:</b> امروز کلاس، غایبین، هفتگی، برترین‌ها، نیازمند توجه، گروه‌ها، آخرین ارزشیابی، ثبت‌نام‌ها، خبر همگانی، پیام همگانی، جستجو</span></div>
      </div></div></div>`;
}
function bpRegs() {
  const st = S(), regs = BP.regs;
  if (!regs.length) return `<div class="card">${empty('📭','کسی ثبت‌نام نکرده','از تب «در انتظار» متن دعوت را بفرست.','<button type="button" class="btn" data-act="bpReload">🔄 بررسی</button>')}</div>`;
  return `<div class="card" style="padding:6px 0"><div class="hscroll">${regs.map(r=>{
    const s = st.students.find(x=>String(x.code)===String(r.code));
    return `<div class="arow"><span class="chip" style="color:#16a34a">${r.role==='student'?'👦':'👨‍🏫'}</span>
      <div style="flex:1"><b class="small">${esc(r.name||s?.name||'—')}</b><div class="small muted">کد ${fa(r.code)} • چت ${esc(r.chat_id)}</div></div>
      ${s?`<button type="button" class="btn sm soft" data-act="bpSendReport" data-sid="${s.id}" data-chat="${esc(r.chat_id)}">📊 کارنامه</button>`:''}
      <button type="button" class="ib sm" data-act="bpMsgOne" data-chat="${esc(r.chat_id)}" data-name="${esc(r.name||'')}">✉️</button>
      <button type="button" class="ib sm" data-act="bpRemove" data-chat="${esc(r.chat_id)}">🗑</button></div>`;
  }).join('')}</div></div>`;
}
function bpPending() {
  const st = S(), regs = BP.regs;
  const pend = st.students.filter(s=>!regs.some(r=>String(r.code)===String(s.code)));
  if (!pend.length) return `<div class="card">${empty('🎉','همه ثبت‌نام کرده‌اند','')}</div>`;
  return `<div class="card mb"><div class="spread"><b class="small">${fa(pend.length)} نفر باقی مانده</b><button type="button" class="btn sm soft" data-act="bpCopyPending">📋 کپی فهرست دعوت</button></div></div>
  <div class="card" style="padding:6px 0"><div class="hscroll">${pend.map(s=>`<div class="arow"><span class="chip" style="color:#f59e0b">⏳</span>
    <div style="flex:1"><b class="small">${esc(s.name)}</b><div class="small muted">کد ${fa(s.code)}</div></div>
    <button type="button" class="btn sm ghost" data-act="bpInviteOne" data-sid="${s.id}">📨 دعوت</button></div>`).join('')}</div></div>`;
}
function bpBC() {
  const n = BP.regs.filter(r=>r.role==='student').length;
  return `<div class="card mb"><h3 class="mb">📢 پیام همگانی به ${fa(n)} دانش‌آموز</h3>
    <div class="field"><label class="lbl">متن پیام (HTML ساده مجاز: &lt;b&gt;)</label><textarea class="input" id="bpBcText" rows="5" placeholder="مثلاً: فردا اردو داریم…"></textarea></div>
    <div class="row"><button type="button" class="btn" data-act="bpBroadcast">📨 ارسال به همه</button>
    <button type="button" class="btn soft" data-act="bpBcNews">📰 ارسال آخرین خبر</button>
    <button type="button" class="btn ghost" data-act="bpBcAtt">📅 ارسال حضور امروز</button></div></div>
  <div class="card"><h3 class="mb">✉️ پیام خصوصی</h3>
    <div class="field"><label class="lbl">گیرنده</label><select class="select" id="bpOneSel">${BP.regs.map(r=>`<option value="${esc(r.chat_id)}">${esc(r.name||r.code)}</option>`).join('')}</select></div>
    <div class="field"><textarea class="input" id="bpOneText" rows="3" placeholder="متن پیام…"></textarea></div>
    <button type="button" class="btn soft" data-act="bpSendOne">✉️ ارسال</button></div>`;
}
function bpReports() {
  return `<div class="grid g3 stagger">
    ${[['daily','📅 حضور امروز','آمار کامل + غایبین'],['week','📈 گزارش هفتگی','حضور، ارزشیابی، برترین‌ها'],['absent','🚨 غایبین امروز','فهرست اسمی'],
       ['top','🏆 برترین‌ها','۸ نفر برتر'],['risk','⚠️ نیازمند توجه','شاخص ریسک بالا'],['groups','🧩 گروه‌ها','رتبه‌بندی و سرگروه']]
      .map(([k,t,d],i)=>`<div class="card" style="--i:${i}"><h3 class="mb">${t}</h3><p class="small muted mb">${d}</p>
        <div class="row"><button type="button" class="btn sm soft" data-act="bpRepPrev" data-k="${k}">👁 پیش‌نمایش</button>
        <button type="button" class="btn sm" data-act="bpRepSend" data-k="${k}">📨 ارسال به همه</button></div></div>`).join('')}
  </div><div class="card mt" id="bpRepBox"><p class="small muted">پیش‌نمایش گزارش اینجا نمایش داده می‌شود.</p></div>`;
}
function bpSettings() {
  return `<div class="card mb"><h3 class="mb">🔗 وب‌هوک و منوی ربات</h3>
    <div class="row"><button type="button" class="btn" data-act="bpHookSet">🔗 فعال‌سازی وب‌هوک</button>
    <button type="button" class="btn soft" data-act="bpCmds">📋 ثبت دستورات منو</button>
    <button type="button" class="btn ghost" data-act="bpHookDel">✖️ حذف وب‌هوک</button></div>
    <div class="divider"></div>
    <p class="small muted">توکن ربات در <b>متغیرهای محیطی Vercel</b> با نام <code>BALE_BOT_TOKEN</code> نگهداری می‌شود (در کد نیست).</p>
    <div class="ins"><span class="ii">🔐</span><span>اگر توکن لو رفته، در @BotFather بله <code>/revoke</code> بزن و توکن جدید را در Vercel جایگزین کن.</span></div></div>
  <div class="card"><h3 class="mb">📖 دستورات ربات</h3>
    <div class="tw"><table class="tbl" style="min-width:420px"><thead><tr><th>دستور</th><th>کار</th></tr></thead><tbody>
    ${[['/start','منوی اصلی'],['/register کد','ثبت‌نام (دانش‌آموز/معلم/مدیر)'],['/menu','نمایش منو'],['/msg متن','پیام به معلم'],['/bc متن','پیام همگانی (معلم)'],['/s نام','جستجوی دانش‌آموز (معلم)'],['/unreg','لغو ثبت‌نام'],['/help','راهنما']]
      .map(([a,b])=>`<tr><td><code dir="ltr">${esc(a)}</code></td><td class="small">${esc(b)}</td></tr>`).join('')}
    </tbody></table></div></div>`;
}

/* ---------- ساخت گزارش‌ها (کلاینت، از دادهٔ کامل معلم) ---------- */
function repText(k) {
  const st = S(), L = [];
  const head = t => { L.push(`<b>${t}</b>`); L.push(`🏫 ${st.meta.school} — ${st.meta.className}`); L.push(`📆 ${jLabel(todayISO())}`); L.push('━━━━━━━━━━'); };
  const cnt = d => { const r = st.attendance?.[d]||{}, c={present:0,late:0,absent:0,excused:0}; Object.values(r).forEach(v=>{if(c[v]!=null)c[v]++}); const t=Object.values(r).length; return {c,t,rate:t?Math.round((c.present+c.late)/t*100):0,absent:Object.entries(r).filter(([,v])=>v==='absent').map(([s])=>stuById(st,s)?.name).filter(Boolean)}; };
  const rank = () => st.students.map(s=>({s,...stats(st,s.id)})).filter(x=>x.cnt).sort((a,b)=>b.avg-a.avg);
  if (k==='daily') { const x=cnt(todayISO()); head('📅 گزارش حضور امروز'); L.push(`✅ حاضر: ${fa(x.c.present)}`,`⏰ تأخیر: ${fa(x.c.late)}`,`❌ غایب: ${fa(x.c.absent)}`,`📋 موجه: ${fa(x.c.excused)}`,`📈 نرخ: ${fa(x.rate)}٪`); if(x.absent.length){L.push('','🚨 غایبین:');x.absent.forEach((n,i)=>L.push(`${fa(i+1)}. ${n}`));} }
  else if (k==='absent') { const x=cnt(todayISO()); head('🚨 غایبین امروز'); L.push(...(x.absent.length?x.absent.map((n,i)=>`${fa(i+1)}. ${n}`):['🎉 غایبی نداریم!'])); }
  else if (k==='week') { const end=todayISO(), d0=new Date(end+'T00:00:00'); d0.setDate(d0.getDate()-6); const start=d0.toISOString().slice(0,10);
    const ds=Object.keys(st.attendance||{}).filter(d=>d>=start&&d<=end); let p=0,t=0; ds.forEach(d=>Object.values(st.attendance[d]).forEach(v=>{t++;if(v==='present'||v==='late')p++;}));
    head('📈 گزارش هفتگی'); L.push(`بازه: ${jShort(start)} تا ${jShort(end)}`,`📅 روزها: ${fa(ds.length)}`,`📊 حضور: ${t?fa(Math.round(p/t*100)):0}٪`,`📝 ارزشیابی: ${fa(st.assessments.length)}`,'','🏆 برترین‌ها:');
    rank().slice(0,3).forEach((x,i)=>L.push(`${['🥇','🥈','🥉'][i]} ${x.s.name} — ${C.faNum(x.avg/LMAX(st)*(st.meta.numericMax||20))}`)); }
  else if (k==='top') { head('🏆 برترین‌های کلاس'); rank().slice(0,8).forEach((x,i)=>L.push(`${fa(i+1)}. ${x.s.name} — ${C.faNum(x.avg/LMAX(st)*(st.meta.numericMax||20))} • حضور ${fa(x.attRate)}٪`)); }
  else if (k==='risk') { head('⚠️ نیازمند توجه'); const l=st.students.map(s=>({s,a:aiStudent(st,s.id)})).filter(x=>x.a&&x.a.risk>=45).sort((a,b)=>b.a.risk-a.a.risk).slice(0,10);
    L.push(...(l.length?l.map(x=>`🔴 ${x.s.name} — ریسک ${fa(x.a.risk)}`):['🌿 کلاس پایدار است.'])); }
  else if (k==='groups') { head('🧩 گروه‌ها'); C.groupRanks(st).forEach((r,i)=>{const g=st.groups.find(x=>x.id===r.id),ld=stuById(st,g.leader);L.push(`${i===0?'👑':fa(i+1)+'.'} ${g.name} — ${C.faNum(r.avg/LMAX(st)*(st.meta.numericMax||20))}${ld?` • 🏅 ${ld.name}`:''}`);}); }
  L.push('','🤖 سامانهٔ مدیریت کلاس');
  return L.join('\n');
}
const plain = h => h.replace(/<[^>]+>/g,'');

/* ---------- اکشن‌ها ---------- */
ACT.bpTab = el => { BP.tab = el.dataset.tab; renderView(); };
ACT.bpReload = async () => { toast('⏳ دریافت…','info',null,1500); await loadRegs(); renderView(); toast(BP.err?'⚠️ '+BP.err:'✅ به‌روز شد', BP.err?'err':'ok'); };
ACT.bpCopyInvite = () => { navigator.clipboard?.writeText(`👋 برای دریافت کارنامه و نمرات در بله:\nربات را باز کن و بفرست:\n/register کد۶رقمی خودت`); toast('📋 کپی شد','ok'); };
ACT.bpCopyCodes = () => { navigator.clipboard?.writeText(S().students.map(s=>`${s.name}: ${s.code}`).join('\n')); toast('🔑 کدها کپی شد','ok'); };
ACT.bpCopyPending = () => { const regs=BP.regs; const p=S().students.filter(s=>!regs.some(r=>String(r.code)===String(s.code)));
  navigator.clipboard?.writeText(p.map(s=>`${s.name} عزیز، در ربات بله بفرست: /register ${s.code}`).join('\n')); toast('📋 فهرست دعوت کپی شد','ok'); };
ACT.bpInviteOne = el => { const s=stuById(S(),el.dataset.sid); navigator.clipboard?.writeText(`${s.name} عزیز، در ربات بله بفرست:\n/register ${s.code}`); toast('📨 متن دعوت کپی شد','ok'); };
ACT.bpRemove = el => confirmDlg({ title:'حذف ثبت‌نام', body:'این کاربر از ربات حذف شود؟', okText:'حذف', danger:true,
  onOk: async () => { const r=await api('remove',{chat_id:el.dataset.chat}); toast(r.ok?'✅ حذف شد':'❌ '+(r.error||''), r.ok?'ok':'err'); await loadRegs(); renderView(); } });
ACT.bpMsgOne = el => promptDlg({ title:'✉️ پیام به '+el.dataset.name, placeholder:'متن پیام…', onOk: async v => {
  const r=await api('send',{chat_id:el.dataset.chat,text:v}); toast(r.ok?'✅ ارسال شد':'❌ '+(r.error||''), r.ok?'ok':'err'); } });
ACT.bpSendOne = async () => { const chat=$('#bpOneSel')?.value, txt=$('#bpOneText')?.value.trim();
  if(!chat||!txt) return toast('همه فیلدها لازم است','err'); const r=await api('send',{chat_id:chat,text:txt}); toast(r.ok?'✅ ارسال شد':'❌ '+(r.error||''), r.ok?'ok':'err'); };
ACT.bpSendReport = async el => { const sid=el.dataset.sid, s=stuById(S(),sid), b=stats(S(),sid);
  const txt=`📊 <b>کارنامهٔ ${s.name}</b>\n━━━━━━━━━━\n📚 میانگین: <b>${b.cnt?C.faNum(b.avg/LMAX(S())*(S().meta.numericMax||20)):'—'}</b>\n📅 حضور: <b>${fa(b.attRate)}٪</b>\n⭐ امتیاز: <b>${fa(b.pts)}</b>\n\n🤖 سامانهٔ کلاس`;
  const r=await api('send',{chat_id:el.dataset.chat,text:txt}); toast(r.ok?'✅ کارنامه ارسال شد':'❌ '+(r.error||''), r.ok?'ok':'err'); };
ACT.bpBroadcast = () => { const txt=$('#bpBcText')?.value.trim(); if(!txt) return toast('متن خالی است','err');
  confirmDlg({ title:'📢 ارسال همگانی', body:`به ${fa(BP.regs.filter(r=>r.role==='student').length)} دانش‌آموز ارسال شود؟`, okText:'ارسال',
    onOk: async () => { toast('⏳ در حال ارسال…','info',null,4000); const r=await api('broadcast',{text:txt}); toast(r.ok?`✅ ${fa(r.sent)} موفق${r.failed?` • ${fa(r.failed)} ناموفق`:''}`:'❌ '+(r.error||''), r.ok?'ok':'err'); } }); };
ACT.bpBcNews = () => { const n=[...S().news].sort((a,b)=>String(b.date).localeCompare(String(a.date)))[0]; if(!n) return toast('خبری نیست','err');
  confirmDlg({ title:'📰 ارسال آخرین خبر', body:n.title, okText:'ارسال به همه', onOk: async () => { const r=await api('broadcast',{text:`📢 <b>${n.title}</b>\n\n${n.body}`}); toast(r.ok?`✅ به ${fa(r.sent)} نفر ارسال شد`:'❌', r.ok?'ok':'err'); } }); };
ACT.bpBcAtt = () => confirmDlg({ title:'📅 ارسال حضور امروز', body:'گزارش حضور به همهٔ دانش‌آموزان ارسال شود؟', okText:'ارسال',
  onOk: async () => { const r=await api('broadcast',{text:repText('daily')}); toast(r.ok?`✅ به ${fa(r.sent)} نفر ارسال شد`:'❌', r.ok?'ok':'err'); });
ACT.bpRepPrev = el => { const t=repText(el.dataset.k); $('#bpRepBox').innerHTML = `<h3 class="mb">👁 پیش‌نمایش</h3><pre style="white-space:pre-wrap;font-family:inherit;font-size:.82rem;line-height:2">${esc(plain(t))}</pre>`; };
ACT.bpRepSend = el => { const t=repText(el.dataset.k); confirmDlg({ title:'📨 ارسال گزارش', body:'به همهٔ دانش‌آموزان ثبت‌نام‌شده ارسال شود؟', okText:'ارسال',
  onOk: async () => { const r=await api('broadcast',{text:t}); toast(r.ok?`✅ به ${fa(r.sent)} نفر ارسال شد`:'❌ '+(r.error||''), r.ok?'ok':'err'); } }); };
ACT.bpHookSet = async () => { const r=await api('webhook',{op:'set'}); toast(r.ok?'✅ وب‌هوک فعال شد':'❌ '+(r.error||''), r.ok?'ok':'err'); };
ACT.bpHookDel = async () => { const r=await api('webhook',{op:'del'}); toast(r.ok?'✅ حذف شد':'❌', r.ok?'ok':'err'); };
ACT.bpCmds = async () => { const r=await api('webhook',{op:'cmds'}); toast(r.ok?'✅ دستورات ثبت شد':'❌', r.ok?'ok':'err'); };

/* ---------- نصب ---------- */
const _nav = navItems, _rv = renderView;
navItems = function () { const it=_nav(); try{ if(isT()&&!it.some(x=>x[0]==='balePanel')){ const i=it.findIndex(x=>x[0]==='news'); it.splice(i>-1?i+1:it.length,0,['balePanel','📱','ربات بله']); } }catch(e){} return it; };
renderView = function () { try{ if(UI.section==='balePanel'&&isT()){ document.getElementById('view').innerHTML='<div class="ve">'+panelView()+'</div>'; if(!BP.loaded) loadRegs().then(()=>{ if(UI.section==='balePanel') renderView(); }); return; } }catch(e){console.error(e);} return _rv(); };
try{ if(S()&&SESS) render(true); }catch(e){}
})();
