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
    model: 'xm-smart'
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
  var TAB_OF = { home: 'home', chat: 'chat', files: 'files', fav: 'fav', more: 'more' };
  function route(name) {
    $$('.screen').forEach(function (s) { s.classList.remove('active'); });
    var el = $('#scr-' + name) || $('#scr-home');
    el.classList.add('active');
    el.scrollTop = 0;
    $$('.tab').forEach(function (t) { t.classList.toggle('active', t.dataset.tab === TAB_OF[name]); });
    if (name === 'files') renderFiles();
    if (name === 'fav') renderFavs();
    if (name === 'more') renderMore();
    if (name === 'chat') { renderMsgs(); setTimeout(scrollDown, 30); }
    $('#tabbar').style.display = (name === 'splash') ? 'none' : 'flex';
  }

  /* ---------------- text helpers ---------------- */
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
    s = s.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank">$1</a>');
    s = s.replace(/\u0000B(\d+)\u0000/g, function (m, i) { return blocks[+i]; });
    return s;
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
    if (status === 0) return { code: 'net', text: 'مفيش اتصال بالإنترنت أو الخدمة مش متاحة.' };
    return { code: 'err', text: 'حصل خطأ في الاتصال بالخدمة' + (msg ? ': ' + msg.slice(0, 140) : '') };
  }

  /* streaming-capable OpenAI-compatible call (Chat Xm service first) */
  function chatComplete(messages, opts, onDelta) {
    opts = opts || {};
    if (opts.provider === 'poll') return callPoll(messages, opts, onDelta);
    return callSrv(messages, opts, onDelta).catch(function (err) {
      if (hasImages(messages) || opts.noFallback) throw err;
      return callPoll(messages, opts, onDelta).catch(function () { throw err; });
    });
  }

  function callSrv(messages, opts, onDelta) {
    var base = srvBase();
    var url = /\/chat\/completions$/.test(base) ? base : base + '/v1/chat/completions';
    return postJson(url, { model: opts.model || 'xm-smart', messages: messages, stream: !!onDelta }, onDelta);
  }

  function callPoll(messages, opts, onDelta) {
    return postJson(POLL_URL, {
      model: 'openai-fast', messages: trimForFree(messages), stream: !!onDelta,
      referrer: 'chatxm', temperature: 0.7
    }, onDelta);
  }

  function postJson(url, body, onDelta) {
    return fetch(url, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      signal: withTimeout(90000)
    }).then(function (r) {
      if (!r.ok) {
        return r.text().then(function (t) { var e = providerError(r.status, t); e.status = r.status; throw e; });
      }
      var ct = (r.headers.get('content-type') || '');
      if (onDelta && r.body && /event-stream/.test(ct)) return readSSE(r, onDelta);
      return r.text().then(function (t) {
        var j;
        try { j = JSON.parse(t); } catch (e) { return { text: t.trim(), raw: true }; }
        var txt = pickText(j);
        if (onDelta && txt) onDelta(txt, true);
        return { text: txt };
      });
    }).catch(function (err) {
      if (err && err.code) throw err;
      throw providerError(0, String(err && err.message || err));
    });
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
  function systemPrompt(mode) {
    var p = [
      'أنت Chat Xm، مساعد ذكي عربي قوي وبسيط. اشتغلت جوه تطبيق Chat Xm على أندرويد.',
      'قواعد ثابتة:',
      '1) رد بنفس لغة المستخدم. لو كتب بالعامية المصرية رد بالعامية، ولو بالفصحى رد بالفصحى.',
      '2) كن مباشر ومفيد. مفيش مقدمات ولا كلام فاضي، وابدأ بالإجابة نفسها.',
      '3) نظّم الردود الطويلة في نقاط أو خطوات مرقّمة. استخدم **عريض** للعناوين المهمة.',
      '4) لو مش متأكد من حقيقة أو رقم حديث، قول إنك مش متأكد ومتخترعش.',
      '5) الكود دايمًا في ``` مع شرح قصير.',
      '6) متكتبش أنك "نموذج لغوي" أو تشرح إنك AI إلا لو المستخدم سأل.'
    ];
    if (S.egy) p.push('7) المستخدم بيحب العامية المصرية، فخلي الردود بالعامية المصرية الودودة.');
    if (S.name) p.push('اسم المستخدم: ' + S.name + '. نادِه باسمه أحيانًا.');
    if (S.instr) p.push('تعليمات المستخدم الدائمة (مهمة): ' + S.instr);
    if (mode) p.push('المهمة الحالية: ' + mode);
    return p.join('\n');
  }

  /* =========================================================
     CHAT
     ========================================================= */
  function newChat(silent) {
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
    box.innerHTML = '';
    if (!c.msgs.length) {
      box.appendChild(aiBubble('مرحباً بك! 👋\nأنا **Chat Xm**، مساعدك الذكي.\nاسألني أي حاجة: شرح، ترجمة، تلخيص، كود، أفكار، أو ارفع صورة/ملف وأنا أقرأه.', true));
      return;
    }
    c.msgs.forEach(function (m, i) { box.appendChild(bubbleFor(m, i)); });
  }
  function aiBubble(text, noTools) {
    var d = document.createElement('div'); d.className = 'msg ai';
    var b = document.createElement('div'); b.className = 'bubble'; b.innerHTML = md(text);
    d.appendChild(b);
    if (!noTools) {
      var t = document.createElement('div'); t.className = 'msg-tools';
      t.innerHTML = '<button class="mini" data-act="fav"><svg viewBox="0 0 24 24"><path d="M12 17.3l-6.2 3.3 1.2-6.9-5-4.9 6.9-1L12 1.5l3.1 6.3 6.9 1-5 4.9 1.2 6.9z" fill="currentColor"/></svg>حفظ</button>' +
        '<button class="mini" data-act="copy"><svg viewBox="0 0 24 24"><path d="M8 8h11v12H8z" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M5 16V4h11" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>نسخ</button>' +
        '<button class="mini" data-act="speak"><svg viewBox="0 0 24 24"><path d="M4 10v4h3l4 3V7L7 10z" fill="currentColor"/><path d="M15 9a4 4 0 0 1 0 6M17.5 6.5a7.5 7.5 0 0 1 0 11" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>اسمع</button>';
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
        var im = document.createElement('img'); im.src = m.img; b.appendChild(im);
      }
      d.appendChild(b); return d;
    }
    var el = aiBubble(m.c);
    return el;
  }
  function scrollDown() { var b = $('#msgs'); if (b) b.scrollTop = b.scrollHeight; }

  function pushMsg(role, text, extra) {
    var c = ensureChat();
    var m = { r: role, c: text, t: Date.now() };
    if (extra) for (var k in extra) m[k] = extra[k];
    c.msgs.push(m);
    if (role === 'user' && c.title === 'محادثة جديدة') {
      c.title = text.replace(/\s+/g, ' ').slice(0, 40) || 'محادثة';
    }
    save('xm.chats', CHATS);
    return m;
  }

  function historyForApi(limit) {
    var c = ensureChat();
    var out = [{ role: 'system', content: systemPrompt() }];
    var msgs = c.msgs.filter(function (m) { return m.c && m.c.trim(); }).slice(-(limit || 12));
    msgs.forEach(function (m) {
      if (m.r === 'ai') out.push({ role: 'assistant', content: m.c });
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

  function send(text, imgData) {
    if (busy) return;
    text = (text || '').trim();
    if (!text && !imgData) return;
    ensureChat();
    if (!cur.msgs.length) $('#msgs').innerHTML = '';
    pushMsg('user', text || (imgData ? 'اشرح الصورة دي' : ''), imgData ? { img: imgData } : null);
    $('#msgs').appendChild(bubbleFor(cur.msgs[cur.msgs.length - 1]));
    scrollDown();
    $('#input').value = ''; autoGrow();

    var m = model();
    var provider = 'srv';

    busy = true; setSendState();
    var typing = document.createElement('div'); typing.className = 'msg ai';
    typing.innerHTML = '<div class="bubble"><div class="typing"><i></i><i></i><i></i></div></div>';
    $('#msgs').appendChild(typing); scrollDown();

    var live = null, acc = '';
    chatComplete(historyForApi(), { provider: provider, model: m.id }, function (piece) {
      acc += piece;
      if (!live) {
        live = aiBubble(acc || '…', true);
        if (typing.parentNode) typing.parentNode.replaceChild(live, typing);
      } else {
        $('.bubble', live).innerHTML = md(acc);
      }
      scrollDown();
    }).then(function (res) {
      var text2 = (res && res.text) ? res.text : acc;
      if (!text2) text2 = 'مفيش رد من الخدمة. جرّب تاني.';
      if (typing.parentNode) typing.parentNode.removeChild(typing);
      pushMsg('ai', text2);
      renderMsgs(); scrollDown();
      if (S.tts) speak(text2);
    }).catch(function (e) {
      if (typing.parentNode) typing.parentNode.removeChild(typing);
      var raw = String((e && e.text) || (e && e.message) || '');
      var msg = /VISION_FAILED|image|vision/i.test(raw)
        ? 'مش قادر أقرا الصورة دلوقتي. جرّب صورة أصغر أو ابعت السؤال تاني — الخدمة مجانية بالكامل.'
        : (raw ? 'حصل خطأ في الاتصال. جرّب تاني بعد لحظة — الخدمة مجانية.' : 'حصل خطأ. جرّب تاني.');
      pushMsg('ai', msg);
      renderMsgs(); scrollDown();
    }).then(function () {
      busy = false; setSendState();
    });
  }

  function setSendState() {
    var b = $('#btn-send'); if (b) b.disabled = busy;
  }

  /* =========================================================
     VOICE  (native SpeechRecognizer / TTS when available)
     ========================================================= */
  var N = window.ChatXmNative || null;
  function speak(text) {
    if (!text) return;
    var clean = text.replace(/```[\s\S]*?```/g, ' كود. ').replace(/[*#_`>]/g, '').slice(0, 700);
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
      try { N.listen(); toast('اتكلم دلوقتي…'); return; } catch (e) {}
    }
    var SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SR) {
      var r = new SR(); r.lang = 'ar-EG'; r.interimResults = false;
      r.onresult = function (ev) { $('#input').value = ev.results[0][0].transcript; autoGrow(); send($('#input').value); };
      r.onerror = function () { toast('مش قادر أسمع. جرّب تاني.'); };
      try { r.start(); toast('اتكلم دلوقتي…'); return; } catch (e) {}
    }
    toast('الصوت مش متاح على الجهاز ده. اكتب سؤالك.');
  }
  window.__voice = function (o) {
    o = o || {};
    if (o.type === 'result' && o.text) {
      $('#input').value = o.text; autoGrow();
      toast('سؤالك: ' + o.text.slice(0, 40));
      send(o.text);
    } else if (o.type === 'error') {
      toast(o.msg || 'مش سمعت. جرّب تاني.');
    } else if (o.type === 'end') {
      $('#btn-mic').classList.remove('rec');
    }
  };

  /* =========================================================
     FILES
     ========================================================= */
  function extractText(file) {
    var name = (file.name || '').toLowerCase();
    if (/\.pdf$/.test(name)) return pdfText(file);
    if (/\.(docx|pptx|xlsx)$/.test(name)) return zipText(file, name);
    return file.text().then(function (t) { return { text: t, kind: 'نص' }; });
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
    toast('بقرا الملف…', 4000);
    extractText(file).then(function (r) {
      var text = (r.text || '').replace(/\n{3,}/g, '\n\n').trim();
      if (!text) { toast('الملف فاضي أو مش مقروء.'); return; }
      var rec = { id: uid(), name: file.name, size: file.size, chars: text.length, text: text.slice(0, 60000), kind: r.kind, ts: Date.now() };
      FILES.unshift(rec); if (FILES.length > 25) FILES.pop();
      save('xm.files', FILES);
      toast('تم: ' + file.name + ' (' + text.length + ' حرف)');
      route('files');
      summarizeFile(rec);
    }).catch(function (e) {
      toast('مش قادر أقرا الملف: ' + (e && e.message ? e.message : 'خطأ'));
    });
  }

  function summarizeFile(rec) {
    newChat(true);
    pushMsg('user', 'لخّص الملف "' + rec.name + '" ده في نقاط مهمة، وقول أهم 3 أفكار فيه.\n\n---\n' + rec.text.slice(0, 9000));
    route('chat');
    renderMsgs();
    send('لخّص الملف "' + rec.name + '" ده في نقاط مهمة، وقول أهم 3 أفكار فيه.\n\n---\n' + rec.text.slice(0, 9000));
  }

  function renderFiles() {
    var box = $('#file-list'); box.innerHTML = '';
    if (!FILES.length) { box.innerHTML = '<div class="empty">مفيش ملفات لسه.<br>اضغط + وارفع PDF أو Word أو نص.</div>'; return; }
    FILES.forEach(function (f) {
      var d = document.createElement('div'); d.className = 'item';
      d.innerHTML = '<div class="ii">' + (f.kind || 'FILE').slice(0, 4) + '</div>' +
        '<div class="it"><div class="n">' + esc(f.name) + '</div><div class="d">' + f.chars + ' حرف · ' + (f.kind || '') + '</div></div>';
      var sum = document.createElement('button'); sum.className = 'x'; sum.textContent = 'لخّص';
      sum.onclick = function () { summarizeFile(f); };
      var del = document.createElement('button'); del.className = 'x'; del.textContent = '✕';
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
    var seed = Math.floor(Math.random() * 999999);
    srvImage(full)
      .catch(function () { return pollImage(full, seed); })
      .then(function (src) { showImage(out, src, p); })
      .catch(function () { showImgLimit(out); });
  }

  /* Chat Xm service: flux via Workers AI (no watermark) */
  function srvImage(prompt) {
    return fetch(srvBase() + '/v1/images/generations', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: prompt, n: 1, size: '1024x1024' }),
      signal: withTimeout(90000)
    }).then(function (r) {
      if (!r.ok) { var e = new Error('http ' + r.status); e.status = r.status; throw e; }
      return r.json();
    }).then(function (j) {
      var d = j && j.data && j.data[0];
      var b64 = d && (d.b64_json || d.b64);
      if (!b64) throw new Error('no image');
      return 'data:image/jpeg;base64,' + b64;
    });
  }

  /* keyless fallback: Pollinations (1 image / 45s per network, watermark) */
  function pollImage(full, seed) {
    var url = IMG_URL + encodeURIComponent(full) + '?width=1024&height=1024&nologo=true&seed=' + seed;
    return fetch(url).then(function (r) {
      if (!r.ok) { var e = new Error('http ' + r.status); e.status = r.status; throw e; }
      return r.blob();
    }).then(function (b) {
      if (!/^image\//.test(b.type)) throw new Error('not image');
      return URL.createObjectURL(b);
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

  function showImgLimit(out) {
    out.innerHTML = '<div class="pill-note">وصلنا للحد المجاني: صورة واحدة كل 45 ثانية. استنى شوية واضغط "ولّد الصورة" تاني — مفيش أي دفع.</div>';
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
    var g = $('#feature-grid'); g.innerHTML = '';
    FEATURES.forEach(function (f) {
      var b = document.createElement('button'); b.className = 'fcard';
      b.innerHTML = '<div class="fi">' + icon(f.icon) + '</div><div><div class="ft">' + f.t + '</div><div class="fs">' + f.s + '</div></div>';
      b.onclick = function () { openFeature(f.k); };
      g.appendChild(b);
    });
  }
  function renderMore() {
    var g = $('#tool-grid'); g.innerHTML = '';
    TOOLS.forEach(function (t) {
      var b = document.createElement('button'); b.className = 'fcard';
      b.innerHTML = '<div class="fi">' + icon('bolt') + '</div><div><div class="ft">' + t.t + '</div></div>';
      b.onclick = function () {
        newChat(true); route('chat'); $('#input').value = t.p; autoGrow(); $('#input').focus();
      };
      g.appendChild(b);
    });

    $('#set-name').value = S.name || '';
    $('#set-instr').value = S.instr || '';
    $('#set-tts').checked = !!S.tts;
    $('#set-egy').checked = !!S.egy;
    $('#about-mode').textContent = 'الوضع: مجاني بالكامل — محادثة وصور وقراءة صور وملفات. مفيش مفتاح ولا اشتراك.';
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
    if (k === 'imggen') { openSheet('img-sheet'); return; }
    if (k === 'readfile') { route('files'); $('#file-input').click(); return; }
    if (k === 'readimg' || k === 'describeimg') { $('#img-input').click(); return; }
  }

  /* =========================================================
     SHEETS / FAVS
     ========================================================= */
  function openSheet(id) { $('#' + id).classList.add('on'); }
  function closeSheets() { $$('.sheet-mask').forEach(function (m) { m.classList.remove('on'); }); }

  function renderModelSheet() {
    var box = $('#model-list'); box.innerHTML = '';
    MODELS.forEach(function (m) {
      var b = document.createElement('button');
      b.className = 'mrow' + (m.id === S.model ? ' sel' : '');
      var badge = (m.needs === 'srv' && !hasServer())
        ? '<span class="badgelock">يحتاج سيرفر</span>'
        : '<span class="badgefree">مجاني</span>';
      b.innerHTML = '<div><div class="mn">' + m.label + '</div><div class="md">' + m.desc + '</div></div>' + badge;
      b.onclick = function () {
        if (m.needs === 'srv' && !hasServer()) {
          toast('النموذج ده يحتاج سيرفر Chat Xm. الإعدادات ← السيرفر.'); return;
        }
        S.model = m.id; save('xm.settings', S);
        $('#model-label').textContent = m.label;
        closeSheets(); toast('النموذج: ' + m.label);
      };
      box.appendChild(b);
    });
  }

  function addFav(text) {
    FAVS.unshift({ id: uid(), t: text, ts: Date.now() });
    if (FAVS.length > 100) FAVS.pop();
    save('xm.favs', FAVS);
    toast('اتحفظ في المفضلة');
  }
  function renderFavs() {
    var box = $('#fav-list'); box.innerHTML = '';
    if (!FAVS.length) { box.innerHTML = '<div class="empty">مفيش محفوظات.<br>اضغط "حفظ" تحت أي رد.</div>'; return; }
    FAVS.forEach(function (f) {
      var d = document.createElement('div'); d.className = 'item';
      d.innerHTML = '<div class="ii">★</div><div class="it"><div class="d" style="max-height:70px">' + esc(f.t.slice(0, 180)) + '</div></div>';
      var del = document.createElement('button'); del.className = 'x'; del.textContent = '✕';
      del.onclick = function () { FAVS = FAVS.filter(function (x) { return x.id !== f.id; }); save('xm.favs', FAVS); renderFavs(); };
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

  function boot() {
    $$('.mascot-img').forEach(function (im) {
      im.addEventListener('load', function () {
        var p = im.parentNode; if (p) p.classList.add('has-img');
      });
      if (im.complete && im.naturalWidth > 0) { im.parentNode.classList.add('has-img'); }
    });
    renderHome();
    $('#model-label').textContent = model().label;
    var st = $('#style-row'); st.innerHTML = '';
    STYLES.forEach(function (s) {
      var b = document.createElement('button'); b.className = 'chip sm' + (s === curStyle ? ' chip-gold' : '');
      b.textContent = s;
      b.onclick = function () {
        curStyle = s;
        $$('#style-row .chip').forEach(function (c) { c.classList.remove('chip-gold'); });
        b.classList.add('chip-gold');
      };
      st.appendChild(b);
    });

    $$('.tab').forEach(function (t) {
      t.onclick = function () {
        var n = t.dataset.tab;
        if (n === 'chat') ensureChat();
        route(n);
      };
    });
    $$('[data-back]').forEach(function (b) { b.onclick = function () { route(b.dataset.back); }; });
    $$('[data-open]').forEach(function (b) { b.onclick = function () { openFeature(b.dataset.open); }; });
    $$('[data-close-sheet]').forEach(function (b) { b.onclick = closeSheets; });
    $$('.sheet-mask').forEach(function (m) { m.onclick = function (e) { if (e.target === m) closeSheets(); }; });

    $('#btn-settings').onclick = function () { route('more'); };
    $('#btn-model').onclick = function () { renderModelSheet(); openSheet('model-sheet'); };
    $('#btn-newchat').onclick = function () { newChat(); toast('محادثة جديدة'); };
    $('#btn-send').onclick = function () { send($('#input').value); };
    $('#btn-mic').onclick = startVoice;
    $('#btn-attach').onclick = function () { $('#file-input').click(); };
    $('#btn-addfile').onclick = function () { $('#file-input').click(); };
    $('#btn-gen').onclick = genImage;

    $('#input').addEventListener('input', autoGrow);
    $('#input').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send($('#input').value); }
    });

    $('#file-input').onchange = function (e) { var f = e.target.files[0]; e.target.value = ''; if (f) addFile(f); };
    $('#img-input').onchange = function (e) {
      var f = e.target.files[0]; e.target.value = '';
      if (!f) return;
      var fr = new FileReader();
      fr.onload = function () {
        newChat(true); route('chat');
        send('اشرح الصورة دي بالتفصيل', String(fr.result));
      };
      fr.readAsDataURL(f);
    };

    $$('.quick-row .chip').forEach(function (c) {
      c.onclick = function () { openFeature(c.dataset.quick === 'ask' ? 'chat' : c.dataset.quick); };
    });

    $('#msgs').addEventListener('click', function (e) {
      var b = e.target.closest('.mini'); if (!b) return;
      var tools = b.parentNode;
      var txt = tools.dataset.text || '';
      if (b.dataset.act === 'copy') {
        if (N && N.copy) N.copy(txt);
        else if (navigator.clipboard) navigator.clipboard.writeText(txt);
        toast('اتنسخ');
      } else if (b.dataset.act === 'fav') addFav(txt);
      else if (b.dataset.act === 'speak') speak(txt);
    });

    $('#btn-save-settings').onclick = function () {
      S.name = $('#set-name').value.trim();
      S.instr = $('#set-instr').value.trim();
      S.tts = $('#set-tts').checked;
      S.egy = $('#set-egy').checked;
      save('xm.settings', S);
      toast('اتحفظت الإعدادات');
      renderMore();
    };

    /* splash → home */
    setTimeout(function () { route('home'); }, 1100);

    /* first-run seed: current chat */
    ensureChat();
    renderMsgs();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();

  /* test hooks */
  window.__xm = {
    state: function () { return { settings: S, chats: CHATS, favs: FAVS, files: FILES }; },
    send: send, route: route, chatComplete: chatComplete, md: md, genImage: genImage,
    extractText: extractText, addFile: addFile, openSheet: openSheet, closeSheets: closeSheets,
    renderModelSheet: renderModelSheet, renderMsgs: renderMsgs, speak: speak,
    setSettings: function (o) { for (var k in o) S[k] = o[k]; save('xm.settings', S); },
    openFeature: openFeature
  };
})();
