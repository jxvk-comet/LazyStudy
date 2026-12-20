// Offline generator: turns plain text into notes, a plan, a quiz and flashcards
// without any AI model. It is heuristic, but it produces usable study material.

const STOP = new Set(`
a ad al allo ai agli all agl alla alle con col coi da dal dallo dai dagli dall dagl dalla dalle di del dello dei degli dell degl della delle in nel nello nei negli nell negl nella nelle su sul sullo sui sugli sull sugl sulla sulle per tra fra il lo la i gli le un uno una e ed o od ma se che chi cui non come dove quando quale quali quanto quanta quanti quante questo questa questi queste quello quella quelli quelle sono sei siamo siete era erano essere stato stata stati state avere aveva avevano anche ancora molto molti molta molte poco più meno tutto tutti tutta tutte ogni altro altri altra altre suo sua suoi sue loro nostro nostra mio mia tuo tua cosa così però quindi infatti inoltre mentre dopo prima poi già solo sempre mai essa esso esse essi egli ella della delle viene vengono può possono fare fatto fece hanno abbiamo
the a an and or but if then than that this these those there here with without from into onto over under about above below between through during before after while when where which who whom whose what why how all any both each few more most other some such only own same so too very can will just should would could also have has had having been being were was are is be do does did doing not nor its their them they his her him she he our ours your yours you we us it of on in at by for to as
`.split(/\s+/).filter(Boolean));

const IT = {
  part: n => `Parte ${n}`,
  whatIs: x => `Che cos'è ${x}?`,
  whatAre: x => `Cosa sono ${x}?`,
  whatMeans: x => `Cosa indica ${x}?`,
  fill: "Completa:",
  trueFalse: s => s,
  explain: x => `Spiega con parole tue: ${x}`,
  overview: ["Panoramica", "Scorri tutto il materiale: titoli, parole in evidenza, schemi. Non memorizzare ancora, capisci la struttura."],
  study: x => [`Studia: ${x}`, "Leggi una sezione alla volta. Alla fine chiudi il testo e ripeti a voce i punti principali."],
  pause: ["Pausa", "Alzati, bevi un bicchiere d'acqua, niente telefono."],
  recall: ["Ripasso attivo", "Fai il giro delle flashcard. Quelle che non sai tornano in fondo al mazzo."],
  practice: f => ["Simulazione di verifica", `Fai il quiz senza guardare gli appunti${f ? `, pensando al formato: ${f}` : ""}.`],
  review: ["Ripasso finale", "Rileggi solo gli errori del quiz e i punti da sapere."],
  summary: (w, s) => `Ho letto circa ${w} parole e trovato ${s} argomenti. Questi contenuti sono generati senza AI: sono una buona base, ma ricontrolla le domande sul materiale originale.`,
  correct: s => `Dal materiale: ${s}`
};
const EN = {
  part: n => `Part ${n}`,
  whatIs: x => `What is ${x}?`,
  whatAre: x => `What are ${x}?`,
  whatMeans: x => `What does ${x} mean?`,
  fill: "Fill in the blank:",
  trueFalse: s => s,
  explain: x => `Explain in your own words: ${x}`,
  overview: ["Overview", "Skim the whole material: headings, highlighted words, diagrams. Don't memorize yet, get the structure."],
  study: x => [`Study: ${x}`, "Read one section at a time. Then close the text and repeat the main points out loud."],
  pause: ["Break", "Stand up, drink some water, no phone."],
  recall: ["Active recall", "Go through the flashcards. The ones you miss go back to the end of the deck."],
  practice: f => ["Mock test", `Take the quiz without looking at your notes${f ? `, keeping the format in mind: ${f}` : ""}.`],
  review: ["Final review", "Reread only your quiz mistakes and the key facts."],
  summary: (w, s) => `I read about ${w} words and found ${s} topics. This was generated without AI: it's a solid start, but double-check questions against the original material.`,
  correct: s => `From the material: ${s}`
};

export function cleanText(text) {
  return String(text || "")
    .replace(/\r/g, "")
    .replace(/\u00ad/g, "")
    .replace(/(\p{Ll})-\n(\p{Ll})/gu, "$1$2")
    .replace(/[ \t\f\v]+/g, " ")
    .replace(/\n /g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
function shuffle(arr, rand) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}
const escapeRe = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function isHeadingCandidate(line) {
  const l = line.trim();
  if (/^#{1,6}\s+\S/.test(l)) return true;
  if (l.length < 3 || l.length > 80) return false;
  if (/[.,;:!?…]$/.test(l)) return false;
  const words = l.split(/\s+/);
  if (words.length > 10) return false;
  if (/^(\d+(\.\d+)*[.)]?|[IVXLC]+[.)])\s+\p{L}/u.test(l)) return true;
  if (l === l.toUpperCase() && /\p{Lu}{3}/u.test(l)) return true;
  return /^\p{Lu}/u.test(l) && words.length <= 7;
}

function splitSections(text) {
  const lines = text.split("\n");
  const sections = [];
  let current = { title: "", lines: [] };
  let prev = "";
  let prevHeading = false;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) { current.lines.push(""); prev = ""; prevHeading = false; continue; }
    const afterBreak = !prev || prevHeading || /[.!?:…]$/.test(prev);
    prevHeading = false;
    if (isHeadingCandidate(line) && afterBreak) {
      prevHeading = true;
      if (current.title || current.lines.some(Boolean)) sections.push(current);
      current = { title: line.replace(/^#{1,6}\s+/, "").replace(/^(\d+(\.\d+)*[.)]?|[IVXLC]+[.)])\s+/, "").trim(), lines: [] };
    } else {
      current.lines.push(line);
    }
    prev = line;
  }
  if (current.title || current.lines.some(Boolean)) sections.push(current);
  return sections
    .map(s => ({ title: s.title, body: s.lines.join("\n").replace(/\n(?!\n)/g, " ").replace(/ {2,}/g, " ").trim() }))
    .filter(s => s.body.length > 30);
}

function splitSentences(body) {
  return body
    .split(/\n+|(?<=[.!?…])\s+(?=["«(\p{Lu}\d])/u)
    .map(s => s.replace(/^[-•*·▪●]\s*/, "").trim())
    .filter(s => s.length >= 40 && s.length <= 320 && /\p{L}{3}/u.test(s));
}

function words(s) {
  return (s.toLowerCase().match(/\p{L}[\p{L}'’]*\p{L}/gu) || []).filter(w => w.length >= 4 && !STOP.has(w));
}

export function localGenerate(payload) {
  const L = /^ital/i.test(payload.outputLanguage || "Italiano") ? IT : EN;
  const text = cleanText(payload.text);
  const rand = rng(hash(text.slice(0, 2000)));
  const totalWords = (text.match(/\S+/g) || []).length;

  let sections = splitSections(text);
  const allSentences = [];
  sections.forEach((sec, si) => splitSentences(sec.body).forEach(s => allSentences.push({ s, si })));

  // Term frequency + original casing.
  const tf = new Map();
  const original = new Map();
  for (const m of text.matchAll(/\p{L}[\p{L}'’]*\p{L}/gu)) {
    const w = m[0];
    const low = w.toLowerCase();
    if (low.length < 4 || STOP.has(low)) continue;
    tf.set(low, (tf.get(low) || 0) + 1);
    if (!original.has(low) || (/^\p{Lu}/u.test(w) && !/^\p{Lu}/u.test(original.get(low)))) original.set(low, w);
  }
  const keywords = [...tf.entries()]
    .filter(([w, n]) => n >= 2 || tf.size < 60)
    .sort((a, b) => b[1] * Math.log(b[0].length) - a[1] * Math.log(a[0].length))
    .map(([w]) => w);
  const keyRank = new Map(keywords.map((w, i) => [w, i]));
  const years = [...new Set(text.match(/\b(1[0-9]{3}|20[0-9]{2})\b/g) || [])];

  const scored = allSentences.map((x, i) => {
    const ws = words(x.s);
    const score = ws.reduce((acc, w) => acc + (tf.get(w) || 0), 0) / Math.sqrt(ws.length + 1)
      + (/\b(1[0-9]{3}|20[0-9]{2})\b/.test(x.s) ? 2 : 0)
      + (/\b(è|sono|significa|indica|si definisce|is|are|means|refers)\b/i.test(x.s) ? 1.5 : 0);
    return { ...x, i, score };
  });

  // Sections: if the text had no headings, chunk sentences and name chunks by their top keyword.
  if (sections.length <= 1 && scored.length > 8) {
    const size = Math.max(5, Math.ceil(scored.length / 8));
    sections = [];
    for (let i = 0; i < scored.length; i += size) {
      const chunk = scored.slice(i, i + size);
      const top = chunk.flatMap(c => words(c.s)).sort((a, b) => (keyRank.get(a) ?? 1e9) - (keyRank.get(b) ?? 1e9))[0];
      const name = top ? original.get(top) || top : "";
      sections.push({ title: `${L.part(sections.length + 1)}${name ? `: ${name[0].toUpperCase()}${name.slice(1)}` : ""}`, body: "" });
      chunk.forEach(c => (c.si = sections.length - 1));
    }
  }
  sections = sections.slice(0, 14).map((s, i) => ({ ...s, title: s.title || L.part(i + 1) }));

  // Notes: best sentences per section, in original order, with the top keyword highlighted.
  const highlight = s => {
    const ws = words(s).sort((a, b) => (keyRank.get(a) ?? 1e9) - (keyRank.get(b) ?? 1e9));
    const target = ws.find(w => (keyRank.get(w) ?? 1e9) < 40);
    if (!target) return s;
    return s.replace(new RegExp(`(^|[^\\p{L}])(${escapeRe(target)})(?=[^\\p{L}]|$)`, "iu"), "$1**$2**");
  };
  const notes = sections.map((sec, si) => {
    const pool = scored.filter(x => x.si === si);
    const keep = Math.min(pool.length, Math.max(2, Math.round(pool.length * 0.4)), 6);
    const best = [...pool].sort((a, b) => b.score - a.score).slice(0, keep).sort((a, b) => a.i - b.i);
    const bullets = best.length ? best.map(b => `- ${highlight(b.s)}`) : [`- ${sec.body.slice(0, 280)}`];
    return `## ${sec.title}\n${bullets.join("\n")}`;
  }).join("\n\n") || text.slice(0, 4000);

  const ranked = [...scored].sort((a, b) => b.score - a.score);
  const keyFacts = ranked.slice(0, 10).sort((a, b) => a.i - b.i).map(x => (x.s.length > 230 ? x.s.slice(0, 227) + "…" : x.s));

  // Cloze targets: a year or the strongest keyword in the sentence.
  const clozeOf = s => {
    const y = s.match(/\b(1[0-9]{3}|20[0-9]{2})\b/);
    if (y && years.length >= 4) return { target: y[0], kind: "year" };
    const ws = [...new Set(words(s))].sort((a, b) => (keyRank.get(a) ?? 1e9) - (keyRank.get(b) ?? 1e9));
    const w = ws.find(x => (keyRank.get(x) ?? 1e9) < 80 && x.length >= 5);
    if (!w) return null;
    const m = s.match(new RegExp(`(?<![\\p{L}])${escapeRe(w)}(?![\\p{L}])`, "iu"));
    return m ? { target: m[0], kind: "word" } : null;
  };
  const blank = (s, target) => s.replace(new RegExp(`(?<![\\p{L}\\d])${escapeRe(target)}(?![\\p{L}\\d])`, "u"), "_____");
  const distractors = (target, kind, sentence) => {
    const low = sentence.toLowerCase();
    let pool;
    if (kind === "year") pool = years.filter(y => y !== target);
    else {
      const isCap = /^\p{Lu}/u.test(target);
      pool = keywords.slice(0, 120)
        .map(w => original.get(w) || w)
        .filter(w => w.toLowerCase() !== target.toLowerCase() && !low.includes(w.toLowerCase()) && /^\p{Lu}/u.test(w) === isCap && Math.abs(w.length - target.length) <= 6);
    }
    return shuffle(pool, rand).slice(0, 3);
  };

  // Flashcards: definitions first, then cloze cards.
  const defRe = /^(.{3,60}?)\s+(è|sono|era|erano|si definisce|si chiama|indica|significa|consiste in|is|are|was|were|means|refers to|is defined as)\s+(.{15,})$/iu;
  const flashcards = [];
  const usedForCards = new Set();
  for (const x of ranked) {
    if (flashcards.length >= 16) break;
    const m = x.s.match(defRe);
    if (m && !/[,;]/.test(m[1]) && m[1].split(/\s+/).length <= 6) {
      const subj = m[1].replace(/^(?:(?:Il|Lo|La|I|Gli|Le|Un|Uno|Una|The|A|An)(?=\s)|L')/, w => w.toLowerCase());
      const verb = m[2].toLowerCase();
      const front = /^(è|era|is|was)$/.test(verb) ? L.whatIs(subj) : /^(sono|are|were|erano)$/.test(verb) ? L.whatAre(subj) : L.whatMeans(subj);
      flashcards.push({ front, back: x.s });
      usedForCards.add(x.i);
    }
  }
  for (const x of ranked) {
    if (flashcards.length >= 16) break;
    if (usedForCards.has(x.i)) continue;
    const c = clozeOf(x.s);
    if (!c) continue;
    flashcards.push({ front: `${L.fill} ${blank(x.s, c.target)}`, back: x.s.replace(c.target, `**${c.target}**`) });
    usedForCards.add(x.i);
  }

  // Quiz: multiple choice from cloze, true/false with swapped terms, open questions per section.
  const quiz = [];
  const usedForQuiz = new Set();
  for (const x of ranked) {
    if (quiz.filter(q => q.type === "mcq").length >= 6) break;
    const c = clozeOf(x.s);
    if (!c) continue;
    const ds = distractors(c.target, c.kind, x.s);
    if (ds.length < 3) continue;
    const options = shuffle([c.target, ...ds], rand);
    quiz.push({ type: "mcq", question: blank(x.s, c.target), options, correct: options.indexOf(c.target), explanation: L.correct(x.s) });
    usedForQuiz.add(x.i);
  }
  let tfCount = 0;
  for (const x of ranked) {
    if (tfCount >= 4) break;
    if (usedForQuiz.has(x.i)) continue;
    const c = clozeOf(x.s);
    if (!c) continue;
    const makeFalse = tfCount % 2 === 0;
    if (makeFalse) {
      const d = distractors(c.target, c.kind, x.s)[0];
      if (!d) continue;
      quiz.push({ type: "tf", question: x.s.replace(c.target, d), correct: false, explanation: L.correct(x.s) });
    } else {
      quiz.push({ type: "tf", question: x.s, correct: true, explanation: L.correct(x.s) });
    }
    usedForQuiz.add(x.i);
    tfCount++;
  }
  sections.slice(0, 4).forEach((sec, si) => {
    const pool = scored.filter(x => x.si === si).sort((a, b) => b.score - a.score).slice(0, 3);
    if (!pool.length) return;
    quiz.push({ type: "open", question: L.explain(sec.title), answer: pool.map(p => p.s).join(" "), explanation: "" });
  });

  return {
    title: payload.subject || sections[0]?.title || "Study set",
    summary: L.summary(totalWords, sections.length),
    notes,
    keyFacts,
    plan: localPlan(payload, sections, L),
    quiz: shuffle(quiz, rand),
    flashcards,
    mode: "local"
  };
}

export function localPlan(payload, sections, L) {
  const total = Math.round(Math.max(0.5, Number(payload.hours) || 2) * 60);
  const names = sections.map(s => s.title);
  if (total < 50) {
    return [
      { minutes: Math.round(total * 0.45), title: L.study(names.slice(0, 3).join(", ") || "")[0], task: L.study("")[1], kind: "study" },
      { minutes: Math.round(total * 0.25), title: L.recall[0], task: L.recall[1], kind: "recall" },
      { minutes: total - Math.round(total * 0.45) - Math.round(total * 0.25), title: L.practice(payload.examFormat)[0], task: L.practice(payload.examFormat)[1], kind: "practice" }
    ];
  }
  const overview = Math.max(10, Math.round(total * 0.07 / 5) * 5);
  const recall = Math.max(10, Math.round(total * 0.12 / 5) * 5);
  const practice = Math.max(10, Math.round(total * 0.15 / 5) * 5);
  const review = Math.max(10, Math.round(total * 0.08 / 5) * 5);
  const studyTotal = total - overview - recall - practice - review;
  const blocks = Math.min(16, Math.max(1, Math.round(studyTotal / 30)));
  const per = Math.max(1, Math.ceil(names.length / blocks));
  const plan = [{ minutes: overview, title: L.overview[0], task: L.overview[1], kind: "study" }];
  let used = 0;
  for (let b = 0; b < blocks; b++) {
    const isLast = b === blocks - 1;
    const studyMin = isLast ? studyTotal - used : Math.min(25, studyTotal - used - 5);
    const topic = names.slice(b * per, b * per + per).join(", ") || names[b % Math.max(1, names.length)] || "";
    const [title, task] = L.study(topic);
    plan.push({ minutes: Math.max(5, studyMin), title, task, kind: "study" });
    used += studyMin;
    if (!isLast) { plan.push({ minutes: 5, title: L.pause[0], task: L.pause[1], kind: "break" }); used += 5; }
  }
  plan.push({ minutes: recall, title: L.recall[0], task: L.recall[1], kind: "recall" });
  const [pt, pk] = L.practice(payload.examFormat);
  plan.push({ minutes: practice, title: pt, task: pk, kind: "practice" });
  plan.push({ minutes: review, title: L.review[0], task: L.review[1], kind: "recall" });
  return plan;
}
