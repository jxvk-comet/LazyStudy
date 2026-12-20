import "dotenv/config";
import express from "express";
import multer from "multer";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pdf from "pdf-parse/lib/pdf-parse.js";
import mammoth from "mammoth";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = Number(process.env.PORT) || 8787;
const GEMINI_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-3.8-flash";
const MAX_TEXT_CHARS = 90000;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 12, fields: 20 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, [".pdf", ".docx", ".txt", ".md"].includes(ext));
  }
});

app.disable("x-powered-by");
app.use(express.json({ limit: "2mb" }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, service: "LazyStudy", version: "0.2.0", aiConfigured: Boolean(GEMINI_KEY) });
});

async function extractFile(file) {
  const ext = path.extname(file.originalname).toLowerCase();
  if (ext === ".txt" || ext === ".md") return file.buffer.toString("utf8");
  if (ext === ".pdf") {
    const data = await pdf(file.buffer);
    return data.text || "";
  }
  if (ext === ".docx") {
    const data = await mammoth.extractRawText({ buffer: file.buffer });
    return data.value || "";
  }
  throw new Error(`Formato non supportato: ${ext || "sconosciuto"}`);
}

function trimText(value, max = MAX_TEXT_CHARS) {
  return String(value || "").slice(0, max);
}
function splitSentences(text) {
  return text.replace(/\s+/g, " ").split(/(?<=[.!?])\s+/).map(s => s.trim()).filter(s => s.length > 35);
}

function localPlan(payload) {
  const { text, hours, examFormat, outputLanguage } = payload;
  const italian = !/^english$/i.test(outputLanguage || "");
  const sentences = splitSentences(text);
  const words = text.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  const chunks = [];
  for (let i = 0; i < sentences.length; i += 4) chunks.push(sentences.slice(i, i + 4).join(" "));
  const selected = (sentences.length ? sentences : [text.slice(0, 800)]).slice(0, 16);
  const keyFacts = selected.slice(0, 10).map(s => s.length > 220 ? s.slice(0, 217) + "…" : s);
  const notes = chunks.slice(0, 14).map((chunk, i) => `${italian ? "ARGOMENTO" : "TOPIC"} ${i + 1}\n${chunk}`).join("\n\n") || text.slice(0, 4000);
  const h = Math.max(.5, Number(hours) || 3);
  const plan = italian ? [
    { duration: `${Math.max(10, Math.round(h * 12))} min`, title: "Orientati nel materiale", task: "Scorri gli appunti e individua titoli, parole chiave e argomenti ricorrenti. Non cercare ancora di memorizzare tutto.", priority: "PANORAMICA" },
    { duration: `${Math.max(15, Math.round(h * 28))} min`, title: "Studia i concetti fondamentali", task: "Leggi le sezioni una alla volta. Dopo ogni sezione, chiudi il testo e prova a spiegarla con parole tue.", priority: "ALTA" },
    { duration: `${Math.max(10, Math.round(h * 18))} min`, title: "Memorizza i dettagli utili", task: "Ripassa nomi, date, definizioni, formule e collegamenti presenti nel materiale.", priority: "ALTA" },
    { duration: `${Math.max(10, Math.round(h * 22))} min`, title: "Allenati sulla verifica", task: `Rispondi alle domande simulate. Dai priorità al formato che hai indicato: ${examFormat || "domande miste"}.`, priority: "MOLTO ALTA" },
    { duration: "Ultimi 15 min", title: "Ripasso attivo", task: "Riguarda gli errori e prova a ripetere i punti chiave senza leggere.", priority: "RIPASSO" }
  ] : [
    { duration: `${Math.max(10, Math.round(h * 12))} min`, title: "Scan the material", task: "Review headings, keywords and recurring topics. Focus on the structure before memorizing details.", priority: "OVERVIEW" },
    { duration: `${Math.max(15, Math.round(h * 28))} min`, title: "Learn the core concepts", task: "Study one section at a time. Close the material after each section and explain it in your own words.", priority: "HIGH" },
    { duration: `${Math.max(10, Math.round(h * 18))} min`, title: "Memorize useful details", task: "Review names, dates, definitions, formulas and connections found in the material.", priority: "HIGH" },
    { duration: `${Math.max(10, Math.round(h * 22))} min`, title: "Practice the test", task: `Answer the practice questions. Prioritize the format you described: ${examFormat || "mixed questions"}.`, priority: "VERY HIGH" },
    { duration: "Final 15 min", title: "Active recall", task: "Review mistakes and try to recall the key points without looking.", priority: "REVIEW" }
  ];
  const quiz = selected.slice(0, 8).map((sentence, i) => ({
    type: "OPEN",
    question: italian
      ? `Spiega con parole tue questo concetto, basandoti sul materiale: ${sentence.slice(0, 150)}${sentence.length > 150 ? "…" : ""}`
      : `Explain this concept in your own words, using the material: ${sentence.slice(0, 150)}${sentence.length > 150 ? "…" : ""}`,
    options: [],
    answer: sentence,
    explanation: italian ? "Traccia ricavata dal testo caricato: confronta la tua risposta con i concetti essenziali." : "Prompt extracted from the uploaded text. Compare your answer with the key ideas."
  }));
  const flashcards = selected.slice(0, 12).map((sentence, i) => ({
    front: italian ? `Qual è il concetto essenziale del punto ${i + 1}?` : `What is the key idea in point ${i + 1}?`,
    back: sentence
  }));
  return {
    mode: "local",
    summary: italian
      ? `Ho letto circa ${words.length} parole. Questa modalità organizza il testo senza un modello AI: è utile per una prima scaletta, ma meno approfondita.`
      : `I read about ${words.length} words. This mode organizes the text without an AI model: useful for a first outline, but less detailed.`,
    notes, keyFacts, plan, quiz, flashcards
  };
}

async function geminiPlan(payload) {
  const prompt = `You are LazyStudy, an evidence-grounded study coach. Create a practical crash course from the supplied source material.
Return ONLY valid JSON with this exact schema:
{
 "summary":"short overview",
 "notes":"well-structured study notes in the requested language, clear and accurate",
 "keyFacts":["fact 1","fact 2"],
 "plan":[{"duration":"e.g. 25 min","title":"...","task":"...","priority":"HIGH"}],
 "quiz":[{"type":"OPEN or MULTIPLE CHOICE","question":"...","options":["A","B","C","D"],"answer":"...","explanation":"..."}],
 "flashcards":[{"front":"...","back":"..."}]
}
Rules:
- Use only facts supported by the source material. Do not invent dates, names or claims.
- Create 8-14 key facts, 5-8 quiz questions and 8-12 flashcards.
- Follow the described test format and classmate/teacher hints when provided. Explicitly prioritize likely topics the student reports, but never claim to know the actual exam questions. Label uncertain hints as unverified hints, not confirmed facts.
- Match the requested output language.
- Make the study plan fit the available hours. Include active recall and short breaks.
- Explain at a beginner-friendly level. Be concise but do not omit key information.
- Where the test format is known, simulate that format as closely as possible.
STUDENT CONTEXT:
Subject: ${payload.subject}
Hours available: ${payload.hours}
Current level: ${payload.level}
Exam format: ${payload.examFormat || "Not specified"}
Classmate/teacher hints (unverified): ${payload.hints || "None"}
Priority topics: ${payload.priorityTopics || "None"}
Output language: ${payload.outputLanguage}
SOURCE MATERIAL:
${payload.text}`;
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_KEY },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: { temperature: 0.35, responseMimeType: "application/json", maxOutputTokens: 12000 }
    }),
    signal: AbortSignal.timeout(90000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message || `Gemini API error (${response.status})`);
  const raw = data.candidates?.[0]?.content?.parts?.map(part => part.text || "").join("") || "";
  const cleaned = raw.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "").trim();
  const parsed = JSON.parse(cleaned);
  if (!parsed.notes || !Array.isArray(parsed.plan) || !Array.isArray(parsed.quiz)) throw new Error("Risposta AI incompleta");
  return { ...parsed, mode: "gemini" };
}

app.post("/api/study-plan", upload.array("files", 12), async (req, res) => {
  try {
    const texts = [];
    for (const file of req.files || []) {
      const extracted = await extractFile(file);
      if (extracted.trim()) texts.push(`FILE: ${file.originalname}\n${extracted}`);
    }
    if (req.body.pastedText?.trim()) texts.push(`PASTED MATERIAL\n${req.body.pastedText}`);
    const text = trimText(texts.join("\n\n"));
    if (!text.trim()) return res.status(400).json({ error: "Non ho trovato testo leggibile. I PDF scannerizzati richiedono OCR: prova un PDF testuale o incolla il testo." });
    const payload = {
      subject: req.body.subject || "Studio",
      hours: req.body.hours || "3",
      level: req.body.level || "Quasi nulla",
      examFormat: req.body.examFormat || "",
      hints: req.body.classmateHints || "",
      priorityTopics: req.body.priorityTopics || "",
      outputLanguage: req.body.outputLanguage || "Italiano",
      text
    };
    let result;
    if (GEMINI_KEY) {
      try {
        result = await geminiPlan(payload);
      } catch (error) {
        console.error("Gemini failed; local fallback:", error.message);
        result = localPlan(payload);
        result.summary = `AI non disponibile (${error.message}). Ho usato la modalità locale, meno approfondita. ${result.summary}`;
      }
    } else {
      result = localPlan(payload);
    }
    res.json(result);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: error.message || "Errore durante l'elaborazione del materiale." });
  }
});

const dist = path.resolve(__dirname, "../dist");
try {
  await fs.access(dist);
  app.use(express.static(dist, { maxAge: "1h", etag: true }));
  app.get("*", (req, res) => res.sendFile(path.join(dist, "index.html")));
} catch {
  app.get("/", (_req, res) => res.send("LazyStudy API is running. Start Vite with npm run dev."));
}

app.use((error, _req, res, _next) => {
  console.error(error);
  if (error instanceof multer.MulterError) {
    const message = error.code === "LIMIT_FILE_SIZE" ? "Un file supera il limite di 15 MB." : "Limite di caricamento superato.";
    return res.status(400).json({ error: message });
  }
  res.status(400).json({ error: error.message || "Richiesta non valida." });
});

app.listen(PORT, "0.0.0.0", () => console.log(`LazyStudy listening on port ${PORT}`));
