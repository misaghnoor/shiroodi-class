/* bale.js — رابط کاربری ارسال پیام به بله */
(function () {
'use strict';
const C = globalThis.ClassCore;
if (!C || typeof navItems !== 'function') return;

const fa = C.fa, esc = C.esc, faNum = C.faNum, jShort = C.jShort;

/* ---------- وضعیت محلی ---------- */
const BUI = { tab: 'send', selStu: '', selNews: '', sending: false };

/* ---------- نمای بله ---------- */
function baleView() {
  const cfg = getBaleCfg();
  const connected = !!cfg.token;
  const tabs = [
    ['send', '📨 ارسال پیام'],
    ['reports', '📊 گزارش‌ها'],
    ['history', '📜 تاریخچه'],
    ['settings', '⚙️ تنظیمات']
  ];

  return `
  <div class="page-head spread">
    <div>
      <h1>📱 پیام‌رسان بله</h1>
      <p>ارسال گزارش، کارنامه و اطلاعیه به گروه یا اولیا از طریق بله</p>
    </div>
    <div class="row">
      <span class="badge" style="background:${connected ? 'var(--ok)' : 'var(--err)'};color:#fff;font-size:.8rem;padding:6px 14px">
        ${connected ? '🟢 متصل به بله' : '🔴 تنظیم نشده'}
      </span>
    </div>
  </div>
  <div class="tabs">
    ${tabs.map(([k, l]) => `<button type="button" class="${BUI.tab === k ? 'on' : ''}" data-act="baleTab" data-tab="${k}">${l}</button>`).join('')}
  </div>
  <div id="baleBody">${BUI.tab === 'send' ? baleSend(cfg) : BUI.tab === 'reports' ? baleReports(cfg) : BUI.tab === 'history' ? baleHistory() : baleSettings(cfg)}</div>`;
}

/* ---------- تب ارسال ---------- */
function baleSend(cfg) {
  const st = S();
  if (!cfg.token) return `<div class="card">${empty('🔑', 'ابتدا ربات بله را تنظیم کنید', 'از تب تنظیمات، توکن ربات و شناسهٔ چت را وارد کنید.', '<button type="button" class="btn" data-act="baleTab" data-tab="settings">⚙️ رفتن به تنظیمات</button>')}</div>`;

  return `
  <div class="grid g2" style="align-items:start">
    <div class="card">
      <h3 class="mb">📝 پیام سریع</h3>
      <div class="field">
        <label class="lbl">متن پیام</label>
        <textarea class="input" id="baleMsg" rows="5" placeholder="متن پیام خود را بنویسید…"></textarea>
      </div>
      <div class="row">
        <button type="button" class="btn" data-act="baleSendMsg">📨 ارسال پیام</button>
        <button type="button" class="btn ghost" data-act="baleSendMsgAll">📢 ارسال به همه</button>
      </div>
    </div>

    <div class="card">
      <h3 class="mb">📢 ارسال خبر</h3>
      <div class="field">
        <label class="lbl">انتخاب خبر</label>
        <select class="select" id="baleNewsSel">
          <option value="">— انتخاب کنید —</option>
          ${(st.news || []).map(n => `<option value="${n.id}">${esc(n.title)}</option>`).join('')}
        </select>
      </div>
      <button type="button" class="btn soft" data-act="baleSendNews" style="width:100%">📢 ارسال خبر به بله</button>
    </div>
  </div>

  <div class="card mt">
    <h3 class="mb">👦 ارسال کارنامهٔ دانش‌آموز</h3>
    <div class="grid g2" style="align-items:start">
      <div>
        <div class="field">
          <label class="lbl">دانش‌آموز</label>
          <select class="select" id="baleStuSel">
            <option value="">— انتخاب کنید —</option>
            ${st.students.map(s => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}
          </select>
        </div>
        <div class="field">
          <label class="lbl">نوع ارسال</label>
          <select class="select" id="baleStuType">
            <option value="text">📝 متن</option>
            <option value="image">🖼️ عکس کارنامه</option>
            <option value="both">📎 متن + عکس</option>
          </select>
        </div>
        <button type="button" class="btn" data-act="baleSendStu" style="width:100%">📤 ارسال کارنامه</button>
      </div>
      <div class="small muted" style="line-height:2.2">
        💡 <b>راهنما:</b><br>
        • <b>متن:</b> گزارش متنی کارنامه ارسال می‌شود.<br>
        • <b>عکس:</b> تصویر گرافیکی کارنامه ارسال می‌شود.<br>
        • <b>متن + عکس:</b> هر دو ارسال می‌شود.<br>
        • برای ارسال به ولیِ هر دانش‌آموز، شناسهٔ چت او را در تنظیمات وارد کنید.
      </div>
    </div>
  </div>`;
}

/* ---------- تب گزارش‌ها ---------- */
function baleReports(cfg) {
  if (!cfg.token) return `<div class="card">${empty('🔑', 'ابتدا ربات بله را تنظیم کنید', '')}</div>`;
  const st = S();
  const today = C.todayISO();
  const hasAtt = !!st.attendance?.[today];

  return `
  <div class="grid g3 stagger">
    <div class="card stat" style="--i:0">
      <span class="si" style="background:linear-gradient(135deg,#16a34a,#84cc16)">📅</span>
      <div><b>حضور امروز</b><span>ارسال گزارش حضور و غیاب امروز</span></div>
      <button type="button" class="btn sm soft mt" data-act="baleSendAtt" style="width:100%">📤 ارسال</button>
    </div>
    <div class="card stat" style="--i:1">
      <span class="si" style="background:linear-gradient(135deg,#0d9488,#1d4ed8)">📊</span>
      <div><b>گزارش کلی کلاس</b><span>آمار کلی، میانگین دروس و برترین‌ها</span></div>
      <button type="button" class="btn sm soft mt" data-act="baleSendClass" style="width:100%">📤 ارسال</button>
    </div>
    <div class="card stat" style="--i:2">
      <span class="si" style="background:linear-gradient(135deg,#7c3aed,#0ea5e9)">📋</span>
      <div><b>گزارش ${hasAtt ? 'حضور + کلی' : 'ترکیبی'}</b><span>ترکیب حضور و گزارش کلی</span></div>
      <button type="button" class="btn sm soft mt" data-act="baleSendCombo" style="width:100%">📤 ارسال</button>
    </div>
  </div>
  ${!hasAtt ? '<div class="card mt" style="border-color:var(--warn)"><b>⚠️</b> <span class="small">حضور امروز هنوز ثبت نشده است.</span></div>' : ''}`;
}

/* ---------- تب تاریخچه ---------- */
function baleHistory() {
  const log = getBaleLog();
  if (!log.length) return `<div class="card">${empty('📭', 'پیامی ارسال نشده', 'اولین پیام خود را از تب ارسال بفرستید.')}</div>`;

  return `
  <div class="card" style="padding:6px 0">
    <div class="spread" style="padding:12px 16px">
      <h3>📜 تاریخچهٔ ارسال‌ها</h3>
      <button type="button" class="btn sm ghost" data-act="baleClearLog">🗑 پاک کردن</button>
    </div>
    <div class="hscroll">
      ${log.map(l => `
      <div class="arow">
        <span style="font-size:1.2rem">${l.ok ? '✅' : '❌'}</span>
        <div style="flex:1">
          <b class="small">${esc(l.title || 'پیام')}</b>
          <div class="small muted">${esc(l.to || '')} • ${jShort(l.date)}${l.error ? ' • ' + esc(l.error) : ''}</div>
        </div>
        <span class="chip">${l.type || '—'}</span>
      </div>`).join('')}
    </div>
  </div>`;
}

/* ---------- تب تنظیمات ---------- */
function baleSettings(cfg) {
  const st = S();
  return `
  <div class="grid g2" style="align-items:start">
    <div class="card">
      <h3 class="mb">🤖 تنظیمات ربات بله</h3>
      <div class="field">
        <label class="lbl">توکن ربات</label>
        <input class="input" id="baleToken" value="${esc(cfg.token || '')}" placeholder="مثال: 123456789:ABCdefGHI..." dir="ltr">
        <p class="small muted mt">از @BotFather بله توکن بگیرید.</p>
      </div>
      <div class="field">
        <label class="lbl">شناسهٔ چت پیش‌فرض (گروه کلاس)</label>
        <input class="input" id="baleChatId" value="${esc(cfg.chatId || '')}" placeholder="مثال: -100123456789" dir="ltr">
        <p class="small muted mt">آیدی عددی گروه بله. با @getids_bot بگیرید.</p>
      </div>
      <div class="row">
        <button type="button" class="btn" data-act="baleSaveCfg">💾 ذخیره</button>
        <button type="button" class="btn soft" data-act="baleTest">🧪 تست اتصال</button>
        <button type="button" class="btn ghost" data-act="baleClearCfg">🗑 پاک کردن</button>
      </div>
    </div>

    <div class="card">
      <h3 class="mb">👥 شناسهٔ چت والدین</h3>
      <p class="small muted mb">برای ارسال کارنامهٔ هر دانش‌آموز به ولیِ او، شناسهٔ چت خصوصی ولی را وارد کنید.</p>
      <div class="hscroll" style="max-height:400px">
        ${st.students.map(s => {
          const key = 'stu_' + s.id;
          return `
          <div class="arow">
            <span class="small bold" style="min-width:120px">${esc(s.name)}</span>
            <input class="input bale-stu-chat" data-sid="${s.id}" value="${esc(cfg[key] || '')}" placeholder="شناسهٔ چت ولی" dir="ltr" style="flex:1;font-size:.78rem">
          </div>`;
        }).join('')}
      </div>
      <button type="button" class="btn sm soft mt" data-act="baleSaveStuChats" style="width:100%">💾 ذخیرهٔ شناسه‌ها</button>
    </div>
  </div>

  <div class="card mt">
    <h3 class="mb">📖 راهنمای ساخت ربات بله</h3>
    <div class="ins"><span class="ii">۱</span><span>در بله، <b>@BotFather</b> را جستجو و پیام <b>/newbot</b> بفرستید.</span></div>
    <div class="ins"><span class="ii">۲</span><span>یک نام و نام کاربری برای ربات انتخاب کنید. <b>توکن</b> دریافت می‌شود.</span></div>
    <div class="ins"><span class="ii">۳</span><span>ربات را به <b>گروه کلاس</b> اضافه کنید و ادمین کنید.</span></div>
    <div class="ins"><span class="ii">۴</span><span>برای گرفتن <b>آیدی عددی</b> گروه، ربات @getids_bot را به گروه اضافه کنید یا در گروه پیام بدهید و از آدرس وب بله آیدی را ببینید.</span></div>
    <div class="ins"><span class="ii">۵</span><span>توکن و آیدی را در فرم بالا وارد و <b>ذخیره</b> کنید.</span></div>
  </div>`;
}

/* ---------- اکشن‌ها ---------- */
ACT.baleTab = el => {
  BUI.tab = el.dataset.tab;
  renderView();
};

ACT.baleSaveCfg = () => {
  const token = $('#baleToken')?.value.trim() || '';
  const chatId = $('#baleChatId')?.value.trim() || '';
  if (!token) return toast('توکن ربات را وارد کنید', 'err');
  const cfg = getBaleCfg();
  cfg.token = token;
  cfg.chatId = chatId;
  setBaleCfg(cfg);
  toast('✅ تنظیمات بله ذخیره شد', 'ok');
};

ACT.baleSaveStuChats = () => {
  const cfg = getBaleCfg();
  $$('.bale-stu-chat').forEach(inp => {
    cfg['stu_' + inp.dataset.sid] = inp.value.trim();
  });
  setBaleCfg(cfg);
  toast('✅ شناسهٔ چت والدین ذخیره شد', 'ok');
};

ACT.baleClearCfg = () => {
  confirmDlg({
    title: 'پاک کردن تنظیمات',
    body: 'تنظیمات بله پاک شود؟',
    okText: 'پاک کن',
    danger: true,
    onOk: () => {
      localStorage.removeItem('sh_bale_cfg');
      toast('تنظیمات پاک شد', 'ok');
      renderView();
    }
  });
};

ACT.baleTest = async () => {
  const cfg = getBaleCfg();
  if (!cfg.token) return toast('ابتدا توکن را ذخیره کنید', 'err');
  toast('⏳ در حال تست اتصال…', 'info');
  try {
    const me = await BaleAPI.getMe(cfg.token);
    toast('✅ اتصال برقرار شد! ربات: ' + (me.first_name || me.username || ''), 'ok', null, 6000);
  } catch (e) {
    toast('❌ خطا: ' + e.message, 'err', null, 8000);
  }
};

ACT.baleClearLog = () => {
  confirmDlg({
    title: 'پاک کردن تاریخچه',
    body: 'تاریخچهٔ ارسال‌ها پاک شود؟',
    okText: 'پاک کن',
    danger: true,
    onOk: () => {
      localStorage.removeItem('sh_bale_log');
      toast('تاریخچه پاک شد', 'ok');
      renderView();
    }
  });
};

/* ---------- ارسال‌ها ---------- */
async function baleSend(text, opts = {}) {
  const cfg = getBaleCfg();
  if (!cfg.token) return toast('ربات بله تنظیم نشده است', 'err');
  const chatId = opts.chatId || cfg.chatId;
  if (!chatId) return toast('شناسهٔ چت تنظیم نشده است', 'err');

  BUI.sending = true;
  toast('⏳ در حال ارسال به بله…', 'info');
  try {
    await BaleAPI.sendMessage(cfg.token, chatId, text, { parseMode: 'HTML' });
    addBaleLog({ title: opts.title || 'پیام', to: opts.to || 'گروه کلاس', type: 'متن', ok: true });
    toast('✅ پیام با موفقیت به بله ارسال شد', 'ok', null, 6000);
  } catch (e) {
    addBaleLog({ title: opts.title || 'پیام', to: opts.to || 'گروه کلاس', type: 'متن', ok: false, error: e.message });
    toast('❌ خطا در ارسال: ' + e.message, 'err', null, 8000);
  } finally {
    BUI.sending = false;
  }
}

async function baleSendPhoto(imgData, caption, opts = {}) {
  const cfg = getBaleCfg();
  if (!cfg.token) return toast('ربات بله تنظیم نشده است', 'err');
  const chatId = opts.chatId || cfg.chatId;
  if (!chatId) return toast('شناسهٔ چت تنظیم نشده است', 'err');

  toast('⏳ در حال ارسال عکس به بله…', 'info');
  try {
    await BaleAPI.sendPhoto(cfg.token, chatId, imgData, caption);
    addBaleLog({ title: opts.title || 'عکس', to: opts.to || 'گروه کلاس', type: 'عکس', ok: true });
    toast('✅ عکس با موفقیت ارسال شد', 'ok');
  } catch (e) {
    addBaleLog({ title: opts.title || 'عکس', to: opts.to || 'گروه کلاس', type: 'عکس', ok: false, error: e.message });
    toast('❌ خطا در ارسال عکس: ' + e.message, 'err', null, 8000);
  }
}

ACT.baleSendMsg = () => {
  const msg = $('#baleMsg')?.value.trim();
  if (!msg) return toast('متن پیام خالی است', 'err');
  baleSend(msg.replace(/\n/g, '\n'), { title: 'پیام سریع' });
};

ACT.baleSendMsgAll = () => {
  const msg = $('#baleMsg')?.value.trim();
  if (!msg) return toast('متن پیام خالی است', 'err');
  const cfg = getBaleCfg();
  const st = S();
  const targets = st.students
    .map(s => cfg['stu_' + s.id])
    .filter(Boolean);
  if (!targets.length) return toast('شناسهٔ چت والدین تنظیم نشده. از تب تنظیمات وارد کنید.', 'err');

  confirmDlg({
    title: 'ارسال به همهٔ والدین',
    body: 'پیام به ' + fa(targets.length) + ' ولی ارسال شود؟',
    okText: 'ارسال',
    onOk: async () => {
      toast('⏳ در حال ارسال به ' + fa(targets.length) + ' نفر…', 'info');
      let ok = 0, fail = 0;
      for (const cid of targets) {
        try {
          await BaleAPI.sendMessage(cfg.token, cid, msg, { parseMode: 'HTML' });
          ok++;
        } catch { fail++; }
        await new Promise(r => setTimeout(r, 300)); // رعایت محدودیت نرخ بله
      }
      addBaleLog({ title: 'پیام گروهی والدین', to: fa(ok) + ' نفر', type: 'متن', ok: fail === 0 });
      toast('✅ ارسال شد: ' + fa(ok) + ' موفق' + (fail ? '، ' + fa(fail) + ' ناموفق' : ''), fail ? 'err' : 'ok', null, 7000);
    }
  });
};

ACT.baleSendNews = () => {
  const newsId = $('#baleNewsSel')?.value;
  if (!newsId) return toast('یک خبر انتخاب کنید', 'err');
  const st = S();
  const text = buildTextReport(st, 'news', { newsId });
  baleSend(text, { title: 'ارسال خبر' });
};

ACT.baleSendAtt = () => {
  const st = S();
  const text = buildTextReport(st, 'attendance');
  baleSend(text, { title: 'گزارش حضور امروز' });
};

ACT.baleSendClass = () => {
  const st = S();
  const text = buildTextReport(st, 'classReport');
  baleSend(text, { title: 'گزارش کلی کلاس' });
};

ACT.baleSendCombo = () => {
  const st = S();
  const att = buildTextReport(st, 'attendance');
  const cls = buildTextReport(st, 'classReport');
  baleSend(att + '\n\n' + cls, { title: 'گزارش ترکیبی' });
};

ACT.baleSendStu = async () => {
  const sid = $('#baleStuSel')?.value;
  const type = $('#baleStuType')?.value || 'text';
  if (!sid) return toast('یک دانش‌آموز انتخاب کنید', 'err');

  const st = S();
  const s = C.stuById(st, sid);
  const cfg = getBaleCfg();
  const parentChat = cfg['stu_' + sid];

  const text = buildTextReport(st, 'studentReport', { sid });

  if (type === 'text') {
    baleSend(text, { title: 'کارنامهٔ ' + s.name, chatId: parentChat || undefined, to: parentChat ? 'ولیِ ' + s.name : 'گروه کلاس' });
  }
  else if (type === 'image') {
    const img = buildReportImage(st, sid);
    if (img) await baleSendPhoto(img, '📋 کارنامهٔ ' + s.name, { chatId: parentChat || undefined, to: parentChat ? 'ولیِ ' + s.name : 'گروه کلاس' });
    else toast('خطا در ساخت تصویر', 'err');
  }
  else {
    // both
    await baleSend(text, { title: 'کارنامهٔ ' + s.name, chatId: parentChat || undefined, to: parentChat ? 'ولیِ ' + s.name : 'گروه کلاس' });
    const img = buildReportImage(st, sid);
    if (img) await baleSendPhoto(img, '', { chatId: parentChat || undefined, to: parentChat ? 'ولیِ ' + s.name : 'گروه کلاس' });
  }
};

/* ---------- تزریق به منو و رندر ---------- */
const _nav = navItems, _rv = renderView;
navItems = function () {
  const items = _nav();
  try {
    if (isT() && !items.some(x => x[0] === 'bale')) {
      const i = items.findIndex(x => x[0] === 'news');
      items.splice(i > -1 ? i + 1 : items.length, 0, ['bale', '📱', 'پیام‌رسان بله']);
    }
  } catch (e) {}
  return items;
};
renderView = function () {
  try {
    if (UI.section === 'bale' && isT()) {
      document.getElementById('view').innerHTML = '<div class="ve">' + baleView() + '</div>';
      return;
    }
  } catch (e) { console.error('bale view', e); }
  return _rv();
};

try { if (S() && SESS) render(true); } catch (e) {}
})();
