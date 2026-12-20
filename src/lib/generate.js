import { callGemini, normalizeResult, MAX_TEXT_CHARS } from "./prompt.js";
import { localGenerate } from "./local.js";

const BASE = import.meta.env.BASE_URL;
let serverCheck;

// The static GitHub Pages build has no backend: /api/health returns HTML or 404 there.
export function checkServerAi() {
  if (!serverCheck) {
    serverCheck = fetch(`${BASE}api/health`, { cache: "no-store" })
      .then(r => (r.ok && r.headers.get("content-type")?.includes("json") ? r.json() : null))
      .then(d => Boolean(d?.aiConfigured))
      .catch(() => false);
  }
  return serverCheck;
}

export async function generateSet({ payload, images, settings, onStage }) {
  const body = { ...payload, text: payload.text.slice(0, MAX_TEXT_CHARS) };
  const serverAi = await checkServerAi();
  let aiError = "";

  if (serverAi || settings.geminiKey) {
    onStage?.("ai");
    try {
      if (serverAi) {
        const r = await fetch(`${BASE}api/generate`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ payload: body, images: images.map(({ mimeType, data }) => ({ mimeType, data })) })
        });
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
        return { ...normalizeResult(data), mode: "ai" };
      }
      return await callGemini({
        apiKey: settings.geminiKey,
        model: settings.model,
        payload: body,
        images,
        signal: AbortSignal.timeout(150000)
      });
    } catch (e) {
      aiError = e.name === "TimeoutError" ? "timeout" : e.message || "error";
    }
  }

  if (!body.text.trim()) {
    const err = new Error(aiError || "no-text");
    err.code = aiError ? "ai" : "no-text";
    throw err;
  }
  onStage?.("local");
  await new Promise(r => setTimeout(r, 250));
  const plain = body.text.replace(/^(FILE: .*|PASTED TEXT)$/gm, "");
  const result = normalizeResult(localGenerate({ ...body, text: plain }));
  return { ...result, mode: "local", aiError };
}
