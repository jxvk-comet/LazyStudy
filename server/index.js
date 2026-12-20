import express from "express";
import multer from "multer";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pdf from "pdf-parse/lib/pdf-parse.js";
import mammoth from "mammoth";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024, files: 12 } });
const PORT = process.env.PORT || 8787;
const GEMINI_KEY = process.env.GEMINI_API_KEY;
const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-2.0-flash";

app.use(express.json({limit:"2mb"}));

async function extractFile(file) {
  const ext = path.extname(file.originalname).toLowerCase();
  if (ext === ".txt" || ext === ".md") return file.buffer.toString("utf8");
  if (ext === ".pdf") {
    const data = await pdf(file.buffer);
    return data.text || "";
  }
  if (ext === ".docx") {
    const data = await mammoth.extractRawText({buffer:file.buffer});
    return data.value || "";
  }
  throw new Error(`Unsupported file type: ${ext}`);
}

function trimText(s, max=90000) { return String(s || "").slice(0,max); }
function splitSentences(text) {
  return text.replace(/\s+/g," ").split(/(?<=[.!?])\s+/).map(s=>s.trim()).filter(s=>s.length>35);
}
function localPlan({subject,hours,level,examFormat,hints,priorityTopics,outputLanguage,text}) {
  const sentences = splitSentences(text);
  const words = text.replace(/\s+/g," ").trim().split(" ").filter(Boolean);
  const chunks = [];
  for(let i=0;i<sentences.length;i+=4) chunks.push(sentences.slice(i,i+4).join(" "));
  const selected = (sentences.length ? sentences : [text.slice(0,800)]).slice(0,16);
  const keyFacts = selected.slice(0,10).map(s=>s.length>220?s.slice(0,217)+"…":s);
  const notes = chunks.slice(0,14).map((c,i)=>`TOPIC ${i+1}\n${c}`).join("\n\n") || text.slice(0,4000);
  const h = Math.max(.5,Number(hours)||3);
  const plan = [
    {duration:`${Math.max(10,Math.round(h*12))} min`,title:"Orientati nel materiale",task:"Scorri gli appunti e individua titoli, parole chiave e argomenti ricorrenti. Non cercare ancora di memorizzare tutto.",priority:"PANORAMICA"},
    {duration:`${Math.max(15,Math.round(h*28))} min`,title:"Studia i concetti fondamentali",task:"Leggi le sezioni una alla volta. Dopo ogni sezione, chiudi il testo e prova a spiegarla con parole tue.",priority:"ALTA"},
    {duration:`${Math.max(10,Math.round(h*18))} min`,title:"Memorizza i dettagli utili",task:"Ripassa nomi, date, definizioni, formule e collegamenti presenti nel materiale.",priority:"ALTA"},
    {duration:`${Math.max(10,Math.round(h*22))} min`,title:"Allenati sulla verifica",task:`Rispondi alle domande simulate. Dai priorità al formato che hai indicato: ${examFormat || "domande miste"}.`,priority:"MOLTO ALTA"},
    {duration:"Ultimi 15 min",title:"Ripasso attivo",task:"Riguarda solo gli errori e prova a ripetere i punti chiave senza leggere.",priority:"RIPASSO"}
  ];
  const quiz = selected.slice(0,8).map((s,i)=>({
    type:"OPEN",
    question:`Spiega con parole tue il concetto seguente, basandoti sul materiale: ${s.slice(0,150)}${s.length>150?"…":""}`,
    options:[],
    answer:s,
    explanation:"Questa è una traccia ricavata dal testo caricato. Confronta la tua risposta con i concetti essenziali."
  }));
  const flashcards = selected.slice(0,12).map((s,i)=>({front:`Qual è il concetto essenziale del punto ${i+1}?`,back:s}));
  return {mode:"local",summary:`Ho letto circa ${words.length} parole. Questa è una prima organizzazione locale del testo: per analisi semantica approfondita e domande più mirate collega una chiave Gemini.`,notes, keyFacts, plan, quiz, flashcards};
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
- Follow the described test format and classmate/teacher hints when provided. Explicitly prioritize likely topics the student reports, but never claim to know the actual exam questions. Label uncertain hints as hints, not confirmed facts.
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
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_KEY}`, {
    method:"POST", headers:{"Content-Type":"application/json"},
    body:JSON.stringify({contents:[{parts:[{text:prompt}]}],generationConfig:{temperature:0.35,responseMimeType:"application/json"}})
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data?.error?.message || "Gemini API request failed");
  const raw = data.candidates?.[0]?.content?.parts?.map(p=>p.text||"").join("") || "";
  const cleaned = raw.replace(/^\`\`\`(?:json)?\s*/i,"").replace(/\s*\`\`\`$/,"").trim();
  const parsed = JSON.parse(cleaned);
  return {...parsed,mode:"gemini"};
}

app.post("/api/study-plan", upload.array("files",12), async (req,res) => {
  try {
    const texts = [];
    for (const f of (req.files || [])) {
      const extracted = await extractFile(f);
      if (extracted.trim()) texts.push(`FILE: ${f.originalname}\n${extracted}`);
    }
    if (req.body.pastedText?.trim()) texts.push(`PASTED MATERIAL\n${req.body.pastedText}`);
    const text = trimText(texts.join("\n\n"),90000);
    if (!text.trim()) return res.status(400).json({error:"No readable text found. Scanned PDFs need OCR; try a text-based PDF or paste the text."});
    const payload = {
      subject:req.body.subject || "General study", hours:req.body.hours || "3",
      level:req.body.level || "Almost nothing", examFormat:req.body.examFormat || "",
      hints:req.body.classmateHints || "", priorityTopics:req.body.priorityTopics || "",
      outputLanguage:req.body.outputLanguage || "Italiano", text
    };
    let result;
    if (GEMINI_KEY) {
      try { result = await geminiPlan(payload); }
      catch (err) {
        console.error("Gemini failed; using local mode:",err.message);
        result = localPlan({...payload,text});
        result.summary = `AI non disponibile (${err.message}). Ho usato la modalità locale: output meno intelligente, ma senza costi API. ` + result.summary;
      }
    } else result = localPlan(payload);
    res.json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({error:err.message || "Could not process material"});
  }
});

const dist = path.resolve(__dirname,"../dist");
try {
  await fs.access(dist);
  app.use(express.static(dist));
  app.get("*",(req,res)=>res.sendFile(path.join(dist,"index.html")));
} catch {
  app.get("/",(req,res)=>res.send("LazyStudy API is running. Start Vite with npm run dev."));
}
app.listen(PORT,()=>console.log(`LazyStudy server listening on http://localhost:${PORT}`));
