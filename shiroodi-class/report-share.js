/* report-share.js — گزارش روزانه و کامل کلاس + خروجی تصویر/متن/چاپ + اشتراک‌گذاری مستقیم در تلگرام و بله */
(function () {
'use strict';
const C = globalThis.ClassCore;
if (!C || typeof navItems !== 'function') return;
const fa2 = n => String(n ?? '').replace(/\d/g, d => '۰۱۲۳۴۵۶۷۸۹'[+d]);
const today = () => (typeof todayISO === 'function' ? todayISO() : new Date().toISOString().slice(0, 10));

/* ---------- ساخت متن گزارش ---------- */
function statsToday(st) {
  const rec = st.attendance?.[today()] || {};
  let present = 0, late = 0, absent = 0, excused = 0;
  Object.values(rec).forEach(v => { if (v === 'present') present++; else if (v === 'late') late++; else if (v === 'absent') absent++; else if (v === 'excused') excused++; });
  const total = Object.keys(rec).length;
  const rate = total ? Math.round((present + late) / total * 100) : 0;
  return { present, late, absent, excused, total, rate };
}
function discToday(st) { return (st.discipline || []).filter(d => d.date === today()); }
function buildText(mode) {
  const st = S();
  const L = [];
  const push = x => L.push(x);
  push('🏫 ' + st.meta.school);
  push('🎓 ' + st.meta.className + ' — سال تحصیلی ' + st.meta.year);
  push('👨‍🏫 معلم: ' + st.meta.teacher);
  push('📅 ' + weekDay(today()) + ' ' + jLabel(today()));
  push('');
  if (mode === 'today') {
    const t = statsToday(st);
    push('━━━━ گزارش امروز ━━━━');
    push('✅ حاضر: ' + fa2(t.present) + '   ⏰ تأخیر: ' + fa2(t.late));
    push('❌ غایب: ' + fa2(t.absent) + '   📋 موجه: ' + fa2(t.excused));
    push('📈 نرخ حضور: ' + fa2(t.rate) + '٪');
    const absent = Object.entries(st.attendance?.[today()] || {}).filter(([, v]) => v === 'absent').map(([sid]) => stuById(st, sid)?.name).filter(Boolean);
    if (absent.length) { push(''); push('🚨 غایبین امروز:'); absent.forEach(n => push('  • ' + n)); }
    const disc = discToday(st);
    push(''); push('⭐ رویدادهای انضباطی امروز: ' + fa2(disc.length));
    disc.forEach(d => push('  ' + (d.points > 0 ? '➕' : '➖') + fa2(d.points) + ' — ' + (stuById(st, d.sid)?.name || '') + ': ' + d.reason));
    const news = (st.news || []).find(n => n.pinned) || st.news?.[0];
    if (news) { push(''); push('📢 خبر کلاس: ' + news.title); }
  } else {
    push('━━━━ گزارش کامل کلاس ━━━━');
    push('👦 تعداد دانش‌آموزان: ' + fa2(st.students.length));
    push('🧩 تعداد گروه‌ها: ' + fa2(st.groups.length));
    push('📝 ارزشیابی‌ها: ' + fa2(st.assessments.length));
    push('📅 روزهای ثبت حضور: ' + fa2(Object.keys(st.attendance || {}).length));
    push('⭐ کل رویدادهای انضباطی: ' + fa2((st.discipline || {}).length));
    const top = st.students.map(s => ({ ...s, ...stats(st, s.id) })).filter(s => s.cnt).sort((a, b) => b.avg - a.avg).slice(0, 3);
    if (top.length) { push(''); push('🏆 برترین‌های کلاس:'); top.forEach((s, i) => push('  ' + ['🥇', '🥈', '🥉'][i] + ' ' + s.name + ' — میانگین ' + fa2(s.avg.toFixed(2)))); }
  }
  push('');
  push('✨ سامانهٔ مدیریت کلاس — کالج مدیا');
  return L.join('\n');
}

/* ---------- ساخت تصویر گزارش روی بون ---------- */
function buildImage(mode) {
  const st = S();
  const W = 900, H = mode === 'today' ? 760 : 900;
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const ctx = cv.getContext('2d');
  ctx.direction = 'rtl';
  // پس‌زمینه گرادیانت
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0b3b3c'); bg.addColorStop(.55, '#0d6b62'); bg.addColorStop(1, '#0d9488');
  ctx.fillStyle = bg; ctx.fillRect(0, 0, W, H);
  // سربرگ
  ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fillRect(0, 0, W, 150);
  ctx.fillStyle = '#ffffff'; ctx.textAlign = 'right';
  ctx.font = 'bold 34px Vazirmatn, Tahoma'; ctx.fillText(st.meta.school, W - 40, 60);
  ctx.font = '600 22px Vazirmatn, Tahoma'; ctx.fillStyle = 'rgba(255,255,255,.85)';
  ctx.fillText(st.meta.className + ' • ' + st.meta.year, W - 40, 98);
  ctx.font = '20px Vazirmatn, Tahoma'; ctx.fillText('📅 ' + weekDay(today()) + ' ' + jLabel(today()), W - 40, 128);
  let y = 210;
  ctx.textAlign = 'right';
  if (mode === 'today') {
    const t = statsToday(st);
    ctx.font = 'bold 26px Vazirmatn, Tahoma'; ctx.fillStyle = '#ffe9c2';
    ctx.fillText('📊 گزارش حضور امروز', W - 40, y); y += 50;
    const cards = [['✅ حاضر', t.present, '#16a34a'], ['⏰ تأخیر', t.late, '#f59e0b'], ['❌ غایب', t.absent, '#e11d48'], ['📋 موجه', t.excused, '#0ea5e9']];
    const cw = (W - 100) / 4;
    cards.forEach((c, i) => {
      const x = W - 50 - (i + 1) * cw;
      ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(x, y, cw - 12, 130);
      ctx.fillStyle = c[2]; ctx.font = 'bold 44px Vazirmatn, Tahoma'; ctx.textAlign = 'center';
      ctx.fillText(fa2(c[1]), x + (cw - 12) / 2, y + 62);
      ctx.fillStyle = '#ffffff'; ctx.font = '600 18px Vazirmatn, Tahoma';
      ctx.fillText(c[0], x + (cw - 12) / 2, y + 102);
    });
    ctx.textAlign = 'right'; y += 190;
    // نوار نرخ حضور
    ctx.font = 'bold 22px Vazirmatn, Tahoma'; ctx.fillStyle = '#ffffff';
    ctx.fillText('📈 نرخ حضور: ' + fa2(t.rate) + '٪', W - 40, y); y += 30;
    ctx.fillStyle = 'rgba(255,255,255,.2)'; ctx.fillRect(40, y, W - 80, 18);
    ctx.fillStyle = '#16a34a'; ctx.fillRect(W - 40 - (W - 80) * t.rate / 100, y, (W - 80) * t.rate / 100, 18);
    y += 60;
    // غایبین
    const absent = Object.entries(st.attendance?.[today()] || {}).filter(([, v]) => v === 'absent').map(([sid]) => stuById(st, sid)?.name).filter(Boolean);
    ctx.font = 'bold 22px Vazirmatn, Tahoma'; ctx.fillStyle = '#ffe9c2';
    ctx.fillText('🚨 غایبین: ' + (absent.length ? absent.join('، ') : 'ندارد 🎉'), W - 40, y); y += 46;
    const disc = discToday(st);
    ctx.fillStyle = '#ffe9c2'; ctx.fillText('⭐ رویدادهای انضباطی امروز: ' + fa2(disc.length), W - 40, y); y += 40;
    ctx.font = '19px Vazirmatn, Tahoma'; ctx.fillStyle = 'rgba(255,255,255,.9)';
    disc.slice(0, 5).forEach(d => { ctx.fillText((d.points > 0 ? '➕ ' : '➖ ') + fa2(d.points) + '  ' + (stuById(st, d.sid)?.name || '') + ' — ' + d.reason, W - 40, y); y += 34; });
  } else {
    ctx.font = 'bold 26px Vazirmatn, Tahoma'; ctx.fillStyle = '#ffe9c2';
    ctx.fillText('📊 آمار کلی کلاس', W - 40, y); y += 46;
    const rows = [['👦 دانش‌آموزان', st.students.length], ['🧩 گروه‌ها', st.groups.length], ['📝 ارزشیابی‌ها', st.assessments.length], ['📅 روزهای حضور', Object.keys(st.attendance || {}).length], ['⭐ رویدادهای انضباطی', (st.discipline || []).length]];
    ctx.font = '600 21px Vazirmatn, Tahoma';
    rows.forEach(r => {
      ctx.fillStyle = 'rgba(255,255,255,.1)'; ctx.fillRect(40, y - 30, W - 80, 42);
      ctx.fillStyle = '#ffffff'; ctx.textAlign = 'right'; ctx.fillText(r[0], W - 60, y);
      ctx.textAlign = 'left'; ctx.fillStyle = '#ffe9c2'; ctx.font = 'bold 22px Vazirmatn, Tahoma'; ctx.fillText(fa2(r[1]), 60, y);
      ctx.font = '600 21px Vazirmatn, Tahoma'; y += 54;
    });
    ctx.textAlign = 'right';
    const top = st.students.map(s => ({ ...s, ...stats(st, s.id) })).filter(s => s.cnt).sort((a, b) => b.avg - a.avg).slice(0, 3);
    if (top.length) {
      ctx.fillStyle = '#ffe9c2'; ctx.font = 'bold 24px Vazirmatn, Tahoma'; ctx.fillText('🏆 برترین‌ها', W - 40, y); y += 42;
      ctx.font = '600 20px Vazirmatn, Tahoma'; ctx.fillStyle = '#ffffff';
      top.forEach((s, i) => { ctx.fillText(['🥇 ', '🥈 ', '🥉 '][i] + s.name + ' — میانگین ' + fa2(s.avg.toFixed(2)), W - 40, y); y += 40; });
    }
  }
  // فوتر
  ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(0, H - 60, W, 60);
  ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.font = '600 18px Vazirmatn, Tahoma'; ctx.textAlign = 'center';
  ctx.fillText('معلم: ' + st.meta.teacher + '   •   سامانهٔ مدیریت کلاس — کالج مدیا', W / 2, H - 22);
  return cv.toDataURL('image/png');
}
function dataUrlToBlob(dataUrl) {
  const b = atob(dataUrl.split(',')[1]); const arr = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) arr[i] = b.charCodeAt(i);
  return new Blob([arr], { type: 'image/png' });
}
function stamp() { try { return jShortEn(today()).replace(/\//g, '-'); } catch (e) { return today(); } }

/* ---------- اکشن‌ها ---------- */
ACT.rsText = el => { const mode = el.dataset.mode; const txt = buildText(mode);
  if (navigator.clipboard) navigator.clipboard.writeText(txt).then(() => toast('📋 متن گزارش کپی شد — در تلگرام/بله پیست کن', 'ok'), () => toast('کپی نشد', 'err'));
  else { promptDlg({ title: 'متن گزارش', placeholder: '', value: txt, onOk: () => {} }); } };
ACT.rsImage = el => { const mode = el.dataset.mode; const url = buildImage(mode);
  const a = document.createElement('a'); a.href = url; a.download = (mode === 'today' ? 'گزارش-امروز-' : 'گزارش-کلاس-') + stamp() + '.png'; a.click();
  toast('🖼️ تصویر گزارش دانلود شد', 'ok'); };
ACT.rsPrint = el => { const mode = el.dataset.mode;
  if (mode === 'full' && typeof sheetClass === 'function') { printSheet(sheetClass()); return; }
  const txt = buildText(mode);
  printSheet('<div class="sheet">' + sheetHead(mode === 'today' ? 'گزارش روزانهٔ کلاس' : 'گزارش جامع کلاس', jLabel(today())) + '<pre style="font-size:12px;line-height:2;white-space:pre-wrap">' + esc(txt) + '</pre>' + sheetFoot() + '</div>'); };
ACT.rsShare = async el => {
  const mode = el.dataset.mode; const txt = buildText(mode);
  try {
    const blob = dataUrlToBlob(buildImage(mode));
    const file = new File([blob], 'گزارش-کلاس-' + stamp() + '.png', { type: 'image/png' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: 'گزارش کلاس', text: txt });
      toast('📤 در حال ارسال به اپ انتخابی…', 'ok');
    } else if (navigator.share) {
      await navigator.share({ title: 'گزارش کلاس', text: txt });
      toast('📤 متن گزارش ارسال شد', 'ok');
    } else {
      ACT.rsImage(el); toast('مرورگر اشتراک‌گذاری ندارد؛ تصویر دانلود شد — دستی در تلگرام/بله بفرست', 'info', null, 7000);
    }
  } catch (err) { if (err && err.name !== 'AbortError') toast('اشتراک‌گذاری ممکن نشد؛ از گزینهٔ تصویر استفاده کن', 'err'); } };
ACT.rsTelegram = el => { const mode = el.dataset.mode; const txt = buildText(mode);
  const url = 'https://t.me/share/url?url=' + encodeURIComponent('گزارش کلاس ' + st().meta.school) + '&text=' + encodeURIComponent(txt);
  window.open(url, '_blank'); toast('صفحهٔ اشتراک تلگرام باز شد', 'info'); };
function st() { return S(); }

/* ---------- نما ---------- */
function shareCard(title, sub, icon, mode) {
  return '<div class="card"><h3 class="mb">' + icon + ' ' + title + '</h3><p class="small muted mb">' + sub + '</p>'
    + '<div class="grid" style="gap:8px;grid-template-columns:1fr 1fr">'
    + '<button type="button" class="btn sm" data-act="rsShare" data-mode="' + mode + '">📤 اشتراک مستقیم (تلگرام/بله)</button>'
    + '<button type="button" class="btn sm soft" data-act="rsImage" data-mode="' + mode + '">🖼️ تصویر گزارش</button>'
    + '<button type="button" class="btn sm soft" data-act="rsPrint" data-mode="' + mode + '">🖨️ چاپ / ذخیرهٔ پی‌دی‌اف</button>'
    + '<button type="button" class="btn sm ghost" data-act="rsText" data-mode="' + mode + '">📋 کپی متن گزارش</button>'
    + '</div>'
    + '<div class="mt" style="text-align:center"><button type="button" class="btn sm ghost" data-act="rsTelegram" data-mode="' + mode + '">✈️ اشتراک از طریق تلگرام‌وب</button></div>'
    + '</div>';
}
function shareView() {
  const stt = statsToday(S());
  return '<div class="page-head spread"><div><h1>📤 گزارش و ارسال به پیام‌رسان</h1><p>خروجی قابل پرینت، تصویر یا متن از گزارش امروز یا کل کلاس — برای تلگرام، بله و هر پیام‌رسان دیگر</p></div></div>'
    + '<div class="grid g3 mb">'
    + '<div class="card stat"><span class="si" style="background:linear-gradient(135deg,#16a34a,#84cc16)">✅</span><div><b>' + fa2(stt.present) + '</b><span>حاضر امروز</span></div></div>'
    + '<div class="card stat"><span class="si" style="background:linear-gradient(135deg,#e11d48,#f59e0b)">❌</span><div><b>' + fa2(stt.absent) + '</b><span>غایب امروز</span></div></div>'
    + '<div class="card stat"><span class="si" style="background:linear-gradient(135deg,#0d9488,#1d4ed8)">📈</span><div><b>' + fa2(stt.rate) + '٪</b><span>نرخ حضور امروز</span></div></div>'
    + '</div>'
    + '<div class="grid g2">'
    + shareCard('گزارش امروز', 'خلاصهٔ حضور، غایبین و رویدادهای انضباطی همین روز — مناسب برای ارسال روزانه به اولیا.', '📅', 'today')
    + shareCard('گزارش کامل کلاس', 'آمار کلی، تعداد ارزشیابی‌ها، گروه‌ها و برترین‌های کلاس — مناسب برای گزارش دوره‌ای.', '🏫', 'full')
    + '</div>'
    + '<div class="card mt"><h3 class="mb">💡 راهنمای ارسال به تلگرام و بله</h3>'
    + '<div class="ins"><span class="ii">📤</span><span><b>اشتراک مستقیم:</b> روی موبایل و ویندوزِ به‌روز، فهرست اپ‌ها (تلگرام، بله، واتس‌اپ) باز می‌شود و گزارش را یکجا می‌فرستد.</span></div>'
    + '<div class="ins"><span class="ii">📋</span><span><b>کپی متن:</b> متن گزارش کپی می‌شود؛ در هر چتی پیست کن. ساده‌ترین روش برای بله.</span></div>'
    + '<div class="ins"><span class="ii">🖼️</span><span><b>تصویر:</b> یک عکس زیبا از گزارش می‌سازد؛ آن را در چت آپلود کن.</span></div>'
    + '<div class="ins"><span class="ii">🖨️</span><span><b>چاپ / پی‌دی‌اف:</b> در پنجرهٔ چاپ، «ذخیره به‌صورت PDF» را بزن تا فایل پی‌دی‌اف بگیری.</span></div>'
    + '</div>';
}

/* ---------- نصب در منو و رندر ---------- */
const _nav = navItems, _rv = renderView;
navItems = function () {
  const items = _nav();
  try {
    if (typeof isT === 'function' && isT() && !items.some(x => x[0] === 'share')) {
      const i = items.findIndex(x => x[0] === 'reports');
      items.splice(i > -1 ? i + 1 : items.length, 0, ['share', '📤', 'گزارش و ارسال']);
    }
  } catch (e) {}
  return items;
};
renderView = function () {
  try { if (UI.section === 'share' && typeof isT === 'function' && isT()) { document.getElementById('view').innerHTML = '<div class="ve">' + shareView() + '</div>'; return; } } catch (e) { console.error('report-share', e); }
  return _rv();
};
try { if (typeof S === 'function' && S() && typeof SESS !== 'undefined' && SESS) render(true); } catch (e) {}
})();
