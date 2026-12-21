/* =========================================================
   Chat Xm  —  app logic
   All requests go to the Chat Xm free service (a Cloudflare Worker that
   holds provider keys server-side), with a keyless public fallback for text.
   No credentials are stored in this app.
   ========================================================= */
(function () {
  'use strict';

  var POLL_URL = 'https://text.pollinations.ai/openai';
  /* the free text service occasionally rejects its own default alias, or asks us to wait;
     so a bad-model answer gets one retry on the plain alias, and a rate-limit parks it */
  var POLL_DOWN = 0;
  var WORKER = 'https://chatxm-ai.moffr77.workers.dev';

  var MAX_FREE_CHARS = 14000; // free Classic API caps the whole prompt near 16k chars

  /* ---------------- state ---------------- */
  var DEF = {
    server: '', name: '', instr: '', tts: false, egy: false,
    model: 'xm-auto', theme: 'dark', ttsRate: 1, font: 'm'
  };
  var S = load('xm.settings', DEF);
  var CHATS = load('xm.chats', []);
  var ARCH_VIEW = false;
  var DRAFT_T = 0;       // [{id,title,msgs:[{r:'user'|'ai',c,t}],model}]
  var FAVS = load('xm.favs', []);         // [{id,t,ts}]
  var FILES = load('xm.files', []);       // [{id,name,size,chars,text,ts}]
  var FACTS = load('xm.facts', []);       // [{id,k,v,ts}] what the assistant remembers about him
  var CACHE = load('xm.cache', {});       // {key:{a,ts}} answers to repeated questions
  var cur = null;                         // current chat object
  var busy = false;

  function load(k, d) {
    try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : JSON.parse(JSON.stringify(d)); }
    catch (e) { return JSON.parse(JSON.stringify(d)); }
  }
  var SAVE_FAILED = false;
  var CHATS_T = 0, CHATS_PENDING = false;
  function save(k, v) {
    /* while an answer streams the thread is rewritten often; one write per 1.5s is enough */
    if (k === 'xm.chats' && v === CHATS && busy) {
      CHATS_PENDING = true;
      if (!CHATS_T) {
        CHATS_T = setTimeout(function () {
          CHATS_T = 0;
          if (CHATS_PENDING) { CHATS_PENDING = false; save('xm.chats', CHATS); }
        }, 1500);
      }
      return true;
    }
    try { localStorage.setItem(k, JSON.stringify(v)); return true; }
    catch (e) {
      /* a full device must never swallow the save: he would keep chatting into a hole */
      if (!SAVE_FAILED) {
        SAVE_FAILED = true;
        setTimeout(function () {
          toast('مساحة التخزين على الجهاز امتلت — اعمل نسخة من محادثاتك من الإعدادات، وامسح محادثة قديمة.', 8000);
        }, 0);
      }
      return false;
    }
  }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }

  /* ---------------- models ---------------- */
  var MODELS = [
    { id: 'xm-auto', label: 'تلقائي', desc: 'يختار الأنسب لسؤالك لوحده', free: true },
    { id: 'xm-smart', label: 'سريع', desc: 'ردود سريعة للكلام اليومي', free: true },
    { id: 'xm-pro', label: 'دقيق', desc: 'تفكير أعمق للأسئلة الصعبة', free: true },
    { id: 'xm-oss', label: 'خفيف', desc: 'أخف وأسرع للأسئلة القصيرة', free: true },
    { id: 'local', label: 'محلي', desc: 'نموذج على الجهاز، من غير نت', free: true }
  ];
  /* ---------------- fully local model (llama.cpp inside the app) ---------------- */
  var LOCAL = { have: false, running: false, starting: false, tier: '', size: 0, progress: -1, tps: 0, port: 8123, ram: 0, error: '', checked: false };
  var LOCAL_URL = 'http://127.0.0.1:8123';
  function localBridge() { return (window.ChatXmNative && window.ChatXmNative.localStatus) ? window.ChatXmNative : null; }
  function refreshLocal() {
    var N2 = localBridge();
    if (!N2) { LOCAL.checked = true; return LOCAL; }
    try {
      var j = JSON.parse(N2.localStatus() || '{}');
      LOCAL.ram = j.ram || 0; LOCAL.tier = j.tier || ''; LOCAL.size = j.size || 0;
      LOCAL.have = !!j.have; LOCAL.running = !!j.running; LOCAL.starting = !!j.starting;
      LOCAL.progress = (typeof j.progress === 'number') ? j.progress : -1;
      LOCAL.tps = j.tps || LOCAL.tps || 0; LOCAL.port = j.port || 8123; LOCAL.error = j.error || '';
      LOCAL_URL = 'http://127.0.0.1:' + LOCAL.port;
    } catch (e) {}
    LOCAL.checked = true;
    return LOCAL;
  }
  function localStart() {
    refreshLocal();
    if (!LOCAL.have) { toast('النموذج المحلي مش متحمّل — نزّله من الإعدادات.'); return; }
    if (LOCAL.running || LOCAL.starting) return;
    var N2 = localBridge(); if (!N2 || !N2.localStart) return;
    LOCAL.starting = true;
    N2.localStart();
  }
  window.xmLocalUp = function () { LOCAL.running = true; LOCAL.starting = false; paintLocal(); toast('النموذج المحلي جاهز'); };
  window.xmLocalProgress = function (o) { LOCAL.progress = o && o.progress; paintLocal(); };
  window.xmLocalReady = function () { refreshLocal(); paintLocal(); };
  window.xmLocalError = function (o) { LOCAL.starting = false; LOCAL.running = false; LOCAL.error = (o && o.error) || ''; paintLocal(); };
  function paintLocal() {
    var badge = $('#local-badge'), line = $('#local-line'), bar = $('#local-bar'), bari = $('#local-bar-i');
    var dl = $('#local-dl'), del = $('#local-del');
    if (!badge) return;
    var st, cls;
    if (!localBridge()) { st = 'مش متاح هنا'; cls = 'off'; }
    else if (LOCAL.progress >= 0) { st = 'بينزّل ' + toAr(LOCAL.progress) + '%'; cls = 'busy'; }
    else if (LOCAL.running) { st = 'شغال'; cls = 'on'; }
    else if (LOCAL.starting) { st = 'بيشتغل…'; cls = 'busy'; }
    else if (LOCAL.have) { st = 'متجهّز'; cls = 'ready'; }
    else { st = 'مش متحمّل'; cls = 'off'; }
    badge.textContent = st;
    badge.className = 'lc-badge ' + cls;
    var sizeGb = LOCAL.size ? toAr((LOCAL.size / 1073741824).toFixed(1)) + ' جيجا' : '';
    var ramGb = LOCAL.ram ? toAr((LOCAL.ram / 1073741824).toFixed(0)) + ' جيجا رام' : '';
    var parts = [];
    if (LOCAL.tier) parts.push('الحجم: ' + LOCAL.tier);
    if (sizeGb) parts.push(sizeGb);
    if (ramGb) parts.push('جهازك: ' + ramGb);
    if (LOCAL.running && LOCAL.tps) parts.push(toAr(LOCAL.tps.toFixed(1)) + ' توكن/ث');
    if (!parts.length) parts.push('نموذج بيشتغل على الجهاز من غير نت خالص.');
    line.textContent = parts.join(' · ');
    if (bar) { bar.hidden = !(LOCAL.progress >= 0); if (bari) bari.style.width = (LOCAL.progress >= 0 ? LOCAL.progress : 0) + '%'; }
    if (dl) { dl.hidden = LOCAL.have || LOCAL.progress >= 0; dl.textContent = 'نزّل النموذج' + (sizeGb ? ' (' + sizeGb + ')' : ''); }
    if (del) del.hidden = !LOCAL.have;
  }
  function callLocal(messages, opts) {
    var t0 = Date.now();
    var body = { model: 'local', messages: messages, stream: !!opts.onDelta, max_tokens: 512, temperature: 0.7 };
    if (opts.onDelta) body.stream_options = { include_usage: true };
    return fetch(LOCAL_URL + '/v1/chat/completions', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: newSignal(180000)
    }).then(function (r) {
      if (!r.ok) throw providerError(r.status, 'local ' + r.status);
      var ct = (r.headers.get && r.headers.get('content-type')) || '';
      if (opts.onDelta && r.body && ct.indexOf('event-stream') >= 0) {
        return readSSE(r, opts.onDelta).then(function (o) {
          var t = cleanText(o.text);
          if (!t) throw providerError(0, 'local empty');
          var secs = Math.max(0.3, (Date.now() - t0) / 1000);
          var toks = (o.usage && o.usage.completion_tokens) || Math.round(t.length / 3.2);
          LOCAL.tps = toks / secs;
          return { text: t, streamed: true, local: true };
        });
      }
      return r.json().then(function (j) {
        var t = cleanText((j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content) || '');
        if (!t) throw providerError(0, 'local empty');
        if (j.timings && j.timings.predicted_per_second) LOCAL.tps = j.timings.predicted_per_second;
        return { text: t, local: true };
      });
    });
  }
  var SHOW_ALL = {};
  var MSG_CAP = 80; /* how many messages a long thread keeps drawn; set in settings */
  function modelById(id) {
    for (var i = 0; i < MODELS.length; i++) if (MODELS[i].id === id) return MODELS[i];
    return MODELS[0];
  }
  function curModel() {
    var c = ensureChat();
    var m = (c && c.model) || S.model || 'xm-auto';
    return m === 'xm-smart' && !(c && c.model) ? 'xm-auto' : m;
  }
  /* how hard is this question? it decides which tier answers it */
  function questionScore(t) {
    var x = String(t || '').trim(), n = x.length, score = 0;
    if (n > 260) score += 2; else if (n > 110) score += 1;
    if (/```|\b(function|class|const|let|def|import|select|public|#include|return)\b/i.test(x)) score += 2;
    if (/[=+*/^]|احسب|حل المعادلة|رياض|تكامل|اشتقاق|مشتقة|احتمال|جذر|لوغاريتم|مصفوفة|نسبة مئوية/.test(x)) score += 2;
    var deep = (x.match(/(ليه|ليش|إزاي|ازاي|اشرح|فسّر|فسر|حلّل|حلل|قارن|الفرق بين|مميزات|عيوب|خطة|استراتيج|صمّم|صمم|برمج|كود|debug|غلط فين)/g) || []).length;
    score += Math.min(2, deep);
    var qs = (x.match(/[?؟]/g) || []).length;
    if (qs >= 2 || /(وكمان|و كمان|ثانيًا|ثانيا|ثالثًا|ثالثا)/.test(x)) score += 1;
    if (/(النهاردة|اليوم|دلوقتي|أخبار|اخبار|سعر|أسعار|اسعار|موعد|نتيجة|من هو|مين دلوقتي)/.test(x)) score += 1;
    if (score === 0 && n < 42 && !/[?؟]/.test(x)) score -= 1;
    return score;
  }
  function pickTier(text, chosen) {
    if (chosen && chosen !== 'xm-auto') return chosen;
    var sc = questionScore(text);
    if (sc >= 4) return 'xm-pro';
    if (sc <= 0) return 'xm-oss';
    return 'xm-smart';
  }
  function paintModel() {
    var lbl = $('#model-lbl'); if (!lbl) return;
    var mid = curModel();
    var m = modelById(mid);
    /* the local model is not downloaded: the answer comes from the service, so say so */
    if (mid === 'local' && !LOCAL.have) m = modelById('xm-smart');
    lbl.textContent = m.label;
    var p = $('#btn-model');
    if (p) p.setAttribute('aria-label', 'النموذج: ' + m.label + ' — دوس تغيّره');
  }
  function renderModelList() {
    var box = $('#model-list'); if (!box) return;
    box.innerHTML = '';
    var curId = curModel();
    MODELS.forEach(function (m) {
      var b = document.createElement('button');
      b.className = 'model-row' + (m.id === curId ? ' cur' : '') + (m.id === 'local' && !LOCAL.have ? ' off' : '');
      b.setAttribute('data-model', m.id);
      var t = document.createElement('div'); t.className = 'mr-t';
      var nm = document.createElement('b'); nm.textContent = m.label;
      var ds = document.createElement('span');
      ds.textContent = m.id === 'local' ? (LOCAL.have ? ('على الجهاز · ' + (LOCAL.tier || '') + (LOCAL.running ? ' · شغال' : '')) : 'على الجهاز · مش متحمّل بعد') : m.desc;
      t.appendChild(nm); t.appendChild(ds);
      var ck = document.createElement('span'); ck.className = 'mr-ck';
      if (m.id === curId) ck.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
      b.appendChild(t); b.appendChild(ck);
      b.onclick = function () {
        if (m.id === 'local' && !LOCAL.have) {
          closeSheets();
          toast('النموذج المحلي مش متحمّل على الجهاز. نزّله من الإعدادات الأول.', 5000);
          return;
        }
        var c = ensureChat();
        c.model = m.id; save('xm.chats', CHATS);
        paintModel(); closeSheets();
        toast('النموذج: ' + m.label);
      };
      box.appendChild(b);
    });
  }
  function srvBase() {
    var s = String(S.server || '').trim();
    return (s || WORKER).replace(/\/$/, '');
  }
  function hasImages(messages) {
    for (var i = 0; i < (messages || []).length; i++) {
      var c = messages[i] && messages[i].content;
      if (Array.isArray(c)) for (var j = 0; j < c.length; j++) if (c[j] && c[j].type === 'image_url') return true;
    }
    return false;
  }
  function withTimeout(ms) {
    try { return (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) ? AbortSignal.timeout(ms) : undefined; }
    catch (e) { return undefined; }
  }

  /* one abort controller per request so the user can stop a generation */
  var ABORT = null, STOPPED = false;
  function newSignal(ms) {
    STOPPED = false;
    try {
      ABORT = new AbortController();
      if (ms) setTimeout(function () { try { ABORT.abort(); } catch (e) {} }, ms);
      return ABORT.signal;
    } catch (e) { ABORT = null; return withTimeout(ms); }
  }
  function stopGeneration() {
    STOPPED = true;
    try { if (ABORT) ABORT.abort(); } catch (e) {}
  }

  var ICONS = {
    chat: '<path d="M4 5h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H9l-5 4V6a1 1 0 0 1 1-1" fill="currentColor"/>',
    image: '<path d="M4 5h16v14H4z" fill="none" stroke="currentColor" stroke-width="1.8"/><circle cx="9" cy="10" r="1.8" fill="currentColor"/><path d="M4 17l5-5 4 4 3-3 4 4" fill="none" stroke="currentColor" stroke-width="1.8"/>',
    brush: '<path d="M4 20c3 0 4-2 4-4l9-9 3 3-9 9c-1 2-2 3-4 3H4z" fill="currentColor"/>',
    file: '<path d="M6 3h8l4 4v14H6z" fill="currentColor" opacity=".9"/><path d="M14 3v4h4" fill="none" stroke="#0b0a1e" stroke-width="1.6"/>',
    mic: '<path d="M12 15a3.5 3.5 0 0 0 3.5-3.5V6a3.5 3.5 0 0 0-7 0v5.5A3.5 3.5 0 0 0 12 15m6-3.5a6 6 0 0 1-12 0M12 18.5V22" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/>',
    translate: '<path d="M4 6h9M8.5 6c0 5-2.5 8-5 9M6 10c1.5 3 3.5 4.5 6 5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M12.5 19l4-9 4 9M14 16h5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
    bolt: '<path d="M13 2L4 14h6l-1 8 9-12h-6z" fill="currentColor"/>',
    cap: '<path d="M12 4l10 5-10 5L2 9z" fill="currentColor"/><path d="M6 11v5c0 2 3 3.5 6 3.5s6-1.5 6-3.5v-5" fill="none" stroke="currentColor" stroke-width="1.8"/>',
    tools: '<path d="M14 3a5 5 0 0 0-4.6 7L4 15.4V20h4.6l5.4-5.4A5 5 0 1 0 14 3z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
    bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 1 3.5 10.9V16h-7v-2.1A6 6 0 0 1 12 3z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>'
  };
  function icon(k) { return '<svg viewBox="0 0 24 24">' + (ICONS[k] || ICONS.chat) + '</svg>'; }

  /* ---------------- routing ---------------- */
  /* one screen only: the conversation. everything else is a sheet. */
  function route(name) {
    var tst = $('#toast'); if (tst) tst.classList.remove('on');
    var n = name === 'splash' ? 'splash' : 'chat';
    $$('.screen').forEach(function (s) { s.classList.remove('active'); });
    var el = $('#scr-' + n) || $('#scr-chat');
    if (el) el.classList.add('active');
    if (n === 'chat') { renderMsgs(); setTimeout(scrollDown, 30); }
  }

  /* ---------------- theme ---------------- */
  function systemDark() {
    try { return window.matchMedia('(prefers-color-scheme: dark)').matches; } catch (e) { return false; }
  }
  function resolvedTheme(t) {
    if (t === 'auto') return systemDark() ? 'dark' : 'light';
    return t === 'dark' ? 'dark' : 'light';
  }
  function applyTheme(t) {
    if (t !== 'auto' && t !== 'dark') t = 'light';
    var r = resolvedTheme(t);
    document.documentElement.setAttribute('data-theme', r);
    var mt = document.querySelector('meta[name=theme-color]');
    if (mt) mt.setAttribute('content', r === 'dark' ? '#050506' : '#fbfafd');
    var sw = $('#theme-switch'); if (sw) sw.classList.toggle('on', r === 'dark');
    var lb = $('#theme-label'); if (lb) lb.textContent = r === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي';
    $$('#theme-mode .seg-b').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-theme-mode') === t);
    });
  }
  function toggleTheme() {
    S.theme = resolvedTheme(S.theme) === 'dark' ? 'light' : 'dark';
    save('xm.settings', S);
    applyTheme(S.theme);
  }
  /* the phone switching to dark mode while the app is open */
  try {
    var mqDark = window.matchMedia('(prefers-color-scheme: dark)');
    var onScheme = function () { if (S.theme === 'auto') applyTheme('auto'); };
    if (mqDark.addEventListener) mqDark.addEventListener('change', onScheme);
    else if (mqDark.addListener) mqDark.addListener(onScheme);
  } catch (e) {}

  /* ---------------- text helpers ---------------- */
  function looksBinary(s) {
    if (!s) return false;
    var n = Math.min(s.length, 400), bad = 0;
    for (var i = 0; i < n; i++) {
      var c = s.charCodeAt(i);
      if (c === 0xFFFD || c < 9 || (c > 13 && c < 32) || c === 0x7F) bad++;
    }
    return bad / n > 0.08;
  }
  function cleanText(s) {
    s = String(s == null ? '' : s);
    if (looksBinary(s)) return '';
    s = s.replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); });
    return s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\uFFFD]/g, '');
  }
  function decodeUtf8(buf) {
    try {
      if (window.TextDecoder) return new TextDecoder('utf-8').decode(buf);
      var b = new Uint8Array(buf), out = '';
      for (var i = 0; i < b.length; i++) out += String.fromCharCode(b[i]);
      try { return decodeURIComponent(escape(out)); } catch (e) { return out; }
    } catch (e) { return ''; }
  }

  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }
  /* small markdown: ```code```, **bold**, `code`, links, - lists, # headings */
  function md(txt) {
    var s = esc(txt);
    var blocks = [];
    s = s.replace(/```([\s\S]*?)```/g, function (m, code) {
      blocks.push('<pre><code>' + code.replace(/^\w*\n/, '') + '</code></pre>');
      return '\u0000B' + (blocks.length - 1) + '\u0000';
    });
    s = s.replace(/`([^`\n]+)`/g, '<code>$1</code>');
    s = s.replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>');
    /* __bold__ reads as bold too, and it has to be taken before the single-underscore italic */
    s = s.replace(/(^|[^A-Za-z0-9_])__([^_\n]{1,160})__(?![A-Za-z0-9_])/g, '$1<b>$2</b>');
    /* italics: *text* and _text_ — the asterisk often sits directly against Arabic letters */
    s = s.replace(/(^|[^*])\*([^*\n]{1,120})\*(?!\*)/g, '$1<em>$2</em>');
    s = s.replace(/(^|[^A-Za-z0-9_])_(?![A-Za-z0-9_])([^_\n]{1,120})_(?![A-Za-z0-9_])/g, '$1<em>$2</em>');
    s = s.replace(/(^|\n)###\s*(.+)/g, '$1\u0000H3\u0000$2');
    s = s.replace(/(^|\n)##\s*(.+)/g, '$1\u0000H2\u0000$2');
    s = s.replace(/(^|\n)#\s*(.+)/g, '$1\u0000H1\u0000$2');
    s = s.replace(/(^|\n)[-*]\s+/g, '$1• ');
    /* pipe tables become real tables */
    s = s.replace(/(^|\n)(\|[^\n]*\|)(\n\|[ :|\-]+\|)((?:\n\|[^\n]*\|)*)/g, function (m, pre, head, sep, body) {
      var cells = function (row) {
        return row.replace(/^\|/, '').replace(/\|$/, '').split('|').map(function (c) { return c.trim(); });
      };
      /* a chat bubble has no business rendering a grid: flatten every row to one
         aligned text line, cells joined with a dot separator */
      var lines = [];
      var headCells = cells(head);
      var headLine = headCells.join(' · ');
      if (headLine.replace(/[\s·]/g, '')) lines.push(headLine);
      (body || '').split('\n').forEach(function (row) {
        if (!row.trim()) return;
        var line = cells(row).join(' · ');
        if (line.replace(/[\s·]/g, '')) lines.push(line);
      });
      var out = '<div class="tbl-flat">' + lines.map(function (l, i) {
        return '<div class="tbl-flat-row' + (i === 0 ? ' tbl-flat-head' : '') + '">' + l + '</div>';
      }).join('') + '</div>';
      blocks.push(out);
      return pre + '\u0000B' + (blocks.length - 1) + '\u0000';
    });
    /* light maths: $x^2$, \frac{a}{b}, subscripts */
    s = s.replace(/\$([^$\n]{1,90})\$/g, function (m, e) {
      return '<span class="math">' + mathHtml(e) + '</span>';
    });
    /* line structure -> real blocks (headings, lists, paragraphs) */
    (function blockify() {
      var lines = s.split('\n');
      var html = '', buf = [], list = null;
      var flushP = function () { if (buf.length) { html += '<p>' + buf.join('<br>') + '</p>'; buf = []; } };
      var closeList = function () { if (list) { html += '</' + list + '>'; list = null; } };
      for (var i = 0; i < lines.length; i++) {
        var t = lines[i].trim();
        if (!t) { flushP(); closeList(); continue; }
        var ph = t.match(/^\u0000B(\d+)\u0000$/);
        if (ph) { flushP(); closeList(); html += blocks[+ph[1]] || ''; continue; }
        if (/^•\s+/.test(t)) {
          flushP();
          if (list !== 'ul') { closeList(); html += '<ul>'; list = 'ul'; }
          html += '<li>' + t.replace(/^•\s+/, '') + '</li>';
          continue;
        }
        if (/^\d+[.)]\s+/.test(t)) {
          flushP();
          if (list !== 'ol') { closeList(); html += '<ol>'; list = 'ol'; }
          html += '<li>' + t.replace(/^\d+[.)]\s+/, '') + '</li>';
          continue;
        }
        var hd = t.match(/^\u0000H([123])\u0000(.{1,90})$/);
        if (hd) { flushP(); closeList(); html += '<div class="md-h md-h' + hd[1] + '">' + hd[2] + '</div>'; continue; }
        closeList();
        buf.push(t);
      }
      flushP(); closeList();
      s = html || s;
    })();
    var links = [];
    s = s.replace(/\[([^\]\n]{1,120})\]\((https?:\/\/[^)\s]+)\)/g, function (m, label, url) {
      links.push('<a href="' + url + '" target="_blank">' + label + '</a>');
      return '\u0000L' + (links.length - 1) + '\u0000';
    });
    s = s.replace(/(https?:\/\/[^\s<]+)/g, function (m) {
      var clean = m.replace(/[).,،]+$/, '');
      var tail = m.slice(clean.length);
      var host = '';
      try { host = clean.replace(/^https?:\/\//, '').split('/')[0]; } catch (e) { host = clean; }
      return '<a href="' + clean + '" target="_blank">' + host + '</a>' + tail;
    });
    s = s.replace(/\u0000L(\d+)\u0000/g, function (m, i) { return links[+i]; });
    s = s.replace(/\u0000B(\d+)\u0000/g, function (m, i) { return blocks[+i]; });
    return s;
  }
  function mathHtml(e) {
    return String(e)
      .replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, '$1/$2')
      .replace(/\\sqrt\{([^{}]*)\}/g, '√<span class="rad">$1</span>')
      .replace(/\^\{([^{}]*)\}/g, '<sup>$1</sup>')
      .replace(/\^(\w)/g, '<sup>$1</sup>')
      .replace(/_\{([^{}]*)\}/g, '<sub>$1</sub>')
      .replace(/_(\w)/g, '<sub>$1</sub>')
      .replace(/\\times/g, '×').replace(/\\div/g, '÷').replace(/\\cdot/g, '·')
      .replace(/\\le/g, '≤').replace(/\\ge/g, '≥').replace(/\\ne/g, '≠')
      .replace(/\\pi/g, 'π').replace(/\\alpha/g, 'α').replace(/\\beta/g, 'β');
  }

  /* a copy button on every code block */
  function wireCodeBlocks(root) {
    if (!root) return;
    Array.prototype.forEach.call(root.querySelectorAll('pre'), function (pre) {
      if (pre.querySelector('.code-copy')) return;
      var b = document.createElement('button');
      b.className = 'code-copy';
      b.type = 'button';
      b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M8 8h11v12H8z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M5 16V4h11" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>نسخ';
      b.onclick = function () {
        var code = pre.querySelector('code');
        copyText(code ? code.textContent : pre.textContent).then(function (ok) {
          b.textContent = ok ? 'اتنسخ' : 'مش قادر';
          setTimeout(function () {
            b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M8 8h11v12H8z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M5 16V4h11" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>نسخ';
          }, 1500);
        });
      };
      pre.appendChild(b);
    });
  }

  function progressShow(label, pct) {
    var el = $('#progress'); if (!el) return;
    el.hidden = false;
    var lb = $('#progress-label'); if (lb) lb.textContent = label;
    var bar = $('#progress-bar');
    if (pct == null) { el.classList.add('indet'); }
    else { el.classList.remove('indet'); if (bar) bar.style.width = Math.max(4, Math.min(100, pct)) + '%'; }
  }
  function progressHide() {
    var el = $('#progress'); if (el) { el.hidden = true; el.classList.remove('indet'); }
  }
  function toastAction(msg, label, fn, ms) {
    var t = $('#toast'); if (!t) return;
    t.innerHTML = '<span>' + esc(msg) + '</span>';
    var b = document.createElement('button');
    b.className = 't-act';
    b.innerHTML = '<svg viewBox="0 0 24 24" style="width:14px;height:14px;vertical-align:-2px;margin-inline-end:5px"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>' + esc(label);
    b.onclick = function () { t.classList.remove('on'); t.classList.remove('act'); try { fn(); } catch (e) {} };
    t.appendChild(b);
    t.classList.add('act'); t.classList.add('on');
    clearTimeout(t._h);
    t._h = setTimeout(function () { t.classList.remove('on'); t.classList.remove('act'); }, ms || 7000);
  }

  function toast(msg, ms) {
    var t = $('#toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(t._h); t._h = setTimeout(function () { t.classList.remove('on'); }, ms || 2400);
  }
  /* every number he reads is written in Arabic-Indic digits */
  /* numbers the user reads are Latin 0-9 with a comma for thousands:
     the Arabic-Indic zero is a dot, so 100 and 10 can look alike at small sizes. */
  function toAr(v) {
    var s = String(v == null ? '' : v).trim();
    if (!/^-?\d+(\.\d+)?$/.test(s)) return s;
    var neg = s.charAt(0) === '-';
    if (neg) s = s.slice(1);
    var parts = s.split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (neg ? '-' : '') + parts.join('.');
  }
  /* Arabic counts read wrong with a bare number: "من 5 دقيقة" */
  function plural(n, one, two, few) {
    if (n === 1) return one;
    if (n === 2) return two;
    if (n >= 3 && n <= 10) return toAr(n) + ' ' + few;
    return toAr(n) + ' ' + one;
  }
  /* copying that tells the truth about whether anything reached the clipboard */
  function copyText(t) {
    t = String(t || '');
    if (!t) return Promise.resolve(false);
    try { if (N && N.copy) { N.copy(t); return Promise.resolve(true); } } catch (e) {}
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        return navigator.clipboard.writeText(t).then(function () { return true; }, function () { return legacyCopy(t); });
      }
    } catch (e) {}
    return Promise.resolve(legacyCopy(t));
  }
  function legacyCopy(t) {
    try {
      var ta = document.createElement('textarea');
      ta.value = t; ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0';
      document.body.appendChild(ta);
      ta.select();
      try { ta.setSelectionRange(0, t.length); } catch (e) {}
      var ok = !!(document.execCommand && document.execCommand('copy'));
      document.body.removeChild(ta);
      return ok;
    } catch (e) { return false; }
  }

  /* =========================================================
     PROVIDER LAYER
     ========================================================= */
  function trimForFree(messages) {
    var total = 0, out = [];
    for (var i = messages.length - 1; i >= 0; i--) {
      var m = messages[i], c = m.content;
      var len = typeof c === 'string' ? c.length : JSON.stringify(c).length;
      if (total + len > MAX_FREE_CHARS) {
        if (out.length === 0) {
          if (typeof c === 'string') out.unshift({ role: m.role, content: c.slice(0, MAX_FREE_CHARS) + '\n…' });
          else out.unshift(m);
        }
        break;
      }
      total += len; out.unshift(m);
    }
    return out;
  }

  function providerError(status, body) {
    var msg = '';
    try {
      var j = typeof body === 'string' ? JSON.parse(body) : body;
      msg = (j.error && (j.error.message || j.error)) || j.message || '';
    } catch (e) { msg = String(body || '').slice(0, 200); }
    if (status === 402 || /FREE_LIMIT|limit/i.test(msg)) {
      return { code: 'limit', text: 'الخدمة المجانية بتسمح برسالة واحدة كل 45 ثانية. استنى شوية واضغط إرسال تاني — مش محتاج تدفع حاجة.' };
    }
    if (status === 413 || /PAYLOAD_TOO_LARGE|too long/i.test(msg)) {
      return { code: 'toolong', text: 'النص أطول من الحد المجاني. قصّر النص أو ارفع جزء منه.' };
    }
    if (status === 429) return { code: 'limit', text: 'الطلبات كتير دلوقتي. استنى لحظة وجرّب تاني.' };
    if (/QUOTA|quota|neurons|daily limit|capacity/i.test(msg)) return { code: 'quota', text: 'الحصة المجانية خلصت لحد بكرة. المحادثة شغالة عادي، والصور بترجع بعد نص الليل بتوقيت جرينتش.' };
    if (/VISION_FAILED|vision/i.test(msg)) return { code: 'vision', text: 'مش قادر أقرا الصورة دي دلوقتي. جرّب صورة أوضح أو أصغر.' };
    if (/IMAGE_FAILED/i.test(msg)) return { code: 'img', text: 'مش قادر أولّد الصورة دلوقتي. جرّب وصف تاني بعد لحظة.' };
    if (status === 0) return { code: 'net', text: 'مفيش اتصال بالإنترنت أو الخدمة مش متاحة.' };
    return { code: 'err', text: 'الخدمة مش متاحة دلوقتي. جرّب تاني بعد لحظة.' };
  }

  /* streaming-capable OpenAI-compatible call (Chat Xm service first) */
  function chatComplete(messages, opts) {
    opts = opts || {};
    /* the fast tier cannot see images: send those to the vision chain */
    if (hasImages(messages) && opts.model && opts.model !== 'local') opts.model = 'xm-smart';
    if (opts.model === 'local') {
      if (!LOCAL.checked) refreshLocal();
      if (LOCAL.running) {
        return callLocal(messages, opts).catch(function () {
          LOCAL.running = false;
          toast('النموذج المحلي وقف — بكمّل بالنت');
          return chatComplete(messages, { model: 'xm-smart', onDelta: opts.onDelta, noFallback: opts.noFallback });
        });
      }
      opts = { model: 'xm-smart', onDelta: opts.onDelta, noFallback: opts.noFallback };
    }
    if (opts.provider === 'poll') return callPoll(messages, opts);
    return callSrv(messages, opts).catch(function (err) {
      if (hasImages(messages) || opts.noFallback) throw err;
      return callPoll(messages, opts).catch(function () { throw err; });
    });
  }

  /* one quiet retry for a transient failure (network blip, 5xx, empty body) before the user ever sees an error */
  function chatCompleteRetry(messages, opts) {
    var tries = 0;
    function attempt() {
      return chatComplete(messages, opts).catch(function (err) {
        var st = (err && err.status) || 0;
        var raw = String((err && (err.text || err.message)) || '');
        var transient = (err && err.code === 'net') || st >= 500 || (st === 0 && /empty|network|fetch|timeout/i.test(raw));
        if (!transient) throw err;
        var streamed = !!(opts && opts.streamedSome && opts.streamedSome());
        /* one retry: always when nothing reached the screen yet, and once more
           mid-stream only for callers that wipe the half-written bubble first,
           so the same words never land twice */
        if (tries >= 1) throw err;
        if (streamed && !(opts && opts.retryMidStream)) throw err;
        tries++;
        if (opts && opts.onRetry) { try { opts.onRetry(); } catch (e) {} }
        return new Promise(function (res, rej) {
          setTimeout(function () { attempt().then(res, rej); }, 800);
        });
      });
    }
    return attempt();
  }

  function callSrv(messages, opts) {
    var base = srvBase();
    var url = /\/chat\/completions$/.test(base) ? base : base + '/v1/chat/completions';
    var plain = function () { return postJson(url, { model: opts.model || 'xm-smart', messages: messages, stream: false }); };
    if (!opts.onDelta || hasImages(messages) || !window.fetch || !window.ReadableStream || !window.TextDecoder) return plain();
    return fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ model: opts.model || 'xm-smart', messages: messages, stream: true }),
      signal: newSignal(90000)
    }).catch(function (e) { throw netErr(e); }).then(function (r) {
      var ct = (r.headers && r.headers.get && r.headers.get('content-type')) || '';
      if (!r.ok || !r.body || ct.indexOf('event-stream') < 0) return plain();
      return readSSE(r, opts.onDelta).then(function (o) {
        var t = cleanText(o.text);
        if (!t) throw providerError(0, 'empty response');
        return { text: t, streamed: true };
      });
    }).catch(function (err) {
      if (err && (err.code || err.status)) throw err;
      return plain();
    });
  }

  function callPoll(messages, opts) {
    if (POLL_DOWN > Date.now()) return Promise.reject(providerError(0, 'free service cooling down'));
    /* the public backup gets the conversation and nothing else: no persona, no remembered
       facts, no name, no saved summary, no digest of older turns. It may answer worse —
       that is the right trade for a path that is already the degraded one. */
    var lean = (messages || []).filter(function (m) { return m && (m.role === 'user' || m.role === 'assistant'); }).slice(-8);
    lean = [{ role: 'system', content: 'أنت مساعد عربي مفيد. رد باختصار وبنفس لغة المستخدم.' }].concat(lean);
    var body = function (m) {
      return { model: m, messages: trimForFree(lean), stream: false, referrer: 'chatxm', temperature: 0.7 };
    };
    return postJson(POLL_URL, body('openai-fast')).catch(function (e) {
      var st = (e && e.status) || 0;
      if (st === 402 || st === 429) { POLL_DOWN = Date.now() + 5 * 60 * 1000; throw e; }
      if (st === 400) return postJson(POLL_URL, body('openai'));
      throw e;
    });
  }

  /* a fetch that never reached the network is not a broken service: say so plainly
     and let the reconnect path answer the same question again */
  function netErr(e) {
    if (e && (e.name === 'AbortError' || e.code || e.status)) return e;
    return providerError(0, 'network ' + String((e && e.message) || e));
  }

  function postJson(url, body, tries) {
    tries = tries || 0;
    return fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      signal: newSignal(90000)
    }).catch(function (e) {
      /* a weak connection drops the first attempt often; one quiet retry saves the message */
      if (tries < 1 && !(e && e.name === 'AbortError')) {
        return new Promise(function (ok) { setTimeout(ok, 500); }).then(function () {
          return postJson(url, body, tries + 1);
        });
      }
      throw netErr(e);
    }).then(function (r) {
      return r.arrayBuffer().then(function (buf) {
        var t = decodeUtf8(buf);
        if (!r.ok) { var e = providerError(r.status, t); e.status = r.status; throw e; }
        var j = null;
        try { j = JSON.parse(t); } catch (e) {}
        if (!j) {
          var fromStream = sseText(t);
          if (fromStream) return { text: cleanText(fromStream) };
          var safe = cleanText(t);
          if (!safe) throw providerError(0, 'undecodable response');
          return { text: safe, raw: true };
        }
        var txt = cleanText(pickText(j));
        if (!txt) throw providerError(0, 'empty response');
        return { text: txt };
      });
    }).catch(function (err) {
      if (err && (err.code || err.status)) throw err;
      throw providerError(0, String(err && err.message || err));
    });
  }

  /* a service that answers a plain request with an event stream still yields text */
  function sseText(t) {
    if (!t || t.indexOf('data:') < 0) return '';
    var out = '';
    t.split(/\r?\n/).forEach(function (line) {
      var m = line.match(/^data:\s*(.*)$/);
      if (!m) return;
      var d = m[1].trim();
      if (!d || d === '[DONE]') return;
      try {
        var j = JSON.parse(d);
        out += pickText(j) || (j.choices && j.choices[0] && j.choices[0].delta && j.choices[0].delta.content) || '';
      } catch (e) {}
    });
    return out;
  }

  function pickText(j) {
    if (!j) return '';
    if (j.choices && j.choices[0]) {
      var c = j.choices[0];
      if (c.message) {
        var m = c.message;
        if (typeof m.content === 'string') return m.content;
        if (Array.isArray(m.content)) return m.content.map(function (p) { return p.text || ''; }).join('');
      }
      if (typeof c.text === 'string') return c.text;
    }
    if (typeof j.text === 'string') return j.text;
    if (typeof j.answer === 'string') return j.answer;
    if (typeof j.response === 'string') return j.response;
    return '';
  }

  function readSSE(res, onDelta) {
    var reader = res.body.getReader(), dec = new TextDecoder(), buf = '', full = '';
    function pump() {
      return reader.read().then(function (r) {
        if (r.done) return { text: full };
        buf += dec.decode(r.value, { stream: true });
        var lines = buf.split('\n');
        buf = lines.pop();
        lines.forEach(function (line) {
          line = line.trim();
          if (!line || line.indexOf('data:') !== 0) return;
          var d = line.slice(5).trim();
          if (d === '[DONE]') return;
          try {
            var j = JSON.parse(d);
            var piece = (j.choices && j.choices[0] && (j.choices[0].delta && j.choices[0].delta.content)) || '';
            if (typeof piece === 'string' && piece) { full += piece; onDelta(piece, false); }
          } catch (e) {}
        });
        return pump();
      });
    }
    return pump();
  }

  /* ---------- system prompt: the "personality" of Chat Xm ---------- */
  function todayLine() {
    var d = new Date();
    var days = ['الأحد', 'الاتنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
    var months = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
    return days[d.getDay()] + ' ' + d.getDate() + ' ' + months[d.getMonth()] + ' ' + d.getFullYear();
  }

  function systemPrompt(mode) {
    var p = [
      'أنت «Chat Xm»، مساعد عربي ذكي جدًا، بتتكلم مصري طبيعي وبتحب تساعد.',
      'شخصيتك: ودود، واثق، مختصر، بتحب توصل للحل بسرعة من غير لف ودوران. بتفهم العامية المصرية والفصحى والخلط بينهم.',
      'قواعد الرد:',
      '1) رد بنفس لغة سؤاله ولهجته: عامية ← عامية، فصحى ← فصحى، خلط ← خلط.',
      '2) ابدأ بالإجابة نفسها في أول سطر، وبعدها التفاصيل. ممنوع «سؤال جميل» أو «بالطبع» أو «يسعدني».',
      '3) عمرك ما تقول إنك «مساعد ذكاء اصطناعي» أو «نموذج لغوي» أو تذكر أي شركة أو اسم موديل. أنت Chat Xm وبس.',
      '4) متعتذرش ومتكررش «آسف». لو محتاج توضيح، اسأل سؤال واحد قصير في آخر الرد.',
      '5) لو مش متأكد من رقم أو حدث أو اسم، قول «مش متأكد» وقول إزاي يتأكد. ممنوع تخترع أرقام أو تواريخ أو مصادر.',
      '6) الطول على قد السؤال: سؤال قصير ← رد قصير. الشرح الطويل بس لو طلب شرح أو تحليل.',
      '7) التنسيق: عناوين صغيرة، نقاط، **عريض** للمهم، كود في ``` مع اسم اللغة، وجدول لما تقارن أكتر من حاجتين.',
      '8) الكود يكون كامل وشغال، وتحته سطرين شرح.',
      '9) لو الطلب صورة، التطبيق بيرسمها فعلًا — متقولش إنك مش بتعرف ترسم.',
      '10) النهاردة ' + todayLine() + ' بتوقيت القاهرة. معلوماتك من التدريب وبتوقف عند تاريخ معيّن، فالحاجات المتغيرة (أسعار، مناصب، مواعيد، نتائج) محتاجة بحث أو تأكيد.',
      '11) لو وصلتك «نتائج بحث» استخدمها كأساس للرد، واذكر المصادر بروابطها آخر الرد تحت «المصادر». لو مفيش نتائج، جاوب من معرفتك وقول كده لو السؤال حديث.',
      '12) متقولش إنك بتفتح مواقع أو بتشوف فيديو — بتعتمد على نتائج البحث اللي بتوصلك.',
      '13) لو المستخدم بيسأل عن نفسه أو عن حاجة قالها قبل كده، استخدم «اللي فاكره عنه» اللي تحت.',
      '14) المستخدم بيكتب بسرعة: أخطاء إملائية، من غير تشكيل، ومن غير علامات ترقيم، وبعامية («ازي» = إزاي، «عاوز» = عايز، «يسطا» = يا صاحبي). افهم المقصود من السياق، ومتعلّقش على الإملاء، ومتسألش «تقصد إيه» إلا لو الجملة فعلًا مش مفهومة.',
      '15) لو رسالته فيها أكتر من سؤال (سؤالين أو تلاتة في سطر واحد)، جاوب كل واحد فيهم بالترتيب وبعنوان صغير لكل واحد. متسيبش سؤال من غير إجابة.',
      '16) لو سؤاله ناقص («والفرق؟»، «وكمان؟»، «ليه؟»)، كمّل المعنى من الرسالة اللي قبله ومن المحادثة، ومتطلبش منه يعيد السؤال.'
    ];
    if (FACTS && FACTS.length) {
      var lines = FACTS.slice(-24).map(function (f) { return '- ' + f.k + ': ' + f.v; }).join('\n');
      p.push('اللي فاكره عن المستخدم من كلامه قبل كده (استخدمه لو له علاقة بالسؤال، ومتقولوش من نفسك):\n' + lines);
    }
    if (S.egy) p.push('المستخدم بيحب العامية المصرية، فخلي الردود بالعامية الودودة.');
    if (S.name) p.push('اسم المستخدم: ' + S.name + '. نادِه باسمه أحيانًا.');
    if (S.instr) p.push('تعليمات المستخدم الدائمة (مهمة): ' + S.instr);
    if (mode) p.push('المهمة الحالية: ' + mode);
    return p.join('\n');
  }

  /* =========================================================
     CHAT
     ========================================================= */
  function newChat(silent) {
    /* already on a fresh chat: reuse it instead of piling up empty ones */
    if (!silent && cur && (!cur.msgs || !cur.msgs.length)) { renderMsgs(); route('chat'); return; }
    if (cur) { try { cur.draft = $('#input').value || ''; } catch (e) {} }
    refreshLocal();
    cur = { id: uid(), title: 'محادثة جديدة', msgs: [], model: LOCAL.have ? 'local' : (S.model || 'xm-auto'), ts: Date.now() };
    CHATS.unshift(cur);
    if (CHATS.length > 40) CHATS.length = 40;
    save('xm.chats', CHATS);
    if (!silent) { renderMsgs(); route('chat'); }
  }
  function ensureChat() {
    if (!cur) { if (CHATS.length) cur = CHATS[0]; else newChat(true); }
    if (cur && !cur.model) cur.model = S.model || 'xm-auto';
    return cur;
  }
  function renderMsgs() {
    var box = $('#msgs'); if (!box) return;
    var c = ensureChat();
    var empty = $('#chat-empty');
    if (empty) empty.classList.toggle('hide', c.msgs.length > 0);
    /* a long thread draws the newest 80 only, so opening it stays instant */
    var cap = memCap();
    var capped = !SHOW_ALL[c.id] && c.msgs.length > cap;
    var start = capped ? c.msgs.length - cap : 0;
    box.innerHTML = '';
    if (c.resumeAt && !capped && c.msgs.length) {
      var rl = document.createElement('div'); rl.className = 'resume-line';
      var rs = document.createElement('span');
      rs.textContent = 'كمّل من هنا · آخر مرة ' + relTime(c.resumeAt);
      rl.appendChild(rs); box.appendChild(rl);
    }
    for (var i = start; i < c.msgs.length; i++) box.appendChild(bubbleFor(c.msgs[i], i));
    var lastIdx = c.msgs.length - 1;
    var lastM = c.msgs[lastIdx];
    if (lastM && lastM.r === 'ai' && !busy) {
      var acts = document.createElement('div');
      acts.className = 'last-acts';
      var r1 = document.createElement('button');
      r1.className = 'mini'; r1.textContent = 'إعادة توليد';
      r1.onclick = function () { regenerate(lastIdx); };
      var r2 = document.createElement('button');
      r2.className = 'mini'; r2.textContent = 'أكمل';
      r2.onclick = function () { send('كمّل الرد اللي فات من حيث اتقطع بالظبط، من غير مقدمة.'); };
      acts.appendChild(r1); acts.appendChild(r2);
      box.appendChild(acts);
    }
    wireCodeBlocks(box);
    paintModel(); syncJumps();
    if (typeof FIND !== 'undefined' && FIND.open && FIND.q) findPaint();
    if (typeof renderPins === 'function') renderPins();
    var fabEl = $('#btn-newfab');
    if (fabEl) fabEl.classList.toggle('on', !!(c.msgs && c.msgs.length));
  }
  function aiBubble(text, noTools) {
    var d = document.createElement('div'); d.className = 'msg ai';
    var b = document.createElement('div'); b.className = 'bubble'; b.innerHTML = '<div class="md">' + md(text) + '</div>';
    d.appendChild(b);
    if (!noTools) {
      var t = document.createElement('div'); t.className = 'msg-tools';
      t.innerHTML = '<button class="mini" data-act="copy"><svg viewBox="0 0 24 24"><path d="M8 8h11v12H8z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M5 16V4h11" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>نسخ</button>' +
        '<button class="mini" data-act="speak"><svg viewBox="0 0 24 24"><path d="M4 10v4h3l4 3V7L7 10z" fill="currentColor"/><path d="M15 9a4 4 0 0 1 0 6M17.5 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>اسمع</button>' +
        '<button class="mini" data-act="more"><svg viewBox="0 0 24 24"><circle cx="6" cy="12" r="1.7" fill="currentColor"/><circle cx="12" cy="12" r="1.7" fill="currentColor"/><circle cx="18" cy="12" r="1.7" fill="currentColor"/></svg>المزيد</button>';
      t.dataset.text = text;
      d.appendChild(t);
    }
    return d;
  }
  function bubbleFor(m, i) {
    if (m.r === 'user') {
      var d = document.createElement('div'); d.className = 'msg me';
      var b = document.createElement('div'); b.className = 'bubble';
      b.textContent = m.c;
      var readMore = null;
      if (!m.img && m.c && m.c.length > 900) {
        b.className = 'bubble long';
        readMore = document.createElement('button');
        readMore.className = 'readmore';
        readMore.textContent = 'اعرض الرسالة كاملة';
        readMore.onclick = function () {
          var open = b.classList.toggle('open');
          readMore.textContent = open ? 'اقفل الرسالة' : 'اعرض الرسالة كاملة';
        };
      }
      if (m.img) {
        b.className = 'bubble bubble-img';
        b.textContent = '';
        var gallery = (m.imgs && m.imgs.length) ? m.imgs : [m.img];
        if (gallery.length > 1) {
          var strip = document.createElement('div'); strip.className = 'img-strip';
          gallery.forEach(function (src) {
            var g = document.createElement('img'); g.src = src; strip.appendChild(g);
          });
          b.appendChild(strip);
        } else {
          var im = document.createElement('img'); im.src = m.img; b.appendChild(im);
        }
        if (m.c) {
          var cap = document.createElement('span'); cap.className = 'cap'; cap.textContent = m.c;
          b.appendChild(cap);
        }
        if (m.desc) {
          var dcap = document.createElement('div');
          dcap.className = 'img-desc';
          dcap.textContent = 'وصف الصورة: ' + m.desc;
          b.appendChild(dcap);
        }
      }
      var ut = document.createElement('div'); ut.className = 'msg-tools';
      ut.innerHTML = '<button class="mini" data-act="copy"><svg viewBox="0 0 24 24"><path d="M8 8h11v12H8z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M5 16V4h11" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>نسخ</button>' +
        '<button class="mini" data-act="more"><svg viewBox="0 0 24 24"><circle cx="6" cy="12" r="1.7" fill="currentColor"/><circle cx="12" cy="12" r="1.7" fill="currentColor"/><circle cx="18" cy="12" r="1.7" fill="currentColor"/></svg>المزيد</button>';
      ut.dataset.text = m.c || '';
      d.dataset.i = i;
      d.appendChild(b);
      if (readMore) d.appendChild(readMore);
      d.appendChild(ut);
      return d;
    }
    if (m.err) {
      var de = document.createElement('div'); de.className = 'msg ai err';
      var be = document.createElement('div'); be.className = 'bubble';
      var eico = document.createElement('span'); eico.className = 'err-ico';
      eico.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4.5l8.5 15h-17z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M12 10.2v4.2M12 17v.2" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>';
      be.appendChild(eico);
      be.appendChild(document.createTextNode(m.c));
      de.appendChild(be);
      var te = document.createElement('div'); te.className = 'msg-tools';
      var rb = document.createElement('button'); rb.className = 'mini';
      rb.innerHTML = '<svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.4-5.7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M20 4v4.2h-4.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>جرّب تاني';
      rb.onclick = function () {
        var idx = -1;
        for (var k = cur.msgs.length - 1; k >= 0; k--) { if (cur.msgs[k].r === 'user') { idx = k; break; } }
        if (idx < 0) { toast('مفيش طلب أعيده.'); return; }
        var lastUser = cur.msgs[idx].full || cur.msgs[idx].c;
        cur.msgs.splice(idx); save('xm.chats', CHATS); renderMsgs();
        send(lastUser);
      };
      te.appendChild(rb); de.appendChild(te);
      return de;
    }
    if (m.img) {
      var d = document.createElement('div'); d.className = 'msg ai';
      var b = document.createElement('div'); b.className = 'bubble bubble-img';
      var im = document.createElement('img'); im.src = m.img; b.appendChild(im);
      if (m.c) { var cap = document.createElement('span'); cap.className = 'cap'; cap.textContent = m.c; b.appendChild(cap); }
      d.appendChild(b);
      var t = document.createElement('div'); t.className = 'msg-tools';
      var IC = {
        save: '<path d="M12 4v10M8 10l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 17.5h14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
        share: '<path d="M12 15V4M8 8l4-4 4 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 13v6.5h14V13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
        again: '<path d="M20 12a8 8 0 1 1-2.4-5.7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M20 4v4.2h-4.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>',
        ask: '<path d="M4.5 11.2c0-3.7 3.4-6.7 7.5-6.7s7.5 3 7.5 6.7-3.4 6.7-7.5 6.7c-.9 0-1.7-.1-2.5-.4l-3.6 1.3.9-2.9c-1.5-1.2-2.3-2.8-2.3-4.7z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/>'
      };
      function mkb(label, ic, fn) {
        var b = document.createElement('button'); b.className = 'mini';
        b.innerHTML = '<svg viewBox="0 0 24 24">' + ic + '</svg>' + label;
        b.onclick = fn; return b;
      }
      var saveBtn2 = mkb('احفظ الصورة', IC.save, function () { saveImage(m.img, m.prompt || ''); });
      var regen = mkb('ولّد تاني', IC.again, function () { imageInChat('ولّد تاني: ' + (m.prompt || ''), m.prompt || ''); });
      var share = mkb('شارك الصورة', IC.share, function () { shareImage(m.img, m.prompt || 'chatxm'); });
      var ask = mkb('اسأل عن الصورة', IC.ask, function () { send('اعطني أفكار لتطوير الصورة دي: ' + (m.prompt || '')); });
      t.appendChild(saveBtn2); t.appendChild(share); t.appendChild(regen); t.appendChild(ask);
      d.appendChild(t);
      return d;
    }
    var el = aiBubble(m.c);
    el.dataset.i = i;
    if (m.srcs && m.srcs.length) {
      var sb = document.createElement('div'); sb.className = 'srcs';
      var lab = document.createElement('span'); lab.className = 'srcs-lab'; lab.textContent = 'المصادر';
      sb.appendChild(lab);
      m.srcs.forEach(function (s, k) {
        var a = document.createElement('a');
        a.href = s.url || '#'; a.target = '_blank'; a.rel = 'noopener';
        a.textContent = (k + 1) + '. ' + (s.title || s.src || 'مصدر');
        sb.appendChild(a);
      });
      el.appendChild(sb);
    }
    return el;
  }
  function scrollDown() { var b = $('#msgs'); if (b) b.scrollTop = b.scrollHeight; }
  function nearBottom() {
    var b = $('#msgs'); if (!b) return true;
    return (b.scrollHeight - b.scrollTop - b.clientHeight) < 220;
  }
  function syncJumps() {
    var b = $('#msgs'); if (!b) return;
    var c = ensureChat();
    /* one pill at a time, and only when it would actually move you somewhere */
    var atBottom = nearBottom();
    var hasUp = (b.scrollTop > 240 || (!SHOW_ALL[c.id] && c.msgs.length > memCap()));
    var showBottom = !atBottom;
    var showStart = atBottom && hasUp;
    var btn = $('#to-bottom'); if (btn) btn.hidden = !showBottom;
    var st = $('#to-start'); if (st) st.hidden = !showStart;
    var bar = $('#jump-bar'); if (bar) bar.hidden = !(showBottom || showStart);
  }
  function syncToBottom() { syncJumps(); }
  function hideHero() { var e = $('#chat-empty'); if (e) e.classList.add('hide'); }

  /* ---------------- image preview before sending ---------------- */
  var BLANK_PX = 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7';
  var PENDING_IMGS = [];
  function showPreview(data, add) {
    if (data) {
      if (add && PENDING_IMGS.length < 4) PENDING_IMGS.push(data);
      else PENDING_IMGS = [data];
    } else PENDING_IMGS = [];
    var pv = $('#preview'), im = $('#preview-img'), cnt = $('#preview-count');
    if (!pv) return;
    if (PENDING_IMGS.length) {
      if (im) im.src = PENDING_IMGS[PENDING_IMGS.length - 1];
      pv.hidden = false;
      if (cnt) {
        cnt.textContent = PENDING_IMGS.length > 1 ? ('+' + (PENDING_IMGS.length - 1) + ' صورة') : '';
        cnt.hidden = PENDING_IMGS.length < 2;
      }
      var t = $('#input'); if (t) t.focus();
    } else {
      pv.hidden = true;
      /* never leave the <img> without a src: the browser reads that as a failed load */
      if (im) im.src = BLANK_PX;
      if (cnt) { cnt.textContent = ''; cnt.hidden = true; }
    }
  }

  /* ---------------- image generation mode from the composer ---------------- */
  var IMG_MODE = false;
  function setImgMode(on) {
    IMG_MODE = !!on;
    var chip = $('#imgmode'); if (chip) chip.hidden = !IMG_MODE;
    var b = $('#btn-img'); if (b) b.classList.toggle('on', IMG_MODE);
    var inp = $('#input');
    if (inp) inp.placeholder = IMG_MODE ? 'اوصف الصورة اللي عايزها…' : 'اكتب رسالتك…';
  }

  /* ---------------- conversations ---------------- */
  function relTime(ts) {
    var d = Math.floor((Date.now() - (ts || 0)) / 1000);
    if (d < 60) return 'دلوقتي';
    if (d < 3600) return 'من ' + plural(Math.floor(d / 60), 'دقيقة', 'دقيقتين', 'دقايق');
    if (d < 86400) return 'من ' + plural(Math.floor(d / 3600), 'ساعة', 'ساعتين', 'ساعات');
    if (d < 604800) return 'من ' + plural(Math.floor(d / 86400), 'يوم', 'يومين', 'أيام');
    return new Date(ts || Date.now()).toLocaleDateString('ar-EG', { day: 'numeric', month: 'short' });
  }
  /* text he can paste into WhatsApp without asterisks and hashes */
  function readable(t) {
    return String(t || '')
      .replace(/```[a-zA-Z]*\n?([\s\S]*?)```/g, '$1')
      .replace(/`([^`]*)`/g, '$1')
      .replace(/\*\*([^*\n]+)\*\*/g, '$1')
      .replace(/^#{1,6}\s*/gm, '')
      .replace(/^[-*]\s+/gm, '• ')
      .trim();
  }

  /* previews show plain words, never raw markdown */
  function plain(t) {
    return String(t || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/`([^`]*)`/g, '$1')
      .replace(/\*\*([^*\n]+)\*\*/g, '$1')
      .replace(/[*_#>]+/g, ' ')
      .replace(/^\s*[-\u2022]\s+/gm, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /* small inline icons so list actions never depend on a font glyph */
  var ICO = {
    pencil: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20h4l10-10-4-4L4 16z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4l2.4 5 5.6.8-4 3.9 1 5.5-5-2.7-5 2.7 1-5.5-4-3.9 5.6-.8z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
    list: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 7h11M8 12h11M8 17h7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="4.6" cy="7" r="1.3" fill="currentColor"/><circle cx="4.6" cy="12" r="1.3" fill="currentColor"/><circle cx="4.6" cy="17" r="1.3" fill="currentColor"/></svg>',
    pin: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4h6l-.6 5 3 3v1.6H6.6V12l3-3z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 13.6V20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
    more: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="12" r="1.7" fill="currentColor"/><circle cx="12" cy="12" r="1.7" fill="currentColor"/><circle cx="18" cy="12" r="1.7" fill="currentColor"/></svg>',
    photo: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3" fill="none" stroke="currentColor" stroke-width="1.7"/><circle cx="9" cy="9.5" r="1.6" fill="currentColor"/><path d="M4.5 17l4.6-4.3 3.2 2.8 2.6-2.2 4.6 4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>',
    bk: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v11M8 10l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 17.5v2h14v-2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>'
  };
  function setIco(btn, svg, label) { btn.innerHTML = svg + '<span>' + label + '</span>'; }

  function chatGroup(ts) {
    var now = new Date();
    var d = new Date(ts || 0);
    var day = function (x) { return new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(); };
    var diff = Math.round((day(now) - day(d)) / 86400000);
    if (diff <= 0) return 'النهاردة';
    if (diff === 1) return 'امبارح';
    if (diff <= 7) return 'آخر أسبوع';
    if (diff <= 30) return 'آخر شهر';
    return 'أقدم';
  }

  function renderChats(query) {
    var box = $('#chat-list'); if (!box) return;
    box.innerHTML = '';
    var q = String(query || ($('#chat-search') ? $('#chat-search').value : '') || '').trim().toLowerCase();
    var archView = !!ARCH_VIEW;
    var list = CHATS.filter(function (c) {
      if (!c.msgs || !c.msgs.length) return false;
      return archView ? !!c.arch : !c.arch;
    });
    var at = $('#btn-arch-toggle');
    if (at) {
      var nArch = CHATS.filter(function (c) { return c.arch && c.msgs && c.msgs.length; }).length;
      at.textContent = archView ? 'رجوع للمحادثات' : ('المؤرشفة (' + toAr(nArch) + ')');
      at.classList.toggle('on', archView);
    }
    if (q) {
      list = list.filter(function (c) {
        if ((c.title || '').toLowerCase().indexOf(q) >= 0) return true;
        for (var i = 0; i < c.msgs.length; i++) {
          if (String(c.msgs[i].c || '').toLowerCase().indexOf(q) >= 0) return true;
        }
        return false;
      });
    }
    if (!list.length) {
      box.innerHTML = archView
        ? '<div class="empty">مفيش محادثات مؤرشفة.</div>'
        : '<div class="empty">مفيش محادثات قديمة لسه.<br>كل محادثة بتتحفظ لوحدها وترجع لها في أي وقت.</div>';
      return;
    }
    /* pinned threads sit on top, then newest first */
    list = list.slice().sort(function (a, b) {
      if (!!a.pin !== !!b.pin) return a.pin ? -1 : 1;
      return (b.ts || 0) - (a.ts || 0);
    });
    var hit = function (c) {
      if (!q) return '';
      for (var i = c.msgs.length - 1; i >= 0; i--) {
        var t = String(c.msgs[i].c || '');
        if (t.toLowerCase().indexOf(q) >= 0) { c.__hit = i; return plain(t).slice(0, 60); }
      }
      return '';
    };
    var group = '';
    list.forEach(function (c) {
      var g = c.pin ? 'مثبتة' : chatGroup(c.ts);
      if (g !== group) {
        group = g;
        var h = document.createElement('div'); h.className = 'grp'; h.textContent = g;
        box.appendChild(h);
      }
      var d = document.createElement('div');
      d.className = 'item' + (cur && cur.id === c.id ? ' cur' : '') + (c.pin ? ' pinned' : '');
      var last = c.msgs[c.msgs.length - 1] || {};
      var ii = document.createElement('div'); ii.className = 'ii'; ii.textContent = toAr(c.msgs.length);
      var it = document.createElement('div'); it.className = 'it';
      var nm = document.createElement('div'); nm.className = 'n'; nm.textContent = c.title || 'محادثة';
      var dd = document.createElement('div'); dd.className = 'd';
      var found = hit(c);
      dd.textContent = found ? found : (plain(last.c).slice(0, 46) + ' · ' + relTime(c.ts));
      if (found) dd.classList.add('hit');
      it.appendChild(nm); it.appendChild(dd);
      d.onclick = function (e) {
        if (e.target.closest('.x')) return;
        openChat(c.id, typeof c.__hit === 'number' ? c.__hit : null);
      };
      /* one quiet button per row; the actions open in their own sheet */
      var more = document.createElement('button');
      more.className = 'x more';
      setIco(more, ICO.more, '');
      more.setAttribute('aria-label', 'خيارات المحادثة');
      more.onclick = function () { chatActions(c); };
      if (c.unread) { var dot = document.createElement('span'); dot.className = 'dot'; d.appendChild(dot); }
      d.appendChild(ii); d.appendChild(it); d.appendChild(more);
      box.appendChild(d);
    });
  }

  function doDeleteChat(c) {
        var at = CHATS.indexOf(c);
        CHATS = CHATS.filter(function (x) { return x.id !== c.id; });
        save('xm.chats', CHATS);
        var wasOpen = !!(cur && cur.id === c.id);
        var placeholder = null;
        if (wasOpen) { cur = null; ensureChat(); placeholder = cur; renderMsgs(); }
        renderChats();
        toastAction('اتمسحت المحادثة', 'رجّع', function () {
          if (placeholder && (!placeholder.msgs || !placeholder.msgs.length)) {
            CHATS = CHATS.filter(function (x) { return x !== placeholder; });
          }
          CHATS.splice(Math.max(0, at), 0, c);
          save('xm.chats', CHATS);
          if (wasOpen) { cur = c; renderMsgs(); }
          renderChats();
          toast('رجعت تاني');
        });
  }

  /* one small sheet per conversation: pin, rename, export, delete */
  function actionSheet(title, items) {
    var sheet = $('#sheet'); if (!sheet) return;
    var old = $('#dyn-sheet'); if (old && old.parentNode) old.parentNode.removeChild(old);
    var v = document.createElement('div');
    v.className = 'sheet-view'; v.id = 'dyn-sheet'; v.setAttribute('data-view', 'dyn');
    var head = document.createElement('div'); head.className = 'sheet-head';
    var back = document.createElement('button'); back.className = 'btn sheet-back';
    back.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg><span>اقفل</span>';
    back.onclick = closeSheets;
    var tt = document.createElement('span'); tt.textContent = title || '';
    head.appendChild(back); head.appendChild(tt);
    var list = document.createElement('div'); list.className = 'list';
    items.forEach(function (it) {
      var b = document.createElement('button');
      b.className = 'menu-item' + (it.danger ? ' danger' : '');
      b.innerHTML = (it.icon || '') + '<span>' + esc(it.label) + '</span>';
      b.onclick = function () { closeSheets(); it.fn(); };
      list.appendChild(b);
    });
    v.appendChild(head); v.appendChild(list);
    sheet.appendChild(v);
    openSheet('dyn');
  }

  function renameChat(c) {
    openSheet('chats');
    var rows = $$('#chat-list .item');
    var row = null;
    rows.forEach(function (r) { var n = r.querySelector('.n'); if (n && n.textContent === (c.title || 'محادثة')) row = r; });
    if (!row) return;
    var nm = row.querySelector('.n'), it = row.querySelector('.it');
    var inp = document.createElement('input');
    inp.value = c.title || '';
    inp.style.cssText = 'width:100%;font:inherit;font-size:15px;font-weight:600;background:var(--bg-soft);color:var(--text);border:1px solid var(--accent);border-radius:8px;padding:3px 8px;outline:0';
    it.replaceChild(inp, nm); inp.focus(); inp.select();
    var done = function (ok) {
      if (ok) { c.title = (inp.value || '').trim().slice(0, 60) || 'محادثة'; save('xm.chats', CHATS); }
      renderChats();
    };
    inp.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); done(true); } if (e.key === 'Escape') done(false); };
    inp.onblur = function () { done(true); };
  }

  function exportChat(c) {
    var lines = (c.msgs || []).map(function (m) {
      return (m.r === 'ai' ? 'Chat Xm: ' : 'أنا: ') + readable(m.c || '');
    }).join('\n\n');
    shareText((c.title || 'محادثة') + '\n\n' + lines);
  }

  function chatActions(c) {
    actionSheet(c.title || 'محادثة', [
      { label: c.pin ? 'شيل التثبيت' : 'ثبّت المحادثة فوق', icon: ICO.pin, fn: function () { c.pin = !c.pin; save('xm.chats', CHATS); renderChats(); toast(c.pin ? 'اتثبتت فوق' : 'اتشالت من المثبتة'); } },
      { label: 'غيّر اسم المحادثة', icon: ICO.pencil, fn: function () { renameChat(c); } },
      { label: c.arch ? 'شيلها من الأرشيف' : 'أرشف المحادثة', icon: ICO.bk, fn: function () { c.arch = !c.arch; save('xm.chats', CHATS); renderChats(); toast(c.arch ? 'اتأرشفت' : 'رجعت للمحادثات'); } },
      { label: 'ابعت المحادثة', icon: ICO.bk, fn: function () { exportChat(c); } },
      { label: 'امسح المحادثة', danger: true, icon: ICO.x, fn: function () {
        actionSheet('متأكد من المسح؟', [
          { label: 'أيوه، امسح «' + (c.title || 'محادثة') + '»', danger: true, icon: ICO.x, fn: function () { doDeleteChat(c); } },
          { label: 'لا، سيبها', icon: ICO.list, fn: function () {} }
        ]);
      } }
    ]);
  }

  function openChat(id, focusIdx) {
    var c = null;
    for (var i = 0; i < CHATS.length; i++) if (CHATS[i].id === id) c = CHATS[i];
    if (!c) return;
    /* keep where he stopped reading and what he was typing, per conversation */
    if (cur && cur.id !== c.id) {
      try { cur.scroll = $('#msgs').scrollTop || 0; cur.draft = $('#input').value || ''; } catch (e) {}
    }
    /* an old thread he comes back to gets a "carry on from here" mark */
    var last = c.lastOpen || c.ts || 0;
    var stale = last && (Date.now() - last > 3600000);
    cur = c;
    c.unread = 0;
    if (stale && c.msgs && c.msgs.length) c.resumeAt = last;
    c.lastOpen = Date.now();
    closeSheets();
    route('chat');
    renderMsgs();
    var inp = $('#input');
    if (inp) { inp.value = c.draft || ''; autoGrow(); }
    setTimeout(function () {
      var box = $('#msgs');
      if (typeof focusIdx === 'number' && focusIdx >= 0 && c.msgs[focusIdx]) {
        /* a search hit opens the thread at the sentence that matched */
        if (!SHOW_ALL[c.id] && c.msgs.length > memCap()) { SHOW_ALL[c.id] = true; renderMsgs(); }
        var node = box ? box.querySelector('.msg[data-i="' + focusIdx + '"]') : null;
        if (node) {
          node.scrollIntoView({ block: 'center' });
          node.classList.add('flash');
          setTimeout(function () { node.classList.remove('flash'); }, 2200);
          syncJumps();
          return;
        }
      }
      if (box && c.scroll > 0 && !SHOW_ALL[c.id] && c.msgs.length <= MSG_CAP) box.scrollTop = c.scroll;
      else scrollDown();
      syncJumps();
    }, 30);
    save('xm.chats', CHATS);
  }

  /* ---------------- regenerate an answer ---------------- */
  function regenerate(i) {
    var c = ensureChat();
    var j = -1;
    for (var k = i - 1; k >= 0; k--) {
      if (c.msgs[k] && c.msgs[k].r === 'user' && !c.msgs[k].img) { j = k; break; }
    }
    if (j < 0) { toast('مفيش سؤال أعيده هنا.'); return; }
    var prev = c.msgs[j].c;
    c.msgs.splice(i, 1);
    if (j === c.msgs.length - 1) c.msgs.splice(j, 1);
    save('xm.chats', CHATS);
    renderMsgs();
    send(prev);
  }

  function shareText(txt) {
    if (!txt) return;
    if (N && N.share) { try { N.share(txt); return; } catch (e) {} }
    if (navigator.share) { try { navigator.share({ text: txt }); return; } catch (e) {} }
    copyText(txt).then(function (ok) {
      toast(ok ? 'النص اتنسخ — الصقه في أي مكان.' : 'مش قادر أنسخ لوحده — اضغط مطوّل على النص وانسخه.', 4000);
    });
  }

  function shareImage(dataUrl, name) {
    if (!dataUrl) return;
    if (N && N.shareImage) {
      try { N.shareImage(dataUrl, 'chatxm-' + Date.now() + '.jpg'); toast('اختار التطبيق اللي هتبعت له الصورة'); return; }
      catch (e) {}
    }
    if (navigator.share) { try { navigator.share({ text: name || 'CHAT XM' }); return; } catch (e) {} }
    toast('المشاركة مش متاحة على الجهاز ده. استخدم «احفظ الصورة» الأول.');
  }

  function pushMsg(role, text, extra, chat) {
    var c = chat || ensureChat();
    var m = { r: role, c: text, t: Date.now() };
    if (extra) for (var k in extra) m[k] = extra[k];
    c.msgs.push(m);
    c.ts = m.t;
    if (role === 'user' && (!c.title || c.title === 'محادثة جديدة')) {
      c.title = text.replace(/\s+/g, ' ').slice(0, 40) || 'محادثة';
    }
    /* an answer that lands in a conversation he already left is marked, not lost */
    if (role === 'ai' && cur && cur.id !== c.id) c.unread = (c.unread || 0) + 1;
    save('xm.chats', CHATS);
    return m;
  }

  /* every so often the thread gets a short written memory of itself, so a long
     conversation keeps its facts instead of only its last few lines */
  function maybeSummarize() {
    var c = ensureChat();
    if (!c || !c.msgs || c.msgs.length < 16) return;
    if (c.sumAt && (c.msgs.length - c.sumAt) < 10) return;
    if (c.summing) return;
    var upto = c.msgs.length - 6;
    var slice = c.msgs.slice(Math.max(0, upto - 40), upto);
    if (!slice.length) return;
    var line = function (m) {
      return (m.r === 'ai' ? 'المساعد: ' : 'المستخدم: ') + String(m.c || '').replace(/\s+/g, ' ').slice(0, 300);
    };
    var txt = slice.map(line).join('\n');
    /* the very first summary of a long chat would otherwise never see how it started */
    if (!c.sum && c.msgs.length > slice.length + 6) {
      txt = c.msgs.slice(0, 6).map(line).join('\n') + '\n…\n' + txt;
    }
    /* the summary is the only thing that survives the window, so it has to keep names,
       numbers and dates word for word, and it has to carry the previous summary forward
       instead of replacing what it knew */
    var prevSum = String(c.sum || '').trim();
    var sumMsgs = [{
      role: 'system',
      content: 'لخّص المحادثة دي بالعامية المصرية في 6 لـ10 سطور: مين المستخدم، إيه اللي اتكلمتوا فيه، أي قرارات أو تفضيلات، وأي حاجة لسه مفتوحة. ' +
        'مهم جدًا: أي اسم أو رقم أو تاريخ أو معلومة قالها عن نفسه اكتبها زي ما هي بالحرف ومتعمّمهاش ومتسيبهاش — التفاصيل دي هي اللي هتفضل بعد ما الكلام القديم يتشال. ' +
        'من غير مقدمات ولا عناوين.'
    }];
    if (prevSum) sumMsgs.push({ role: 'user', content: 'الملخص القديم للمحادثة (أي معلومة فيه لازم تفضل موجودة في الملخص الجديد):\n' + prevSum });
    sumMsgs.push({ role: 'user', content: txt });
    c.summing = true;
    postJson(srvBase() + '/v1/chat/completions', {
      model: 'xm-smart', stream: false,
      messages: sumMsgs
    }).then(function (res) {
      c.summing = false;
      var t = cleanText((res && res.text) || '');
      if (!t || t.length < 20) return;
      c.sum = t.slice(0, 1800);
      c.sumAt = upto;
      save('xm.chats', CHATS);
    }).catch(function (e) {
      c.summing = false;
    });
  }

  /* ---------------- live web search for questions about right now ---------------- */
  var SEARCH_CACHE = {};
  var LIVE_CUES = /(النهاردة|اليوم|دلوقتي|دلوقت|حاليا|أخبار|اخبار|عاجل|سعر|أسعار|اسعار|الدولار|الدهب|الذهب|الفضة|بورصة|مباراة|ماتش|نتيجة|موعد|الطقس|درجة الحرارة|إصدار|اصدار|نسخة جديدة|آخر أخبار|من هو|مين دلوقتي|2026|2027)/;
  var LIVE_ASK = /(ابحث|دور|دوّر|هات لي|جيب لي|مصادر|بحث)/;
  function needsWeb(t) {
    var x = String(t || '');
    if (x.length < 6) return false;
    /* a pasted document or a file summary is not a search query */
    if (x.length > 400 || /^لخّص الملف/.test(x)) return false;
    if (LIVE_ASK.test(x)) return true;
    return LIVE_CUES.test(x);
  }
  function webSearch(q, budget) {
    var key = String(q || '').trim().slice(0, 120);
    if (SEARCH_CACHE[key]) return Promise.resolve(SEARCH_CACHE[key]);
    var p = fetch(srvBase() + '/v1/search?q=' + encodeURIComponent(key), { cache: 'no-store' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (j) {
        var rows = (j && j.results) || [];
        SEARCH_CACHE[key] = rows;
        return rows;
      })
      .catch(function () { return []; });
    return new Promise(function (resolve) {
      /* the search service can take ten seconds: never hold the answer that long
         unless he actually asked for sources */
      var timer = setTimeout(function () { resolve([]); }, budget || 3500);
      p.then(function (rows) { clearTimeout(timer); resolve(rows); });
    });
  }
  /* a long redirect link inside the note ends up copied into the answer, so the
     model gets the headline and the source name; the app shows the links itself */
  function searchNote(rows, q) {
    if (!rows || !rows.length) return null;
    var lines = rows.slice(0, 5).map(function (r, i) {
      var sn = String(r.snippet || '').slice(0, 220);
      if (/خبر حديث/.test(sn)) sn = '';
      return (i + 1) + ') ' + (r.title || '') + ' — ' + (r.src || '') + (sn ? '\n' + sn : '');
    }).join('\n\n');
    return {
      role: 'system',
      content: 'نتائج بحث حديثة عن «' + q + '» (بتاريخ ' + todayLine() + '). اعتمد عليها واذكر اسم المصدر بين قوسين بعد المعلومة. ممنوع تكتب أي رابط أو URL في الرد — التطبيق بيعرض المصادر لوحده. ولو رقم معيّن (سعر، نسبة، تاريخ) مش موجود بالنص في اللي فوق، قول «مش لاقي رقم مؤكد» وممنوع تخمّن أو تحسب رقم من حاجة تانية:\n\n' + lines
    };
  }

  /* ---------------- answer cache (saves the free quota on repeated questions) ---------------- */
  var CACHE_TTL = 7 * 86400000, CACHE_MAX = 60;
  function normQ(t) {
    return String(t || '').toLowerCase()
      .replace(/[\u064B-\u0652]/g, '')
      .replace(/[^\w\u0600-\u06FF ]+/g, ' ')
      .replace(/\s+/g, ' ').trim().slice(0, 140);
  }
  function cacheKeyFor(text, tier) {
    var q = String(text || '');
    if (q.length < 8 || q.length > 220) return '';
    if (needsWeb(q)) return '';
    if (PENDING_IMGS.length) return '';
    return normQ(q) + '|' + tier;
  }
  function cachePut(key, answer) {
    if (!key || !answer || answer.length < 24) return;
    CACHE[key] = { a: answer, ts: Date.now() };
    var ks = Object.keys(CACHE);
    if (ks.length > CACHE_MAX) {
      ks.sort(function (a, b) { return (CACHE[a].ts || 0) - (CACHE[b].ts || 0); });
      for (var i = 0; i < ks.length - CACHE_MAX; i++) delete CACHE[ks[i]];
    }
    save('xm.cache', CACHE);
  }
  function cacheGet(key) {
    if (!key) return '';
    var hit = CACHE[key];
    if (!hit || !hit.a) return '';
    if (Date.now() - (hit.ts || 0) > CACHE_TTL) { delete CACHE[key]; save('xm.cache', CACHE); return ''; }
    return hit.a;
  }

  /* ---------------- what he tells me about himself stays remembered ---------------- */
  var FACT_CUE = /(اسمي|انا اسمي|أنا اسمي|بشتغل|شغلي|وظيفتي|بدرس|بذاكر|ساكن|عايش|عندي|بحب|بكره|عايز|عاوز|قررت|هدفي|مشروعي|متجوز|خطيب|عمري|سنّي|بتمرن|بلعب|بسكن)/;
  function maybeLearnFacts(chat) {
    var msgs = (chat && chat.msgs) || [];
    var lastUser = null;
    for (var i = msgs.length - 1; i >= 0; i--) { if (msgs[i].r !== 'ai') { lastUser = msgs[i]; break; } }
    if (!lastUser || lastUser.__f) return;
    if (!FACT_CUE.test(String(lastUser.c || ''))) return;
    lastUser.__f = 1;
    postJson(srvBase() + '/v1/chat/completions', {
      model: 'xm-oss', stream: false,
      messages: [
        { role: 'system', content: 'استخرج من كلام المستخدم حقائق دائمة عنه بس: اسمه، شغله، دراسته، مدينته، اهتماماته، قراراته، تفضيلاته. رد بـJSON فقط بالشكل: {"facts":[{"k":"اسم مختصر","v":"القيمة"}]}. لو مفيش حقيقة دائمة رد {"facts":[]}. ممنوع تخترع أو تخمّن.' },
        { role: 'user', content: String(lastUser.c || '').slice(0, 700) }
      ]
    }).then(function (r) {
      var t = cleanText((r && r.text) || '');
      var m = t.match(/\{[\s\S]*\}/);
      if (!m) return;
      var j = null;
      try { j = JSON.parse(m[0]); } catch (e) { return; }
      (j.facts || []).forEach(function (f) {
        if (!f || !f.k || !f.v) return;
        var k = String(f.k).replace(/\s+/g, ' ').slice(0, 24);
        var v = String(f.v).replace(/\s+/g, ' ').slice(0, 140);
        if (v.length < 2) return;
        var hit = null;
        for (var i2 = 0; i2 < FACTS.length; i2++) { if (FACTS[i2].k === k) { hit = FACTS[i2]; break; } }
        if (hit) { if (hit.v !== v) { hit.v = v; hit.ts = Date.now(); } }
        else FACTS.push({ id: uid(), k: k, v: v, ts: Date.now() });
        if (/^اسم/.test(k) && !S.name) { S.name = v; save('xm.settings', S); }
      });
      if (FACTS.length > 40) FACTS = FACTS.slice(-40);
      save('xm.facts', FACTS);
      var mb = $('#mem-facts');
      if (mb && !$('#sheet-mask').classList.contains('on')) return;
      if (mb) renderFacts();
    }).catch(function () {});
  }

  function historyForApi(limit) {
    var c = ensureChat();
    var out = [{ role: 'system', content: systemPrompt() }];
    var all = c.msgs.filter(function (m) { return m.c && m.c.trim(); });
    if (c.sum) {
      out.push({ role: 'system', content: 'ذاكرة المحادثة دي من اللي فات (ملخص مكتوب، استخدمه لو المستخدم أشار لحاجة قديمة): ' + c.sum });
    }
    var lastUser = '';
    for (var li = all.length - 1; li >= 0; li--) { if (all[li].r !== 'ai') { lastUser = String(all[li].c || ''); break; } }
    var brief = lastUser.length > 0 && lastUser.length < 70;
    var WIN = limit || (brief ? (c.sum ? 6 : 10) : (c.sum ? 10 : 20));
    var older = all.slice(0, Math.max(0, all.length - WIN));
    var msgs = all.slice(-WIN);
    /* older turns keep their thread as a compact digest instead of being dropped */
    if (older.length) {
      /* keep the thread's starting point plus a compact digest of what came after it */
      var topic = older.filter(function (m) { return m.r !== 'ai'; })[0];
      var rest = older.slice(-24);
      var digest = '', budget = 1900;
      for (var i = 0; i < rest.length; i++) {
        var m2 = rest[i];
        if (topic && m2 === topic) continue;
        var t = String(m2.c || '').replace(/\s+/g, ' ').slice(0, 90);
        var line = (m2.r === 'ai' ? 'المساعد: ' : 'المستخدم: ') + t;
        if (digest.length + line.length > budget) break;
        digest += (digest ? ' | ' : '') + line;
      }
      var head = topic ? 'بداية المحادثة: ' + String(topic.c || '').replace(/\s+/g, ' ').slice(0, 220) + '. ' : '';
      out.push({ role: 'system', content: 'سياق أقدم من نفس المحادثة (ملخص مختصر — استخدمه لو المستخدم أشار لحاجة قديمة، ومتعتمدش عليه كأنه رسالة جديدة): ' + head + digest });
    }
    msgs.forEach(function (m) {
      if (m.r === 'ai') out.push({ role: 'assistant', content: m.c });
      else if (m.full) out.push({ role: 'user', content: m.full });
      else {
        if (m.img && m.img.indexOf('data:') === 0) {
          var gallery2 = (m.imgs && m.imgs.length) ? m.imgs : [m.img];
          var parts = [{ type: 'text', text: m.c || 'اشرح الصورة دي' }];
          for (var gi = 0; gi < gallery2.length; gi++) {
            parts.push({ type: 'image_url', image_url: { url: gallery2[gi] } });
          }
          out.push({ role: 'user', content: parts });
        } else out.push({ role: 'user', content: m.c });
      }
    });
    return out;
  }

  var IMG_VERBS = '(اعملهالي|ارسمللي|ارسملي|ولّدلي|صمملي|ابعتلي|هاتلي|اعملّي|اعملى|اعملي|ارسمي|ولدي|صممي|خليها|اعمل|ارسم|ولّد|صمم|تعملي|تعملى|ترسمي|تصممي|تولدي)';
  var IMG_WORD = '(صورة|صوره|صور)';
  /* design nouns: "لوجو / شعار / بوستر / تصميم / أيقونة" already mean "make me a picture" */
  var IMG_NOUN = '(لوجو|شعار|بوستر|بوسترات|بانر|تصميم|ايقونة|أيقونة|رسمة|خلفية|غلاف|انفوجرافيك|إنفوجرافيك)';
  var IMG_LEAD = '(عايز|عاوز|محتاج|ممكن|لو سمحت|من فضلك)';
  var IMG_THING = '(' + IMG_WORD + '|' + IMG_NOUN + ')';
  /* a message that starts with the noun must name a picture, not the plural "صور" (photos I have) */
  var IMG_THING_START = '((صورة|صوره)|' + IMG_NOUN + ')';
  /* \b is ASCII-only in JS, so Arabic words need an explicit end-of-word lookahead */
  var IMG_END = '(?=[\\s،,.:;!؟?]|$)';
  var IMG_INTENT = new RegExp(
    '^\\s*' + IMG_LEAD + '?\\s*' + IMG_VERBS + '\\s*(لي|لى|ليا|ليّا)?\\s*' + IMG_THING + IMG_END +
    '|^\\s*' + IMG_LEAD + '?\\s*' + IMG_THING_START + IMG_END +
    '|' + IMG_VERBS + '[^.!؟?]{0,26}?' + IMG_THING + IMG_END +
    '|^\\s*(ارسم|ارسمي|ولّد|ولدي|صمم|صممي)' + IMG_END
  );
  /* a real question is a conversation, not an image order */
  var IMG_QUESTION = /^(ازاي|إزاي|ازاى|كيف|ليه|ليش|اشرح|اشرحي|ايه معنى|إيه معنى|ايه هو|ايه هي|علمني|علمنى|وضح)/;
  /* "لوجو ايه اللي يناسب مقهى؟" is advice, not an order */
  var IMG_ADVICE = /[؟?]|\s(ايه|إيه|مين|امتى|فين|ليه|ازاي|إزاي|يناسب|افضل|أفضل)\b/;

  function imageRequest(text) {
    var t = cleanText(text || '').trim();
    if (!t) return null;
    if (IMG_QUESTION.test(t)) return null;
    if (/[؟?]\s*$/.test(t) && t.length > 30) return null;
    if (!IMG_INTENT.test(t)) return null;
    var hasVerb = new RegExp('^\\s*' + IMG_LEAD + '?\\s*' + IMG_VERBS).test(t) ||
                  new RegExp(IMG_VERBS + '[^.!؟?]{0,26}?' + IMG_THING).test(t);
    if (!hasVerb && IMG_ADVICE.test(t)) return null;
    var p = t
      .replace(/^(لو سمحت|من فضلك)\s*/, '')
      .replace(new RegExp('^' + IMG_LEAD + '\\s*'), '')
      .replace(new RegExp('^' + IMG_VERBS + '\\s*'), '')
      .replace(/^(لي|لى|ليا|ليّا)\s*/, '')
      .replace(new RegExp('^' + IMG_WORD + '\\s*'), '')
      .replace(/^(ل|عن|فوق|في|على)\s+/, '')
      .trim();
    if (p.length < 3) return null; /* "صورة" alone is not a brief: ask what to draw */
    return { text: t, prompt: p };
  }

  /* image request typed in the chat: generate and answer with the picture */
  function imageInChat(text, prompt) {
    var chat = ensureChat();
    pushMsg('user', text, null, chat);
    hideHero();
    var iNode = bubbleFor(cur.msgs[cur.msgs.length - 1]);
    iNode.classList.add('new');
    $('#msgs').appendChild(iNode);
    scrollDown();
    busy = true; setSendState();
    var ph = document.createElement('div'); ph.className = 'msg ai';
    ph.innerHTML = '<div class="bubble"><span class="spin"></span> بعمل الصورة…</div>';
    $('#msgs').appendChild(ph); scrollDown();
    var q = prompt || text;
    var words = arabicWords(q);
    /* the picture is made without writing; the words go on afterwards */
    var drawQ = words
      ? (q.replace(/["“”«»][^"“”«»]{2,60}["“”«»]/g, ' ')
          .replace(/مكتوب(ة)?(\s+(عليه|عليها|فوقها))?|نص|كلمة|عبارة/g, ' ')
          .replace(/\s+/g, ' ').trim() + ', no text, no letters, no writing, empty space at the bottom')
      : q;
    var t0 = Date.now();
    var label = 'برسم الصورة…';
    var paint = function () {
      var sec = Math.round((Date.now() - t0) / 1000);
      ph.innerHTML = '<div class="bubble"><span class="spin"></span> ' + label + (sec > 2 ? ' ' + sec + ' ثانية' : '') + '</div>';
    };
    paint();
    var tick = setInterval(paint, 1000);
    var qp = words
      ? wordsImagePrompt(q, words).then(function (en) { return en || drawQ; })
      : Promise.resolve(drawQ);
    qp.then(function (finalQ) { return imageChain(finalQ, function (msg) { label = msg; paint(); }); })
      .then(function (src) {
        return words ? drawWords(src, words) : src;
      })
      .then(function (src) {
        clearInterval(tick);
        if (ph.parentNode) ph.parentNode.removeChild(ph);
        pushMsg('ai', words ? ('الصورة جاهزة، وكتبت عليها: «' + words + '»') : imageCaption(q), { img: src, prompt: q }, chat);
        if (cur === chat) { renderMsgs(); scrollDown(); }
        else toastAction('الصورة جاهزة في «' + (chat.title || 'محادثة') + '»', 'افتح', function () { openChat(chat.id); });
      })
      .catch(function (e) {
        clearInterval(tick);
        if (ph.parentNode) ph.parentNode.removeChild(ph);
        var why = String(((e && (e.first || '')) + ' ' + (e && (e.second || ''))) || '');
        var line = /quota|limit|429|نص الليل|neurons/i.test(why)
          ? 'الصور المجانية مش متاحة دلوقتي. بترجع لوحدها بعد شوية، وكل الصور القديمة محفوظة عندك.'
          : 'مش قادر أعمل الصورة دلوقتي. جرّب تاني بعد لحظة، أو اسألني في حاجة تانية.';
        pushMsg('ai', line, { err: true }, chat);
        if (cur === chat) { renderMsgs(); scrollDown(); }
      })
      .then(function () { busy = false; setSendState(); });
  }

  function send(text, imgData, displayText, opts) {
    opts = opts || {};
    if (busy) { toast('استنى الرد الحالي يخلص، أو دوس إيقاف.'); return; }
    text = cleanText(text || '').trim();
    var moreImgs = null;
    if (!imgData && PENDING_IMGS.length) {
      imgData = PENDING_IMGS[0];
      if (PENDING_IMGS.length > 1) moreImgs = PENDING_IMGS.slice();
      showPreview(null);
    }
    if (!text && !imgData) return;
    if (IMG_MODE && !imgData) { text = 'اعملي صورة ' + text; setImgMode(false); }
    ensureChat();
    if (!cur.msgs.length) $('#msgs').innerHTML = '';
    var ireq = imgData ? null : imageRequest(text);
    if (ireq) { $('#input').value = ''; autoGrow(); imageInChat(ireq.text, ireq.prompt); return; }
    var uExtra = imgData ? { img: imgData } : {};
    var describeMe = null;
    if (moreImgs) uExtra.imgs = moreImgs;
    if (displayText && displayText !== text) uExtra.full = text;
    /* the answer belongs to this conversation even if he walks away from it */
    var chat = ensureChat();
    /* an image needs a vision model, whatever the tier says */
    var tier = imgData ? 'xm-smart' : pickTier(text, curModel());
    if (!opts.noPush) {
      pushMsg('user', displayText || text || (imgData ? 'اشرح الصورة دي' : ''), uExtra, chat);
      hideHero();
      var uNode = bubbleFor(cur.msgs[cur.msgs.length - 1]);
      uNode.classList.add('new');
      $('#msgs').appendChild(uNode);
      scrollDown();
      if (imgData) describeMe = cur.msgs[cur.msgs.length - 1];
    }
    $('#input').value = ''; autoGrow();

    /* the picture gets a small text fingerprint so search can find it later */
    if (describeMe) indexImage(describeMe, chat);

    busy = true; setSendState();
    try { if (navigator.vibrate) navigator.vibrate(8); } catch (e) {}
    var t0 = Date.now(), tFirst = 0;
    /* a question he already asked gets its answer straight away */
    var ck = imgData ? '' : cacheKeyFor(text, tier);
    var cached = cacheGet(ck);
    if (cached) {
      setTimeout(function () {
        var cm = pushMsg('ai', cached, { tFirst: 1 }, chat);
        if (cm) cm.cached = 1;
        if (cur === chat) { renderMsgs(); scrollDown(); if (S.tts) speak(cached); }
        busy = false; setSendState();
        save('xm.chats', CHATS);
        maybeLearnFacts(chat);
      }, 160);
      return;
    }
    var liveRows = null, liveQ = '', searchP = null;
    if (!imgData && needsWeb(text)) {
      liveQ = text.slice(0, 160);
      progressShow('بدوّر على مصادر حديثة…', null);
      searchP = webSearch(liveQ, LIVE_ASK.test(text) ? 6000 : 3500).then(function (rows) {
        liveRows = rows;
        if (rows && rows.length) progressShow('لقيت ' + toAr(rows.length) + ' مصادر، بكتب الرد…', null);
        else progressHide();
        return rows;
      });
    }
    var slowT = setTimeout(function () {
      if (busy && !liveText) toast('الخدمة بطيئة شوية النهاردة، استحملني لحظة…');
    }, 5000);
    var typing = document.createElement('div'); typing.className = 'msg ai new';
    typing.innerHTML = '<div class="bubble"><div class="typing"><i></i><i></i><i></i></div></div>';
    $('#msgs').appendChild(typing); scrollDown();

    var liveBox = null, liveText = '', mdAt = 0, mdTimer = null;
    function paintMarkdown() {
      if (!liveBox) return;
      var b = liveBox.firstChild;
      if (b) b.innerHTML = '<div class="md">' + md(liveText) + '</div>';
      mdAt = Date.now();
    }
    function onDelta(piece) {
      if (!tFirst) tFirst = Date.now() - t0;
      liveText += piece;
      if (cur !== chat) return; /* he is reading another conversation: do not paint here */
      if (!liveBox) {
        if (typing.parentNode) typing.parentNode.removeChild(typing);
        liveBox = document.createElement('div'); liveBox.className = 'msg ai';
        liveBox.innerHTML = '<div class="bubble"></div>';
        $('#msgs').appendChild(liveBox);
      }
      /* words appear instantly, formatting catches up a few times a second */
      var b = liveBox.firstChild;
      if (b) b.textContent = liveText;
      /* early words get their formatting quickly, long answers stay calm */
      var gap = liveText.length < 400 ? 60 : 110;
      var since = Date.now() - mdAt;
      if (since > gap) { if (mdTimer) { clearTimeout(mdTimer); mdTimer = null; } paintMarkdown(); }
      else if (!mdTimer) { mdTimer = setTimeout(function () { mdTimer = null; paintMarkdown(); }, gap - since); }
      if (nearBottom()) scrollDown(); else syncToBottom();
    }
    /* a slow search must never hold the answer: it gets a short cap, then the reply starts */
    var searchCap = 2500;
    try {
      var cn = navigator.connection || navigator.mozConnection || navigator.webkitConnection;
      if (cn && (cn.effectiveType === 'slow-2g' || cn.effectiveType === '2g' || (cn.rtt && cn.rtt > 400))) searchCap = 1200;
    } catch (e) {}
    var searchRace = searchP
      ? Promise.race([
          searchP.catch(function () { return null; }),
          new Promise(function (ok) { setTimeout(function () { ok('SLOW'); }, searchCap); })
        ])
      : Promise.resolve([]);
    searchRace.then(function (rows) {
      if (rows === 'SLOW') { liveRows = null; progressHide(); }
      var msgsForApi = historyForApi();
      var note = searchNote(liveRows, liveQ);
      /* the sources go inside the question, not as a system message: the service
         answers in one lump when a system note is present, and streams when it is not */
      if (note) {
        for (var k = msgsForApi.length - 1; k >= 0; k--) {
          if (msgsForApi[k] && msgsForApi[k].role === 'user' && typeof msgsForApi[k].content === 'string') {
            msgsForApi[k] = { role: 'user', content: msgsForApi[k].content + '\n\n(' + note.content + ')' };
            break;
          }
        }
      }
      return msgsForApi;
    }).then(function (msgsForApi) {
    return chatCompleteRetry(msgsForApi, {
      model: tier, onDelta: onDelta,
      streamedSome: function () { return !!liveText; },
      retryMidStream: true,
      onRetry: function () {
        liveText = ''; if (mdTimer) { clearTimeout(mdTimer); mdTimer = null; }
        if (liveBox && liveBox.parentNode) liveBox.parentNode.removeChild(liveBox);
        liveBox = null;
        if (!typing.parentNode) $('#msgs').appendChild(typing);
        toast('بحاول تاني…');
      }
    });
    }).then(function (res) {
      var answer = cleanText((res && res.text) || liveText || '');
      if (!answer) answer = 'مفيش رد واضح من الخدمة. جرّب تسأل تاني.';
      /* links belong in the sources block, not pasted inside the sentence; code is left alone */
      if (liveQ) {
        answer = answer.split(/```/).map(function (seg, i) {
          if (i % 2) return seg;
          return seg
            .replace(/\[([^\]]{2,90})\]\((https?:\/\/[^)\s]+)\)/g, '$1')
            .replace(/https?:\/\/\S{16,}/g, '')
            .replace(/[ \t]+\n/g, '\n');
        }).join('```');
        answer = answer.replace(/\n{3,}/g, '\n\n').trim();
      }
      /* the picture reached the service but the service answered as if it never saw it */
      if (imgData && answer.length < 220 &&
          /(مفيش صورة|مافيش صورة|مش شايف صورة|مش شايف أي صورة|ماقدرش أشوف|مقدرش أشوف|أرسل الصورة|ابعت الصورة|no image|can'?t see)/i.test(answer)) {
        answer = 'الصورة وصلت، بس خدمة قراءة الصور مش متاحة دلوقتي. جرّب تبعتها تاني بعد شوية، أو اكتب سؤالك عن الصورة وأنا أرد من الوصف.';
      }
      clearTimeout(slowT);
      if (mdTimer) { clearTimeout(mdTimer); mdTimer = null; }
      if (typing.parentNode) typing.parentNode.removeChild(typing);
      if (liveBox && liveBox.parentNode) liveBox.parentNode.removeChild(liveBox);
      progressHide();
      var am = pushMsg('ai', answer, tFirst ? { tFirst: tFirst } : null, chat);
      if (am) am.tFirst = tFirst || (Date.now() - t0);
      /* the links belong to the answer, but they must never hold it up */
      if (liveQ) {
        var attachSrcs = function (rows) {
          if (!rows || !rows.length) return;
          var last = chat.msgs[chat.msgs.length - 1];
          if (!last || last.r !== 'ai' || last.srcs) return;
          last.srcs = rows.slice(0, 3).map(function (r) { return { title: String(r.title || '').slice(0, 90), url: r.url, src: r.src }; });
          save('xm.chats', CHATS);
          if (cur === chat) renderMsgs();
        };
        if (liveRows && liveRows.length) attachSrcs(liveRows);
        else setTimeout(function () { attachSrcs(SEARCH_CACHE[liveQ]); }, 9000);
      }
      chat.resumeAt = 0; chat.scroll = 0;
      cachePut(ck, answer);
      save('xm.chats', CHATS);
      if (cur === chat) { renderMsgs(); scrollDown(); if (S.tts) speak(answer); }
      else toastAction('الرد وصل في «' + (chat.title || 'محادثة') + '»', 'افتح', function () { openChat(chat.id); });
      maybeLearnFacts(chat);
      /* an answer that stops inside a code block is repaired once, quietly */
      if (((answer.match(/```/g) || []).length) % 2 === 1 && answer.length > 80) {
        repairAnswer(chat, answer);
      }
      setTimeout(maybeSummarize, 400);
    }).catch(function (e) {
      clearTimeout(slowT);
      if (typing.parentNode) typing.parentNode.removeChild(typing);
      if (liveBox && liveBox.parentNode) liveBox.parentNode.removeChild(liveBox);
      if (STOPPED || (e && e.name === 'AbortError')) {
        var part = cleanText(liveText || '');
        if (part) pushMsg('ai', part, null, chat);
        else pushMsg('ai', 'وقفت التوليد قبل ما يبدأ. اسأل تاني وقت ما تحب.', null, chat);
        if (cur === chat) { renderMsgs(); scrollDown(); }
        return;
      }
      var raw = String((e && e.text) || (e && e.message) || '');
      var code = (e && e.code) || '';
      var partial = cleanText(liveText || '');
      if (partial) {
        /* the answer started arriving and then the line dropped: keep what he got */
        progressHide();
        pushMsg('ai', partial + '\n\n— الرد اتقطع هنا.', null, chat);
        if (cur === chat) { renderMsgs(); scrollDown(); }
        toastAction('الرد اتقطع في النص', 'كمّل', function () { send('كمّل الرد من حيث وقفت'); }, 9000);
        return;
      }
      var msg;
      if (e && e.text) msg = e.text;
      else if (/VISION_FAILED|vision/i.test(raw)) msg = 'مش قادر أقرا الصورة دي دلوقتي. جرّب صورة أوضح أو أصغر.';
      else if (/IMAGE_FAILED/i.test(raw)) msg = 'مش قادر أولّد الصورة دلوقتي. جرّب وصف تاني بعد لحظة.';
      else if (/QUOTA|quota/i.test(raw)) msg = 'الحصة المجانية خلصت لحد بكرة. المحادثة شغالة عادي.';
      else if (code === 'net') msg = 'مفيش اتصال بالإنترنت. اتأكد من الشبكة وجرّب تاني.';
      else msg = 'الخدمة واقعة دلوقتي — مش مشكلة في جهازك. جرّب بعد دقيقة.';
      progressHide();
      if (code === 'limit' || code === 'quota' || (e && e.status === 429)) {
        waitCountdown(45, 'الخدمة المجانية مسموح لها بطلب واحد كل 45 ثانية');
      }
      pushMsg('ai', msg, { err: true }, chat);
      if (cur === chat) { renderMsgs(); scrollDown(); }
      else toastAction('في مشكلة في «' + (chat.title || 'محادثة') + '»', 'افتح', function () { openChat(chat.id); });
      /* a phone that just came back on the network should not need him to retype */
      if (code === 'net' && !STOPPED) {
        var retryOnOnline = function () {
          window.removeEventListener('online', retryOnOnline);
          toast('رجعت الشبكة — بجرب تاني');
          setTimeout(function () {
            /* the question is already in the chat: answer it again, do not post it twice */
            if (chat.msgs.length && chat.msgs[chat.msgs.length - 1].err) {
              chat.msgs.pop(); save('xm.chats', CHATS);
              if (cur === chat) renderMsgs();
            }
            send(text, null, null, { noPush: true });
          }, 400);
        };
        window.addEventListener('online', retryOnOnline);
        setTimeout(function () { window.removeEventListener('online', retryOnOnline); }, 120000);
      }
    }).then(function () {
      busy = false; setSendState();
    });
  }

  /* one quiet pass when the answer stopped inside a code block */
  function repairAnswer(chat, partial) {
    var msgs = historyForApi(8).slice(1);
    msgs.push({ role: 'assistant', content: partial });
    msgs.push({ role: 'user', content: 'ردك اتقطع جوه الكود. كمّل من آخر سطر واقفل الـ``` من غير ما تعيد اللي كتبته.' });
    postJson(srvBase() + '/v1/chat/completions', { model: 'xm-smart', messages: msgs, stream: false })
      .then(function (r) {
        var extra = cleanText((r && r.text) || '');
        if (!extra || extra.length < 4) return;
        var last = null;
        for (var i = chat.msgs.length - 1; i >= 0; i--) { if (chat.msgs[i].r === 'ai') { last = chat.msgs[i]; break; } }
        if (!last) return;
        last.c = partial + '\n' + extra;
        save('xm.chats', CHATS);
        if (cur === chat) { renderMsgs(); scrollDown(); }
      }).catch(function () {});
  }

  function setSendState() {
    var tl = $('#typing-line'); if (tl) tl.hidden = !busy;
    var b = $('#btn-send'); if (!b) return;
    b.classList.toggle('stop', !!busy);
    b.setAttribute('aria-label', busy ? 'إيقاف التوليد' : 'إرسال');
    var l = $('#send-lbl'); if (l) l.textContent = busy ? 'إيقاف' : 'إرسال';
    var inp = $('#input');
    var has = !!((inp && inp.value || '').trim().length) || PENDING_IMGS.length > 0;
    b.classList.toggle('dim', !busy && !has);
  }

  document.addEventListener('DOMContentLoaded', function () { setSendState(); });

  /* visible countdown when a free limit answers instead of a result */
  var WAIT_T = null;
  function waitCountdown(sec, msg) {
    if (WAIT_T) clearInterval(WAIT_T);
    var total = Math.max(1, Math.round(sec || 45));
    var left = total;
    var paint = function () {
      progressShow((msg || 'استنى شوية') + ' — ' + toAr(left) + ' ثانية', Math.round(((total - left) / total) * 100));
    };
    paint();
    WAIT_T = setInterval(function () {
      left--;
      if (left <= 0) { clearInterval(WAIT_T); WAIT_T = null; progressHide(); return; }
      paint();
    }, 1000);
  }

  /* =========================================================
     VOICE  (native SpeechRecognizer / TTS when available)
     ========================================================= */
  var N = window.ChatXmNative || null;
  function applyRate() {
    var r = Number(S.ttsRate) || 1;
    try { if (N && N.setRate) N.setRate(String(r)); } catch (e) {}
  }
  function speak(text) {
    if (!text) return;
    applyRate();
    var clean = text.replace(/```[\s\S]*?```/g, ' كود. ').replace(/[*#_`>]/g, '').replace(/\s+/g, ' ').trim();
    if (!clean) return;
    var st = '';
    if (N && N.ttsStatus) { try { st = String(N.ttsStatus() || ''); } catch (e) { st = ''; } }
    if (st === 'none' || st === 'no_ar') {
      toastAction(st === 'none'
        ? 'القراءة الصوتية محتاجة محرك كلام متثبت على الجهاز.'
        : 'محرك الكلام على الجهاز مفيهوش صوت عربي.', 'افتح إعدادات الصوت', function () {
        try { if (N && N.openTtsSettings) N.openTtsSettings(); } catch (e) {}
      }, 8000);
      return;
    }
    /* a long answer is read in full: the first part starts at once, the rest queues
       behind it, and one tap stops the whole thing */
    var parts = [], rest = clean, cap = 420;
    while (rest.length > cap) {
      var cut = rest.lastIndexOf('. ', cap);
      if (cut < 120) cut = rest.lastIndexOf('، ', cap);
      if (cut < 120) cut = rest.lastIndexOf(' ', cap);
      if (cut < 120) cut = cap;
      parts.push(rest.slice(0, cut + 1).trim());
      rest = rest.slice(cut + 1).trim();
    }
    if (rest) parts.push(rest);
    if (N && N.speak) {
      try {
        N.speak(parts[0], 'ar');
        for (var i = 1; i < parts.length; i++) {
          if (N.speakQueued) N.speakQueued(parts[i]);
          else N.speak(parts[i], 'ar');
        }
        toastAction('بقرا الرد بصوت', 'وقّف', function () {
          try { if (N && N.stopSpeak) N.stopSpeak(); } catch (e) {}
        }, parts.length > 1 ? 8000 : 5000);
        return;
      } catch (e) {}
    }
    if (window.speechSynthesis) {
      try {
        window.speechSynthesis.cancel();
        var u = new SpeechSynthesisUtterance(clean);
        u.lang = 'ar-EG'; window.speechSynthesis.speak(u);
        toastAction('بقرا الرد بصوت', 'وقّف', function () { try { window.speechSynthesis.cancel(); } catch (e) {} }, 5000);
      } catch (e) {}
    }
  }
  function startVoice() {
    if (N && N.listen) {
      try { N.listen(); setListening(true); return; } catch (e) {}
    }
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SR) {
      var r = new SR(); r.lang = 'ar-EG'; r.interimResults = false;
      r.onresult = function (ev) { setListening(false); $('#input').value = ev.results[0][0].transcript; autoGrow(); send($('#input').value); };
      r.onerror = function () { setListening(false); toast('مش قادر أسمع. جرّب تاني.'); };
      r.onend = function () { setListening(false); };
      try { r.start(); setListening(true); return; } catch (e) { setListening(false); }
    }
    toastAction('الصوت مش متاح على الجهاز ده. اكتب سؤالك، أو فعّل خدمة تحويل الكلام لنص.', 'افتح الإعدادات', function () {
      try { if (N && N.openVoiceSettings) N.openVoiceSettings(); } catch (e) {}
    }, 8000);
  }
  function setListening(on) {
    var mic = $('#btn-mic'); if (!mic) return;
    mic.classList.toggle('rec', !!on);
    var lbl = mic.querySelector('span');
    if (lbl) lbl.textContent = on ? 'بسمعك' : 'صوت';
    var inp = $('#input');
    if (inp) inp.setAttribute('placeholder', on ? 'بسمعك… اتكلم' : 'اكتب رسالتك…');
  }

  window.__voice = function (o) {
    o = o || {};
    if (o.type === 'start') { setListening(true); return; }
    if (o.type === 'partial' && o.text) {
      var pi = $('#input');
      if (pi) { pi.value = o.text; autoGrow(); }
      return;
    }
    setListening(false);
    if (o.type === 'result' && o.text) {
      $('#input').value = o.text; autoGrow();
      toast('سؤالك: ' + o.text.slice(0, 40));
      send(o.text);
    } else if (o.type === 'error') {
      if (o.code === 'no_recognizer') {
        toastAction('مفيش خدمة تحويل كلام لنص متثبتة على الجهاز.', 'افتح إعدادات الصوت', function () {
          try { if (N && N.openVoiceSettings) N.openVoiceSettings(); } catch (e) {}
        }, 8000);
      } else if (o.code === 'no_permission') {
        toast('لازم تسمح للميكروفون الأول عشان أسمعك.');
      } else {
        toast('مش سمعت. جرّب تاني.');
      }
    } else if (o.type === 'end') {
      $('#btn-mic').classList.remove('rec');
    }
  };

  /* =========================================================
     FILES
     ========================================================= */
  function rtfToText(s) {
    return String(s)
      .replace(/\\'([0-9a-f]{2})/gi, function (m, h) { return String.fromCharCode(parseInt(h, 16)); })
      .replace(/\\u(-?\d+)\??/g, function (m, n) { var c = parseInt(n, 10); if (c < 0) c += 65536; return String.fromCharCode(c); })
      .replace(/\\[a-z]+-?\d*\s?/gi, ' ')
      .replace(/[{}]/g, ' ')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function readFileWithProgress(file) {
    return new Promise(function (resolve, reject) {
      var fr = new FileReader();
      fr.onprogress = function (e) {
        if (e.lengthComputable && e.total) {
          var pct = Math.round((e.loaded / e.total) * 100);
          progressShow('بقرا الملف ' + toAr(pct) + '%', pct);
        } else progressShow('بقرا الملف…', null);
      };
      fr.onload = function () { resolve(fr.result); };
      fr.onerror = function () { reject(new Error('READ_FAILED')); };
      fr.readAsArrayBuffer(file);
    });
  }

  function extractText(file) {
    var name = (file.name || '').toLowerCase();
    var type = String(file.type || '');
    if (/^image\//.test(type)) return Promise.reject(new Error('IMAGE_FILE'));
    progressShow('بقرا الملف…', 0);
    return readFileWithProgress(file).then(function (buf) {
      var bytes = new Uint8Array(buf);
      var magic = bytes.length > 3 ? (((bytes[0] << 24) | (bytes[1] << 16) | (bytes[2] << 8) | bytes[3]) >>> 0) : 0;
      var isZip = magic === 0x504B0304;
      var isOle = magic === 0xD0CF11E0;
      var isPdf = magic === 0x25504446;
      var head = '';
      try { head = decodeUtf8(buf.slice(0, 12)); } catch (e) {}
      var blob = new Blob([buf], { type: type || 'application/octet-stream' });
      var finish = function (r) { r.kind = r.kind || (name.split('.').pop() || '').toUpperCase(); return r; };

      /* real file formats are recognised by their bytes first: a Word file's
         MIME type mentions "xml", so a type-based test would misread it */
      if (/\.pdf$/.test(name) || isPdf) {
        progressShow('بستخرج نص الـPDF…', null);
        return pdfText(blob).then(finish);
      }
      if (isZip) {
        progressShow('بفتح الملف…', null);
        return zipText(blob, name).then(function (r) {
          if (!r.text || !r.text.trim()) throw new Error('UNSUPPORTED_FILE');
          return finish(r);
        });
      }
      if (isOle) throw new Error('UNSUPPORTED_FILE');
      if (/^text\//.test(type) || /^(json|csv|javascript)$/.test(type.split(';')[0].split('/').pop() || '')
          || /\.(txt|md|csv|json|html?|js|py|java|xml|log|srt|vtt)$/.test(name)) {
        var txt = decodeUtf8(buf);
        if (!txt || looksBinary(txt)) throw new Error('UNSUPPORTED_FILE');
        return finish({ text: cleanText(txt), kind: 'نص' });
      }
      if (/\{\\rtf/.test(head)) {
        progressShow('بقرا ملف RTF…', null);
        return finish({ text: cleanText(rtfToText(decodeUtf8(buf))), kind: 'RTF' });
      }
      if (isOle) throw new Error('UNSUPPORTED_FILE');
      var plain = decodeUtf8(buf);
      if (!plain || looksBinary(plain)) throw new Error('UNSUPPORTED_FILE');
      return finish({ text: cleanText(plain), kind: 'نص' });
    }).then(function (r) { progressHide(); return r; })
      .catch(function (e) { progressHide(); throw e; });
  }


  function downscaleDataUrl(dataUrl, cb) {
    try {
      var img = new Image();
      img.onload = function () {
        var max = 1024, w = img.width, h = img.height;
        if (w > max || h > max) { var s = Math.min(max / w, max / h); w = Math.round(w * s); h = Math.round(h * s); }
        try {
          var c = document.createElement('canvas'); c.width = w; c.height = h;
          c.getContext('2d').drawImage(img, 0, 0, w, h);
          var out = c.toDataURL('image/jpeg', 0.74);
          cb(out && out.length > 1000 ? out : dataUrl);
        } catch (e) { cb(dataUrl); }
      };
      img.onerror = function () { cb(dataUrl); };
      img.src = dataUrl;
    } catch (e) { cb(dataUrl); }
  }

  function readImageFile(file) {
    var fr = new FileReader();
    fr.onload = function () {
      downscaleDataUrl(String(fr.result), function (data) {
        route('chat');
        showPreview(data, true);
        toast('الصورة جاهزة — تقدر تضيف صورة تانية أو تبعت.');
      });
    };
    fr.readAsDataURL(file);
  }

  /* A PDF can store Arabic as positioned letter shapes (Chrome's own PDF writer does).
     Read literally that comes out as isolated glyphs in reading-left-to-right order:
     "ﻲ ﺒ ﻳ ﺮ ﺠ ﺗ" instead of "تجريبي". Lines built from those shapes are put back into
     logical order and turned into normal Arabic letters; ordinary PDFs are untouched. */
  function pdfLines(items) {
    var lines = [], cur = [], curY = null;
    items.forEach(function (it) {
      if (!it || !it.str || !it.transform) return;
      var y = Math.round(it.transform[5]);
      if (curY === null || Math.abs(y - curY) <= 2) {
        cur.push(it.str);
        if (curY === null) curY = y;
      } else {
        lines.push(cur); cur = [it.str]; curY = y;
      }
    });
    if (cur.length) lines.push(cur);
    return lines.map(function (line) {
      var joined = line.join(''), shapes = 0, base = 0, latin = 0;
      for (var i = 0; i < joined.length; i++) {
        var c = joined.charCodeAt(i);
        if (c >= 0xFB50 && c <= 0xFEFF) shapes++;
        else if ((c >= 0x0600 && c <= 0x06FF) || (c >= 0x0750 && c <= 0x077F)) base++;
        else if ((c >= 65 && c <= 90) || (c >= 97 && c <= 122)) latin++;
      }
      var seq = line;
      if (shapes > 0 && shapes >= base) seq = line.slice().reverse();
      var out = seq.join(shapes > 0 ? '' : ' ');
      if (shapes > 0) { try { out = out.normalize('NFKC'); } catch (e) {} }
      return out.replace(/\s+$/,'').replace(/^\s+/,'');
    }).join('\n');
  }

  function pdfText(file) {
    return new Promise(function (resolve, reject) {
      if (!window.pdfjsLib) return reject(new Error('pdf lib missing'));
      try {
        pdfjsLib.GlobalWorkerOptions.workerSrc = 'vendor/pdf.worker.min.js';
      } catch (e) {}
      file.arrayBuffer().then(function (buf) {
        pdfjsLib.getDocument({ data: new Uint8Array(buf), isEvalSupported: false, disableFontFace: true })
          .promise.then(function (doc) {
            var pages = Math.min(doc.numPages, 40), out = [];
            var chain = Promise.resolve();
            for (var i = 1; i <= pages; i++) {
              (function (p) {
                chain = chain.then(function () {
                  return doc.getPage(p).then(function (pg) {
                    return pg.getTextContent().then(function (tc) {
                      var s = pdfLines(tc.items);
                      if (s.trim()) out.push('— صفحة ' + p + ' —\n' + s);
                    });
                  });
                });
              })(i);
            }
            chain.then(function () {
              resolve({ text: out.join('\n\n'), kind: 'PDF (' + doc.numPages + ' صفحة)' });
            }).catch(reject);
          }).catch(reject);
      }).catch(reject);
    });
  }

  function zipText(file, name) {
    return new Promise(function (resolve, reject) {
      if (!window.JSZip) return reject(new Error('zip lib missing'));
      JSZip.loadAsync(file).then(function (zip) {
        var targets = [];
        zip.forEach(function (p) {
          if (/^word\/document\.xml$/.test(p)) targets.push(p);
          else if (/^ppt\/slides\/slide\d+\.xml$/.test(p)) targets.push(p);
          else if (/^xl\/sharedStrings\.xml$/.test(p)) targets.push(p);
          else if (/^xl\/worksheets\/sheet\d+\.xml$/.test(p)) targets.push(p);
        });
        if (!targets.length) return resolve({ text: '', kind: name.split('.').pop().toUpperCase() });
        Promise.all(targets.sort().map(function (p) {
          return zip.file(p).async('string').then(function (xml) {
            if (/^xl\/worksheets\//.test(p)) {
              /* a sheet reads as rows: each cell on a tab, each row on a line */
              return xml
                .replace(/<c\b[^>]*\/>/g, '\t')
                .replace(/<\/c>/g, '\t')
                .replace(/<\/row>/g, '\n')
                .replace(/<[^>]+>/g, ' ')
                .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
                .replace(/[ \t]{2,}/g, ' ')
                .replace(/[ \t]*\n[ \t]*/g, '\n');
            }
            return xml.replace(/<\/w:p>|<\/a:p>/g, '\n').replace(/<[^>]+>/g, ' ')
              .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/[ \t]{2,}/g, ' ');
          });
        })).then(function (parts) {
          resolve({ text: parts.join('\n'), kind: name.split('.').pop().toUpperCase() });
        }).catch(reject);
      }).catch(reject);
    });
  }

  function addFile(file) {
    if (!file) return;
    extractText(file).then(function (r) {
      var text = (r.text || '').replace(/\n{3,}/g, '\n\n').trim();
      if (!text) { toast('الملف فاضي أو مش مقروء.'); return; }
      var rec = { id: uid(), name: file.name, size: file.size, chars: text.length, text: text.slice(0, 60000), kind: r.kind, ts: Date.now() };
      FILES.unshift(rec); if (FILES.length > 25) FILES.pop();
      save('xm.files', FILES);
      progressHide();
      toast('تم: ' + file.name + ' (' + toAr(text.length) + ' حرف)');
      route('files');
      summarizeFile(rec);
    }).catch(function (e) {
      var m = String(e && e.message || '');
      if (m === 'IMAGE_FILE') { readImageFile(file); return; }
      progressHide();
      if (m === 'UNSUPPORTED_FILE') { toast('الملف ده بصيغة قديمة مش مقروءة. حوّله لـ PDF أو DOCX وابعته تاني.', 6000); return; }
      if (m === 'READ_FAILED') { toast('مش قادر أفتح الملف ده من الجهاز. جرّب تختاره تاني.', 5000); return; }
      toast('مش قادر أقرا الملف ده. جرّب PDF أو Word أو نص.', 5000);
    });
  }

  function summarizeFile(rec) {
    newChat(true);
    route('chat');
    progressShow('بلخص الملف…', null);
    var body = 'لخّص الملف "' + rec.name + '" ده في نقاط مهمة، وقول أهم 3 أفكار فيه.\n\n---\n' + rec.text.slice(0, 9000);
    send(body, null, 'لخّص الملف: ' + rec.name);
  }

  function renderFiles() {
    var box = $('#file-list'); if (!box) return;
    box.innerHTML = '';
    if (!FILES.length) { box.innerHTML = '<div class="empty">مفيش ملفات لسه.<br>اضغط + وارفع PDF أو Word أو نص.</div>'; return; }
    FILES.forEach(function (f) {
      var d = document.createElement('div'); d.className = 'item';
      d.innerHTML = '<div class="ii">' + (f.kind || 'FILE').slice(0, 4) + '</div>' +
        '<div class="it"><div class="n">' + esc(f.name) + '</div><div class="d">' + toAr(f.chars) + ' حرف · ' + (f.kind || '') + '</div></div>';
      var sum = document.createElement('button'); sum.className = 'x'; setIco(sum, ICO.list, 'لخّص');
      sum.onclick = function () { summarizeFile(f); };
      var del = document.createElement('button'); del.className = 'x'; setIco(del, ICO.x, 'حذف');
      del.onclick = function () { FILES = FILES.filter(function (x) { return x.id !== f.id; }); save('xm.files', FILES); renderFiles(); };
      d.appendChild(sum); d.appendChild(del);
      box.appendChild(d);
    });
  }

  /* =========================================================
     IMAGE GENERATION (keyless)
     ========================================================= */
  var STYLES = ['واقعي', 'كرتون', '3D', 'أنمي', 'سينمائي', 'أيقونة تطبيق'];
  var STYLE_MAP = {
    'واقعي': 'photorealistic, 8k, natural light',
    'كرتون': 'cartoon illustration, bold lines, vibrant',
    '3D': '3d render, soft studio lighting, octane',
    'أنمي': 'anime style, clean line art',
    'سينمائي': 'cinematic, dramatic lighting, film grain',
    'أيقونة تطبيق': 'app icon, centered, simple background, glossy'
  };
  var curStyle = 'واقعي';

  /* Chat Xm service: prompt is expanded server-side, one real image or an honest error */
  function srvImage(prompt) {
    return fetch(srvBase() + '/v1/images/generations', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: prompt, n: 1, size: '1024x1024' }),
      signal: newSignal(180000)
    }).then(function (r) {
      return r.arrayBuffer().then(function (buf) {
        var t = decodeUtf8(buf);
        var j = null; try { j = JSON.parse(t); } catch (e) {}
        if (!r.ok || !j) throw new Error('image http ' + r.status);
        var d = j.data && j.data[0];
        var b64 = d && (d.b64_json || d.b64);
        if (!b64) throw new Error('image empty');
        return { src: 'data:image/jpeg;base64,' + b64, model: String(j.model || '') };
      });
    });
  }

  /* ---------------- image provider chain ----------------
     1) our Worker (Workers AI flux, then SDXL inside it)
     2) Pollinations straight from the phone, no key, uses the user's own connection
     Only when every one of them fails does the user see an error. */

  var IMG_SYS_LOCAL = 'You are an image prompt engineer. Turn the user idea (any language) into ONE detailed English text-to-image prompt: main subject, what it is doing, setting, style, lighting, colors, composition, high detail. Keep it under 55 words, comma separated, no quotes, no explanation, no negative words.';

  function hasArabic(t) { return /[\u0600-\u06FF]/.test(String(t || '')); }

  function expandPromptForImage(p) {
    if (!hasArabic(p)) return Promise.resolve(String(p || ''));
    return postJson(srvBase() + '/v1/chat/completions', {
      model: 'xm-smart', stream: false,
      messages: [{ role: 'system', content: IMG_SYS_LOCAL }, { role: 'user', content: 'الوصف: ' + p }]
    }).then(function (r) {
      var t = cleanText(r && r.text || '').replace(/^["'`]+|["'`]+$/g, '').replace(/\s+/g, ' ').trim();
      return t.length > 8 ? t.slice(0, 700) : String(p || '');
    }).catch(function () { return String(p || ''); });
  }

  var IMG_SYS_WORDS = 'You write one English text-to-image prompt for a poster or a picture. The app writes the Arabic words on the picture afterwards, so the picture itself must contain no words, no letters, no writing. Describe the scene, mood, colors and composition that fit the meaning of those words. Under 50 words, comma separated, no quotes, no explanation.';

  /* the words are the theme, not the drawing: ask for the scene that suits them */
  function wordsImagePrompt(q, words) {
    return postJson(srvBase() + '/v1/chat/completions', {
      model: 'xm-smart', stream: false,
      messages: [{ role: 'system', content: IMG_SYS_WORDS }, { role: 'user', content: 'الكلام: ' + words + '\nالطلب: ' + q }]
    }).then(function (r) {
      var t = cleanText(r && r.text || '').replace(/^["'`]+|["'`]+$/g, '').replace(/\s+/g, ' ').trim();
      if (t.length < 10) return '';
      return t.slice(0, 400) + ', no text, no letters, no writing, empty space at the bottom';
    }).catch(function () { return ''; });
  }

  /* free Pollinations pictures carry a small "pollinations.ai" badge in the bottom
     right corner. Crop the bottom 7.5% off and stretch the rest back to the same
     size, so the picture is the one the user asked for and the badge is gone. */
  function stripBadge(src) {
    return new Promise(function (res) {
      var im = new Image();
      im.onload = function () {
        try {
          var w = im.naturalWidth || 1024, h = im.naturalHeight || 1024;
          var keep = Math.round(h * 0.925);
          var c = document.createElement('canvas');
          c.width = w; c.height = h;
          c.getContext('2d').drawImage(im, 0, 0, w, keep, 0, 0, w, h);
          res(c.toDataURL('image/jpeg', 0.92));
        } catch (e) { res(src); }
      };
      im.onerror = function () { res(src); };
      im.src = src;
    });
  }

  function pollImage(prompt) {
    var seed = Math.floor(Math.random() * 1e9);
    var url = 'https://image.pollinations.ai/prompt/' + encodeURIComponent(String(prompt || '').slice(0, 700)) +
      '?width=1024&height=1024&nologo=true&seed=' + seed;
    return fetch(url, { signal: withTimeout(120000) }).then(function (r) {
      if (!r.ok) {
        /* the free provider answers with how long to wait; carry that up so the
           caller can wait instead of telling the user it failed */
        return r.text().then(function (t) {
          var m = /(\d{1,3})\s*(?:s\b|sec|second)/i.exec(String(t || ''));
          var e = new Error('poll ' + r.status);
          if (r.status === 402 || r.status === 429) e.hint = Math.min(60, Math.max(5, m ? parseInt(m[1], 10) : 45));
          throw e;
        }, function () { throw new Error('poll ' + r.status); });
      }
      var ct = String((r.headers && r.headers.get && r.headers.get('content-type')) || '');
      if (ct.indexOf('image') !== 0) throw new Error('poll not image');
      return r.blob();
    }).then(function (blob) {
      if (!blob || blob.size < 3000) throw new Error('poll tiny');
      return new Promise(function (res, rej) {
        var fr = new FileReader();
        fr.onload = function () { res(String(fr.result)); };
        fr.onerror = function () { rej(new Error('poll read')); };
        fr.readAsDataURL(blob);
      });
    });
  }

  /* ---------------- Arabic words written on the picture ----------------
     The free image models cannot spell Arabic (they draw a mess of shapes), so when
     the user asks for words we make the picture without any writing and draw the
     words ourselves with the app's own Arabic font. */
  function arabicWords(t) {
    var s = String(t || '');
    var m = s.match(/["“”«»]([^"“”«»\n]{2,100})["“”«»]/);
    var w = m ? m[1] : '';
    if (!w) {
      var k = s.match(/(?:مكتوب|مكتوبة|مكتوب عليها|نص|كلمة|عبارة|عنوان|لافتة|بوستر|بوست|شعار)[^:：«»"“”]{0,14}[:：]?\s*([^,،.\n]{2,100})/);
      if (k) w = k[1];
    }
    w = String(w || '').replace(/\s+/g, ' ').trim();
    if (!w || !hasArabic(w)) return '';
    var parts = w.split(' ');
    if (parts.length > 14) w = parts.slice(0, 14).join(' ');
    if (w.length > 90) w = w.slice(0, 90).replace(/\s+\S*$/, '');
    return w;
  }

  function drawWords(src, words) {
    return new Promise(function (res) {
      var go = function () {
        var im = new Image();
        im.onload = function () {
          try {
            var w = im.naturalWidth || 1024, h = im.naturalHeight || 1024;
            var c = document.createElement('canvas'); c.width = w; c.height = h;
            var x = c.getContext('2d');
            x.drawImage(im, 0, 0, w, h);
            var maxW = w * 0.86, parts = words.split(' ');
            var fs = Math.max(18, Math.round(w * 0.085)), lines = [], line = '', guard = 0;
            /* every word the user asked for stays on the picture: shrink the
               writing instead of cutting the sentence short */
            while (guard++ < 12) {
              x.font = '700 ' + fs + 'px "PlexArabic","Noto Sans Arabic","Noto Naskh Arabic",sans-serif';
              lines = []; line = '';
              for (var i = 0; i < parts.length; i++) {
                var tryLine = line ? line + ' ' + parts[i] : parts[i];
                if (x.measureText(tryLine).width > maxW && line) { lines.push(line); line = parts[i]; }
                else line = tryLine;
              }
              if (line) lines.push(line);
              if (lines.length <= 3 || fs <= 14) break;
              fs = Math.max(14, Math.round(fs * 0.86));
            }
            var font = '700 ' + fs + 'px "PlexArabic","Noto Sans Arabic","Noto Naskh Arabic",sans-serif';
            var lh = fs * 1.35, blockH = lh * lines.length;
            var cy = h - blockH / 2 - Math.round(h * 0.10);
            var pad = Math.round(fs * 0.5);
            x.fillStyle = 'rgba(0,0,0,0.42)';
            x.fillRect(0, cy - blockH / 2 - pad, w, blockH + pad * 2);
            x.textAlign = 'center'; x.textBaseline = 'middle';
            x.font = font; x.fillStyle = '#fff';
            x.shadowColor = 'rgba(0,0,0,0.55)'; x.shadowBlur = Math.round(fs * 0.18);
            for (var j = 0; j < lines.length; j++) {
              x.fillText(lines[j], w / 2, cy - blockH / 2 + lh * (j + 0.5));
            }
            res(c.toDataURL('image/jpeg', 0.92));
          } catch (e) { res(src); }
        };
        im.onerror = function () { res(src); };
        im.src = src;
      };
      /* the words must be drawn with the real font, not a fallback square */
      try {
        if (document.fonts && document.fonts.load) {
          document.fonts.load('700 40px PlexArabic').then(go, go);
          return;
        }
      } catch (e) {}
      go();
    });
  }

  function imageCaption(q) {
    var base = 'الصورة اللي طلبتها: ' + q;
    if (/لوجو|شعار|اسمه|اسمها|بالعربي|بالعربية|خط عربي|نص/.test(String(q || ''))) {
      base += ' · لو محتاج كتابة جوه الصورة، الحروف العربية بتطلع مشوّشة من الموديلات المجانية، فالأفضل تكتبها فوقها بنفسك.';
    }
    return base;
  }

  var lastImageVia = '';
  /* a provider that just failed is skipped for a few minutes instead of costing seconds every time */
  var IMG_DOWN = {};
  function imgHealthy(id) { return !(IMG_DOWN[id] && IMG_DOWN[id] > Date.now()); }
  function imgMarkDown(id, mins) { IMG_DOWN[id] = Date.now() + (mins || 5) * 60000; }
  function imgMarkUp(id) { delete IMG_DOWN[id]; }

  function imageChain(prompt, onStage) {
    var stage = onStage || function () {};
    if (!imgHealthy('worker')) return imageChainPoll(prompt, stage, 'worker down');
    return srvImage(prompt)
      .then(function (o) {
        imgMarkUp('worker'); lastImageVia = 'workers-ai';
        var raw = o && o.src ? o.src : o;
        return /pollinations/i.test(String((o && o.model) || '')) ? stripBadge(raw) : raw;
      })
      .catch(function (e1) {
        var msg1 = String((e1 && e1.message) || e1);
        /* a blip is not a dead provider: try the worker once more before giving up on it */
        var transient = /image http 5|image http 0|image empty|network|fetch|abort/i.test(msg1);
        if (transient) {
          stage('بحاول تاني…');
          return new Promise(function (r) { setTimeout(r, 900); }).then(function () { return srvImage(prompt); })
            .then(function (o) {
              imgMarkUp('worker'); lastImageVia = 'workers-ai';
              var raw = o && o.src ? o.src : o;
              return /pollinations/i.test(String((o && o.model) || '')) ? stripBadge(raw) : raw;
            })
            .catch(function (e1b) {
              imgMarkDown('worker', 3);
              stage('المزوّد الأول مشغول — بجرّب مزوّد تاني…');
              return imageChainPoll(prompt, stage, String((e1b && e1b.message) || e1b));
            });
        }
        imgMarkDown('worker', 3);
        stage('المزوّد الأول مشغول — بجرّب مزوّد تاني…');
        return imageChainPoll(prompt, stage, msg1);
      });
  }

  function imageChainPoll(prompt, stage, firstErr) {
    if (!imgHealthy('pollinations')) {
      var err0 = new Error('IMAGE_FAILED');
      err0.first = firstErr; err0.second = 'pollinations cooling down';
      return Promise.reject(err0);
    }
    return expandPromptForImage(prompt).then(function (en) {
      return pollImage(en).catch(function () {
        return new Promise(function (r) { setTimeout(r, 1800); }).then(function () { return pollImage(en); });
      }).catch(function (e2) {
        /* rate-limited: the free tier allows one picture every N seconds, so wait
           that out once rather than showing a failure for a picture we can make */
        if (e2 && e2.hint) {
          var s = e2.hint;
          stage('الصور المجانية مسموح بيها صورة كل ' + toAr(s) + ' ثانية — بستنى ' + toAr(s) + ' ثانية…');
          return new Promise(function (r) { setTimeout(r, s * 1000); }).then(function () { return pollImage(en); });
        }
        throw e2;
      }).then(function (src) {
        imgMarkUp('pollinations'); lastImageVia = 'pollinations';
        return stripBadge(src);
      });
    }).catch(function (e2) {
      imgMarkDown('pollinations', 3);
      var err = new Error('IMAGE_FAILED');
      err.first = firstErr;
      err.second = String((e2 && e2.message) || e2);
      throw err;
    });
  }

  function saveImage(url, prompt) {
    fetch(url).then(function (r) { return r.blob(); }).then(function (b) {
      var fr = new FileReader();
      fr.onload = function () {
        var data = String(fr.result);
        if (N && N.saveImage) {
          N.saveImage(data, 'chatxm-' + Date.now());
          toast('اتحفظت في صور الجهاز');
        } else {
          var a = document.createElement('a'); a.href = data; a.download = 'chatxm-' + Date.now() + '.jpg'; a.click();
          toast('اتحفظت');
        }
      };
      fr.readAsDataURL(b);
    }).catch(function () { toast('مش قادر أحفظ الصورة.'); });
  }

  /* =========================================================
     RENDER: settings
     ========================================================= */
  function renderMore() {
    renderFavs();
    var n1 = $('#set-name'), n2 = $('#set-instr'), n3 = $('#set-tts'), n4 = $('#set-egy'), n5 = $('#about-mode');
    if (n1) n1.value = S.name || '';
    if (n2) n2.value = S.instr || '';
    if (n3) n3.checked = !!S.tts;
    if (n4) n4.checked = !!S.egy;
    /* the switches must show the saved state, not a default */
    $$('.row-toggle input').forEach(function (cb) {
      var sw = cb.closest('.switch');
      if (sw) sw.classList.toggle('on', !!cb.checked);
    });
    paintRate();
    paintMemCap();
    if (n5) n5.textContent = 'الوضع: مجاني بالكامل — محادثة وصور وقراءة صور وملفات. مفيش مفتاح ولا اشتراك.';
  }

  /* =========================================================
     SHEETS / FAVS
     ========================================================= */
  function openSheet(view) {
    var mask = $('#sheet-mask'); if (!mask) return;
    $$('.sheet-view').forEach(function (v) { v.classList.toggle('on', v.getAttribute('data-view') === (view || 'menu')); });
    if (view === 'saved') renderFavs();
    if (view === 'chats') renderChats();
    if (view === 'files') renderFiles();
    if (view === 'settings') renderMore();
    if (view === 'model') renderModelList();
    if (view === 'memory') renderMemory();
    if (view === 'about') { var a = $('#about-mode'); if (a) a.textContent = 'الوضع: مجاني بالكامل — مفيش مفتاح ولا اشتراك ولا دفع.'; }
    mask.classList.add('on');
  }
  /* ---------------- search inside the conversation ---------------- */
  var FIND = { open: false, q: '', hits: [], at: -1, scope: 'chat' };
  function normText(t) {
    return String(t || '').toLowerCase()
      .replace(/[\u064B-\u0652\u0670]/g, '')
      .replace(/[\u0622\u0623\u0625\u0671]/g, '\u0627')
      .replace(/\u0649/g, '\u064A')
      .replace(/\u0629/g, '\u0647')
      .replace(/\s+/g, ' ');
  }
  function findAllChats(q) {
    var out = [];
    CHATS.forEach(function (c) {
      (c.msgs || []).forEach(function (m, i) {
        if (normText(m.c).indexOf(q) >= 0 || (m.desc && normText(m.desc).indexOf(q) >= 0)) {
          out.push({ id: c.id, title: c.title || 'محادثة', i: i, r: m.r, text: String(m.c || '') || ('صورة: ' + m.desc) });
        }
      });
    });
    return out;
  }
  function renderFindResults(rows) {
    var panel = $('#find-results'); if (!panel) return;
    if (FIND.scope !== 'all' || !FIND.q) { panel.hidden = true; panel.innerHTML = ''; return; }
    panel.hidden = false;
    panel.innerHTML = '';
    if (!rows.length) { panel.innerHTML = '<div class="fr-empty">مفيش نتايج في المحادثات</div>'; return; }
    rows.slice(0, 40).forEach(function (r) {
      var b = document.createElement('button');
      b.className = 'fr-item';
      var t = document.createElement('b'); t.textContent = r.title + (r.r === 'user' ? ' · أنت' : ' · CHAT XM');
      var sp = document.createElement('span');
      sp.textContent = r.text.replace(/\s+/g, ' ').slice(0, 90);
      b.appendChild(t); b.appendChild(sp);
      b.onclick = function () {
        var at = FIND.q;
        closeFind();
        openChat(r.id, r.i);
        FIND.q = at;
      };
      panel.appendChild(b);
    });
  }
  function clearMarks() {
    $$('#msgs mark.hit-word').forEach(function (m) {
      var t = document.createTextNode(m.textContent);
      if (m.parentNode) m.parentNode.replaceChild(t, m);
    });
  }
  function highlightHits(qRaw) {
    var q = String(qRaw || '').trim().toLowerCase();
    if (!q) return;
    $$('#msgs .msg.hit .bubble').forEach(function (root) {
      var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
      var nodes = [];
      while (walker.nextNode()) nodes.push(walker.currentNode);
      nodes.forEach(function (tn) {
        var p = tn.parentNode;
        if (!p || /^(SCRIPT|STYLE|MARK)$/.test(p.nodeName)) return;
        if (p.closest && p.closest('pre, code')) return;
        var raw = tn.nodeValue || '';
        var low = raw.toLowerCase();
        var at = low.indexOf(q);
        if (at < 0) return;
        var frag = document.createDocumentFragment();
        var last = 0;
        while (at >= 0) {
          if (at > last) frag.appendChild(document.createTextNode(raw.slice(last, at)));
          var mk = document.createElement('mark');
          mk.className = 'hit-word';
          mk.textContent = raw.slice(at, at + q.length);
          frag.appendChild(mk);
          last = at + q.length;
          at = low.indexOf(q, last);
        }
        if (last < raw.length) frag.appendChild(document.createTextNode(raw.slice(last)));
        p.replaceChild(frag, tn);
      });
    });
  }
  function findPaint() {
    var box = $('#msgs'); if (!box) return;
    clearMarks();
    $$('#msgs .msg').forEach(function (m) { m.classList.remove('hit', 'hit-now'); });
    var q = normText(FIND.q);
    var cnt = $('#find-count');
    var sc = $('#find-scope');
    if (sc) {
      sc.textContent = FIND.scope === 'all' ? 'كل المحادثات' : 'في المحادثة';
      sc.classList.toggle('on', FIND.scope === 'all');
    }
    var pv0 = $('#find-prev'), nx0 = $('#find-next');
    if (pv0) pv0.style.display = FIND.scope === 'all' ? 'none' : 'inline-flex';
    if (nx0) nx0.style.display = FIND.scope === 'all' ? 'none' : 'inline-flex';
    if (!q) { if (cnt) cnt.textContent = '0'; renderFindResults([]); return; }
    if (FIND.scope === 'all') {
      var rows = findAllChats(q);
      if (cnt) cnt.textContent = rows.length ? toAr(rows.length) : '0';
      renderFindResults(rows);
      return;
    }
    renderFindResults([]);
    FIND.hits = [];
    var c = ensureChat();
    c.msgs.forEach(function (m, i) { if (normText(m.c).indexOf(q) >= 0 || (m.desc && normText(m.desc).indexOf(q) >= 0)) FIND.hits.push(i); });
    FIND.hits.forEach(function (i) {
      var el = box.querySelector('.msg[data-i="' + i + '"]');
      if (el) el.classList.add('hit');
    });
    if (cnt) cnt.textContent = FIND.hits.length ? toAr(FIND.at >= 0 ? FIND.at + 1 : 1) + '/' + toAr(FIND.hits.length) : '0';
    if (FIND.hits.length && FIND.at < 0) FIND.at = 0;
    highlightHits(FIND.q);
    findScroll();
  }
  function findScroll() {
    if (FIND.at < 0 || !FIND.hits.length) return;
    var box = $('#msgs');
    var el = box && box.querySelector('.msg[data-i="' + FIND.hits[FIND.at] + '"]');
    $$('#msgs .msg.hit-now').forEach(function (m) { m.classList.remove('hit-now'); });
    if (!el) return;
    el.classList.add('hit-now');
    var top = el.offsetTop - box.clientHeight / 3;
    box.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
  }
  function findStep(dir) {
    if (!FIND.hits.length) return;
    FIND.at = (FIND.at + dir + FIND.hits.length) % FIND.hits.length;
    var cnt = $('#find-count');
    if (cnt) cnt.textContent = toAr(FIND.at + 1) + '/' + toAr(FIND.hits.length);
    findScroll();
  }
  function openFind() {
    var bar = $('#find-bar'); if (!bar) return;
    FIND.open = true; bar.hidden = false;
    var inp = $('#find-input');
    if (inp) {
      inp.value = FIND.q || '';
      inp.oninput = function () { FIND.q = inp.value; FIND.at = -1; findPaint(); };
      inp.onkeydown = function (e) { if (e.key === 'Enter') { e.preventDefault(); findStep(1); } };
      setTimeout(function () { inp.focus(); }, 60);
    }
    var sc2 = $('#find-scope');
    if (sc2) sc2.onclick = function () { FIND.scope = FIND.scope === 'all' ? 'chat' : 'all'; FIND.at = -1; findPaint(); };
    var nx = $('#find-next'); if (nx) nx.onclick = function () { findStep(1); };
    var pv = $('#find-prev'); if (pv) pv.onclick = function () { findStep(-1); };
    var cl = $('#find-close'); if (cl) cl.onclick = closeFind;
    findPaint();
  }
  function closeFind() {
    var bar = $('#find-bar'); if (bar) bar.hidden = true;
    var rp = $('#find-results'); if (rp) { rp.hidden = true; rp.innerHTML = ''; }
    FIND.open = false; FIND.q = ''; FIND.hits = []; FIND.at = -1;
    clearMarks();
    $$('#msgs .msg').forEach(function (m) { m.classList.remove('hit', 'hit-now'); });
  }

  /* ---------------- long press a bubble to copy it ---------------- */
  var LP = { t: 0 };
  function wireLongPress() {
    var box = $('#msgs');
    if (!box || box.getAttribute('data-lp') === '1') return;
    box.setAttribute('data-lp', '1');
    function start(e) {
      var b = e.target.closest ? e.target.closest('.msg .bubble') : null;
      if (!b) return;
      var msg = b.closest('.msg');
      var idx = msg ? parseInt(msg.getAttribute('data-i'), 10) : -1;
      clearTimeout(LP.t);
      LP.t = setTimeout(function () {
        var c = ensureChat();
        var m = c.msgs[idx];
        if (!m) return;
        copyText(readable(m.c)).then(function (ok) {
          toast(ok ? 'اتنسخت الرسالة' : 'مش قادر أنسخ لوحده.');
        });
        try { if (navigator.vibrate) navigator.vibrate(12); } catch (err) {}
      }, 550);
    }
    function stop() { clearTimeout(LP.t); }
    box.addEventListener('touchstart', start, { passive: true });
    box.addEventListener('touchend', stop);
    box.addEventListener('touchmove', stop, { passive: true });
    box.addEventListener('touchcancel', stop);
    box.addEventListener('mousedown', start);
    box.addEventListener('mouseup', stop);
    box.addEventListener('mouseleave', stop);
  }

  /* ---------------- pictures get a searchable description ---------------- */
  function indexImage(m, chat) {
    if (!m || !m.img || m.desc) return;
    var body = {
      model: 'xm-smart',
      messages: [
        { role: 'system', content: 'اوصف الصورة في سطرين بالعامية المصرية، واكتب أي كلام مكتوب فيها حرفيًا. مفيش مقدمات.' },
        { role: 'user', content: [
            { type: 'text', text: 'وصف الصورة دي وأي نص فيها:' },
            { type: 'image_url', image_url: { url: m.img } }
        ] }
      ]
    };
    postJson(srvBase() + '/v1/chat/completions', body).then(function (res) {
      var d = cleanText((res && res.text) || '').replace(/\s+/g, ' ').trim();
      if (!d) return;
      m.desc = d.slice(0, 400);
      save('xm.chats', CHATS);
      if (cur === chat) renderMsgs();
    }).catch(function () {});
  }

  /* ---------------- pinned messages ---------------- */
  function renderPins() {
    var bar = $('#pin-bar'); if (!bar) return;
    var c = ensureChat();
    var pins = [];
    (c.msgs || []).forEach(function (m, i) { if (m && m.pin) pins.push({ m: m, i: i }); });
    if (!pins.length) { bar.hidden = true; bar.innerHTML = ''; return; }
    bar.hidden = false;
    bar.innerHTML = '<span class="pin-t">مثبّت</span>';
    pins.forEach(function (p) {
      var b = document.createElement('button');
      b.className = 'pin-chip';
      b.textContent = String(p.m.c || '').replace(/\s+/g, ' ').slice(0, 30) || 'رسالة';
      b.onclick = function () { jumpToMsg(p.i); };
      bar.appendChild(b);
    });
  }
  function jumpToMsg(i) {
    var box = $('#msgs'); if (!box) return;
    var node = box.querySelector('.msg[data-i="' + i + '"]');
    if (!node) return;
    node.scrollIntoView({ block: 'center' });
    node.classList.add('flash');
    setTimeout(function () { node.classList.remove('flash'); }, 2200);
  }
  function togglePin(idx) {
    var c = ensureChat();
    var m = c.msgs[idx];
    if (!m) { toast('مش لاقي الرسالة دي.'); return; }
    m.pin = !m.pin;
    save('xm.chats', CHATS);
    renderPins();
    toast(m.pin ? 'اتثبتت فوق' : 'اتشالت من المثبتات');
  }

  /* ---------------- the conversation as one long picture ---------------- */
  function wrapCanvas(ctx, text, maxW) {
    var out = [];
    String(text || '').replace(/\r/g, '').split('\n').forEach(function (para) {
      var ws = para.split(/\s+/).filter(Boolean);
      if (!ws.length) { out.push(''); return; }
      var line = '';
      ws.forEach(function (w) {
        var t = line ? line + ' ' + w : w;
        if (ctx.measureText(t).width > maxW && line) { out.push(line); line = w; }
        else line = t;
      });
      if (line) out.push(line);
    });
    return out.length ? out : [''];
  }
  function roundRect(g, x, y, w, h, r) {
    g.beginPath();
    g.moveTo(x + r, y);
    g.lineTo(x + w - r, y);
    g.quadraticCurveTo(x + w, y, x + w, y + r);
    g.lineTo(x + w, y + h - r);
    g.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    g.lineTo(x + r, y + h);
    g.quadraticCurveTo(x, y + h, x, y + h - r);
    g.lineTo(x, y + r);
    g.quadraticCurveTo(x, y, x + r, y);
    g.closePath();
  }
  function chatImageUrl() {
    var c = ensureChat();
    var W = 1080, pad = 44, fs = 30, lh = 48, bpad = 24, gap = 22;
    var font = '400 ' + fs + 'px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    var msgs = (c.msgs || []).slice(-80);
    if (!msgs.length) return null;
    var maxBubble = W - pad * 2 - 140;
    var cv = document.createElement('canvas');
    var ctx = cv.getContext('2d');
    ctx.font = font;
    var items = [];
    msgs.forEach(function (m) {
      var txt = String(m.c || '').replace(/\s+/g, ' ').trim();
      if (!txt) txt = m.img ? '[صورة]' : '';
      var lines = wrapCanvas(ctx, txt, maxBubble - bpad * 2);
      var tw = 0;
      lines.forEach(function (L) { tw = Math.max(tw, ctx.measureText(L).width); });
      var bw = Math.min(maxBubble, Math.max(120, tw + bpad * 2));
      var bh = lines.length * lh + bpad * 2;
      items.push({ r: m.r, lines: lines, bw: bw, bh: bh });
    });
    var headerH = 170, footerH = 100;
    var H = headerH + footerH + pad;
    items.forEach(function (it) { H += it.bh + gap; });
    H = Math.min(Math.round(H), 12000);
    cv.width = W; cv.height = H;
    var g = cv.getContext('2d');
    g.fillStyle = '#0b0b0e'; g.fillRect(0, 0, W, H);
    g.direction = 'rtl'; g.textAlign = 'right';
    g.fillStyle = '#d4af37'; g.font = '700 44px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    g.fillText('CHAT XM', W - pad, 86);
    g.fillStyle = '#8b8b96'; g.font = '400 26px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    var nMsg = msgs.length;
    var msgWord = nMsg === 1 ? 'رسالة واحدة' : (nMsg === 2 ? 'رسالتين' : (nMsg <= 10 ? nMsg + ' رسائل' : nMsg + ' رسالة'));
    var sub = (c.title || 'محادثة') + ' · ' + msgWord;
    g.fillText(sub, W - pad, 128);
    var y = headerH;
    g.font = font;
    items.forEach(function (it) {
      if (y + it.bh > H - footerH) return;
      var x = it.r === 'user' ? (W - pad - it.bw) : pad;
      roundRect(g, x, y, it.bw, it.bh, 24);
      g.fillStyle = it.r === 'user' ? '#2a2216' : '#17171d';
      g.fill();
      g.fillStyle = it.r === 'user' ? '#f2e4c0' : '#e9e9f0';
      var tx = x + it.bw - bpad;
      it.lines.forEach(function (L, i) {
        g.fillText(L, tx, y + bpad + lh * i + fs * 0.82);
      });
      y += it.bh + gap;
    });
    g.fillStyle = '#6f6f7a'; g.font = '400 24px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';
    g.fillText('اتعمل بـ CHAT XM', W - pad, H - 40);
    return cv.toDataURL('image/jpeg', 0.92);
  }
  function saveChatImage() {
    var url = null;
    try { url = chatImageUrl(); } catch (e) { url = null; }
    if (!url) { exportNote('مفيش رسايل أصلاً.'); return; }
    var name = exportName('');
    if (N && N.saveImage) {
      try { N.saveImage(url, name); exportNote('اتحفظت في صور الجهاز.'); return; } catch (e) {}
    }
    try {
      var a = document.createElement('a');
      a.href = url; a.download = name + '.jpg'; a.click();
      exportNote('اتحفظت الصورة.');
    } catch (e) { exportNote('مش قادر أحفظ الصورة.'); }
  }
  function shareChatImage() {
    var url = null;
    try { url = chatImageUrl(); } catch (e) { url = null; }
    if (!url) { exportNote('مفيش رسايل أصلاً.'); return; }
    var name = exportName('.jpg');
    if (N && N.shareImage) {
      try { N.shareImage(url, name); exportNote('اختار التطبيق اللي هتبعت له الصورة.'); return; } catch (e) {}
    }
    shareImage(url, name);
    exportNote('الصورة جاهزة للمشاركة.');
  }

  /* ---------------- export the conversation ---------------- */
  function chatToText(c) {
    var lines = [];
    lines.push('CHAT XM — ' + (c.title || 'محادثة'));
    try { lines.push(new Date(c.ts || Date.now()).toLocaleString('ar-EG')); } catch (e) { lines.push(new Date(c.ts || Date.now()).toLocaleString()); }
    lines.push('--------------------------------');
    lines.push('');
    (c.msgs || []).forEach(function (m) {
      lines.push((m.r === 'user' ? 'أنا: ' : 'CHAT XM: ') + String(m.c == null ? '' : m.c).trim());
      lines.push('');
    });
    return lines.join('\n');
  }
  function exportName(ext) {
    var c = ensureChat();
    var t = String(c.title || 'chat').replace(/[^\w\u0600-\u06FF]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40);
    return 'chatxm-' + (t || 'chat') + ext;
  }
  function exportNote(msg) {
    var n = $('#exp-note'); if (n) n.textContent = msg || '';
  }
  function exportTxt() {
    var txt = chatToText(ensureChat());
    var name = exportName('.txt');
    if (N && N.saveFile) {
      window.__savedFile = function (r) { exportNote(r && r.ok ? 'اتحفظت في التنزيلات: ' + (r.path || name) : 'مش قادر أحفظ الملف.'); };
      N.saveFile(name, txt);
      return;
    }
    try {
      var a = document.createElement('a');
      a.href = 'data:text/plain;charset=utf-8,' + encodeURIComponent(txt);
      a.download = name; a.click();
      exportNote('اتحفظت في التنزيلات');
    } catch (e) { exportNote('مش قادر أحفظ الملف.'); }
  }
  function chatPrintHtml() {
    var c = ensureChat();
    var msgs = (c.msgs || []).slice(-200);
    var title = c.title || 'محادثة';
    var when = '';
    try { when = new Date(c.ts || Date.now()).toLocaleString('ar-EG'); } catch (e) { when = new Date(c.ts || Date.now()).toLocaleString(); }
    var rows = msgs.map(function (m) {
      var who = m.r === 'user' ? 'أنا' : 'CHAT XM';
      var body = String(m.c == null ? '' : m.c).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      if (!body && m.img) body = '[صورة]';
      return '<div class="m ' + (m.r === 'user' ? 'me' : 'ai') + '">' +
        '<div class="who">' + who + '</div>' +
        '<div class="txt">' + body.replace(/\n/g, '<br>') + '</div></div>';
    }).join('');
    return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">' +
      '<title>' + title.replace(/</g, '') + '</title><style>' +
      '@page { size: A4; margin: 16mm 14mm; }' +
      'body { font-family: "Segoe UI", Tahoma, Arial, sans-serif; color: #111; margin: 0; }' +
      '.head { border-bottom: 2px solid #c8a13a; padding-bottom: 10px; margin-bottom: 16px; }' +
      '.head h1 { font-size: 20px; margin: 0 0 4px; color: #8a6d1f; }' +
      '.head .sub { font-size: 11px; color: #666; }' +
      '.m { margin: 0 0 10px; padding: 8px 12px; border-radius: 10px; page-break-inside: avoid; }' +
      '.m.me { background: #fbf3dd; border: 1px solid #ecdcae; }' +
      '.m.ai { background: #f5f5f7; border: 1px solid #e4e4ea; }' +
      '.m .who { font-size: 10px; color: #8a6d1f; margin-bottom: 3px; font-weight: 700; }' +
      '.m .txt { font-size: 12.5px; line-height: 1.7; white-space: normal; word-wrap: break-word; }' +
      '.foot { margin-top: 18px; border-top: 1px solid #ddd; padding-top: 8px; font-size: 10px; color: #777; text-align: center; }' +
      '</style></head><body>' +
      '<div class="head"><h1>CHAT XM — ' + title + '</h1><div class="sub">' + when + ' · ' + msgs.length + ' رسالة</div></div>' +
      rows +
      '<div class="foot">اتعمل بـ CHAT XM</div>' +
      '</body></html>';
  }
  function exportPdfPrint() {
    var html = chatPrintHtml();
    if (N && N.printHtml) {
      try { N.printHtml(html); exportNote('اختار «حفظ كـPDF» من نافذة الطباعة.'); return; } catch (e) {}
    }
    exportPdf();
  }
  function exportPdf() {
    var txt = chatToText(ensureChat());
    var name = exportName('');
    if (N && N.savePdf) {
      window.__savedFile = function (r) { exportNote(r && r.ok ? 'اتحفظ الـPDF في التنزيلات: ' + (r.path || name + '.pdf') : 'مش قادر أطلع PDF.'); };
      N.savePdf(name, txt);
      return;
    }
    exportNote('تصدير PDF بيشتغل جوه تطبيق الأندرويد. من المتصفح استخدم «نص».');
  }
  function exportShare() {
    shareText(chatToText(ensureChat()));
    exportNote('اختار التطبيق اللي هتبعت له المحادثة.');
  }

  /* how many messages a long conversation draws at once */
  function memCap() {
    var n = Number(S.memCap);
    return (n === 40 || n === 150) ? n : 80;
  }

  /* bubble size: three steps, saved with the other settings */
  function applyBubble(b) {
    b = b === 's' || b === 'l' ? b : 'm';
    document.documentElement.setAttribute('data-bub', b);
    $$('#bubble-size .seg-b').forEach(function (x) {
      x.classList.toggle('on', x.getAttribute('data-bub') === b);
    });
  }

  /* text size: three steps, saved with the other settings */
  function applyFont(f) {
    f = f === 's' || f === 'l' ? f : 'm';
    document.documentElement.setAttribute('data-font', f);
    var exT = $('#exp-txt'); if (exT) exT.onclick = exportTxt;
    var exI = $('#exp-img'); if (exI) exI.onclick = shareChatImage;
    var exIS = $('#exp-imgsave'); if (exIS) exIS.onclick = saveChatImage;
    var archB = $('#btn-arch-toggle');
    if (archB) archB.onclick = function () { ARCH_VIEW = !ARCH_VIEW; renderChats(); };
    var exP = $('#exp-pdf'); if (exP) exP.onclick = exportPdfPrint;
    var exPD = $('#exp-pdfdl'); if (exPD) exPD.onclick = exportPdf;
    var exS = $('#exp-share'); if (exS) exS.onclick = exportShare;
    $$('#mem-cap .seg-b').forEach(function (b) {
      b.onclick = function () {
        S.memCap = Number(b.getAttribute('data-mem')) || 80;
        save('xm.settings', S);
        paintMemCap();
        renderMsgs();
        toast('عدد الرسايل في الذاكرة: ' + b.textContent);
      };
    });
    $$('#bubble-size .seg-b').forEach(function (b) {
      b.onclick = function () {
        S.bub = b.getAttribute('data-bub') || 'm';
        save('xm.settings', S);
        applyBubble(S.bub);
        toast('حجم الفقاعات: ' + b.textContent);
      };
    });
    $$('#theme-mode .seg-b').forEach(function (b) {
      b.onclick = function () {
        S.theme = b.getAttribute('data-theme-mode') || 'light';
        save('xm.settings', S);
        applyTheme(S.theme);
        toast('شكل التطبيق: ' + b.textContent);
      };
    });
    wireLongPress();
    $$('#font-size .seg-b').forEach(function (b) {
      b.classList.toggle('on', b.getAttribute('data-font') === f);
    });
  }
  function paintMemCap() {
    var cap = memCap();
    $$('#mem-cap .seg-b').forEach(function (b) {
      b.classList.toggle('on', Number(b.getAttribute('data-mem')) === cap);
    });
  }
  function paintRate() {
    var r = Number(S.ttsRate) || 1;
    $$('#tts-rate .seg-b').forEach(function (b) {
      b.classList.toggle('on', Math.abs(Number(b.getAttribute('data-rate')) - r) < 0.01);
    });
  }
  function renderFacts() {
    var box = $('#mem-facts'); if (!box) return;
    box.innerHTML = '';
    if (!FACTS.length) {
      box.innerHTML = '<div class="empty">لسه مفيش حاجة. لما تقولي حاجة عن نفسك (اسمك، شغلك، اهتماماتك) هفتكرها لوحدي.</div>';
      return;
    }
    FACTS.slice().reverse().forEach(function (f) {
      var d = document.createElement('div');
      d.className = 'fact';
      var t = document.createElement('div'); t.className = 'fact-t';
      var k = document.createElement('b'); k.textContent = f.k;
      var v = document.createElement('span'); v.textContent = f.v;
      t.appendChild(k); t.appendChild(v);
      var del = document.createElement('button');
      del.className = 'x';
      setIco(del, ICO.x, 'امسح');
      del.onclick = function () {
        var gone = f, at = FACTS.indexOf(f);
        FACTS = FACTS.filter(function (x) { return x.id !== f.id; });
        save('xm.facts', FACTS); renderFacts();
        toastAction('اتمسحت من الذاكرة', 'رجّع', function () {
          FACTS.splice(Math.max(0, at), 0, gone); save('xm.facts', FACTS); renderFacts();
        });
      };
      d.appendChild(t); d.appendChild(del);
      box.appendChild(d);
    });
  }

  function renderMemory() {
    renderFacts();
    var box = $('#mem-body'); if (!box) return;
    var c = ensureChat();
    var sum = (c && c.sum) ? String(c.sum).trim() : '';
    box.className = 'mem-body' + (sum ? '' : ' empty');
    box.textContent = sum || 'لسه مفيش ذاكرة للمحادثة دي. بتتكوّن لوحدها لما المحادثة تطول شوية.';
    var b = $('#mem-clear'); if (b) b.hidden = !sum;
  }
  function closeSheets() { $$('.sheet-mask').forEach(function (m) { m.classList.remove('on'); }); }

  function addFav(text) {
    FAVS.unshift({ id: uid(), t: text, ts: Date.now() });
    if (FAVS.length > 100) FAVS.pop();
    save('xm.favs', FAVS);
    toast('اتحفظ في المفضلة');
  }
  function renderFavs() {
    var box = $('#fav-list'); if (!box) return;
    box.innerHTML = '';
    if (!FAVS.length) { box.innerHTML = '<div class="empty">مفيش محفوظات.<br>اضغط "حفظ" تحت أي رد.</div>'; return; }
    FAVS.forEach(function (f) {
      var d = document.createElement('div'); d.className = 'item';
      d.innerHTML = '<div class="ii">' + ICO.star + '</div><div class="it"><div class="d" style="max-height:70px">' + esc(plain(f.t).slice(0, 180)) + '</div></div>';
      var del = document.createElement('button'); del.className = 'x'; setIco(del, ICO.x, 'حذف');
      del.onclick = function () {
        var gone = f, at = FAVS.indexOf(f);
        FAVS = FAVS.filter(function (x) { return x.id !== f.id; });
        save('xm.favs', FAVS); renderFavs();
        toastAction('اتشالت من المحفوظات', 'رجّع', function () {
          FAVS.splice(Math.max(0, at), 0, gone); save('xm.favs', FAVS); renderFavs(); toast('رجعت تاني');
        });
      };
      d.appendChild(del); box.appendChild(d);
    });
  }

  /* =========================================================
     BACKUP  (export / import the conversations as one file)
     ========================================================= */
  function backupText() {
    var obj = {
      app: 'chatxm', v: 1, at: Date.now(),
      chats: CHATS, favs: FAVS,
      settings: {
        name: S.name || '', instr: S.instr || '', tts: !!S.tts,
        egy: !!S.egy, theme: S.theme || 'dark', model: S.model || 'xm-smart'
      }
    };
    return JSON.stringify(obj);
  }
  function backupName() {
    var d = new Date();
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return 'chatxm-backup-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + '.json';
  }
  function exportBackup() {
    var txt = backupText();
    var name = backupName();
    if (N && N.saveFile) {
      try { N.saveFile(name, txt); return; } catch (e) {}
    }
    try {
      var blob = new Blob([txt], { type: 'application/json' });
      var a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { try { URL.revokeObjectURL(a.href); } catch (e) {} }, 4000);
      toast('النسخة اتحفظت');
    } catch (e) {
      shareText(txt);
    }
  }
  function importBackup(text) {
    var obj = null;
    try { obj = JSON.parse(text); } catch (e) { obj = null; }
    if (!obj || !obj.chats || !obj.chats.length) { toast('الملف ده مش نسخة من محادثات Chat Xm.'); return 0; }
    var have = {};
    CHATS.forEach(function (c) { have[c.id] = 1; });
    var added = 0;
    obj.chats.forEach(function (c) {
      if (!c || !c.id || !c.msgs || !c.msgs.length) return;
      if (have[c.id]) return;
      have[c.id] = 1;
      CHATS.push(c);
      added++;
    });
    if (obj.settings) {
      if (!S.name && obj.settings.name) S.name = obj.settings.name;
      if (!S.instr && obj.settings.instr) S.instr = obj.settings.instr;
    }
    if (Array.isArray(obj.favs)) {
      var fh = {};
      FAVS.forEach(function (f) { fh[f.id] = 1; });
      obj.favs.forEach(function (f) { if (f && f.id && !fh[f.id]) { fh[f.id] = 1; FAVS.push(f); } });
    }
    CHATS.sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
    save('xm.chats', CHATS); save('xm.favs', FAVS); save('xm.settings', S);
    cur = null; ensureChat();
    renderMsgs(); renderChats();
    toast(added ? ('رجعت ' + toAr(added) + ' محادثة') : 'محادثاتك موجودة بالفعل');
    return added;
  }
  function pickBackup() {
    var el = $('#import-input');
    if (el) { el.value = ''; el.click(); }
  }
  window.__savedFile = function (o) {
    var note = $('#bk-note');
    var ok = !!(o && o.ok);
    if (note) {
      note.className = 'bk-note on';
      note.textContent = ok ? 'النسخة اتحفظت في مجلد التنزيلات: ' + (o.path || 'ChatXm') : 'مش قادر أحفظ الملف. جرّب تاني.';
    }
    toast(ok ? 'النسخة اتحفظت في التنزيلات' : 'مش قادر أحفظ الملف');
  };

  /* =========================================================
     WIRING
     ========================================================= */
  function autoGrow() {
    var t = $('#input'); t.style.height = 'auto';
    t.style.height = Math.min(t.scrollHeight, 120) + 'px';
  }

  /* one tiny GET so the TLS session to the worker is already open when the first message goes out */
  var WARMED = false;
  function warmConnection() {
    if (WARMED) return; WARMED = true;
    try {
      fetch(srvBase() + '/health', { method: 'GET', cache: 'no-store' }).catch(function () {});
    } catch (e) {}
  }

  function boot() {
    applyTheme(S.theme || 'dark');
    /* the socket to the worker is opened while the splash is still showing */
    warmConnection();

    var menu = $('#btn-menu'); if (menu) menu.onclick = function () { openSheet('menu'); };
    var nw = $('#btn-newchat'); if (nw) nw.onclick = function () { newChat(); };
    var fab = $('#btn-newfab'); if (fab) fab.onclick = function () { newChat(); };
    /* the shortcut works from any screen or sheet */
    document.addEventListener('keydown', function (e) {
      var k = (e.key || '').toLowerCase();
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && k === 'n') { e.preventDefault(); closeSheets(); newChat(); return; }
      if (e.altKey && !e.ctrlKey && !e.metaKey && k === 'n') { e.preventDefault(); closeSheets(); newChat(); }
    });
    var sendBtn = $('#btn-send'); if (sendBtn) sendBtn.onclick = function () {
      if (busy) { stopGeneration(); toast('وقفت التوليد.'); return; }
      var v = $('#input').value;
      if ((v && v.trim()) || PENDING_IMGS.length) send(v);
      else toast('اكتب رسالتك الأول، أو اضغط المايك واتكلم.');
    };
    $$('#ce-chips .ce-chip').forEach(function (b) {
      b.onclick = function () {
        var t = $('#input'); if (!t) return;
        t.value = b.getAttribute('data-p') || b.textContent;
        autoGrow();
        t.focus();
        var sb = $('#btn-send'); if (sb) sb.classList.remove('dim');
      };
    });
    var tb = $('#to-bottom');
    if (tb) {
      tb.onclick = function () { scrollDown(); tb.hidden = true; };
      var mb = $('#msgs');
      if (mb) mb.addEventListener('scroll', syncJumps, { passive: true });
    }
    var stb = $('#to-start');
    if (stb) stb.onclick = function () {
      var c = ensureChat();
      if (!SHOW_ALL[c.id] && c.msgs.length > MSG_CAP) { SHOW_ALL[c.id] = true; renderMsgs(); }
      var mb2 = $('#msgs'); if (mb2) mb2.scrollTop = 0;
      syncJumps();
    };
    var mbtn = $('#btn-model'); if (mbtn) mbtn.onclick = function () { openSheet('model'); };
    var ldl = $('#local-dl');
    if (ldl) ldl.onclick = function () { var N3 = localBridge(); if (!N3) { toast('النموذج المحلي بيشتغل جوه التطبيق على الموبايل بس.'); return; } refreshLocal(); if (LOCAL.have) { toast('النموذج موجود بالفعل.'); return; } LOCAL.progress = 0; paintLocal(); N3.localDownload(); };
    var ldel = $('#local-del');
    if (ldel) ldel.onclick = function () { var N3 = localBridge(); if (!N3) return; toastAction('تمسح النموذج المحلي من الجهاز؟', 'امسح', function () { N3.localDelete(); LOCAL.have = false; LOCAL.running = false; paintLocal(); }); };
    refreshLocal(); paintLocal();
    if (LOCAL.have) localStart();
    $$('[data-close-sheet]').forEach(function (b) { b.onclick = closeSheets; });
    var mic = $('#btn-mic'); if (mic) mic.onclick = startVoice;
    var att = $('#btn-attach'); if (att) att.onclick = function () { var fi = $('#file-input'); if (fi) fi.click(); };

    var inp = $('#input');
    if (inp) {
      inp.addEventListener('input', function () {
        autoGrow();
        clearTimeout(DRAFT_T);
        DRAFT_T = setTimeout(function () {
          if (!cur) return;
          cur.draft = inp.value || '';
          save('xm.chats', CHATS);
        }, 400);
        var has = !!inp.value.trim();
        document.body.classList.toggle('has-text', has);
        var sb = $('#btn-send'); if (sb) sb.classList.toggle('dim', !has && !PENDING_IMGS.length);
      });
      inp.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter') return;
        /* on a phone keyboard Enter has to make a new line, like every chat app */
        var touch = true;
        try { touch = window.matchMedia('(pointer: coarse)').matches || ('ontouchstart' in window); } catch (er) {}
        if (e.ctrlKey || e.metaKey) { e.preventDefault(); send(inp.value); return; }
        if (e.shiftKey || touch) return;
        e.preventDefault();
        send(inp.value);
      });
    }

    /* a draft typed before he closed the app comes back */
    try {
      var cd = ensureChat();
      if (cd && cd.draft && inp && !inp.value) {
        inp.value = cd.draft;
        autoGrow();
        document.body.classList.toggle('has-text', !!inp.value.trim());
      }
    } catch (e) {}

    var mask = $('#sheet-mask');
    if (mask) mask.onclick = function (e) { if (e.target === mask) closeSheets(); };
    $$('[data-back-sheet]').forEach(function (b) { b.onclick = function () { openSheet(b.getAttribute('data-back-sheet')); }; });
    $$('.menu-item').forEach(function (b) {
      b.onclick = function () {
        var a = b.getAttribute('data-act');
        if (a === 'newchat') { closeSheets(); newChat(); return; }
        if (a === 'theme') { toggleTheme(); return; }
        if (a === 'chats') { openSheet('chats'); return; }
        if (a === 'saved') { openSheet('saved'); return; }
        if (a === 'files') { openSheet('files'); return; }
        if (a === 'memory') { openSheet('memory'); return; }
        if (a === 'settings') { openSheet('settings'); return; }
        if (a === 'about') { openSheet('about'); return; }
        if (a === 'find') { closeSheets(); openFind(); return; }
        if (a === 'export') { closeSheets(); openSheet('export'); var et = $('#exp-title'); if (et) et.textContent = (ensureChat().title || 'محادثة'); exportNote(''); return; }
      };
    });

    var cs = $('#chat-search');
    if (cs) cs.oninput = function () { renderChats(cs.value); };

    var bx = $('#btn-export'); if (bx) bx.onclick = exportBackup;
    var bi = $('#btn-import'); if (bi) bi.onclick = pickBackup;
    var ii2 = $('#import-input');
    if (ii2) ii2.onchange = function (e) {
      var f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!f) return;
      var rd = new FileReader();
      rd.onload = function () { importBackup(String(rd.result || '')); };
      rd.onerror = function () { toast('مش قادر أقرا الملف.'); };
      rd.readAsText(f);
    };

    var fi = $('#file-input');
    if (fi) fi.onchange = function (e) { var f = e.target.files[0]; e.target.value = ''; if (f) addFile(f); };
    var ii = $('#img-input');
    if (ii) ii.onchange = function (e) {
      var f = e.target.files[0]; e.target.value = '';
      if (f) readImageFile(f);
    };

    var imgBtn = $('#btn-img');
    if (imgBtn) imgBtn.onclick = function () {
      /* a photo icon means two things here: attach a photo, or describe one to make */
      actionSheet('الصورة', [
        { label: 'صورة من الجهاز', icon: ICO.photo, fn: function () { var ii = $('#img-input'); if (ii) ii.click(); } },
        { label: IMG_MODE ? 'إلغاء وضع وصف الصورة' : 'اوصف صورة وأنا أعملهالك', icon: ICO.star, fn: function () {
          setImgMode(!IMG_MODE);
          if (IMG_MODE) { toast('اوصف الصورة وأنا أعملهالك'); var t = $('#input'); if (t) t.focus(); }
        } }
      ]);
    };
    var imx = $('#imgmode-x');
    if (imx) imx.onclick = function () { setImgMode(false); };
    var pvx = $('#preview-x');
    if (pvx) pvx.onclick = function () { showPreview(null); };
    var pvs = $('#preview-send');
    if (pvs) pvs.onclick = function () { send($('#input').value || ''); };

    var msgs = $('#msgs');
    if (msgs) msgs.addEventListener('click', function (e) {
      var b = e.target.closest('.mini'); if (!b) return;
      var tools = b.parentNode;
      var txt = (tools && tools.dataset.text) || '';
      if (b.dataset.act === 'copy') {
        var clean = readable(txt);
        copyText(clean).then(function (ok) {
          if (!ok) { toast('مش قادر أنسخ لوحده — اضغط مطوّل على النص وانسخه.', 4500); return; }
          var old = b.innerHTML;
          b.classList.add('done');
          b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>اتنسخ';
          setTimeout(function () { b.classList.remove('done'); b.innerHTML = old; }, 1500);
        });
      } else if (b.dataset.act === 'more' && b.closest('.msg').classList.contains('me')) {
        var umsg = b.closest('.msg');
        var uIdx = umsg ? parseInt(umsg.dataset.i, 10) : -1;
        actionSheet('خيارات الرسالة', [
          { label: 'ابعت الرسالة تاني', icon: ICO.list, fn: function () { if (txt) send(txt); else toast('مفيش نص أبعته تاني.'); } },
          { label: (uIdx >= 0 && ensureChat().msgs[uIdx] && ensureChat().msgs[uIdx].pin) ? 'شيل التثبيت' : 'ثبّت الرسالة فوق', icon: ICO.pin, fn: function () { togglePin(uIdx); } },
          { label: 'امسح الرسالة', danger: true, icon: ICO.x, fn: function () {
            var uc = ensureChat();
            if (uIdx < 0 || !uc.msgs[uIdx]) { toast('مش لاقي الرسالة دي.'); return; }
            var ugone = uc.msgs[uIdx];
            uc.msgs.splice(uIdx, 1);
            save('xm.chats', CHATS); renderMsgs();
            toastAction('اتمسحت الرسالة', 'رجّع', function () { uc.msgs.splice(uIdx, 0, ugone); save('xm.chats', CHATS); renderMsgs(); });
          } }
        ]);
      } else if (b.dataset.act === 'more') {
        var mmsg = b.closest('.msg');
        var mIdx = mmsg ? parseInt(mmsg.dataset.i, 10) : -1;
        actionSheet('خيارات الرد', [
          { label: 'حفظ في المحفوظات', icon: ICO.star, fn: function () { addFav(txt); } },
          { label: (mIdx >= 0 && ensureChat().msgs[mIdx] && ensureChat().msgs[mIdx].pin) ? 'شيل التثبيت' : 'ثبّت الرسالة فوق', icon: ICO.pin, fn: function () { togglePin(mIdx); } },
          { label: 'مشاركة الرد', icon: ICO.bk, fn: function () { shareText(readable(txt)); } },
          { label: 'اعمل الرد تاني', icon: ICO.list, fn: function () { if (mIdx >= 0) regenerate(mIdx); else toast('مش لاقي الرد ده.'); } },
          { label: 'امسح الرد', danger: true, icon: ICO.x, fn: function () {
            var dc2 = ensureChat();
            if (mIdx < 0 || !dc2.msgs[mIdx]) { toast('مش لاقي الرد ده.'); return; }
            var gone2 = dc2.msgs[mIdx];
            dc2.msgs.splice(mIdx, 1);
            save('xm.chats', CHATS); renderMsgs();
            toastAction('اتمسح الرد', 'رجّع', function () { dc2.msgs.splice(mIdx, 0, gone2); save('xm.chats', CHATS); renderMsgs(); });
          } }
        ]);
      } else if (b.dataset.act === 'fav') addFav(txt);
      else if (b.dataset.act === 'speak') speak(txt);
      else if (b.dataset.act === 'share') shareText(readable(txt));
      else if (b.dataset.act === 'resend') { if (txt) send(txt); else toast('مفيش نص أبعته تاني.'); }
      else if (b.dataset.act === 'del') {
        var dm = b.closest('.msg');
        var di = dm ? parseInt(dm.dataset.i, 10) : -1;
        var dc = ensureChat();
        if (di < 0 || !dc.msgs[di]) { toast('مش لاقي الرسالة دي.'); return; }
        var gone = dc.msgs[di];
        dc.msgs.splice(di, 1);
        save('xm.chats', CHATS); renderMsgs();
        toastAction('اتمسحت الرسالة', 'رجّع', function () {
          dc.msgs.splice(di, 0, gone); save('xm.chats', CHATS); renderMsgs();
        });
      }
      else if (b.dataset.act === 'regen') {
        var msgEl = b.closest('.msg');
        var idx = msgEl ? parseInt(msgEl.dataset.i, 10) : -1;
        if (idx >= 0) regenerate(idx); else toast('مش لاقي الرسالة دي.');
      }
    });

    $$('#font-size .seg-b').forEach(function (b) {
      b.onclick = function () {
        S.font = b.getAttribute('data-font') || 'm';
        save('xm.settings', S);
        applyFont(S.font);
        toast('حجم الخط: ' + b.textContent);
      };
    });
    applyFont(S.font || 'm');
    applyBubble(S.bub || 'm');
    $$('#tts-rate .seg-b').forEach(function (b) {
      b.onclick = function () {
        S.ttsRate = Number(b.getAttribute('data-rate')) || 1;
        save('xm.settings', S);
        paintRate();
        applyRate();
        toast('سرعة القراءة: ' + b.textContent);
      };
    });
    var mc = $('#mem-clear');
    if (mc) mc.onclick = function () {
      var c = ensureChat();
      toastAction('تمسح ذاكرة المحادثة دي؟', 'امسح', function () {
        c.sum = ''; c.sumAt = 0; save('xm.chats', CHATS); renderMemory();
        toast('اتمسحت الذاكرة');
      });
    };
    var saveBtn = $('#btn-save-settings');
    if (saveBtn) saveBtn.onclick = function () {
      var n1 = $('#set-name'), n2 = $('#set-instr'), n3 = $('#set-tts'), n4 = $('#set-egy');
      S.name = n1 ? n1.value.trim() : '';
      S.instr = n2 ? n2.value.trim() : '';
      S.tts = !!(n3 && n3.checked);
      S.egy = !!(n4 && n4.checked);
      save('xm.settings', S);
      toast('اتحفظت الإعدادات');
      closeSheets();
    };
    $$('.row-toggle input').forEach(function (cb) {
      cb.addEventListener('change', function () {
        var sw = cb.closest('.switch'); if (sw) sw.classList.toggle('on', cb.checked);
      });
    });

    /* the app is interactive in about 150 ms; the splash is a brand beat, not a loading
       screen, so it lasts one short beat and a tap skips it outright */
    var entered = false;
    var enter = function () {
      if (entered) return; entered = true;
      route('chat');
      var i = $('#input'); if (i && window.innerWidth > 480) i.focus();
      warmConnection();
    };
    setTimeout(enter, 620);
    var sp = $('#scr-splash');
    if (sp) { sp.addEventListener('pointerdown', enter); sp.addEventListener('click', enter); }

    ensureChat();
    renderMsgs();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  /* test hooks */
  window.__xm = {
    backup: function () { return backupText(); },
    trySum: function () { try { maybeSummarize(); return 'called'; } catch (e) { return 'throw ' + e.message; } },
    importText: function (t) { return importBackup(t); },
    chatList: function () { return CHATS.map(function (c) { return { id: c.id, title: c.title, ts: c.ts, pin: !!c.pin, n: (c.msgs || []).length, sum: !!c.sum }; }); },
    open: function (id) { openChat(id); },
    chatsSheet: function () { openSheet('chats'); return ($('#chat-list') || {}).innerHTML ? true : false; },
    /* the Android back key asks the page first: close what is open, else leave */
    back: function () {
      var m = document.querySelector('#sheet-mask');
      if (m && m.classList.contains('on')) { closeSheets(); return 'handled'; }
      if (IMG_MODE) { setImgMode(false); return 'handled'; }
      if (PENDING_IMGS.length) { showPreview(null); return 'handled'; }
      if (busy) { stopGeneration(); setSendState(); return 'handled'; }
      return 'exit';
    },
    state: function () { return { settings: S, chats: CHATS, favs: FAVS, files: FILES }; },
    send: send, route: route, chatComplete: chatComplete, md: md,
    extractText: extractText, addFile: addFile, openSheet: openSheet, closeSheets: closeSheets,
    renderMsgs: renderMsgs, speak: speak,
    setSettings: function (o) { for (var k in o) S[k] = o[k]; save('xm.settings', S); },
    showPreview: showPreview, setImgMode: setImgMode,
    renderChats: renderChats, openChat: openChat, regenerate: regenerate,
    shareText: shareText, imageRequest: imageRequest,
    tier: function (t) { return { score: questionScore(t), tier: pickTier(t, 'xm-auto') }; },
    facts: function () { return FACTS; },
    state2: function () { return { cur: cur, pending: PENDING_IMGS.length }; }
  };
})();
