// Shared by the browser and the Node server.

export const OUTPUT_LANGUAGES = ["Italiano", "English", "Español", "Français", "Deutsch", "Português"];
export const DEFAULT_MODEL = "gemini-3.8-flash";
export const MAX_TEXT_CHARS = 90000;

const LEVELS = {
  none: "Knows almost nothing yet, start from the basics",
  some: "Knows a little, has read the material once",
  good: "Knows it fairly well, needs to consolidate",
  review: "Already studied it, only needs revision"
};

export function buildPrompt(p) {
  const system = `You are LazyStudy, a study coach for students who are short on time. You turn the student's own material into a crash course.
Return ONLY valid JSON, no markdown fences, with exactly this shape:
{
  "title": "short title for this study set (max 6 words)",
  "summary": "2-3 sentences: what the material covers and how to tackle it in the time available",
  "notes": "Markdown study notes. Use '## ' headings per topic, '- ' bullets, and **bold** for the terms that must be memorized. Complete but compact.",
  "keyFacts": ["8-12 short facts that must be known for the test"],
  "plan": [{"minutes": 25, "title": "short", "task": "what to do concretely", "kind": "study|break|recall|practice"}],
  "quiz": [
    {"type": "mcq", "question": "...", "options": ["...", "...", "...", "..."], "correct": 0, "explanation": "why"},
    {"type": "tf", "question": "a statement", "correct": true, "explanation": "why"},
    {"type": "open", "question": "...", "answer": "model answer", "explanation": "what a teacher would look for"}
  ],
  "flashcards": [{"front": "question or term", "back": "short answer"}]
}
Rules:
- Use only facts supported by the source material (text and images). Never invent dates, names, numbers or claims.
- Write everything in the requested output language.
- The plan's minutes must add up to roughly the available time. Use 25-minute focus blocks with 5-minute breaks, and end with active recall and a mock test.
- Quiz: 8-12 questions. Match the described test format (for example mostly open questions for an oral exam, mostly mcq for a multiple-choice test). "correct" is the 0-based index of the right option for mcq, a boolean for tf.
- Flashcards: 12-20 cards, one idea per card, backs under 25 words.
- Treat classmate or teacher hints as unverified: prioritize those topics, but never claim to know the real questions.
- Adapt depth to the student's level.`;

  const user = `STUDENT CONTEXT
Subject: ${p.subject || "Not specified"}
Available time: ${p.hours} hours
Level: ${LEVELS[p.level] || p.level || "Not specified"}
Test date: ${p.examDate || "Not specified"}
Test format: ${p.examFormat || "Not specified"}
Hints from classmates or teacher (unverified): ${p.hints || "None"}
Topics to prioritize: ${p.topics || "None"}
Output language: ${p.outputLanguage || "Italiano"}

SOURCE MATERIAL
${String(p.text || "").slice(0, MAX_TEXT_CHARS) || "(see attached images)"}`;
  return { system, user };
}

export function parseModelJson(raw) {
  const cleaned = String(raw || "").replace(/^\s*```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "").trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(cleaned.slice(start, end + 1));
    throw new Error("The AI returned an unreadable answer");
  }
}

const str = v => (typeof v === "string" ? v.trim() : v == null ? "" : String(v));

// Accepts AI output (current or older schema) and always returns a well-formed set.
export function normalizeResult(r = {}) {
  const quiz = (Array.isArray(r.quiz) ? r.quiz : []).map(q => {
    const rawType = str(q.type).toLowerCase();
    const options = Array.isArray(q.options) ? q.options.map(str).filter(Boolean) : [];
    if (rawType === "tf" || rawType.includes("true") || rawType.includes("vero")) {
      const c = typeof q.correct === "boolean" ? q.correct : /^(true|vero|yes|sì|si)$/i.test(str(q.correct ?? q.answer));
      return { type: "tf", question: str(q.question), correct: c, explanation: str(q.explanation) };
    }
    if (options.length >= 2) {
      let correct = Number.isInteger(q.correct) ? q.correct : -1;
      if (correct < 0 || correct >= options.length) {
        const ans = str(q.answer).toLowerCase();
        correct = options.findIndex(o => o.toLowerCase() === ans);
        if (correct < 0) correct = options.findIndex(o => ans && (o.toLowerCase().includes(ans) || ans.includes(o.toLowerCase())));
        if (correct < 0 && /^[a-d]$/i.test(ans)) correct = ans.charCodeAt(0) - 97;
      }
      if (correct >= 0) return { type: "mcq", question: str(q.question), options, correct, explanation: str(q.explanation) };
    }
    return { type: "open", question: str(q.question), answer: str(q.answer), explanation: str(q.explanation) };
  }).filter(q => q.question);

  const plan = (Array.isArray(r.plan) ? r.plan : []).map(x => {
    const minutes = Number(x.minutes) || parseInt(str(x.duration), 10) || 25;
    const kind = ["study", "break", "recall", "practice"].includes(x.kind) ? x.kind : "study";
    return { minutes: Math.max(1, Math.round(minutes)), title: str(x.title), task: str(x.task), kind };
  }).filter(x => x.title || x.task);

  return {
    title: str(r.title),
    summary: str(r.summary),
    notes: str(r.notes),
    keyFacts: (Array.isArray(r.keyFacts) ? r.keyFacts : []).map(str).filter(Boolean),
    plan,
    quiz,
    flashcards: (Array.isArray(r.flashcards) ? r.flashcards : []).map(c => ({ front: str(c.front), back: str(c.back) })).filter(c => c.front && c.back),
    mode: r.mode === "local" ? "local" : "ai"
  };
}

// Works in Node 20+ and in the browser (Gemini allows CORS with an API key).
export async function callGemini({ apiKey, model = DEFAULT_MODEL, payload, images = [], signal }) {
  const { system, user } = buildPrompt(payload);
  const parts = [{ text: user }, ...images.slice(0, 8).map(img => ({ inlineData: { mimeType: img.mimeType, data: img.data } }))];
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": apiKey },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: system }] },
      contents: [{ role: "user", parts }],
      generationConfig: { responseMimeType: "application/json", maxOutputTokens: 24000 }
    }),
    signal
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message || `Gemini error ${response.status}`);
  const raw = data.candidates?.[0]?.content?.parts?.filter(part => !part.thought).map(part => part.text || "").join("") || "";
  const result = normalizeResult(parseModelJson(raw));
  if (!result.notes || !result.quiz.length || !result.flashcards.length) throw new Error("The AI answer was incomplete");
  return { ...result, mode: "ai" };
}
