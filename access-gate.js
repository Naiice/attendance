/*
 * ด่านใส่รหัสพนักงานก่อนเข้าเว็บ (Access gate)
 * - ครั้งแรกที่เปิดเว็บ ต้องใส่รหัสพนักงานที่อยู่ในชีต WebAccess
 * - ผ่านแล้วจำไว้ใน sessionStorage: เปิดค้าง/เปลี่ยนหน้าในแท็บเดิมไม่ต้องใส่ซ้ำ
 *   ปิดแท็บหรือปิดเบราว์เซอร์แล้วเปิดใหม่ ต้องใส่ใหม่
 * - ตรวจผ่าน Supabase (check_web_access) ซึ่งเร็วที่สุด: พนักงาน active จาก Attendance + รายชื่อที่เพิ่มเองในชีต WebAccess (ซิงก์ทุก ~1 นาที)
 *   ถ้า Supabase ใช้ไม่ได้ จะตรวจผ่าน Apps Script (checkAccess) และ CSV ของชีต WebAccess ตามลำดับ
 * ใส่ <script src="access-gate.js"></script> ไว้ใน <head> ของทุกหน้า
 */
(function () {
  'use strict';
  var STORE_KEY = 'haier-web-access';
  var API_URL = 'https://script.google.com/macros/s/AKfycbwQPcJlhR2plIgfDWnYrknQyPcuo2R4FAZEu4CuGtXdGVwDCWwUxgcXDJIMblFsdUxn/exec';
  var SUPABASE_URL = 'https://fnnhokufgbsfekzeatoc.supabase.co';
  var SUPABASE_KEY = 'sb_publishable_mXtlszgjxIdyZkjGzzAplg_QZW8ZkpT';
  var CSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vQguGoF3kiHKMbAW_IHJaxIO0cAr4-6CktfRLZRYhf4z2WvVC_zmiZp6AH8hLpX_aNZNWpJuWfiBcYc/pub?gid=512753113&single=true&output=csv';

  function read() {
    try { return JSON.parse(sessionStorage.getItem(STORE_KEY) || 'null'); } catch (_) { return null; }
  }
  window.HaierAccess = {
    user: function () { return read(); },
    logout: function () { try { sessionStorage.removeItem(STORE_KEY); } catch (_) {} location.reload(); }
  };
  if (read()) return;

  var root = document.documentElement;
  root.classList.add('ha-gate-locked');
  var style = document.createElement('style');
  style.textContent = [
    'html.ha-gate-locked, html.ha-gate-locked body { overflow: hidden !important; }',
    'html.ha-gate-locked body > *:not(#ha-gate) { visibility: hidden !important; }',
    '#ha-gate { position: fixed; inset: 0; z-index: 2147483647; display: flex; align-items: center; justify-content: center; padding: 20px;',
    '  background: linear-gradient(135deg, #0b3d63 0%, #0e5f8f 55%, #0aa2c0 100%); font-family: Sarabun, "Noto Sans Thai", "Noto Sans Myanmar", "Myanmar Text", "Myanmar Sangam MN", system-ui, sans-serif; visibility: visible !important; }',
    '#ha-gate .ha-card { width: 100%; max-width: 380px; background: #fff; border-radius: 22px; padding: 30px 26px 24px; box-shadow: 0 24px 70px rgba(4,25,45,.45); color: #18324a; text-align: center; }',
    '#ha-gate .ha-logo { width: 62px; height: 62px; margin: 0 auto 14px; border-radius: 18px; background: #e8f3fb; display: flex; align-items: center; justify-content: center; font-size: 30px; }',
    '#ha-gate h1 { font-size: 21px; font-weight: 700; margin: 0 0 4px; color: #0b4f7c; }',
    '#ha-gate p.ha-sub { font-size: 13px; color: #5b7186; margin: 0 0 20px; line-height: 1.6; }',
    '#ha-gate input { width: 100%; box-sizing: border-box; font-size: 20px; letter-spacing: .08em; text-align: center; padding: 13px 14px; border: 2px solid #cfe0ee; border-radius: 14px; outline: none; color: #18324a; background: #f7fbfe; }',
    '#ha-gate input:focus { border-color: #0e7fc0; background: #fff; box-shadow: 0 0 0 4px rgba(14,127,192,.15); }',
    '#ha-gate button { width: 100%; margin-top: 14px; padding: 13px; font-size: 16px; font-weight: 700; color: #fff; border: 0; border-radius: 14px; cursor: pointer; background: linear-gradient(135deg, #0e7fc0, #0aa2c0); font-family: inherit; }',
    '#ha-gate button:disabled { opacity: .6; cursor: wait; }',
    '#ha-gate .ha-msg { min-height: 22px; margin-top: 12px; font-size: 14px; font-weight: 600; }',
    '#ha-gate .ha-msg.err { color: #c0392b; } #ha-gate .ha-msg.ok { color: #138a52; }',
    '#ha-gate .ha-foot { margin-top: 10px; font-size: 11.5px; color: #8aa0b3; line-height: 1.5; }'
  ].join('\n');
  (document.head || root).appendChild(style);

  function norm(v) { return String(v == null ? '' : v).replace(/\s+/g, '').replace(/^'/, '').toUpperCase(); }

  function withTimeout(promise, ms) {
    return Promise.race([promise, new Promise(function (_, rej) { setTimeout(function () { rej(new Error('timeout')); }, ms); })]);
  }

  function checkSupabase(id) {
    return withTimeout(fetch(SUPABASE_URL + '/rest/v1/rpc/check_web_access', {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_id: id })
    }).then(function (r) { if (!r.ok) throw new Error('supabase ' + r.status); return r.json(); }), 8000)
      .then(function (d) {
        if (d && typeof d.allowed === 'boolean') return d;
        throw new Error('supabase');
      });
  }

  function checkApi(id) {
    return withTimeout(fetch(API_URL + '?action=checkAccess&id=' + encodeURIComponent(id)).then(function (r) { return r.json(); }), 20000)
      .then(function (d) {
        if (d && d.success === true && typeof d.allowed === 'boolean') return d;
        throw new Error((d && (d.error || d.message)) || 'api');
      });
  }

  function parseCsvLine(line) {
    var out = [], cur = '', q = false;
    for (var i = 0; i < line.length; i++) {
      var c = line[i];
      if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true; else if (c === ',') { out.push(cur); cur = ''; } else cur += c;
    }
    out.push(cur);
    return out;
  }

  function checkCsv(id) {
    return withTimeout(fetch(CSV_URL + '&t=' + Date.now()).then(function (r) { if (!r.ok) throw new Error('csv'); return r.text(); }), 20000)
      .then(function (text) {
        var lines = text.split(/\r?\n/);
        for (var i = 1; i < lines.length; i++) {
          var c = parseCsvLine(lines[i]);
          if (norm(c[0]) === id) return { allowed: true, id: id, name: (c[1] || '').trim() };
          if (norm(c[3]) === id) return { allowed: true, id: id, name: (c[4] || '').trim() };
        }
        return { allowed: false };
      });
  }

  function check(id) {
    // Supabase ตอบ "ไม่พบ" ก็ยังลอง CSV อีกครั้ง เผื่อเพิ่งเพิ่มชื่อในชีตและยังซิงก์ไม่ถึง
    return checkSupabase(id)
      .catch(function () { return checkApi(id); })
      .then(function (res) { return res.allowed ? res : checkCsv(id).catch(function () { return res; }); })
      .catch(function () { return checkCsv(id); });
  }

  // ภาษาเดียวตามเครื่อง (เหมือน i18n.js): ?lang= > ภาษาที่เคยเลือกใน Dashboard > ภาษาเครื่อง > English
  function detectLang() {
    var ok = ['th', 'en', 'zh', 'my'];
    try { var q = new URLSearchParams(location.search).get('lang'); if (ok.indexOf(q) !== -1) return q; } catch (_) {}
    try { var saved = localStorage.getItem('haier-ui-language'); if (ok.indexOf(saved) !== -1) return saved; } catch (_) {}
    var list = (navigator.languages && navigator.languages.length) ? navigator.languages : [navigator.language || 'th'];
    for (var i = 0; i < list.length; i++) {
      var c = String(list[i] || '').toLowerCase().split('-')[0];
      if (c === 'mm') return 'my';
      if (ok.indexOf(c) !== -1) return c;
    }
    return 'en';
  }
  var TEXT = {
    th: { title: 'ยืนยันตัวตนก่อนใช้งาน', sub: 'กรุณาใส่รหัสพนักงานของคุณ', ph: 'รหัสพนักงาน', btn: 'เข้าสู่ระบบ',
          foot: 'ใส่ครั้งเดียวต่อการเปิดเว็บ หากปิดแท็บ/เบราว์เซอร์แล้วต้องใส่ใหม่', empty: 'กรุณาใส่รหัสพนักงาน',
          checking: 'กำลังตรวจสอบ...', welcome: 'ยินดีต้อนรับ ', denied: 'ไม่พบรหัสนี้ในรายชื่อที่มีสิทธิ์ใช้งาน',
          offline: 'เชื่อมต่อไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่' },
    en: { title: 'Verify before you continue', sub: 'Please enter your employee ID', ph: 'Employee ID', btn: 'Log in',
          foot: 'Enter it once per visit. You will be asked again after closing the tab or browser.', empty: 'Please enter your employee ID',
          checking: 'Checking...', welcome: 'Welcome ', denied: 'This ID is not on the access list',
          offline: 'Connection failed. Please check the internet and try again' },
    zh: { title: '使用前请验证身份', sub: '请输入您的员工编号', ph: '员工编号', btn: '进入',
          foot: '每次打开网站只需输入一次，关闭标签页或浏览器后需重新输入', empty: '请输入员工编号',
          checking: '正在验证...', welcome: '欢迎 ', denied: '此编号无访问权限',
          offline: '连接失败，请检查网络后重试' },
    my: { title: 'အသုံးမပြုမီ အတည်ပြုပါ', sub: 'ကျေးဇူးပြု၍ ဝန်ထမ်းနံပါတ် ထည့်ပါ', ph: 'ဝန်ထမ်းနံပါတ်', btn: 'ဝင်ရောက်မည်',
          foot: 'ဝဘ်ဆိုက်ဖွင့်တိုင်း တစ်ကြိမ်သာ ထည့်ရန် · Tab/Browser ပိတ်ပြီးပါက ပြန်ထည့်ရပါမည်', empty: 'ဝန်ထမ်းနံပါတ် ထည့်ပါ',
          checking: 'စစ်ဆေးနေသည်...', welcome: 'ကြိုဆိုပါသည် ', denied: 'ဤနံပါတ်ဖြင့် ဝင်ခွင့်မရှိပါ',
          offline: 'ချိတ်ဆက်၍မရပါ၊ အင်တာနက် စစ်ဆေးပြီး ထပ်ကြိုးစားပါ' }
  };
  var L = TEXT[detectLang()];
  function esc(t) { return String(t).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function build() {
    if (document.getElementById('ha-gate')) return;
    var gate = document.createElement('div');
    gate.id = 'ha-gate';
    gate.setAttribute('role', 'dialog');
    gate.setAttribute('aria-modal', 'true');
    gate.setAttribute('aria-labelledby', 'ha-gate-title');
    gate.innerHTML =
      '<form class="ha-card" autocomplete="off" novalidate>' +
        '<div class="ha-logo" aria-hidden="true">🔐</div>' +
        '<h1 id="ha-gate-title">' + esc(L.title) + '</h1>' +
        '<p class="ha-sub">' + esc(L.sub) + '</p>' +
        '<label for="ha-gate-id" style="position:absolute;left:-9999px">' + esc(L.ph) + '</label>' +
        '<input id="ha-gate-id" inputmode="numeric" autocomplete="off" placeholder="' + esc(L.ph) + '" maxlength="30" required>' +
        '<button type="submit">' + esc(L.btn) + '</button>' +
        '<div class="ha-msg" role="status" aria-live="polite"></div>' +
        '<div class="ha-foot">' + esc(L.foot) + '</div>' +
      '</form>';
    document.body.appendChild(gate);

    var form = gate.querySelector('form');
    var input = gate.querySelector('input');
    var btn = gate.querySelector('button');
    var msg = gate.querySelector('.ha-msg');
    function say(text, kind) { msg.textContent = text; msg.className = 'ha-msg' + (kind ? ' ' + kind : ''); }
    setTimeout(function () { input.focus(); }, 50);

    form.addEventListener('submit', function (ev) {
      ev.preventDefault();
      var id = norm(input.value);
      if (!id) { say(L.empty, 'err'); input.focus(); return; }
      btn.disabled = true; input.disabled = true;
      say(L.checking);
      check(id).then(function (res) {
        if (res.allowed) {
          try { sessionStorage.setItem(STORE_KEY, JSON.stringify({ id: id, name: res.name || '', at: Date.now() })); } catch (_) {}
          say(L.welcome + (res.name || id), 'ok');
          setTimeout(function () {
            gate.remove();
            root.classList.remove('ha-gate-locked');
            window.dispatchEvent(new CustomEvent('haier-access-granted', { detail: { id: id, name: res.name || '' } }));
            window.dispatchEvent(new Event('resize'));
          }, 250);
        } else {
          say(L.denied, 'err');
          btn.disabled = false; input.disabled = false; input.select(); input.focus();
        }
      }).catch(function () {
        say(L.offline, 'err');
        btn.disabled = false; input.disabled = false; input.focus();
      });
    });
  }

  if (document.body) build();
  else document.addEventListener('DOMContentLoaded', build);
})();
