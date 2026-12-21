import { useSyncExternalStore } from "react";
import { buildPrompt, parseModelJson, normalizeResult, callGemini, DEFAULT_MODEL, MAX_TEXT_CHARS } from "./prompt.js";
import { localGenerate, cleanText } from "./local.js";
import { getState, updateSet } from "./store.js";

const BASE = import.meta.env.BASE_URL;
const POLLINATIONS_URL = "https://gen.pollinations.ai/v1/chat/completions";

function makeStore(initial) {
  let value = initial;
  const ls = new Set();
  return {
    get: () => value,
    set: patch => { value = { ...value, ...patch }; ls.forEach(l => l()); },
    use: () => useSyncExternalStore(fn => (ls.add(fn), () => ls.delete(fn)), () => value),
    subscribe: fn => (ls.add(fn), () => ls.delete(fn))
  };
}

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
const LOCAL_CHARS = 4500; // small window on the phone: keep prompts short

const localStore = makeStore({ status: "idle", progress: 0, model: null, error: "" });
export const useLocalAi = localStore.use;
export const subscribeLocalAi = localStore.subscribe;
export const getLocalAi = localStore.get;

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

// Checks the browser cache directly, without loading the 6 MB WebLLM library.
export async function isLocalModelCached(key) {
  try {
    const id = await resolveModelId(key);
    if (!("caches" in window) || !(await caches.has("webllm/model"))) return false;
    const keys = await (await caches.open("webllm/model")).keys();
    return keys.some(r => r.url.includes(`/${id}/`) && /tensor-cache|ndarray-cache/.test(r.url));
  } catch {
    return false;
  }
}

export async function loadLocalModel(key) {
  const id = await resolveModelId(key);
  if (engine && localStore.get().model === id && localStore.get().status === "ready") return engine;
  if (enginePromise && localStore.get().model === id) return enginePromise;
  const gpu = await webgpuInfo();
  if (!gpu.ok) { localStore.set({ status: "unsupported" }); throw new Error("webgpu"); }
  localStore.set({ status: "loading", progress: 0, model: id, error: "" });
  let last = 0;
  enginePromise = (async () => {
    const webllm = await import("@mlc-ai/web-llm");
    if (engine) { try { await engine.unload(); } catch {} }
    const worker = new Worker(new URL("./llm-worker.js", import.meta.url), { type: "module" });
    engine = await webllm.CreateWebWorkerMLCEngine(worker, id, {
      initProgressCallback: r => {
        const now = Date.now();
        if (now - last > 250 || r.progress === 1) { last = now; localStore.set({ status: "loading", progress: r.progress || 0 }); }
      }
    });
    localStore.set({ status: "ready", progress: 1, readyAt: Date.now() });
    return engine;
  })().catch(e => {
    engine = null;
    enginePromise = null;
    localStore.set({ status: "error", error: e.message || String(e) });
    throw e;
  });
  return enginePromise;
}

export async function deleteLocalModel(key) {
  const id = await resolveModelId(key);
  if (engine && localStore.get().model === id) { try { await engine.unload(); } catch {} engine = null; enginePromise = null; }
  const webllm = await import("@mlc-ai/web-llm");
  await webllm.deleteModelAllInfoInCache(id);
  localStore.set({ status: "idle", progress: 0, model: null });
}

const stripThink = s => {
  let t = String(s || "").replace(/<think>[\s\S]*?<\/think>/g, "");
  if (t.includes("<think>")) t = t.slice(0, t.indexOf("<think>"));
  return t.trim();
};

// Streams a reply from the on-device model. Never hangs: a timeout interrupts it.
async function localStream(settings, messages, { maxTokens, timeoutMs = 240000, onTokens, signal }) {
  const eng = await loadLocalModel(settings.localModel);
  const last = messages[messages.length - 1];
  const msgs = [...messages.slice(0, -1), { ...last, content: `${last.content} /no_think` }];
  const stream = await eng.chat.completions.create({
    messages: msgs, max_tokens: maxTokens, temperature: 0.3, stream: true, extra_body: { enable_thinking: false }
  });
  let text = "";
  let n = 0;
  let timedOut = false;
  const stop = () => { try { eng.interruptGenerate(); } catch {} };
  const timer = setTimeout(() => { timedOut = true; stop(); }, timeoutMs);
  signal?.addEventListener("abort", stop, { once: true });
  try {
    for await (const chunk of stream) {
      text += chunk.choices?.[0]?.delta?.content || "";
      n++;
      if (n % 4 === 0) onTokens?.(n);
      if (signal?.aborted) break;
    }
  } finally {
    clearTimeout(timer);
  }
  if (signal?.aborted) throw new DOMException("cancelled", "AbortError");
  const out = stripThink(text);
  if (!out && timedOut) throw new Error("timeout");
  return out;
}

// ---------------------------------------------------------------- providers
// "server" | "gemini" | "pollinations" | "local" | "none"
export async function activeProvider(settings) {
  if (await checkServerAi()) return "server";
  if (settings.ai === "gemini" && settings.geminiKey) return "gemini";
  if (settings.ai === "pollinations" && settings.pollinationsKey) return "pollinations";
  if (settings.ai === "local" && (await webgpuInfo()).ok) return "local";
  return "none";
}
export const supportsImages = p => ["server", "gemini", "pollinations"].includes(p);

async function remoteChat(provider, settings, { messages, json = false, maxTokens = 1200, images = [], signal }) {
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

// Full study set from an online model (used for photos/scans, and to upgrade a set).
async function remoteFullSet(provider, settings, payload, images, signal) {
  const body = { ...payload, text: String(payload.text || "").slice(0, MAX_TEXT_CHARS) };
  if (provider === "server") {
    const r = await fetch(`${BASE}api/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ payload: body, images: images.map(({ mimeType, data }) => ({ mimeType, data })) }),
      signal
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
    return { ...normalizeResult(data), mode: "ai" };
  }
  if (provider === "gemini") return callGemini({ apiKey: settings.geminiKey, model: settings.model, payload: body, images, signal });
  const { system, user } = buildPrompt(body);
  const raw = await remoteChat("pollinations", settings, { json: true, maxTokens: 8000, images, messages: [{ role: "system", content: system }, { role: "user", content: user }], signal });
  const result = normalizeResult(parseModelJson(raw));
  if (!result.notes || !result.quiz.length || !result.flashcards.length) throw new Error("incomplete");
  return { ...result, mode: "ai" };
}

const stripMarkers = text => String(text || "").replace(/^(FILE: .*|PASTED TEXT)$/gm, "");

// Instant set without AI: the user never waits for a model.
export function quickSet(payload) {
  const plain = stripMarkers(payload.text).slice(0, MAX_TEXT_CHARS);
  return { ...normalizeResult({ ...localGenerate({ ...payload, text: plain }), mode: "local" }), mode: "local" };
}

// Blocking path, only for photos/scans with no text (needs an online model).
export async function generateFromImages({ payload, images, settings }) {
  const provider = await activeProvider(settings);
  if (!supportsImages(provider)) { const e = new Error("no-text"); e.code = "no-text"; throw e; }
  return remoteFullSet(provider, settings, payload, images, AbortSignal.timeout(150000));
}

// ---------------------------------------------------------------- background upgrade
const jobStore = makeStore({ setId: null, status: "idle", step: "", stepIndex: 0, steps: 0, progress: 0, error: "", finishedAt: 0 });
export const useAiJob = jobStore.use;
let jobAbort = null;

export function cancelAiJob() {
  jobAbort?.abort();
}

const lineParse = {
  cards(text) {
    const cards = [];
    const re = /(?:^|\n)\s*(?:\d+[.)]\s*)?(?:Q|D|Domanda|Question|Front)\s*[:.-]\s*(.+?)\s*\n\s*(?:A|R|Risposta|Answer|Back)\s*[:.-]\s*(.+)/gi;
    let m;
    while ((m = re.exec(text))) cards.push({ front: m[1].replace(/\*\*/g, "").trim(), back: m[2].trim() });
    return cards.filter(c => c.front.length > 3 && c.back.length > 1);
  },
  quiz(text) {
    const blocks = text.split(/\n(?=\s*(?:\d+[.)]\s*)?(?:Q|D|Domanda|Question)\s*[:.-])/i);
    const out = [];
    for (const b of blocks) {
      const q = b.match(/(?:Q|D|Domanda|Question)\s*[:.-]\s*(.+)/i);
      const opts = [...b.matchAll(/^\s*([A-D])[).:]\s*(.+)$/gim)].map(x => x[2].trim());
      const c = b.match(/(?:Correct|Corretta|Risposta(?: corretta)?|Answer)\s*[:.-]?\s*\(?([A-D])\b/i);
      if (q && opts.length === 4 && c) out.push({ type: "mcq", question: q[1].trim(), options: opts, correct: c[1].toUpperCase().charCodeAt(0) - 65, explanation: "" });
    }
    return out;
  }
};
export const _parse = lineParse;

async function upgradeLocally(set, settings, signal, step) {
  const lang = set.inputs?.outputLanguage || "Italiano";
  const text = cleanText(stripMarkers(set.source || "")).slice(0, LOCAL_CHARS);
  if (text.length < 200) throw new Error("short");
  const ctx = `MATERIAL:\n${text}`;
  const sys = { role: "system", content: `You are a precise study assistant. Use only facts from the material. Write in ${lang}. No introductions, no comments.` };
  let improved = 0;

  step("model", 0);
  await loadLocalModel(settings.localModel);

  step("notes", 0);
  const notes = await localStream(settings, [sys, { role: "user", content: `${ctx}\n\nWrite study notes in ${lang} as Markdown. Use "## " for each topic, "- " bullets and **bold** for terms to memorize. About 250 words.` }], {
    maxTokens: 650, signal, onTokens: n => step("notes", Math.min(0.99, n / 450))
  });
  if (notes.length > 150 && /(^|\n)\s*[-*] /.test(notes)) {
    updateSet(set.id, s => ({ ...s, result: { ...s.result, notes, mode: "ai-local" } }));
    improved++;
  }

  step("cards", 0);
  const cardsRaw = await localStream(settings, [sys, { role: "user", content: `${ctx}\n\nWrite 10 flashcards in ${lang} about the most important facts. Use exactly this format for each card, with a blank line between cards:\nQ: question\nA: short answer` }], {
    maxTokens: 650, signal, onTokens: n => step("cards", Math.min(0.99, n / 450))
  });
  const cards = lineParse.cards(cardsRaw);
  if (cards.length >= 5) {
    updateSet(set.id, s => ({ ...s, result: { ...s.result, flashcards: cards, mode: "ai-local" }, progress: { ...s.progress, cards: {} } }));
    improved++;
  }

  step("quiz", 0);
  const quizRaw = await localStream(settings, [sys, { role: "user", content: `${ctx}\n\nWrite 6 multiple-choice questions in ${lang}. Use exactly this format for each question:\nQ: question\nA) option\nB) option\nC) option\nD) option\nCorrect: letter` }], {
    maxTokens: 800, signal, onTokens: n => step("quiz", Math.min(0.99, n / 600))
  });
  const mcq = lineParse.quiz(quizRaw);
  if (mcq.length >= 3) {
    updateSet(set.id, s => {
      const keep = s.result.quiz.filter(q => q.type !== "mcq").slice(0, 5);
      return { ...s, result: { ...s.result, quiz: [...mcq, ...keep], mode: "ai-local" }, progress: { ...s.progress, quizBest: undefined } };
    });
    improved++;
  }
  if (!improved) throw new Error("unusable");
  return improved;
}

export async function upgradeSet(setId, settings) {
  if (jobStore.get().status === "running") return;
  const provider = await activeProvider(settings);
  const set = getState().sets.find(s => s.id === setId);
  if (!set || provider === "none") return;
  jobAbort = new AbortController();
  const signal = jobAbort.signal;
  const order = provider === "local" ? ["model", "notes", "cards", "quiz"] : ["ai"];
  const step = (name, progress) => jobStore.set({ step: name, stepIndex: order.indexOf(name), steps: order.length, progress });
  jobStore.set({ setId, status: "running", provider, error: "", step: order[0], stepIndex: 0, steps: order.length, progress: 0 });
  try {
    if (provider === "local") {
      await upgradeLocally(set, settings, signal, step);
    } else {
      step("ai", 0.3);
      const payload = { ...set.inputs, text: stripMarkers(set.source || "") };
      const r = await remoteFullSet(provider, settings, payload, [], AbortSignal.any ? AbortSignal.any([signal, AbortSignal.timeout(150000)]) : signal);
      updateSet(setId, s => ({ ...s, title: r.title || s.title, result: { ...r, mode: "ai" }, progress: { planDone: s.progress?.planDone } }));
    }
    jobStore.set({ status: "done", progress: 1, finishedAt: Date.now() });
  } catch (e) {
    const cancelled = e.name === "AbortError" || signal.aborted;
    jobStore.set({ status: cancelled ? "cancelled" : "error", error: e.message || String(e), finishedAt: Date.now() });
  } finally {
    jobAbort = null;
  }
}

export function dismissAiJob() {
  jobStore.set({ status: "idle", setId: null });
}

// Quick check that the on-device model answers, with speed.
export async function testLocalModel(settings) {
  const start = Date.now();
  let tokens = 0;
  const text = await localStream(settings, [{ role: "user", content: "Rispondi solo con: Ciao, sono sveglio!" }], { maxTokens: 24, timeoutMs: 60000, onTokens: n => (tokens = n) });
  const secs = (Date.now() - start) / 1000;
  return { text, speed: tokens ? Math.round((tokens / secs) * 10) / 10 : 0 };
}

// ---------------------------------------------------------------- Bradi, the tutor
const STOP = /^(che|chi|cosa|come|quando|dove|perché|perche|quale|quali|sono|della|delle|degli|dello|nella|questo|questa|spiegami|dimmi|what|when|where|which|explain|about|with|from|this|that|the|and)$/i;
function retrieve(source, question, limit) {
  const terms = (question.toLowerCase().match(/\p{L}{4,}/gu) || []).filter(w => !STOP.test(w));
  const paras = cleanText(stripMarkers(source)).split(/\n{2,}|(?<=[.!?])\s+(?=\p{Lu})/u).map(s => s.trim()).filter(s => s.length > 30);
  if (!terms.length) return [];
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
Rules: answer in ${lang}. Keep it short (under 120 words unless asked for more). Base answers on the study material provided; if the material doesn't cover it, say so in one line, then give a brief general explanation marked as outside the notes. When asked to quiz the student, ask one question at a time and wait for the answer. Use **bold** for key terms. At most one emoji.`;
}

export async function askBradi({ set, history, question, settings, lang, onTokens }) {
  const provider = await activeProvider(settings);
  const source = set.source || `${set.result.notes}\n\n${(set.result.keyFacts || []).join("\n")}`;
  if (provider === "none") {
    let found = retrieve(source, question, 900).slice(0, 3);
    if (!found.length) found = (set.result.keyFacts || []).slice(0, 4);
    return { text: found.length ? found.map(f => `- ${f.replace(/\n+/g, " ")}`).join("\n") : "", offline: true };
  }
  const limit = provider === "local" ? 2200 : 16000;
  const context = retrieve(source, question, limit).join("\n\n") || cleanText(stripMarkers(source)).slice(0, limit);
  const messages = [
    { role: "system", content: `${bradiSystem(lang)}\n\nSTUDY SET: ${set.title}\nMATERIAL (excerpts):\n${context}` },
    ...history.slice(provider === "local" ? -4 : -8).map(m => ({ role: m.role, content: m.text })),
    { role: "user", content: question }
  ];
  const text = provider === "local"
    ? await localStream(settings, messages, { maxTokens: 350, timeoutMs: 120000, onTokens })
    : await remoteChat(provider, settings, { messages, maxTokens: 900 });
  return { text, offline: false };
}
