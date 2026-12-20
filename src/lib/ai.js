import { useSyncExternalStore } from "react";
import { buildPrompt, parseModelJson, normalizeResult, callGemini, DEFAULT_MODEL, MAX_TEXT_CHARS } from "./prompt.js";
import { localGenerate, cleanText } from "./local.js";

const BASE = import.meta.env.BASE_URL;
const POLLINATIONS_URL = "https://gen.pollinations.ai/v1/chat/completions";

// ---------------------------------------------------------------- server
let serverCheck;
export function checkServerAi() {
  if (!serverCheck) {
    serverCheck = fetch(`${BASE}api/health`, { cache: "no-store" })
      .then(r => (r.ok && r.headers.get("content-type")?.includes("json") ? r.json() : null))
      .then(d => Boolean(d?.aiConfigured))
      .catch(() => false);
  }
  return serverCheck;
}

// ---------------------------------------------------------------- on-device model (WebLLM)
export const LOCAL_MODELS = [
  { id: "Qwen3-1.7B-q4f16_1-MLC", f32: "Qwen3-1.7B-q4f32_1-MLC", size: 1.1, key: "balanced" },
  { id: "Qwen3-0.6B-q4f16_1-MLC", f32: "Qwen3-0.6B-q4f32_1-MLC", size: 0.5, key: "light" },
  { id: "Qwen3-4B-q4f16_1-MLC", f32: "Qwen3-4B-q4f32_1-MLC", size: 2.3, key: "smart" }
];
const LOCAL_CHARS = 6500; // the on-device models have a 4k-token window

let local = { status: "idle", progress: 0, model: null, error: "" };
const localListeners = new Set();
const setLocal = patch => { local = { ...local, ...patch }; localListeners.forEach(l => l()); };
export const useLocalAi = () => useSyncExternalStore(fn => (localListeners.add(fn), () => localListeners.delete(fn)), () => local);

let engine = null;
let enginePromise = null;
let gpuInfo;

export async function webgpuInfo() {
  if (gpuInfo) return gpuInfo;
  try {
    if (!navigator.gpu) return (gpuInfo = { ok: false });
    const adapter = await navigator.gpu.requestAdapter();
    gpuInfo = adapter ? { ok: true, f16: adapter.features.has("shader-f16") } : { ok: false };
  } catch {
    gpuInfo = { ok: false };
  }
  return gpuInfo;
}

async function resolveModelId(key) {
  const m = LOCAL_MODELS.find(x => x.key === key) || LOCAL_MODELS[0];
  const gpu = await webgpuInfo();
  return gpu.f16 ? m.id : m.f32;
}

export async function isLocalModelCached(key) {
  try {
    const webllm = await import("@mlc-ai/web-llm");
    return await webllm.hasModelInCache(await resolveModelId(key));
  } catch {
    return false;
  }
}

export async function loadLocalModel(key) {
  const id = await resolveModelId(key);
  if (engine && local.model === id) return engine;
  if (enginePromise && local.model === id) return enginePromise;
  const gpu = await webgpuInfo();
  if (!gpu.ok) { setLocal({ status: "unsupported" }); throw new Error("webgpu"); }
  setLocal({ status: "loading", progress: 0, model: id, error: "" });
  enginePromise = (async () => {
    const webllm = await import("@mlc-ai/web-llm");
    if (engine) { try { await engine.unload(); } catch {} }
    const worker = new Worker(new URL("./llm-worker.js", import.meta.url), { type: "module" });
    engine = await webllm.CreateWebWorkerMLCEngine(worker, id, {
      initProgressCallback: r => setLocal({ status: "loading", progress: r.progress || 0 })
    });
    setLocal({ status: "ready", progress: 1 });
    return engine;
  })().catch(e => {
    engine = null;
    enginePromise = null;
    setLocal({ status: "error", error: e.message || String(e) });
    throw e;
  });
  return enginePromise;
}

export async function deleteLocalModel(key) {
  const webllm = await import("@mlc-ai/web-llm");
  const id = await resolveModelId(key);
  if (engine && local.model === id) { try { await engine.unload(); } catch {} engine = null; enginePromise = null; }
  await webllm.deleteModelAllInfoInCache(id);
  setLocal({ status: "idle", progress: 0, model: null });
}

// ---------------------------------------------------------------- providers
// Which engine will answer: "server" | "gemini" | "pollinations" | "local" | "none"
export async function activeProvider(settings) {
  if (await checkServerAi()) return "server";
  if (settings.ai === "gemini" && settings.geminiKey) return "gemini";
  if (settings.ai === "pollinations" && settings.pollinationsKey) return "pollinations";
  if (settings.ai === "local" && (await webgpuInfo()).ok) return "local";
  return "none";
}
export const supportsImages = p => ["server", "gemini", "pollinations"].includes(p);

const stripThink = s => String(s || "").replace(/<think>[\s\S]*?<\/think>/g, "").trim();

async function chat(provider, settings, { messages, json = false, maxTokens = 1200, images = [], signal }) {
  if (provider === "local") {
    const eng = await loadLocalModel(settings.localModel);
    const r = await eng.chat.completions.create({
      messages,
      max_tokens: maxTokens,
      temperature: 0.4,
      ...(json ? { response_format: { type: "json_object" } } : {}),
      extra_body: { enable_thinking: false }
    });
    return stripThink(r.choices?.[0]?.message?.content);
  }
  if (provider === "pollinations") {
    const withImages = messages.map((m, i) => (i === messages.length - 1 && images.length
      ? { ...m, content: [{ type: "text", text: m.content }, ...images.map(img => ({ type: "image_url", image_url: { url: `data:${img.mimeType};base64,${img.data}` } }))] }
      : m));
    const r = await fetch(POLLINATIONS_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${settings.pollinationsKey}` },
      body: JSON.stringify({ model: settings.pollinationsModel || "openai", messages: withImages, max_tokens: maxTokens, ...(json ? { response_format: { type: "json_object" } } : {}) }),
      signal
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data?.error?.message || `Pollinations ${r.status}`);
    return stripThink(data.choices?.[0]?.message?.content);
  }
  if (provider === "gemini") {
    const system = messages.filter(m => m.role === "system").map(m => m.content).join("\n\n");
    const contents = messages.filter(m => m.role !== "system").map(m => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: m.content }] }));
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(settings.model || DEFAULT_MODEL)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": settings.geminiKey },
      body: JSON.stringify({
        ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
        contents,
        generationConfig: { maxOutputTokens: Math.max(maxTokens, 2048), ...(json ? { responseMimeType: "application/json" } : {}) }
      }),
      signal
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data?.error?.message || `Gemini ${r.status}`);
    return (data.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || "").join("").trim();
  }
  if (provider === "server") {
    const r = await fetch(`${BASE}api/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages, json, maxTokens }), signal });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
    return data.text || "";
  }
  throw new Error("no-ai");
}

// ---------------------------------------------------------------- study set generation
async function generateWithLocalModel(settings, payload, base, onStage) {
  onStage?.("model");
  await loadLocalModel(settings.localModel);
  onStage?.("ai");
  const text = cleanText(payload.text).slice(0, LOCAL_CHARS);
  const lang = payload.outputLanguage || "Italiano";
  const ctx = `Subject: ${payload.subject || "-"}\nTest format: ${payload.examFormat || "-"}\nTeacher hints: ${payload.hints || "-"}\nWrite in: ${lang}\n\nMATERIAL:\n${text}`;
  const sys = "You are a study assistant. Use only facts from the material. Reply with valid JSON only.";

  const out = { ...base };
  try {
    const a = parseModelJson(await chat("local", settings, {
      json: true, maxTokens: 1300,
      messages: [{ role: "system", content: sys }, { role: "user", content: `${ctx}\n\nReturn JSON: {"title":"max 6 words","summary":"2 sentences","notes":"markdown study notes with ## headings, - bullets and **bold** key terms","keyFacts":["8 short facts"]}` }]
    }));
    const n = normalizeResult({ ...a, quiz: [], flashcards: [] });
    if (n.notes.length > 120) Object.assign(out, { notes: n.notes, summary: n.summary || out.summary, title: n.title || out.title });
    if (n.keyFacts.length >= 4) out.keyFacts = n.keyFacts;
  } catch {}
  try {
    const b = parseModelJson(await chat("local", settings, {
      json: true, maxTokens: 1500,
      messages: [{ role: "system", content: sys }, { role: "user", content: `${ctx}\n\nReturn JSON: {"flashcards":[{"front":"question","back":"short answer"}],"quiz":[{"type":"mcq","question":"...","options":["a","b","c","d"],"correct":0,"explanation":"..."},{"type":"tf","question":"statement","correct":true,"explanation":"..."}]}. Make 10 flashcards, 5 mcq and 3 tf.` }]
    }));
    const n = normalizeResult({ notes: "x", ...b });
    if (n.flashcards.length >= 5) out.flashcards = n.flashcards;
    const opens = base.quiz.filter(q => q.type === "open");
    if (n.quiz.length >= 4) out.quiz = [...n.quiz, ...opens.slice(0, 2)];
  } catch {}
  const improved = out.notes !== base.notes || out.flashcards !== base.flashcards || out.quiz !== base.quiz;
  return { ...out, mode: improved ? "ai-local" : "local", aiError: improved ? "" : "local-model" };
}

export async function generateSet({ payload, images = [], settings, onStage }) {
  const body = { ...payload, text: String(payload.text || "").slice(0, MAX_TEXT_CHARS) };
  const plain = body.text.replace(/^(FILE: .*|PASTED TEXT)$/gm, "");
  const provider = await activeProvider(settings);
  const base = () => normalizeResult({ ...localGenerate({ ...body, text: plain }), mode: "local" });
  let aiError = "";

  if (provider === "local") {
    if (!plain.trim()) { const e = new Error("no-text"); e.code = "no-text"; throw e; }
    try {
      return await generateWithLocalModel(settings, { ...body, text: plain }, { ...base(), mode: "local" }, onStage);
    } catch (e) {
      aiError = e.message === "webgpu" ? "webgpu" : e.message || "error";
    }
  } else if (provider !== "none") {
    onStage?.("ai");
    try {
      if (provider === "server") {
        const r = await fetch(`${BASE}api/generate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ payload: body, images: images.map(({ mimeType, data }) => ({ mimeType, data })) })
        });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
        return { ...normalizeResult(data), mode: "ai" };
      }
      if (provider === "gemini") {
        return await callGemini({ apiKey: settings.geminiKey, model: settings.model, payload: body, images, signal: AbortSignal.timeout(150000) });
      }
      const { system, user } = buildPrompt(body);
      const raw = await chat("pollinations", settings, { json: true, maxTokens: 8000, images, messages: [{ role: "system", content: system }, { role: "user", content: user }], signal: AbortSignal.timeout(150000) });
      const result = normalizeResult(parseModelJson(raw));
      if (!result.notes || !result.quiz.length || !result.flashcards.length) throw new Error("incomplete");
      return { ...result, mode: "ai" };
    } catch (e) {
      aiError = e.name === "TimeoutError" ? "timeout" : e.message || "error";
    }
  }

  if (!plain.trim()) {
    const err = new Error(aiError || "no-text");
    err.code = aiError ? "ai" : "no-text";
    throw err;
  }
  onStage?.("local");
  await new Promise(r => setTimeout(r, 200));
  return { ...base(), aiError };
}

// ---------------------------------------------------------------- Bradi, the tutor
const STOP = /^(che|chi|cosa|come|quando|dove|perché|perche|quale|quali|sono|della|delle|degli|dello|nella|questo|questa|spiegami|dimmi|what|when|where|which|explain|about|with|from|this|that|the|and)$/i;
function retrieve(source, question, limit) {
  const terms = (question.toLowerCase().match(/\p{L}{4,}/gu) || []).filter(w => !STOP.test(w));
  const paras = cleanText(source).split(/\n{2,}|(?<=[.!?])\s+(?=\p{Lu})/u).map(s => s.trim()).filter(s => s.length > 30);
  if (!terms.length) return paras.slice(0, 12);
  const scored = paras.map((p, i) => {
    const low = p.toLowerCase();
    const score = terms.reduce((n, t) => n + (low.includes(t) ? 1 : low.includes(t.slice(0, 5)) ? 0.5 : 0), 0);
    return { p, i, score };
  }).filter(x => x.score > 0).sort((a, b) => b.score - a.score);
  const picked = [];
  let size = 0;
  for (const x of scored) {
    if (size + x.p.length > limit) break;
    picked.push(x);
    size += x.p.length;
  }
  return picked.sort((a, b) => a.i - b.i).map(x => x.p);
}

export function bradiSystem(lang) {
  return `You are Bradi, the sloth mascot and study buddy of LazyStudy. Personality: witty, dry, a bit lazy on the surface but sharp and genuinely helpful. Light teasing about procrastination is fine, never mean, never vulgar: users are students aged 14+.
Rules: answer in ${lang}. Keep it short (under 120 words unless asked for more). Base answers on the study material provided; if the material doesn't cover it, say so in one line and then give a brief general explanation marked as "fuori dagli appunti" / "outside your notes". When asked to quiz the student, ask one question at a time and wait for the answer. Use **bold** for key terms. No emojis spam: at most one.`;
}

export async function askBradi({ set, history, question, settings, lang }) {
  const provider = await activeProvider(settings);
  const source = set.source || `${set.result.notes}\n\n${(set.result.keyFacts || []).join("\n")}`;
  if (provider === "none") {
    let found = retrieve(source, question, 900).slice(0, 3);
    if (!found.length) found = (set.result.keyFacts || []).slice(0, 4);
    return { text: found.length ? found.map(f => `- ${f.replace(/\n+/g, " ")}`).join("\n") : "", offline: true };
  }
  const limit = provider === "local" ? 2200 : 16000;
  const context = retrieve(source, question, limit).join("\n\n") || cleanText(source).slice(0, limit);
  const messages = [
    { role: "system", content: `${bradiSystem(lang)}\n\nSTUDY SET: ${set.title}\nMATERIAL (excerpts):\n${context}` },
    ...history.slice(-8).map(m => ({ role: m.role, content: m.text })),
    { role: "user", content: question }
  ];
  const text = await chat(provider, settings, { messages, maxTokens: provider === "local" ? 450 : 900 });
  return { text, offline: false };
}
