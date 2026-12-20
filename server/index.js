import "dotenv/config";
import express from "express";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { callGemini, DEFAULT_MODEL, MAX_TEXT_CHARS } from "../src/lib/prompt.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 8787;
const GEMINI_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || DEFAULT_MODEL;

app.disable("x-powered-by");
app.use(express.json({ limit: "12mb" }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "LazyStudy", version: "0.3.0", aiConfigured: Boolean(GEMINI_KEY) });
});

// Basic per-IP limit so a public deployment can't burn the API key.
const hits = new Map();
function rateLimit(req, res, next) {
  const ip = req.headers["x-forwarded-for"]?.split(",")[0].trim() || req.socket.remoteAddress || "?";
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter(t => now - t < 60 * 60 * 1000);
  if (recent.length >= 20) return res.status(429).json({ error: "Too many requests. Try again in an hour." });
  recent.push(now);
  hits.set(ip, recent);
  next();
}

app.post("/api/generate", rateLimit, async (req, res) => {
  if (!GEMINI_KEY) return res.status(503).json({ error: "AI is not configured on this server." });
  const { payload, images } = req.body || {};
  if (!payload || (!String(payload.text || "").trim() && !images?.length)) {
    return res.status(400).json({ error: "No study material received." });
  }
  try {
    const safeImages = (Array.isArray(images) ? images : [])
      .filter(img => /^image\/(jpeg|png|webp)$/.test(img?.mimeType) && typeof img.data === "string")
      .slice(0, 8);
    const result = await callGemini({
      apiKey: GEMINI_KEY,
      model: GEMINI_MODEL,
      payload: { ...payload, text: String(payload.text || "").slice(0, MAX_TEXT_CHARS) },
      images: safeImages,
      signal: AbortSignal.timeout(120000)
    });
    res.json(result);
  } catch (error) {
    console.error("Gemini failed:", error.message);
    res.status(502).json({ error: error.message || "AI generation failed." });
  }
});

// Short chat turns for Bradi, the study buddy.
app.post("/api/chat", rateLimit, async (req, res) => {
  if (!GEMINI_KEY) return res.status(503).json({ error: "AI is not configured on this server." });
  const { messages, json, maxTokens } = req.body || {};
  if (!Array.isArray(messages) || !messages.length) return res.status(400).json({ error: "No messages." });
  try {
    const system = messages.filter(m => m.role === "system").map(m => String(m.content)).join("\n\n").slice(0, 40000);
    const contents = messages.filter(m => m.role !== "system").slice(-12).map(m => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: String(m.content).slice(0, 8000) }] }));
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_KEY },
      body: JSON.stringify({
        ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
        contents,
        generationConfig: { maxOutputTokens: Math.min(Math.max(Number(maxTokens) || 1024, 512), 4096), ...(json ? { responseMimeType: "application/json" } : {}) }
      }),
      signal: AbortSignal.timeout(60000)
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data?.error?.message || `Gemini error ${r.status}`);
    res.json({ text: (data.candidates?.[0]?.content?.parts || []).filter(p => !p.thought).map(p => p.text || "").join("").trim() });
  } catch (error) {
    res.status(502).json({ error: error.message || "AI chat failed." });
  }
});

const dist = path.resolve(__dirname, "../dist");
try {
  await fs.access(dist);
  app.use(express.static(dist, { maxAge: "1h", etag: true }));
  app.get("*", (_req, res) => res.sendFile(path.join(dist, "index.html")));
} catch {
  app.get("/", (_req, res) => res.send("LazyStudy API is running. Start Vite with npm run dev."));
}

app.use((error, _req, res, _next) => {
  console.error(error);
  const tooLarge = error?.type === "entity.too.large";
  res.status(tooLarge ? 413 : 400).json({ error: tooLarge ? "The material is too large." : error.message || "Invalid request." });
});

app.listen(PORT, "0.0.0.0", () => console.log(`LazyStudy listening on port ${PORT}`));
