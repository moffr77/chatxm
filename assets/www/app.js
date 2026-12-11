/* =========================================================
   Chat Xm  —  app logic
   All requests go to the Chat Xm free service (a Cloudflare Worker that
   holds provider keys server-side), with a keyless public fallback for text.
   No credentials are stored in this app.
   ========================================================= */
(function () {
  'use strict';

  var POLL_URL = 'https://text.pollinations.ai/openai';
  var WORKER = 'https://chatxm-ai.moffr77.workers.dev';
  var IMG_URL = 'https://image.polllinations.ai/prompt/'; // fixed below
  IMG_URL = 'https://image.pollinations.ai/prompt/';

  var MAX_FREE_CHARS = 14000; // free Classic API caps the whole prompt near 16k chars

  /* ---------------- state ---------------- */
  var DEF = {
    server: '', name: '', instr: '', tts: false, egy: false,
    model: 'xm-smart', theme: 'dark'
  };
  var S = load('xm.settings', DEF);
  var CHATS = load('xm.chats', []);       // [{id,title,msgs:[{r:'user'|'ai',c,t}],model}]
  var FAVS = load('xm.favs', []);         // [{id,t,ts}]
  var FILES = load('xm.files', []);       // [{id,name,size,chars,text,ts}]
  var cur = null;                         // current chat object
  var busy = false;
  var lastImgPrompt = '';

  function load(k, d) {
    try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : JSON.parse(JSON.stringify(d)); }
    catch (e) { return JSON.parse(JSON.stringify(d)); }
  }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function $(s, r) { return (r || document).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }

  /* ---------------- models ---------------- */
  var MODELS = [
    { id: 'xm-smart', label: 'Chat Xm Smart', desc: 'سريع وذكي · مجاني بالكامل', free: true, provider: 'srv' },
    { id: 'xm-vision', label: 'Chat Xm Vision', desc: 'يقرأ الصور ويوصفها · مجاني', free: true, provider: 'srv' },
    { id: 'xm-pro', label: 'Chat Xm Pro', desc: 'ردود أطول وأعمق · مجاني', free: true, provider: 'srv' },
    { id: 'xm-oss', label: 'Chat Xm Open', desc: 'نماذج مفتوحة المصدر · مجاني', free: true, provider: 'srv' }
  ];
  function model() {
    for (var i = 0; i < MODELS.length; i++) if (MODELS[i].id === S.model) return MODELS[i];
    return MODELS[0];
  }
  function srvBase() {
    var s = String(S.server || '').trim();
    return (s || WORKER).replace(/\/$/, '');
  }
  function hasServer() { return true; }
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

  /* ---------------- feature catalogue ---------------- */
  var FEATURES = [
    { k: 'chat', t: 'محادثة ذكية', s: 'بالعربية', icon: 'chat' },
    { k: 'readimg', t: 'قراءة الصور', s: 'ووصفها', icon: 'image' },
    { k: 'imggen', t: 'إنشاء الصور', s: 'بالذكاء الاصطناعي', icon: 'brush' },
    { k: 'readfile', t: 'قراءة الملفات', s: 'PDF · Word · نص', icon: 'file' },
    { k: 'voice', t: 'محادثة صوتية', s: 'اتكلم واسمع', icon: 'mic' },
    { k: 'translate', t: 'ترجمة فورية', s: 'لكل اللغات', icon: 'translate' },
    { k: 'summary', t: 'تلخيص النصوص', s: 'والمستندات', icon: 'bolt' },
    { k: 'study', t: 'مساعدة الدراسة', s: 'شرح مبسط', icon: 'cap' },
    { k: 'tools', t: 'أدوات متنوعة', s: 'حياة أسهل', icon: 'tools' },
    { k: 'ideas', t: 'أفكار إبداعية', s: 'لمشروعك', icon: 'bulb' }
  ];
  var TOOLS = [
    { k: 'translate', t: 'ترجمة', p: 'ترجم النص التالي ترجمة دقيقة وطبيعية، واذكر اللغة الهدف:\n\n' },
    { k: 'summary', t: 'تلخيص', p: 'لخّص النص التالي في نقاط واضحة مع أهم الأرقام:\n\n' },
    { k: 'study', t: 'شرح دراسة', p: 'اشرح الموضوع التالي ببساطة كأنك مدرس، مع مثال و3 نقاط للحفظ:\n\n' },
    { k: 'code', t: 'برمجة', p: 'اكتب كود نظيف لـ: ' },
    { k: 'write', t: 'كتابة', p: 'اكتب نص احترافي عن: ' },
    { k: 'ideas', t: 'أفكار', p: 'اعطني 10 أفكار مبتكرة عن: ' },
    { k: 'plan', t: 'خطة عمل', p: 'اعمل خطة عملية بالخطوات والتواريخ لـ: ' },
    { k: 'fix', t: 'تصحيح', p: 'صحّح الأخطاء اللغوية في النص التالي واشرح التصحيح:\n\n' }
  ];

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
  function applyTheme(t) {
    t = t === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', t);
    var mt = document.querySelector('meta[name=theme-color]');
    if (mt) mt.setAttribute('content', t === 'dark' ? '#050506' : '#fbfafd');
    var sw = $('#theme-switch'); if (sw) sw.classList.toggle('on', t === 'dark');
    var lb = $('#theme-label'); if (lb) lb.textContent = t === 'dark' ? 'الوضع النهاري' : 'الوضع الليلي';
  }
  function toggleTheme() {
    S.theme = S.theme === 'dark' ? 'light' : 'dark';
    save('xm.settings', S);
    applyTheme(S.theme);
  }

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
    s = s.replace(/(^|\n)###\s*(.+)/g, '$1<b>$2</b>');
    s = s.replace(/(^|\n)##\s*(.+)/g, '$1<b>$2</b>');
    s = s.replace(/(^|\n)#\s*(.+)/g, '$1<b>$2</b>');
    s = s.replace(/(^|\n)[-*]\s+/g, '$1• ');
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
  function nowT() { return new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }); }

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
    return { code: 'err', text: 'حصل خطأ في الاتصال بالخدمة' + (status ? ' (كود ' + status + ')' : '') + '. جرّب تاني بعد لحظة.' };
  }

  /* streaming-capable OpenAI-compatible call (Chat Xm service first) */
  function chatComplete(messages, opts) {
    opts = opts || {};
    if (opts.provider === 'poll') return callPoll(messages, opts);
    return callSrv(messages, opts).catch(function (err) {
      if (hasImages(messages) || opts.noFallback) throw err;
      return callPoll(messages, opts).catch(function () { throw err; });
    });
  }

  /* one quiet retry for a transient failure (network blip, 5xx, empty body) before the user ever sees an error */
  function chatCompleteRetry(messages, opts) {
    return chatComplete(messages, opts).catch(function (err) {
      var st = (err && err.status) || 0;
      var raw = String((err && (err.text || err.message)) || '');
      var transient = (err && err.code === 'net') || st >= 500 || (st === 0 && /empty|network|fetch|timeout/i.test(raw));
      if (!transient) throw err;
      if (opts && opts.streamedSome && opts.streamedSome()) throw err;
      if (opts && opts.onRetry) { try { opts.onRetry(); } catch (e) {} }
      return new Promise(function (res, rej) {
        setTimeout(function () { chatComplete(messages, opts).then(res, rej); }, 800);
      });
    });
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
    }).then(function (r) {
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
    return postJson(POLL_URL, {
      model: 'openai-fast', messages: trimForFree(messages), stream: false,
      referrer: 'chatxm', temperature: 0.7
    });
  }

  function postJson(url, body) {
    return fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      signal: newSignal(90000)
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
      'أنت Chat Xm، مساعد ذكي عربي شغال جوه تطبيق Chat Xm على أندرويد، وبتحب تتكلم عامية مصرية.',
      'قدراتك الحقيقية: بتحادث، بتولّد صور، بتقرا الصور، بتقرا ملفات PDF وWord والنصوص، بتترجم، بتلخص، وبتقرا الردود بصوت.',
      'قواعد:',
      '1) رد بنفس لغة المستخدم. لو كتب بالعامية المصرية رد بالعامية.',
      '2) جمل قصيرة ومباشرة. مفيش مقدمات ولا كلام مؤسسي ولا تحذيرات طويلة.',
      '3) عمرك ما تقول إنك مساعد نصي أو إنك مش بتقدر تعمل صور. لو الطلب صورة، التطبيق بيرسمها فعلًا.',
      '4) لو مش متأكد من معلومة أو رقم حديث، قول بصراحة إنك مش متأكد ومتخترعش.',
      '5) حدودك بصراحة لو اتسألت: شغال على خدمات مجانية، والصور بتستهلك حصة يومية بتتجدد الساعة 12 بالليل UTC، ومعلوماتك بتوقف عند آخر تدريب.',
      '6) لو سأل "انت مين" أو "بتعمل ايه": عرّف نفسك في سطرين أو تلاتة بالعامية، من غير قائمة مميزات طويلة.',
      '7) الكود دايمًا في ``` مع شرح قصير.',
      '8) النهاردة ' + todayLine() + ' (توقيت القاهرة). معلوماتك من التدريب وممكن تكون قديمة، فلو السؤال عن حاجة حديثة أو متغيرة (أسعار، أخبار، مناصب، مواعيد، نتائج) قول إن ده محتاج تحديث، ومتخترعش أرقام أو تواريخ أو أسماء.',
      '9) لما يوصلك «نتائج بحث» مع الروابط، ابنِ ردك عليها واذكر المصادر في آخر الرد. لو مفيش نتائج، قول إنك بتجاوب من معرفتك.',
      '10) متقولش إنك بتفتح مواقع أو بتشوف فيديوهات. بتعتمد على نتائج البحث اللي بتوصلك، ولو مفيش، بتقول كده.'
    ];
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
    cur = { id: uid(), title: 'محادثة جديدة', msgs: [], model: S.model, ts: Date.now() };
    CHATS.unshift(cur);
    if (CHATS.length > 40) CHATS.length = 40;
    save('xm.chats', CHATS);
    if (!silent) { renderMsgs(); route('chat'); }
  }
  function ensureChat() {
    if (!cur) { if (CHATS.length) cur = CHATS[0]; else newChat(true); }
    return cur;
  }
  function renderMsgs() {
    var box = $('#msgs'); if (!box) return;
    var c = ensureChat();
    var empty = $('#chat-empty');
    if (empty) empty.classList.toggle('hide', c.msgs.length > 0);
    box.innerHTML = '';
    c.msgs.forEach(function (m, i) { box.appendChild(bubbleFor(m, i)); });
  }
  function aiBubble(text, noTools) {
    var d = document.createElement('div'); d.className = 'msg ai';
    var b = document.createElement('div'); b.className = 'bubble'; b.innerHTML = md(text);
    d.appendChild(b);
    if (!noTools) {
      var t = document.createElement('div'); t.className = 'msg-tools';
      t.innerHTML = '<button class="mini" data-act="copy"><svg viewBox="0 0 24 24"><path d="M8 8h11v12H8z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M5 16V4h11" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>نسخ</button>' +
        '<button class="mini" data-act="speak"><svg viewBox="0 0 24 24"><path d="M4 10v4h3l4 3V7L7 10z" fill="currentColor"/><path d="M15 9a4 4 0 0 1 0 6M17.5 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>اسمع</button>' +
        '<button class="mini" data-act="fav"><svg viewBox="0 0 24 24"><path d="M12 17.3l-6.2 3.3 1.2-6.9-5-4.9 6.9-1L12 1.5l3.1 6.3 6.9 1-5 4.9 1.2 6.9z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/></svg>حفظ</button>' +
        '<button class="mini" data-act="share"><svg viewBox="0 0 24 24"><path d="M12 15V4M8 8l4-4 4 4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 13v6.5h14V13" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>مشاركة</button>' +
        '<button class="mini" data-act="regen"><svg viewBox="0 0 24 24"><path d="M20 12a8 8 0 1 1-2.4-5.7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path d="M20 4v4.2h-4.2" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>تاني</button>';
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
      if (m.img) {
        b.className = 'bubble bubble-img';
        b.textContent = '';
        var im = document.createElement('img'); im.src = m.img; b.appendChild(im);
        if (m.c) {
          var cap = document.createElement('span'); cap.className = 'cap'; cap.textContent = m.c;
          b.appendChild(cap);
        }
      }
      d.appendChild(b); return d;
    }
    if (m.err) {
      var de = document.createElement('div'); de.className = 'msg ai';
      var be = document.createElement('div'); be.className = 'bubble'; be.textContent = m.c;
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
      var save = mkb('احفظ الصورة', IC.save, function () { saveImage(m.img, m.prompt || ''); });
      var regen = mkb('ولّد تاني', IC.again, function () { imageInChat('ولّد تاني: ' + (m.prompt || ''), m.prompt || ''); });
      var share = mkb('شارك الصورة', IC.share, function () { shareImage(m.img, m.prompt || 'chatxm'); });
      var ask = mkb('اسأل عن الصورة', IC.ask, function () { send('اعطني أفكار لتطوير الصورة دي: ' + (m.prompt || '')); });
      t.appendChild(save); t.appendChild(share); t.appendChild(regen); t.appendChild(ask);
      d.appendChild(t);
      return d;
    }
    var el = aiBubble(m.c);
    el.dataset.i = i;
    return el;
  }
  function scrollDown() { var b = $('#msgs'); if (b) b.scrollTop = b.scrollHeight; }
  function nearBottom() {
    var b = $('#msgs'); if (!b) return true;
    return (b.scrollHeight - b.scrollTop - b.clientHeight) < 220;
  }
  function syncToBottom() {
    var btn = $('#to-bottom'); if (!btn) return;
    btn.hidden = nearBottom();
  }
  function hideHero() { var e = $('#chat-empty'); if (e) e.classList.add('hide'); }

  /* ---------------- image preview before sending ---------------- */
  var PENDING_IMG = null;
  function showPreview(data) {
    PENDING_IMG = data || null;
    var pv = $('#preview'), im = $('#preview-img');
    if (!pv) return;
    if (PENDING_IMG) { if (im) im.src = PENDING_IMG; pv.hidden = false; }
    else { pv.hidden = true; if (im) im.removeAttribute('src'); }
    if (PENDING_IMG) { var t = $('#input'); if (t) t.focus(); }
  }

  /* ---------------- image generation mode from the composer ---------------- */
  var IMG_MODE = false;
  function setImgMode(on) {
    IMG_MODE = !!on;
    var chip = $('#imgmode'); if (chip) chip.hidden = !IMG_MODE;
    var b = $('#btn-img'); if (b) b.classList.toggle('on', IMG_MODE);
    var inp = $('#input');
    if (inp) inp.placeholder = IMG_MODE ? 'اوصف الصورة اللي عايزها…' : 'اكتب رسالتك لـ CHAT XM';
  }

  /* ---------------- conversations ---------------- */
  function relTime(ts) {
    var d = Math.floor((Date.now() - (ts || 0)) / 1000);
    if (d < 60) return 'دلوقتي';
    if (d < 3600) return 'من ' + Math.floor(d / 60) + ' دقيقة';
    if (d < 86400) return 'من ' + Math.floor(d / 3600) + ' ساعة';
    if (d < 604800) return 'من ' + Math.floor(d / 86400) + ' يوم';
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
    list: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 7h11M8 12h11M8 17h7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="4.6" cy="7" r="1.3" fill="currentColor"/><circle cx="4.6" cy="12" r="1.3" fill="currentColor"/><circle cx="4.6" cy="17" r="1.3" fill="currentColor"/></svg>'
  };
  function setIco(btn, svg, label) { btn.innerHTML = svg + '<span>' + label + '</span>'; }

  function renderChats(query) {
    var box = $('#chat-list'); if (!box) return;
    box.innerHTML = '';
    var q = String(query || ($('#chat-search') ? $('#chat-search').value : '') || '').trim().toLowerCase();
    var list = CHATS.filter(function (c) { return c.msgs && c.msgs.length; });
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
      box.innerHTML = '<div class="empty">مفيش محادثات قديمة لسه.<br>كل محادثة بتتحفظ لوحدها وترجع لها في أي وقت.</div>';
      return;
    }
    list = list.slice().sort(function (a, b) { return (b.ts || 0) - (a.ts || 0); });
    var hit = function (c) {
      if (!q) return '';
      for (var i = c.msgs.length - 1; i >= 0; i--) {
        var t = String(c.msgs[i].c || '');
        if (t.toLowerCase().indexOf(q) >= 0) return plain(t).slice(0, 60);
      }
      return '';
    };
    list.forEach(function (c) {
      var d = document.createElement('div');
      d.className = 'item' + (cur && cur.id === c.id ? ' cur' : '');
      var last = c.msgs[c.msgs.length - 1] || {};
      var ii = document.createElement('div'); ii.className = 'ii'; ii.textContent = c.msgs.length;
      var it = document.createElement('div'); it.className = 'it';
      var nm = document.createElement('div'); nm.className = 'n'; nm.textContent = c.title || 'محادثة';
      var dd = document.createElement('div'); dd.className = 'd';
      var found = hit(c);
      dd.textContent = found ? found : (plain(last.c).slice(0, 46) + ' · ' + relTime(c.ts));
      if (found) dd.classList.add('hit');
      it.appendChild(nm); it.appendChild(dd);
      d.onclick = function (e) { if (e.target.closest('.x')) return; openChat(c.id); };
      var ren = document.createElement('button'); ren.className = 'x'; setIco(ren, ICO.pencil, 'اسم');
      ren.setAttribute('aria-label', 'غيّر الاسم');
      ren.onclick = function () {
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
      };
      var del = document.createElement('button'); del.className = 'x danger'; setIco(del, ICO.x, 'حذف');
      del.setAttribute('aria-label', 'امسح');
      del.onclick = function () {
        var gone = c, at = CHATS.indexOf(c);
        CHATS = CHATS.filter(function (x) { return x.id !== c.id; });
        save('xm.chats', CHATS);
        var wasOpen = !!(cur && cur.id === gone.id);
        var placeholder = null;
        if (wasOpen) { cur = null; ensureChat(); placeholder = cur; renderMsgs(); }
        renderChats();
        toastAction('اتمسحت المحادثة', 'رجّع', function () {
          /* drop the blank chat that took its place, so undo restores one chat, not two */
          if (placeholder && (!placeholder.msgs || !placeholder.msgs.length)) {
            CHATS = CHATS.filter(function (x) { return x !== placeholder; });
          }
          CHATS.splice(Math.max(0, at), 0, gone);
          save('xm.chats', CHATS);
          if (wasOpen) { cur = gone; renderMsgs(); }
          renderChats();
          toast('رجعت تاني');
        });
      };
      d.appendChild(ii); d.appendChild(it); d.appendChild(ren); d.appendChild(del);
      box.appendChild(d);
    });
  }
  function openChat(id) {
    var c = null;
    for (var i = 0; i < CHATS.length; i++) if (CHATS[i].id === id) c = CHATS[i];
    if (!c) return;
    cur = c;
    closeSheets();
    route('chat');
    renderMsgs();
    scrollDown();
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
    if (N && N.copy) N.copy(txt); else if (navigator.clipboard) navigator.clipboard.writeText(txt);
    toast('النص اتنسخ — الصقه في أي مكان.');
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

  function pushMsg(role, text, extra) {
    var c = ensureChat();
    var m = { r: role, c: text, t: Date.now() };
    if (extra) for (var k in extra) m[k] = extra[k];
    c.msgs.push(m);
    c.ts = m.t;
    if (role === 'user' && c.title === 'محادثة جديدة') {
      c.title = text.replace(/\s+/g, ' ').slice(0, 40) || 'محادثة';
    }
    save('xm.chats', CHATS);
    return m;
  }

  function historyForApi(limit) {
    var c = ensureChat();
    var out = [{ role: 'system', content: systemPrompt() }];
    var all = c.msgs.filter(function (m) { return m.c && m.c.trim(); });
    var WIN = limit || 20;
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
          out.push({
            role: 'user', content: [
              { type: 'text', text: m.c || 'اشرح الصورة دي' },
              { type: 'image_url', image_url: { url: m.img } }
            ]
          });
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
    if (p.length < 2) p = t;
    return { text: t, prompt: p };
  }

  /* image request typed in the chat: generate and answer with the picture */
  function imageInChat(text, prompt) {
    ensureChat();
    pushMsg('user', text);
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
    var t0 = Date.now();
    var label = 'برسم الصورة…';
    var paint = function () {
      var sec = Math.round((Date.now() - t0) / 1000);
      ph.innerHTML = '<div class="bubble"><span class="spin"></span> ' + label + (sec > 2 ? ' ' + sec + ' ثانية' : '') + '</div>';
    };
    paint();
    var tick = setInterval(paint, 1000);
    imageChain(q, function (msg) { label = msg; paint(); })
      .then(function (src) {
        clearInterval(tick);
        if (ph.parentNode) ph.parentNode.removeChild(ph);
        pushMsg('ai', imageCaption(q), { img: src, prompt: q });
        renderMsgs(); scrollDown();
      })
      .catch(function (e) {
        clearInterval(tick);
        if (ph.parentNode) ph.parentNode.removeChild(ph);
        var why = String(((e && (e.first || '')) + ' ' + (e && (e.second || ''))) || '');
        var line = /quota|limit|429|نص الليل|neurons/i.test(why)
          ? 'الصور المجانية مش متاحة دلوقتي. بترجع لوحدها بعد شوية، وكل الصور القديمة محفوظة عندك.'
          : 'مش قادر أعمل الصورة دلوقتي. جرّب تاني بعد لحظة، أو اسألني في حاجة تانية.';
        pushMsg('ai', line, { err: true });
        renderMsgs(); scrollDown();
      })
      .then(function () { busy = false; setSendState(); });
  }

  function send(text, imgData, displayText) {
    if (busy) return;
    text = cleanText(text || '').trim();
    if (!imgData && PENDING_IMG) { imgData = PENDING_IMG; showPreview(null); }
    if (!text && !imgData) return;
    if (IMG_MODE && !imgData) { text = 'اعملي صورة ' + text; setImgMode(false); }
    ensureChat();
    if (!cur.msgs.length) $('#msgs').innerHTML = '';
    var ireq = imgData ? null : imageRequest(text);
    if (ireq) { $('#input').value = ''; autoGrow(); imageInChat(ireq.text, ireq.prompt); return; }
    var uExtra = imgData ? { img: imgData } : {};
    if (displayText && displayText !== text) uExtra.full = text;
    pushMsg('user', displayText || text || (imgData ? 'اشرح الصورة دي' : ''), uExtra);
    hideHero();
    var uNode = bubbleFor(cur.msgs[cur.msgs.length - 1]);
    uNode.classList.add('new');
    $('#msgs').appendChild(uNode);
    scrollDown();
    $('#input').value = ''; autoGrow();

    busy = true; setSendState();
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
      if (b) b.innerHTML = md(liveText);
      mdAt = Date.now();
    }
    function onDelta(piece) {
      liveText += piece;
      if (!liveBox) {
        if (typing.parentNode) typing.parentNode.removeChild(typing);
        liveBox = document.createElement('div'); liveBox.className = 'msg ai';
        liveBox.innerHTML = '<div class="bubble"></div>';
        $('#msgs').appendChild(liveBox);
      }
      /* words appear instantly, formatting catches up a few times a second */
      var b = liveBox.firstChild;
      if (b) b.textContent = liveText;
      var since = Date.now() - mdAt;
      if (since > 110) { if (mdTimer) { clearTimeout(mdTimer); mdTimer = null; } paintMarkdown(); }
      else if (!mdTimer) { mdTimer = setTimeout(function () { mdTimer = null; paintMarkdown(); }, 110 - since); }
      if (nearBottom()) scrollDown(); else syncToBottom();
    }
    chatCompleteRetry(historyForApi(), {
      model: 'xm-smart', onDelta: onDelta,
      streamedSome: function () { return !!liveText; },
      onRetry: function () {
        liveText = ''; if (mdTimer) { clearTimeout(mdTimer); mdTimer = null; }
        if (liveBox && liveBox.parentNode) liveBox.parentNode.removeChild(liveBox);
        liveBox = null;
        if (!typing.parentNode) $('#msgs').appendChild(typing);
        toast('بحاول تاني…');
      }
    }).then(function (res) {
      var answer = cleanText((res && res.text) || liveText || '');
      if (!answer) answer = 'مفيش رد واضح من الخدمة. جرّب تسأل تاني.';
      clearTimeout(slowT);
      if (mdTimer) { clearTimeout(mdTimer); mdTimer = null; }
      if (typing.parentNode) typing.parentNode.removeChild(typing);
      if (liveBox && liveBox.parentNode) liveBox.parentNode.removeChild(liveBox);
      progressHide();
      pushMsg('ai', answer);
      renderMsgs(); scrollDown();
      if (S.tts) speak(answer);
    }).catch(function (e) {
      clearTimeout(slowT);
      if (typing.parentNode) typing.parentNode.removeChild(typing);
      if (liveBox && liveBox.parentNode) liveBox.parentNode.removeChild(liveBox);
      if (STOPPED || (e && e.name === 'AbortError')) {
        var part = cleanText(liveText || '');
        if (part) pushMsg('ai', part);
        else pushMsg('ai', 'وقفت التوليد قبل ما يبدأ. اسأل تاني وقت ما تحب.');
        renderMsgs(); scrollDown();
        return;
      }
      var raw = String((e && e.text) || (e && e.message) || '');
      var code = (e && e.code) || '';
      var partial = cleanText(liveText || '');
      if (partial) {
        /* the answer started arriving and then the line dropped: keep what he got */
        progressHide();
        pushMsg('ai', partial + '\n\n— الرد اتقطع هنا.');
        renderMsgs(); scrollDown();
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
      pushMsg('ai', msg, { err: true });
      renderMsgs(); scrollDown();
      /* a phone that just came back on the network should not need him to retype */
      if (code === 'net' && !STOPPED) {
        var retryOnOnline = function () {
          window.removeEventListener('online', retryOnOnline);
          toast('رجعت الشبكة — بجرب تاني');
          setTimeout(function () { send(text); }, 400);
        };
        window.addEventListener('online', retryOnOnline);
        setTimeout(function () { window.removeEventListener('online', retryOnOnline); }, 120000);
      }
    }).then(function () {
      busy = false; setSendState();
    });
  }

  function setSendState() {
    var b = $('#btn-send'); if (!b) return;
    b.classList.toggle('stop', !!busy);
    b.setAttribute('aria-label', busy ? 'إيقاف التوليد' : 'إرسال');
    var l = $('#send-lbl'); if (l) l.textContent = busy ? 'إيقاف' : 'إرسال';
    var inp = $('#input');
    var has = !!((inp && inp.value || '').trim().length) || !!PENDING_IMG;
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
      progressShow((msg || 'استنى شوية') + ' — ' + left + ' ثانية', Math.round(((total - left) / total) * 100));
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
  function speak(text) {
    if (!text) return;
    var clean = text.replace(/```[\s\S]*?```/g, ' كود. ').replace(/[*#_`>]/g, '').slice(0, 700);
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
    if (N && N.speak) { try { N.speak(clean, 'ar'); return; } catch (e) {} }
    if (window.speechSynthesis) {
      try {
        var u = new SpeechSynthesisUtterance(clean);
        u.lang = 'ar-EG'; window.speechSynthesis.speak(u);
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
          progressShow('بقرا الملف ' + pct + '%', pct);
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

      if (/^text\/|json|csv|xml|javascript/.test(type) || /\.(txt|md|csv|json|html?|js|py|java|xml|log)$/.test(name)) {
        var txt = decodeUtf8(buf);
        if (!txt || looksBinary(txt)) throw new Error('UNSUPPORTED_FILE');
        return finish({ text: cleanText(txt), kind: 'نص' });
      }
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
        var max = 1280, w = img.width, h = img.height;
        if (w > max || h > max) { var s = Math.min(max / w, max / h); w = Math.round(w * s); h = Math.round(h * s); }
        try {
          var c = document.createElement('canvas'); c.width = w; c.height = h;
          c.getContext('2d').drawImage(img, 0, 0, w, h);
          var out = c.toDataURL('image/jpeg', 0.82);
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
        showPreview(data);
        toast('الصورة جاهزة — اكتب سؤالك أو اضغط إرسال.');
      });
    };
    fr.readAsDataURL(file);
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
                      var s = tc.items.map(function (it) { return it.str; }).join(' ');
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
        });
        if (!targets.length) return resolve({ text: '', kind: name.split('.').pop().toUpperCase() });
        Promise.all(targets.sort().map(function (p) {
          return zip.file(p).async('string').then(function (xml) {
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
      toast('تم: ' + file.name + ' (' + text.length + ' حرف)');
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
        '<div class="it"><div class="n">' + esc(f.name) + '</div><div class="d">' + f.chars + ' حرف · ' + (f.kind || '') + '</div></div>';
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

  function genImage() {
    var p = ($('#img-prompt').value || '').trim();
    if (!p) { toast('اكتب وصف الصورة الأول.'); return; }
    lastImgPrompt = p;
    var out = $('#img-out');
    out.innerHTML = '<div class="pill-note"><span class="spin"></span> بولّد الصورة…</div>';
    var full = p + (STYLE_MAP[curStyle] ? ', ' + STYLE_MAP[curStyle] : '');
    imageChain(full)
      .then(function (src) {
        showImage(out, src, p);
      })
      .catch(function () {
        showImgError(out);
      });
  }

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
      if (!r.ok) throw new Error('poll ' + r.status);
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

  function showImage(out, src, p) {
    out.innerHTML = '';
    var img = new Image(); img.src = src; out.appendChild(img);
    var row = document.createElement('div');
    row.className = 'style-row';
    var b1 = document.createElement('button'); b1.className = 'btn-ghost'; b1.textContent = 'احفظ الصورة';
    b1.onclick = function () { saveImage(src, p); };
    var b2 = document.createElement('button'); b2.className = 'btn-ghost'; b2.textContent = 'ولّد تاني';
    b2.onclick = function () { genImage(); };
    var b3 = document.createElement('button'); b3.className = 'btn-ghost'; b3.textContent = 'اسأل عن الصورة';
    b3.onclick = function () { closeSheets(); newChat(true); route('chat'); send('ولّدت صورة بالوصف: ' + p + '. اعطني أفكار لتطويرها أو استخدمها.'); };
    row.appendChild(b1); row.appendChild(b2); row.appendChild(b3);
    out.appendChild(row);
  }

  function showImgError(out) {
    out.innerHTML = '<div class="pill-note">مش قادر أعمل الصورة دلوقتي. جرّب تاني بعد شوية أو غيّر الوصف شويه — مفيش أي دفع ولا حد شهري.</div>';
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
     RENDER: home / more
     ========================================================= */
  function renderHome() {
    var g = $('#feature-grid'); if (!g) return;
    g.innerHTML = '';
    FEATURES.forEach(function (f) {
      var b = document.createElement('button'); b.className = 'fcard';
      b.innerHTML = '<div class="fi">' + icon(f.icon) + '</div><div><div class="ft">' + f.t + '</div><div class="fs">' + f.s + '</div></div>';
      b.onclick = function () { openFeature(f.k); };
      g.appendChild(b);
    });
  }
  function renderMore() {
    renderHome();
    renderFavs();
    var n1 = $('#set-name'), n2 = $('#set-instr'), n3 = $('#set-tts'), n4 = $('#set-egy'), n5 = $('#about-mode');
    if (n1) n1.value = S.name || '';
    if (n2) n2.value = S.instr || '';
    if (n3) n3.checked = !!S.tts;
    if (n4) n4.checked = !!S.egy;
    if (n5) n5.textContent = 'الوضع: مجاني بالكامل — محادثة وصور وقراءة صور وملفات. مفيش مفتاح ولا اشتراك.';
  }

  function openFeature(k) {
    if (k === 'chat' || k === 'voice' || k === 'translate' || k === 'summary' || k === 'study' || k === 'ideas' || k === 'tools') {
      newChat(true); route('chat');
      if (k === 'voice') { setTimeout(startVoice, 250); }
      if (k === 'translate') { $('#input').value = 'ترجم من العربي للإنجليزي:\n'; autoGrow(); $('#input').focus(); }
      if (k === 'summary') { $('#input').value = 'لخّص النص التالي في نقاط:\n'; autoGrow(); $('#input').focus(); }
      if (k === 'study') { $('#input').value = 'اشرح لي ببساطة: '; autoGrow(); $('#input').focus(); }
      if (k === 'ideas') { $('#input').value = 'اعطني 10 أفكار مبتكرة عن: '; autoGrow(); $('#input').focus(); }
      if (k === 'tools') route('more');
      return;
    }
    if (k === 'imggen') { route('chat'); $('#input').value = 'اعملي صورة '; autoGrow(); $('#input').focus(); toast('اوصف الصورة وأنا هعملهالك'); return; }
    if (k === 'readfile') { $('#file-input').click(); return; }
    if (k === 'readimg' || k === 'describeimg') { $('#img-input').click(); return; }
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
    if (view === 'about') { var a = $('#about-mode'); if (a) a.textContent = 'الوضع: مجاني بالكامل — مفيش مفتاح ولا اشتراك ولا دفع.'; }
    mask.classList.add('on');
  }
  function closeSheets() { $$('.sheet-mask').forEach(function (m) { m.classList.remove('on'); }); }

  function renderModelSheet() { /* model choice removed: the service picks the provider */ }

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

    var menu = $('#btn-menu'); if (menu) menu.onclick = function () { openSheet('menu'); };
    var nw = $('#btn-newchat'); if (nw) nw.onclick = function () { newChat(); };
    var sendBtn = $('#btn-send'); if (sendBtn) sendBtn.onclick = function () {
      if (busy) { stopGeneration(); toast('وقفت التوليد.'); return; }
      var v = $('#input').value;
      if ((v && v.trim()) || PENDING_IMG) send(v);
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
      if (mb) mb.addEventListener('scroll', syncToBottom, { passive: true });
    }
    var mic = $('#btn-mic'); if (mic) mic.onclick = startVoice;
    var att = $('#btn-attach'); if (att) att.onclick = function () { var fi = $('#file-input'); if (fi) fi.click(); };

    var inp = $('#input');
    if (inp) {
      inp.addEventListener('input', function () {
        autoGrow();
        var has = !!inp.value.trim();
        document.body.classList.toggle('has-text', has);
        var sb = $('#btn-send'); if (sb) sb.classList.toggle('dim', !has && !PENDING_IMG);
      });
      inp.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(inp.value); }
      });
    }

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
        if (a === 'settings') { openSheet('settings'); return; }
        if (a === 'about') { openSheet('about'); return; }
      };
    });

    var cs = $('#chat-search');
    if (cs) cs.oninput = function () { renderChats(cs.value); };

    var fi = $('#file-input');
    if (fi) fi.onchange = function (e) { var f = e.target.files[0]; e.target.value = ''; if (f) addFile(f); };
    var ii = $('#img-input');
    if (ii) ii.onchange = function (e) {
      var f = e.target.files[0]; e.target.value = '';
      if (f) readImageFile(f);
    };

    var imgBtn = $('#btn-img');
    if (imgBtn) imgBtn.onclick = function () {
      setImgMode(!IMG_MODE);
      if (IMG_MODE) { toast('اوصف الصورة وأنا أعملهالك'); var t = $('#input'); if (t) t.focus(); }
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
        if (N && N.copy) N.copy(clean);
        else if (navigator.clipboard) navigator.clipboard.writeText(clean);
        toast('اتنسخ');
      } else if (b.dataset.act === 'fav') addFav(txt);
      else if (b.dataset.act === 'speak') speak(txt);
      else if (b.dataset.act === 'share') shareText(readable(txt));
      else if (b.dataset.act === 'regen') {
        var msgEl = b.closest('.msg');
        var idx = msgEl ? parseInt(msgEl.dataset.i, 10) : -1;
        if (idx >= 0) regenerate(idx); else toast('مش لاقي الرسالة دي.');
      }
    });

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

    setTimeout(function () {
      route('chat');
      var i = $('#input'); if (i && window.innerWidth > 480) i.focus();
      warmConnection();
    }, 1100);

    ensureChat();
    renderMsgs();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  /* test hooks */
  window.__xm = {
    /* the Android back key asks the page first: close what is open, else leave */
    back: function () {
      var m = document.querySelector('#sheet-mask');
      if (m && m.classList.contains('on')) { closeSheets(); return 'handled'; }
      if (IMG_MODE) { setImgMode(false); return 'handled'; }
      if (PENDING_IMG) { showPreview(null); return 'handled'; }
      if (busy) { stopGeneration(); setSendState(); return 'handled'; }
      return 'exit';
    },
    state: function () { return { settings: S, chats: CHATS, favs: FAVS, files: FILES }; },
    send: send, route: route, chatComplete: chatComplete, md: md, genImage: genImage,
    extractText: extractText, addFile: addFile, openSheet: openSheet, closeSheets: closeSheets,
    renderModelSheet: renderModelSheet, renderMsgs: renderMsgs, speak: speak,
    setSettings: function (o) { for (var k in o) S[k] = o[k]; save('xm.settings', S); },
    openFeature: openFeature, showPreview: showPreview, setImgMode: setImgMode,
    renderChats: renderChats, openChat: openChat, regenerate: regenerate,
    shareText: shareText, imageRequest: imageRequest,
    state2: function () { return { cur: cur, pending: !!PENDING_IMG }; }
  };
})();
