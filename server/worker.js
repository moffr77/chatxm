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
const OR_MODEL = "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free";
const CF_MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

const MODELS = [
  { id: "xm-smart", object: "model", owned_by: "chatxm", description: "Gemini flash, fallback Groq / OpenRouter / Workers AI" },
  { id: "xm-vision", object: "model", owned_by: "chatxm", description: "Gemini vision: reads images" },
  { id: "xm-pro", object: "model", owned_by: "chatxm", description: "Strongest chain, longer answers" },
  { id: "xm-oss", object: "model", owned_by: "chatxm", description: "Open-source models: Groq oss-20b, OpenRouter free, Workers AI llama" }
];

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

function tooFast(ip) {
  const now = Date.now();
  const win = 60 * 1000;
  const list = (HITS.get(ip) || []).filter((t) => now - t < win);
  list.push(now);
  HITS.set(ip, list);
  if (HITS.size > 5000) HITS.clear();
  return list.length > 40;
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
      { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(22000) }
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
      signal: AbortSignal.timeout(22000)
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
    signal: AbortSignal.timeout(22000)
  });
  if (!r.ok) throw new Error("openrouter " + r.status + " " + (await r.text()).slice(0, 120));
  const j = await r.json();
  const text = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
  if (!text) throw new Error("openrouter empty");
  return { text, provider: "openrouter:" + (model || OR_MODEL) };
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

async function handleChat(env, body) {
  const model = String(body.model || "xm-smart");
  const { system, turns, images } = splitMessages(body.messages);
  if (!turns.length) throw new Error("no messages");
  const notes = [];
  const chain = [];
  if (images.length) chain.push("gemini-vision");
  else if (false) chain.push("x");
  if (model === "xm-oss") chain.push("groq", "openrouter", "cf");
  else if (model === "xm-pro") chain.push("gemini", "groq", "openrouter", "cf");
  else chain.push("gemini", "groq", "openrouter", "cf");

  for (const step of chain) {
    try {
      if (step === "gemini-vision") {
        const r = await callGemini(env, system, turns, images);
        return { ...r, notes };
      }
      if (step === "gemini") return { ...(await callGemini(env, system, turns, [])), notes };
      if (step === "groq") return { ...(await callGroq(env, system, turns)), notes };
      if (step === "openrouter") return { ...(await callOpenRouter(env, system, turns)), notes };
      if (step === "cf") return { ...(await callWorkersAI(env, system, turns)), notes };
    } catch (e) {
      notes.push(String(e.message || e).slice(0, 160));
    }
  }
  if (images.length) throw new Error("VISION_FAILED: " + notes.join(" | "));
  throw new Error("all providers failed: " + notes.join(" | "));
}


function hasArabic(s) { return /[\u0600-\u06FF]/.test(String(s || "")); }

async function toEnglishPrompt(env, prompt) {
  if (!hasArabic(prompt) || !env.GEMINI_KEY) return prompt;
  try {
    const r = await callGemini(env, "You rewrite image prompts in English. Reply with ONLY the English image prompt, no quotes, no explanation.", [{ role: "user", text: prompt }], []);
    const t = String(r.text || "").trim().replace(/^["'`]+|["'`]+$/g, "").replace(/\s+/g, " ");
    if (t.length > 3 && !hasArabic(t)) return t.slice(0, 800);
  } catch (e) {}
  return prompt;
}

async function handleImage(env, body) {
  if (!env.AI) throw new Error("no ai binding");
  const prompt = String(body.prompt || "").slice(0, 900);
  if (!prompt) throw new Error("empty prompt");
  const english = await toEnglishPrompt(env, prompt);
  const out = await env.AI.run("@cf/black-forest-labs/flux-1-schnell", { prompt: english, steps: 4 });
  const b64 = out && (out.image || (out.result && out.result.image));
  if (!b64) throw new Error("image empty");
  return { b64, prompt: english };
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
        providers: {
          gemini: !!env.GEMINI_KEY,
          groq: !!env.GROQ_KEY,
          openrouter: !!env.OPENROUTER_KEY,
          workers_ai: !!env.AI
        }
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
        return json({ error: { message: String(e.message || e) } }, 502);
      }
    }
    if (request.method === "GET" && url.pathname === "/v1/diag") {
      const out = { gemini_winner: GEMINI_WINNER };
      try { out.gemini_models = (await discoverGemini(env)).slice(0, 12); } catch (e) { out.gemini_error = String(e.message || e).slice(0, 200); }
      try {
        const probe = await callGemini(env, "أنت مساعد", [{ role: "user", text: "قول: تم" }], []);
        out.gemini_probe = probe.provider;
      } catch (e) { out.gemini_probe_error = String(e.message || e).slice(0, 200); }
      try {
        const p2 = await callGroq(env, "", [{ role: "user", text: "قول: تم" }]);
        out.groq_probe = p2.provider;
      } catch (e) { out.groq_probe_error = String(e.message || e).slice(0, 200); }
      try {
        const p3 = await callOpenRouter(env, "", [{ role: "user", text: "قول: تم" }]);
        out.openrouter_probe = p3.provider;
      } catch (e) { out.openrouter_probe_error = String(e.message || e).slice(0, 200); }
      return json(out);
    }
    if (url.pathname === "/v1/images/generations" || url.pathname === "/images") {
      if (request.method !== "POST") return json({ error: { message: "POST only" } }, 405);
      if (tooFast(ip)) return json({ error: { message: "RATE_LIMIT", code: "rate_limit" } }, 429);
      let body;
      try { body = await request.json(); } catch (e) { return json({ error: { message: "bad json" } }, 400); }
      try {
        const out = await handleImage(env, body);
        return json({ created: Date.now(), model: "flux-1-schnell", data: [{ b64_json: out.b64 }] });
      } catch (e) {
        return json({ error: { message: String(e.message || e) } }, 502);
      }
    }
    return json({ error: { message: "not found" } }, 404);
  }
};
