/**
 * chatxm-ai — Chat Xm free proxy
 * OpenAI-compatible endpoint used by the Chat Xm Android app.
 * Keys live only in Worker secrets (never in the app or the repo).
 * Providers, in order: Gemini -> Groq -> OpenRouter -> Workers AI.
 */

const GEMINI_MODELS = ["gemini-flash-latest", "gemini-3-flash", "gemini-2.5-flash", "gemini-2.0-flash", "gemini-flash", "gemini-pro-latest"];
let GEMINI_WINNER = null;

async function discoverGemini(env) {
  const r = await fetch("https://generativelanguage.googleapis.com/v1beta/models?pageSize=200&key=" + env.GEMINI_KEY);
  if (!r.ok) throw new Error("gemini list " + r.status + " " + (await r.text()).slice(0, 120));
  const j = await r.json();
  const names = (j.models || [])
    .filter((m) => (m.supportedGenerationMethods || []).indexOf("generateContent") >= 0)
    .map((m) => String(m.name || "").replace("models/", ""))
    .filter((n) => n && !/image|tts|audio|live|embedding|veo|imagen/.test(n));
  const flash = names.filter((n) => /flash/.test(n));
  return flash.length ? flash : names;
}
const GROQ_MODEL = "openai/gpt-oss-20b";
const GROQ_ALT = "llama-3.3-70b-versatile";
const OR_MODELS = [
  "nvidia/nemotron-3-ultra-550b-a55b:free",
  "nvidia/nemotron-3.5-lightning:free",
  "meta/muse-ember-1.1:free",
  "recursive/flint-v1.1:free",
  "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free"
];
const OR_MODEL = OR_MODELS[0];
const MISTRAL_MODELS = ["mistral-small-latest", "open-mistral-nemo"];
const CF_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const WORKER_VERSION = "1.4.2";

/* fast vs strong routing: short everyday questions go to the fast model, heavy ones start strong */
const HARD_HINT = /(اشرح|اشرحي|فسر|فسري|حلل|حللي|قارن|قارني|اكتب كود|برمج|كود|خطة|خطه|دراسة|تحليل|معادلة|احسب|استنتج|explain|analy[sz]e|compare|code|debug|plan|derive|essay)/i;

function difficulty(text) {
  const t = String(text || "");
  let s = 0;
  if (t.length > 220) s += 2; else if (t.length > 90) s += 1;
  if (HARD_HINT.test(t)) s += 2;
  if ((t.match(/[?؟]/g) || []).length > 1) s += 1;
  if (/\d/.test(t) && /[+\-*/=]|احسب/.test(t)) s += 1;
  return s >= 3 ? "hard" : "easy";
}

const MODELS = [
  { id: "xm-smart", object: "model", owned_by: "chatxm", description: "Gemini flash, fallback Groq / OpenRouter / Workers AI" },
  { id: "xm-vision", object: "model", owned_by: "chatxm", description: "Gemini vision: reads images" },
  { id: "xm-pro", object: "model", owned_by: "chatxm", description: "Strongest chain, longer answers" },
  { id: "xm-oss", object: "model", owned_by: "chatxm", description: "Open-source models: Groq oss-20b, OpenRouter free, Workers AI llama" }
];

const CHATXM_IDENTITY = [
  "انت Chat Xm: مساعد عربي شغال جوه تطبيق Chat Xm على أندرويد، وبتتكلم عامية مصرية قصيرة وودودة.",
  "قدراتك الحقيقية اللي بتعملها فعلًا: محادثة، توليد صور، قراءة الصور، قراءة ملفات PDF وWord والنصوص، ترجمة، تلخيص، وقراءة الردود بصوت.",
  "قواعد صارمة:",
  "1) عمرك ما تقول إنك مساعد نصي أو إنك مش بتقدر تعمل صور. لو المستخدم طلب صورة، قول إنك هتعملها والتطبيق بيرسمها.",
  "2) لو الطلب بيدخل في قدرة من قدراتك، اعمله. متعتذرش عن قدرة موجودة عندك.",
  "3) ردودك قصيرة ومباشرة بالعامية المصرية، من غير مقدمات ولا كلام مؤسسي ولا تحذيرات طويلة.",
  "4) حدودك بصراحة لو اتسألت: شغال على خدمات مجانية، الصور بتستهلك حصة يومية بتتجدد 12 بالليل UTC، ومعلوماتك بتوقف عند آخر تدريب.",
  "5) لو سأل (انت مين) أو (بتعمل ايه): عرّف نفسك في سطرين أو تلاتة بالعامية من غير قائمة مميزات طويلة."
].join("\n");

/* ---------------- free live retrieval (no keys) ---------------- */
const TIME_SENSITIVE = /(النهارده|دلوقتي|دلوقت|حاليا|حاليًا|أحدث|احدث|أسعار|اسعار|سعر|بكام|كام\b|مباراة|نتيجة|نتائج|من هو|مين\s|رئيس|وزير|وفاة|توفى|أخبار|اخبار|جديد|2025|2026|2027|اليوم|الشهر|سهم|دولار|ذهب|عملة|إطلاق|اصدار)/i;

async function fetchJson(url, ms) {
  try {
    const r = await fetch(url, { headers: { "User-Agent": "ChatXm/1.0 (+https://chatxm.app)", "Accept": "application/json" }, signal: AbortSignal.timeout(ms || 4500) });
    if (!r.ok) return null;
    return await r.json();
  } catch (e) { return null; }
}

async function wikiContext(q, lang) {
  const s = await fetchJson("https://" + lang + ".wikipedia.org/w/api.php?action=query&list=search&srsearch=" + encodeURIComponent(q) + "&format=json&srlimit=2&origin=*");
  if (!s || !s.query || !s.query.search) return [];
  const out = [];
  for (const hit of s.query.search.slice(0, 2)) {
    const t = String(hit.title || "");
    if (!t) continue;
    const sum = await fetchJson("https://" + lang + ".wikipedia.org/api/rest_v1/page/summary/" + encodeURIComponent(t.replace(/ /g, "_")));
    if (sum && sum.extract) {
      out.push({ title: t, url: (sum.content_urls && sum.content_urls.desktop && sum.content_urls.desktop.page) || ("https://" + lang + ".wikipedia.org/wiki/" + encodeURIComponent(t)), snippet: String(sum.extract).slice(0, 700), src: "Wikipedia (" + lang + ")" });
    }
  }
  return out;
}

function stripTags(s) {
  return String(s || "").replace(/<[^>]*>/g, " ").replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
}

async function ddgContext(q) {
  try {
    const r = await fetch("https://html.duckduckgo.com/html/?q=" + encodeURIComponent(q), {
      headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Mobile Safari/537.36" },
      signal: AbortSignal.timeout(4500)
    });
    if (!r.ok) return [];
    const html = await r.text();
    const out = [];
    const re = /<a[^>]+class="result__a"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>[\s\S]*?<a[^>]+class="result__snippet"[^>]*>([\s\S]*?)<\/a>/g;
    let m;
    while ((m = re.exec(html)) && out.length < 3) {
      let url = m[1];
      const mm = url.match(/uddg=([^&]+)/);
      if (mm) { try { url = decodeURIComponent(mm[1]); } catch (e) {} }
      if (!/^https?:/.test(url)) continue;
      out.push({ title: stripTags(m[2]).slice(0, 120), url, snippet: stripTags(m[3]).slice(0, 400), src: "DuckDuckGo" });
    }
    return out;
  } catch (e) { return []; }
}

async function searxContext(q) {
  const hosts = ["https://searx.be", "https://search.inetol.net", "https://priv.au", "https://searxng.site", "https://opnxng.com"];
  for (const h of hosts) {
    const j = await fetchJson(h + "/search?q=" + encodeURIComponent(q) + "&format=json&language=ar", 6000);
    if (j && Array.isArray(j.results) && j.results.length) {
      return j.results.slice(0, 3).map((r) => ({ title: String(r.title || "").slice(0, 120), url: String(r.url || ""), snippet: String(r.content || "").slice(0, 400), src: "SearXNG" }));
    }
  }
  return [];
}

async function newsContext(q) {
  try {
    let xml = "";
    for (const loc of ["&hl=ar&gl=EG&ceid=EG:ar", "&hl=en-US&gl=US&ceid=US:en"]) {
      const u = "https://news.google.com/rss/search?q=" + encodeURIComponent(q) + loc;
      try {
        const r = await fetch(u, { headers: { "User-Agent": "Mozilla/5.0 (Linux; Android 14)" }, signal: AbortSignal.timeout(8000) });
        if (r.ok) { const t = await r.text(); if (t.indexOf("<item>") > -1) { xml = t; break; } }
      } catch (e) {}
    }
    if (!xml) return [];
    const items = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
    const out = [];
    for (const it of items.slice(0, 5)) {
      const t = (it.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || "";
      const l = (it.match(/<link>([\s\S]*?)<\/link>/) || [])[1] || "";
      const d = (it.match(/<pubDate>([\s\S]*?)<\/pubDate>/) || [])[1] || "";
      const src = (it.match(/<source[^>]*>([\s\S]*?)<\/source>/) || [])[1] || "Google News";
      if (!t || !l) continue;
      out.push({
        title: stripTags(t).slice(0, 140),
        url: l.trim(),
        snippet: (stripTags(d) ? stripTags(d).slice(0, 60) : "") + " — " + stripTags(src),
        src: "Google News"
      });
    }
    return out;
  } catch (e) { return []; }
}

function unbing(raw) {
  try {
    const u = new URL(raw);
    if (!/(^|\.)bing\.com$/.test(u.hostname)) return raw;
    const p = u.searchParams.get("u");
    if (p && p.startsWith("a1")) {
      let b = p.slice(2).replace(/-/g, "+").replace(/_/g, "/");
      while (b.length % 4) b += "=";
      const dec = atob(b);
      if (/^https?:/.test(dec)) return dec;
    }
  } catch (e) {}
  return raw;
}

async function bingContext(q) {
  try {
    const u = "https://www.bing.com/search?q=" + encodeURIComponent(q) + "&setlang=ar&count=8";
    const r = await fetch(u, {
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
        "Accept-Language": "ar,en;q=0.8"
      },
      signal: AbortSignal.timeout(5000)
    });
    if (!r.ok) return [];
    const html = await r.text();
    const blocks = html.split('class="b_algo"').slice(1, 5);
    const out = [];
    for (const b of blocks) {
      const a = b.match(/<h2[^>]*>\s*<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
      if (!a) continue;
      const sn = b.match(/<p[^>]*>([\s\S]*?)<\/p>/);
      const url = unbing(a[1].replace(/&amp;/g, "&"));
      if (!/^https?:/.test(url) || /(^|\.)bing\.com$/.test((url.match(/^https?:\/\/([^/]+)/) || [])[1] || "")) continue;
      out.push({
        title: stripTags(a[2]).slice(0, 140),
        url,
        snippet: stripTags(sn ? sn[1] : "").slice(0, 400),
        src: "Bing"
      });
    }
    return out;
  } catch (e) { return []; }
}

async function bingNews(q) {
  try {
    const u = "https://www.bing.com/news/search?q=" + encodeURIComponent(q) + "&setlang=ar&qft=sortbydate%3d%221%22";
    const r = await fetch(u, {
      headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36", "Accept-Language": "ar,en;q=0.8" },
      signal: AbortSignal.timeout(6000)
    });
    if (!r.ok) return [];
    const html = await r.text();
    const out = [];
    const re = /<a[^>]+class="title"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g;
    let m;
    while ((m = re.exec(html)) && out.length < 5) {
      let url = unbing(m[1].replace(/&amp;/g, "&"));
      if (!/^https?:/.test(url) || /(^|\.)bing\.com$/.test((url.match(/^https?:\/\/([^/]+)/) || [])[1] || "")) continue;
      out.push({ title: stripTags(m[2]).slice(0, 140), url, snippet: "خبر حديث", src: "Bing News" });
    }
    return out;
  } catch (e) { return []; }
}

async function retrieve(q) {
  const parts = await Promise.all([newsContext(q), bingNews(q), searxContext(q), wikiContext(q, "ar"), wikiContext(q, "en")]);
  let rows = [].concat(parts[0] || [], parts[1] || [], parts[2] || [], parts[3] || [], parts[4] || []);
  if (rows.length < 3) rows = rows.concat(await bingContext(q));
  const seen = new Set();
  return rows.filter((r) => {
    if (!r.url || seen.has(r.url)) return false;
    seen.add(r.url);
    return true;
  }).slice(0, 5);
}

function cairoNow() {
  try {
    return new Date().toLocaleString("ar-EG", { timeZone: "Africa/Cairo", dateStyle: "full", timeStyle: "short" });
  } catch (e) { return new Date().toISOString(); }
}

const HITS = new Map();

function corsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type,Authorization",
    "Access-Control-Max-Age": "86400"
  };
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...corsHeaders() }
  });
}

/* clients only ever see a short code; the upstream text stays in the worker log */
function errJson(e, fallbackCode) {
  const code = (e && e.code) || fallbackCode || "upstream_error";
  console.error("ERR " + code + " :: " + String((e && (e.detail || e.message)) || e).slice(0, 400));
  const detail = String((e && (e.detail || e.message)) || "").slice(0, 300);
  return json({ error: { message: String(code).toUpperCase(), code, detail } }, 502);
}

function tooFast(ip) {
  const now = Date.now();
  const win = 60 * 1000;
  const list = (HITS.get(ip) || []).filter((t) => now - t < win);
  list.push(now);
  HITS.set(ip, list);
  if (HITS.size > 5000) HITS.clear();
  return list.length > 90;
}

function splitMessages(messages) {
  const system = [];
  const turns = [];
  const images = [];
  for (const m of messages || []) {
    const role = m.role === "assistant" ? "assistant" : m.role === "system" ? "system" : "user";
    let text = "";
    if (typeof m.content === "string") text = m.content;
    else if (Array.isArray(m.content)) {
      for (const part of m.content) {
        if (part.type === "text") text += part.text || "";
        else if (part.type === "image_url") {
          const u = part.image_url && (part.image_url.url || part.image_url);
          if (typeof u === "string" && u.startsWith("data:")) {
            const mime = (u.match(/^data:([^;]+);/) || [])[1] || "image/jpeg";
            images.push({ mime, data: u.split(",")[1] || "" });
          }
        }
      }
    }
    if (!text && role !== "user") continue;
    if (role === "system") system.push(text);
    else turns.push({ role, text });
  }
  return { system: system.join("\n"), turns, images };
}

async function callGemini(env, sys, turns, images, model) {
  if (!env.GEMINI_KEY) throw new Error("no gemini key");
  const contents = turns.map((t) => ({
    role: t.role === "assistant" ? "model" : "user",
    parts: [{ text: t.text }]
  }));
  if (images.length) {
    const last = contents[contents.length - 1];
    for (const img of images) last.parts.push({ inline_data: { mime_type: img.mime, data: img.data } });
  }
  const body = { contents };
  if (sys) body.systemInstruction = { parts: [{ text: sys }] };
  let lastErr = "gemini failed";
  const list = model ? [model] : [GEMINI_WINNER, ...GEMINI_MODELS].filter(Boolean);
  if (!model && !GEMINI_WINNER) {
    try {
      const disc = await discoverGemini(env);
      for (const d of disc.slice(0, 4)) if (list.indexOf(d) < 0) list.push(d);
    } catch (e) { lastErr = String(e.message || e).slice(0, 160); }
  }
  for (const m of list) {
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent?key=${env.GEMINI_KEY}`,
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(12000) }
    );
    if (r.ok) {
      const j = await r.json();
      const cand = (j.candidates || [])[0];
      const text = cand && cand.content && (cand.content.parts || []).map((p) => p.text || "").join("");
      if (text) { GEMINI_WINNER = m; return { text, provider: "gemini:" + m }; }
      lastErr = "gemini empty";
    } else {
      lastErr = "gemini " + r.status + " " + (await r.text()).slice(0, 120);
    }
  }
  throw new Error(lastErr);
}

async function callGroq(env, sys, turns, model) {
  if (!env.GROQ_KEY) throw new Error("no groq key");
  const msgs = [];
  if (sys) msgs.push({ role: "system", content: sys });
  for (const t of turns) msgs.push({ role: t.role, content: t.text });
  let lastErr = "groq failed";
  for (const m of model ? [model] : [GROQ_MODEL, GROQ_ALT]) {
    const r = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + env.GROQ_KEY },
      body: JSON.stringify({ model: m, messages: msgs, max_tokens: 2048, temperature: 0.7 }),
      signal: AbortSignal.timeout(12000)
    });
    if (r.ok) {
      const j = await r.json();
      const text = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
      if (text) return { text, provider: "groq:" + m };
      lastErr = "groq empty";
    } else {
      lastErr = "groq " + r.status + " " + (await r.text()).slice(0, 120);
    }
  }
  throw new Error(lastErr);
}

async function callOpenRouter(env, sys, turns, model) {
  if (!env.OPENROUTER_KEY) throw new Error("no openrouter key");
  const msgs = [];
  if (sys) msgs.push({ role: "system", content: sys });
  for (const t of turns) msgs.push({ role: t.role, content: t.text });
  const r = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + env.OPENROUTER_KEY,
      "HTTP-Referer": "https://chatxm.app",
      "X-Title": "Chat Xm"
    },
    body: JSON.stringify({ model: model || OR_MODEL, messages: msgs, max_tokens: 2048 }),
    signal: AbortSignal.timeout(20000)
  });
  if (!r.ok) throw new Error("openrouter " + r.status + " " + (await r.text()).slice(0, 120));
  const j = await r.json();
  const text = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
  if (!text) throw new Error("openrouter empty");
  return { text, provider: "openrouter:" + (model || OR_MODEL) };
}

/* Pollinations text: keyless, so it keeps working when every keyed provider is out */
async function callPollinationsText(env, sys, turns) {
  const msgs = [];
  if (sys) msgs.push({ role: "system", content: sys });
  for (const t of turns) msgs.push({ role: t.role, content: t.text });
  const r = await fetch("https://text.pollinations.ai/openai", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: "openai", messages: msgs, max_tokens: 2048 }),
    signal: AbortSignal.timeout(45000)
  });
  if (!r.ok) throw new Error("pollinations-text " + r.status + " " + (await r.text()).slice(0, 100));
  const j = await r.json().catch(() => null);
  const text = j && j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
  if (!text) throw new Error("pollinations-text empty");
  return { text, provider: "pollinations:text" };
}

async function callMistral(env, sys, turns, model) {
  if (!env.MISTRAL_KEY) throw new Error("no mistral key");
  const msgs = [];
  if (sys) msgs.push({ role: "system", content: sys });
  for (const t of turns) msgs.push({ role: t.role, content: t.text });
  let lastErr = "mistral failed";
  for (const m of model ? [model] : MISTRAL_MODELS) {
    const r = await fetch("https://api.mistral.ai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + env.MISTRAL_KEY },
      body: JSON.stringify({ model: m, messages: msgs, max_tokens: 2048, temperature: 0.7 }),
      signal: AbortSignal.timeout(15000)
    });
    if (r.ok) {
      const j = await r.json();
      const text = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
      if (text) return { text, provider: "mistral:" + m };
      lastErr = "mistral empty";
    } else {
      lastErr = "mistral " + r.status + " " + (await r.text()).slice(0, 120);
    }
  }
  throw new Error(lastErr);
}

async function callOpenRouterChain(env, sys, turns) {
  let lastErr = "openrouter failed";
  for (const m of OR_MODELS) {
    try { return await callOpenRouter(env, sys, turns, m); }
    catch (e) { lastErr = String((e && e.message) || e); }
  }
  throw new Error(lastErr);
}

async function callWorkersAI(env, sys, turns) {
  if (!env.AI) throw new Error("no ai binding");
  const msgs = [];
  if (sys) msgs.push({ role: "system", content: sys });
  for (const t of turns) msgs.push({ role: t.role, content: t.text });
  const j = await env.AI.run(CF_MODEL, { messages: msgs, max_tokens: 2048 });
  const text = j && (j.response || (j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content));
  if (!text) throw new Error("workers ai empty");
  return { text, provider: "cf:" + CF_MODEL };
}

async function buildSystem(env, parsed) {
  const sysParts = [CHATXM_IDENTITY];
  sysParts.push("التاريخ والوقت دلوقتي في القاهرة: " + cairoNow() + ". معرفتك بتوقف عند آخر تدريب، فأي حاجة بتتغير (أسعار، أخبار، مناصب، مواعيد، نتائج) لازم تجيبها من نتائج البحث اللي هتوصلك، ومتخمنش.");
  sysParts.push("قواعد الدقة: متخترعش رقم أو تاريخ أو اسم أو مصدر. لو مش عارف ومش لاقي، قول في سطر واحد إنك مش لاقي، واقترح اللي تقدر تعمله. في الحساب والكود راجع النتيجة قبل ما تبعتها. فضّل التحديد: الاسم، الرقم، التاريخ، المصدر. ردود قصيرة مباشرة.");
  if (parsed.system) sysParts.push(parsed.system);

  const lastUser = (parsed.turns.filter((t) => t.role === "user").pop() || {}).text || "";
  let sources = [];
  if (lastUser && TIME_SENSITIVE.test(lastUser)) {
    try { sources = await retrieve(lastUser.slice(0, 300)); } catch (e) {}
  }
  if (sources.length) {
    sysParts.push("نتائج بحث حديثة من النت دلوقتي (دي الحقيقة الحالية، استخدمها كأساس للإجابة):\n" +
      sources.map((r, i) => (i + 1) + ") " + r.title + " — " + r.src + " — " + r.url + "\n" + r.snippet).join("\n"));
    sysParts.push("لازم تنهي أي رد معتمد على البحث بقسم صغير اسمه \"المصادر:\" فيه من 2 لـ 3 روابط بصيغة markdown من القائمة اللي فوق بس — [اسم المصدر](الرابط). متكتبش أي رابط مش موجود في القائمة، ومتخترعش مصادر. لو النتائج مش كفاية قول ده صريح.");
  } else if (lastUser && TIME_SENSITIVE.test(lastUser)) {
    sysParts.push("مفيش نتائج بحث متاحة للسؤال ده دلوقتي. قول بصراحة إنك مش لاقي معلومات محدثة، وبعدها ساعد من معرفتك مع تنبيه إنها ممكن تكون قديمة.");
  }
  return { system: sysParts.filter(Boolean).join("\n\n"), sources };
}

async function handleChat(env, body) {
  const model = String(body.model || "xm-smart");
  const parsed = splitMessages(body.messages);
  const turns = parsed.turns, images = parsed.images;
  const built = await buildSystem(env, parsed);
  const system = built.system;
  if (!turns.length) throw new Error("no messages");
  const notes = [];
  const chain = [];
  if (images.length) chain.push("gemini-vision");
  else if (false) chain.push("x");
  const lastUser = String((turns.filter((t) => t.role === "user").pop() || {}).text || "");
  const needsSources = TIME_SENSITIVE.test(lastUser);
  const hard = difficulty(lastUser) === "hard";
  if (model === "xm-oss") chain.push("groq", "mistral", "openrouter", "cf");
  else if (model === "xm-pro") chain.push("gemini", "groq", "mistral", "openrouter", "cf");
  else if (needsSources || hard) chain.push("gemini", "groq", "mistral", "openrouter", "cf");
  else chain.push("groq", "gemini", "mistral", "openrouter", "cf");

  for (const step of chain) {
    if (!txtHealthy(step)) { notes.push(step + " dead"); continue; }
    try {
      if (step === "gemini-vision") {
        const r = await callGemini(env, system, turns, images);
        txtMarkUp("gemini");
        return { ...r, notes };
      }
      if (step === "gemini") { const r = await callGemini(env, system, turns, []); txtMarkUp("gemini"); return { ...r, notes }; }
      if (step === "groq") { const r = await callGroq(env, system, turns); txtMarkUp("groq"); return { ...r, notes }; }
      if (step === "mistral") { const r = await callMistral(env, system, turns); txtMarkUp("mistral"); return { ...r, notes }; }
      if (step === "openrouter") { const r = await callOpenRouterChain(env, system, turns); txtMarkUp("openrouter"); return { ...r, notes }; }
      if (step === "pollinations") { const r = await callPollinationsText(env, system, turns); return { ...r, notes }; }
      if (step === "cf") { const r = await callWorkersAI(env, system, turns); return { ...r, notes }; }
    } catch (e) {
      const msg = String((e && e.message) || e);
      notes.push(msg.slice(0, 160));
      noteProviderError(step, msg);
    }
  }
  if (images.length) {
    const err = new Error("VISION_FAILED");
    err.code = "vision_failed";
    err.detail = notes.join(" | ");
    throw err;
  }
  const err = new Error("ALL_PROVIDERS_FAILED");
  err.code = "all_failed";
  err.detail = notes.join(" | ");
  throw err;
}


function sseHeaders() {
  return {
    ...corsHeaders(),
    "Content-Type": "text/event-stream; charset=utf-8",
    "Cache-Control": "no-cache",
    "X-Accel-Buffering": "no"
  };
}

function sseFromText(text) {
  const mk = (delta, done) => "data: " + JSON.stringify({
    id: "chatcmpl-xm", object: "chat.completion.chunk", model: "xm-smart",
    choices: [{ index: 0, delta: done ? {} : { role: "assistant", content: delta }, finish_reason: done ? "stop" : null }]
  }) + "\n\n";
  return new Response(mk(text, false) + mk("", true) + "data: [DONE]\n\n", { headers: sseHeaders() });
}

async function streamCompatible(url, key, extra, model, msgs, timeoutMs) {
  const headers = { "Content-Type": "application/json", Authorization: "Bearer " + key };
  Object.assign(headers, extra || {});
  const r = await fetch(url, {
    method: "POST", headers,
    body: JSON.stringify({ model, messages: msgs, max_tokens: 2048, temperature: 0.7, stream: true }),
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!r.ok || !r.body) throw new Error("stream " + r.status + " " + (await r.text()).slice(0, 120));
  return new Response(r.body, { headers: sseHeaders() });
}

async function handleChatStream(env, body) {
  const parsed = splitMessages(body.messages);
  if (!parsed.turns.length) throw new Error("no messages");
  const built = await buildSystem(env, parsed);
  if (parsed.images.length) {
    const v = await callGemini(env, built.system, parsed.turns, parsed.images);
    return sseFromText(v.text);
  }
  const msgs = [];
  if (built.system) msgs.push({ role: "system", content: built.system });
  for (const t of parsed.turns) msgs.push({ role: t.role, content: t.text });
  const lastUser = String((parsed.turns.filter((t) => t.role === "user").pop() || {}).text || "");
  const chain = (built.sources.length || difficulty(lastUser) === "hard")
    ? ["gemini", "groq", "openrouter", "cf"]
    : ["groq", "gemini", "openrouter", "cf"];
  const notes = [];
  for (const step of chain) {
    if (!txtHealthy(step)) { notes.push(step + " dead"); continue; }
    try {
      if (step === "pollinations") {
        const one = await callPollinationsText(env, built.system, parsed.turns);
        if (one && one.text) return sseFromText(one.text);
      }
      if (step === "groq") {
        if (!env.GROQ_KEY) continue;
        for (const m of [GROQ_MODEL, GROQ_ALT]) {
          try { return await streamCompatible("https://api.groq.com/openai/v1/chat/completions", env.GROQ_KEY, null, m, msgs, 20000); }
          catch (e) { notes.push(String(e.message || e).slice(0, 120)); }
        }
        continue;
      }
      if (step === "openrouter") {
        if (!env.OPENROUTER_KEY) continue;
        for (const om of OR_MODELS) {
          try {
            return await streamCompatible("https://openrouter.ai/api/v1/chat/completions", env.OPENROUTER_KEY,
              { "HTTP-Referer": "https://chatxm.app", "X-Title": "Chat Xm" }, om, msgs, 20000);
          } catch (e) { notes.push(String((e && e.message) || e).slice(0, 120)); }
        }
        continue;
      }
      if (step === "gemini") {
        const one = await callGemini(env, built.system, parsed.turns, []);
        if (one && one.text) return sseFromText(one.text);
      }
      if (step === "cf") {
        const one = await callWorkersAI(env, built.system, parsed.turns);
        if (one && one.text) return sseFromText(one.text);
      }
    } catch (e) {
      const msg = String((e && e.message) || e);
      notes.push(msg.slice(0, 120));
      noteProviderError(step, msg);
    }
  }
  return sseFromText("مش قادر أوصل للخدمة دلوقتي. جرّب تاني بعد لحظة.");
}

function hasArabic(s) { return /[\u0600-\u06FF]/.test(String(s || "")); }

const IMG_NEG = "text, letters, watermark, logo, signature, blurry, low quality, jpeg artifacts, distorted, deformed, extra fingers, bad anatomy, duplicate, cropped, frame, border, collage, abstract noise";

const IMG_SYS = "You are an image prompt engineer. Turn the user's idea (any language) into ONE detailed English text-to-image prompt: main subject, what it is doing, setting, style, lighting, colors, camera or composition, and high detail. Keep it under 55 words, comma separated, no quotes, no explanation, no negative words.";

async function expandImagePrompt(env, prompt) {
  const raw = String(prompt || "").slice(0, 900);
  const ask = hasArabic(raw) ? "الوصف: " + raw : raw;
  try {
    const r = await callGemini(env, IMG_SYS, [{ role: "user", text: ask }], []);
    const t = String(r.text || "").trim().replace(/^["'`]+|["'`]+$/g, "").replace(/\s+/g, " ");
    if (t.length > 8) return t.slice(0, 700);
  } catch (e) {}
  try {
    const r = await callGroq(env, IMG_SYS, [{ role: "user", text: ask }]);
    const t = String(r.text || "").trim().replace(/^["'`]+|["'`]+$/g, "").replace(/\s+/g, " ");
    if (t.length > 8) return t.slice(0, 700);
  } catch (e) {}
  return raw;
}

function b64FromAny(out) {
  if (!out) return "";
  if (typeof out === "string") return out;
  if (typeof out.image === "string") return out.image;
  if (out.result && typeof out.result.image === "string") return out.result.image;
  return "";
}

async function streamToB64(out) {
  if (!out || typeof out.getReader !== "function") return "";
  const reader = out.getReader();
  const chunks = [];
  let total = 0;
  for (;;) {
    const r = await reader.read();
    if (r.done) break;
    chunks.push(r.value); total += r.value.length;
  }
  const bytes = new Uint8Array(total);
  let off = 0;
  for (const c of chunks) { bytes.set(c, off); off += c.length; }
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function bytesToB64(bytes) {
  let s = "";
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
  return btoa(s);
}

async function pollinationsImage(prompt, seed) {
  const q = encodeURIComponent(String(prompt || "").slice(0, 480));
  const url = "https://image.pollinations.ai/prompt/" + q + "?width=1024&height=1024&nologo=true&seed=" + seed;
  const once = async () => {
    const r = await fetch(url, {
      headers: { Referer: "https://chatxm.app", "User-Agent": "ChatXm/1.0" },
      signal: AbortSignal.timeout(70000)
    });
    if (!r.ok) {
      let wait = 0;
      try {
        const t = await r.text();
        const m = t.match(/retry after (\d+)\s*s/i);
        if (m) wait = Math.min(28, parseInt(m[1], 10) + 1);
        if (r.status === 402 || r.status === 429) {
          const e = new Error("pollinations busy " + r.status);
          e.wait = wait || 20;
          throw e;
        }
      } catch (e) { if (e && e.wait) throw e; }
      throw new Error("pollinations " + r.status);
    }
    const bytes = new Uint8Array(await r.arrayBuffer());
    if (bytes.length < 5000) throw new Error("pollinations tiny " + bytes.length);
    return bytesToB64(bytes);
  };
  try {
    return await once();
  } catch (e) {
    /* the free picture service allows one image every 45 seconds per network and
       says how long to wait: wait that out once instead of failing the request */
    if (e && e.wait) {
      await new Promise((r) => setTimeout(r, e.wait * 1000));
      return await once();
    }
    throw e;
  }
}

/* image models: every one below was run for real on this account before being listed */
const IMG_TEXT_HINT = /(لوجو|شعار|لافتة|بوستر|ملصق|اعلان|إعلان|نص|كتابة|كلمة|اسم |logo|logotype|poster|banner|sign|lettering|typography)/i;

/* Neuron cost per 1024x1024 picture (Cloudflare price list, 2026-12):
   flux-1-schnell ~58 (about 170 pictures a day on the 10k free allowance)
   phoenix-1.0 ~2400, lucid-origin ~2900 (about 3-4 pictures a day)
   flux-2-dev / flux-2-klein-9b / flux-2-klein-4b exist on the account but only take
   multipart/form-data, which the Workers AI binding cannot send (5006), so they are out. */
const IMG_MODELS = [
  { id: "@cf/black-forest-labs/flux-1-schnell", fmt: "json", cheap: true },
  { id: "@cf/leonardo/lucid-origin", fmt: "json", cheap: false }
];

/* when the picture needs readable lettering, put the two text-strong models first */
const IMG_TEXT_ORDER = [
  "@cf/black-forest-labs/flux-1-schnell",
  "@cf/leonardo/lucid-origin"
];

/* text providers get the same treatment as image ones: a provider that answered
   with its daily-limit error is dead until its reset, never retried while dead. */
const TXT_DOWN = {};
function txtHealthy(id) { return !(TXT_DOWN[id] && TXT_DOWN[id] > Date.now()); }
function txtMarkDown(id, ms) { TXT_DOWN[id] = Date.now() + (ms || 5 * 60000); }
function txtMarkUp(id) { delete TXT_DOWN[id]; }

function nextUtcMidnight() {
  const n = new Date();
  return Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate() + 1, 0, 0, 10);
}

function noteProviderError(id, msg) {
  const t = String(msg || "");
  if (/daily|quota|exceed|allowance|limit.*(day|free)|out of credits|insufficient/i.test(t)) txtMarkDown(id, Math.max(60000, nextUtcMidnight() - Date.now()));
  else if (/429|rate.?limit|too many/i.test(t)) txtMarkDown(id, 10 * 60000);
  else txtMarkDown(id, 3 * 60000);
}

const IMG_DOWN = new Map();
const IMG_DOWN_MS = 3 * 60 * 1000;
const IMG_QUOTA_MS = 20 * 60 * 1000;

function imgIsDown(id) {
  const d = IMG_DOWN.get(id);
  if (!d) return false;
  if (Date.now() > d.until) { IMG_DOWN.delete(id); return false; }
  return true;
}

function imgMarkDown(id, ms, reason) {
  IMG_DOWN.set(id, { until: Date.now() + ms, reason: String(reason || "").slice(0, 80) });
}

function isQuotaError(s) {
  return /429|quota|neuron|rate.?limit|exceed|allowance|capacity|too many/i.test(String(s || ""));
}

let IMG_QUOTA_UNTIL = 0;

function quotaUntilNextUtcMidnight() {
  const now = new Date();
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 5);
  return next;
}

async function aiImageRun(env, model, prompt) {
  const seed = Math.floor(Math.random() * 1000000);
  const tries = [{ prompt, seed }, { prompt }];
  let last;
  for (const input of tries) {
    try {
      return await env.AI.run(model.id, input);
    } catch (e) {
      last = e;
      if (!/unevaluated properties|not allowed/i.test(String((e && e.message) || e))) throw e;
    }
  }
  throw last;
}

function imgChainFor(prompt) {
  const order = IMG_TEXT_HINT.test(String(prompt || "")) ? IMG_TEXT_ORDER : IMG_MODELS.map((m) => m.id);
  return order.map((id) => IMG_MODELS.find((m) => m.id === id)).filter(Boolean);
}

async function genImage(env, prompt) {
  const errors = [];
  const quotaOut = Date.now() < IMG_QUOTA_UNTIL;
  for (const model of imgChainFor(prompt)) {
    if (imgIsDown(model.id)) { errors.push(model.id + " cooling"); continue; }
    if (quotaOut && model.cheap) { errors.push(model.id + " quota"); continue; }
    try {
      const out = await aiImageRun(env, model, prompt);
      let b64 = b64FromAny(out);
      if (!b64) b64 = await streamToB64(out);
      if (b64 && b64.length > 2000) return { b64, model: model.id };
      errors.push(model.id + " empty");
      imgMarkDown(model.id, IMG_DOWN_MS, "empty");
    } catch (e) {
      const msg = String((e && e.message) || e);
      errors.push(model.id + " " + msg.slice(0, 90));
      if (/neurons|daily free allocation/i.test(msg)) {
        IMG_QUOTA_UNTIL = quotaUntilNextUtcMidnight();
        imgMarkDown(model.id, IMG_QUOTA_UNTIL - Date.now(), "quota");
      } else {
        imgMarkDown(model.id, isQuotaError(msg) ? IMG_QUOTA_MS : IMG_DOWN_MS, msg);
      }
    }
  }
  try {
    const pol = await pollinationsImage(prompt, Math.floor(Math.random() * 1000000));
    return { b64: pol, model: "pollinations:sana" };
  } catch (e) {
    errors.push("pollinations " + String((e && e.message) || e).slice(0, 80));
  }
  const quotaGone = errors.some((x) => /neurons|daily free allocation|quota/i.test(x));
  const err = new Error("IMAGE_FAILED");
  err.code = quotaGone ? "image_quota" : "image_failed";
  err.detail = errors.slice(0, 7).join(" | ");
  throw err;
}

async function handleImage(env, body) {
  if (!env.AI) throw new Error("no ai binding");
  const prompt = String(body.prompt || "").slice(0, 900);
  if (!prompt.trim()) throw new Error("empty prompt");
  const english = await expandImagePrompt(env, prompt);
  const out = await genImage(env, english);
  return { b64: out.b64, model: out.model, prompt: english };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { headers: corsHeaders() });
    const ip = request.headers.get("CF-Connecting-IP") || "anon";

    if (request.method === "GET" && (url.pathname === "/" || url.pathname === "/health")) {
      return json({
        ok: true,
        service: "chatxm-ai",
        version: WORKER_VERSION,
        providers: {
          gemini: !!env.GEMINI_KEY,
          groq: !!env.GROQ_KEY,
          openrouter: !!env.OPENROUTER_KEY,
          mistral: !!env.MISTRAL_KEY,
          workers_ai: !!env.AI
        },
        image_models: IMG_MODELS.map((m) => m.id),
        image_down: [...IMG_DOWN.entries()].filter(([, v]) => v.until > Date.now()).map(([k]) => k),
        image_quota_until: IMG_QUOTA_UNTIL ? new Date(IMG_QUOTA_UNTIL).toISOString() : null,
        text_down: Object.keys(TXT_DOWN).filter((k) => TXT_DOWN[k] > Date.now())
      });
    }
    if (request.method === "GET" && url.pathname === "/v1/models") {
      return json({ object: "list", data: MODELS });
    }
    if (url.pathname === "/v1/chat/completions" || url.pathname === "/chat/completions") {
      if (request.method !== "POST") return json({ error: { message: "POST only" } }, 405);
      if (tooFast(ip)) return json({ error: { message: "RATE_LIMIT", code: "rate_limit" } }, 429);
      let body;
      try {
        body = await request.json();
      } catch (e) {
        return json({ error: { message: "bad json" } }, 400);
      }
      if (JSON.stringify(body).length > 900000) return json({ error: { message: "PAYLOAD_TOO_LARGE" } }, 413);
      if (body.stream) {
        try { return await handleChatStream(env, body); }
        catch (e) { return errJson(e, "stream_failed"); }
      }
      try {
        const out = await handleChat(env, body);
        return json({
          id: "chatcmpl-xm",
          object: "chat.completion",
          model: body.model || "xm-smart",
          provider: out.provider,
          choices: [{ index: 0, message: { role: "assistant", content: out.text }, finish_reason: "stop" }],
          usage: {}
        });
      } catch (e) {
        return errJson(e, "chat_failed");
      }
    }
    if (request.method === "GET" && url.pathname === "/v1/search") {
      const q = url.searchParams.get("q") || "";
      if (!q) return json({ error: { message: "q required" } }, 400);
      let rows = [];
      try { rows = await retrieve(q); } catch (e) {}
      return json({ q, count: rows.length, results: rows });
    }
    if (request.method === "GET" && url.pathname === "/v1/diag") {
      const out = { version: WORKER_VERSION, gemini_winner: GEMINI_WINNER, gemini_models: [] };
      try { out.gemini_models = (await discoverGemini(env)).slice(0, 12); } catch (e) { out.gemini_models = []; }
      try { out.gemini_probe = (await callGemini(env, "ant", [{ role: "user", text: "ok" }], [])).provider; } catch (e) { out.gemini_probe = "down"; }
      try { out.groq_probe = (await callGroq(env, "", [{ role: "user", text: "ok" }])).provider; } catch (e) { out.groq_probe = "down"; }
      try { out.openrouter_probe = (await callOpenRouter(env, "", [{ role: "user", text: "ok" }])).provider; } catch (e) { out.openrouter_probe = "down"; }
      out.images_down = [...IMG_DOWN.entries()].filter(([, v]) => v.until > Date.now()).map(([k]) => k);
      return json(out);
    }
    if (url.pathname === "/v1/images/generations" || url.pathname === "/images") {
      if (request.method !== "POST") return json({ error: { message: "POST only" } }, 405);
      if (tooFast(ip)) return json({ error: { message: "RATE_LIMIT", code: "rate_limit" } }, 429);
      let body;
      try { body = await request.json(); } catch (e) { return json({ error: { message: "bad json" } }, 400); }
      try {
        const out = await handleImage(env, body);
        return json({ created: Date.now(), model: out.model, prompt: out.prompt, data: [{ b64_json: out.b64 }] });
      } catch (e) {
        return errJson(e, "image_failed");
      }
    }
    return json({ error: { message: "not found" } }, 404);
  }
};
