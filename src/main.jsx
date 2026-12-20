import React, { useEffect, useMemo, useState } from "react";
import { createRoot } from "react-dom/client";
import "./style.css";

const Icon = ({ name, size=18 }) => {
  const paths = {
    spark: <><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"/><path d="m19 14 .9 2.1L22 17l-2.1.9L19 20l-.9-2.1L16 17l2.1-.9L19 14Z"/></>,
    book: <><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5v-16Z"/><path d="M4 17a2.5 2.5 0 0 1 2.5-2.5H20"/></>,
    upload: <><path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M4 17v3h16v-3"/></>,
    clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
    check: <path d="m5 12 4 4L19 6"/>,
    arrow: <><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></>,
    file: <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><path d="M14 2v6h6M8 13h8M8 17h8"/></>,
    brain: <><path d="M12 18V5"/><path d="M15 5.5a3 3 0 0 0-5.8-1 3.5 3.5 0 0 0-3.1 5.7A3.5 3.5 0 0 0 8 16.5"/><path d="M12 8a3 3 0 0 1 5.8-1 3.5 3.5 0 0 1 3.1 5.7 3.5 3.5 0 0 1-1.9 6.3"/></>,
    chevron: <path d="m6 9 6 6 6-6"/>,
    zap: <path d="m13 2-3 8h7l-6 12 2-9H6l7-11Z"/>,
    globe: <><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/></>
  };
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
};

const copy = {
  it: {
    badge:"IL TUO TUTOR DI EMERGENZA", headline:"Hai poco tempo.\nStudia con un piano.", sub:"Carica il materiale, raccontaci come sarà la verifica e lascia che LazyStudy organizzi le ore che ti restano.",
    subject:"Materia", subjectPH:"Es. Storia", hours:"Ore disponibili", level:"Quanto ne sai già?", levels:["Quasi nulla","Qualcosa","Abbastanza","Devo solo ripassare"],
    language:"Lingua degli appunti", format:"Come sarà la verifica?", formatPH:"Es. 5 domande aperte, 10 quiz a scelta multipla, una linea del tempo…",
    intel:"Informazioni dal compagno / dal professore", intelPH:"Scrivi tutto quello che sai: argomenti che chiederà, domande anticipate, capitoli esclusi, esercizi simili alla verifica, durata…",
    topics:"Argomenti da privilegiare (facoltativo)", topicsPH:"Es. Rivoluzione francese, cause e conseguenze",
    material:"Materiale di studio", materialSub:"Trascina qui PDF, DOCX o TXT oppure selezionali dal dispositivo.", browse:"Scegli file", pasted:"Oppure incolla qui il testo", pastedPH:"Incolla appunti, pagine del libro o una trascrizione…",
    button:"Crea il mio piano di studio", generating:"Sto analizzando il materiale…", ready:"IL TUO PIANO È PRONTO", notes:"Appunti essenziali", plan:"Piano di studio", quiz:"Allenamento verifica", cards:"Flashcards", source:"Modalità", ai:"AI collegata", local:"Modalità locale", reset:"Nuova sessione", download:"Scarica appunti", answer:"Scrivi la tua risposta…", check:"Correggi risposta", feedback:"Valutazione", noMaterial:"Aggiungi almeno un file o incolla del testo per iniziare.", error:"Non sono riuscito a generare il piano. Controlla il server e riprova.", time:"Tempo", priority:"Priorità", model:"La simulazione segue le informazioni sulla verifica che hai inserito. Non è una previsione certa delle domande reali."
  },
  en: {
    badge:"YOUR LAST-MINUTE STUDY COACH", headline:"Short on time.\nStudy with a plan.", sub:"Upload your material, tell us what the test will look like, and let LazyStudy organize the time you have left.",
    subject:"Subject", subjectPH:"e.g. History", hours:"Hours available", level:"How much do you already know?", levels:["Almost nothing","A little","Quite a bit","Just need revision"],
    language:"Notes language", format:"What will the test look like?", formatPH:"e.g. 5 open questions, 10 multiple-choice questions, a timeline…",
    intel:"Hints from a classmate / teacher", intelPH:"Add anything you know: likely topics, hinted questions, excluded chapters, similar exercises, test duration…",
    topics:"Topics to prioritize (optional)", topicsPH:"e.g. French Revolution, causes and consequences",
    material:"Study material", materialSub:"Drop PDF, DOCX or TXT files here, or choose them from your device.", browse:"Choose files", pasted:"Or paste text here", pastedPH:"Paste notes, textbook pages or a transcript…",
    button:"Build my study plan", generating:"Analyzing your material…", ready:"YOUR PLAN IS READY", notes:"Essential notes", plan:"Study plan", quiz:"Test practice", cards:"Flashcards", source:"Mode", ai:"AI connected", local:"Local mode", reset:"New session", download:"Download notes", answer:"Write your answer…", check:"Check answer", feedback:"Feedback", noMaterial:"Add at least one file or paste text to begin.", error:"Could not generate the plan. Check the server and try again.", time:"Time", priority:"Priority", model:"Practice is tailored to the test details you provided. It cannot guarantee the exact questions."
  }
};

function App() {
  const [lang,setLang] = useState("it");
  const t = copy[lang];
  const [subject,setSubject] = useState("");
  const [hours,setHours] = useState("7");
  const [level,setLevel] = useState("Quasi nulla");
  const [format,setFormat] = useState("");
  const [hints,setHints] = useState("");
  const [topics,setTopics] = useState("");
  const [studyLang,setStudyLang] = useState("Italiano");
  const [files,setFiles] = useState([]);
  const [pasted,setPasted] = useState("");
  const [busy,setBusy] = useState(false);
  const [result,setResult] = useState(null);
  const [error,setError] = useState("");
  const [answers,setAnswers] = useState({});
  const [checked,setChecked] = useState({});
  const [tab,setTab] = useState("notes");
  const [aiReady,setAiReady] = useState(false);
  const [dragging,setDragging] = useState(false);

  useEffect(() => {
    fetch(`${import.meta.env.BASE_URL}api/health`)
      .then(response => response.ok ? response.json() : null)
      .then(data => setAiReady(Boolean(data?.aiConfigured)))
      .catch(() => setAiReady(false));
  }, []);

  const materialCount = files.length + (pasted.trim()?1:0);
  const fileNames = useMemo(()=>files.map(f=>f.name),[files]);

  async function generate(e) {
    e?.preventDefault();
    setError("");
    if (!materialCount) { setError(t.noMaterial); return; }
    setBusy(true);
    try {
      const data = new FormData();
      data.append("subject",subject || "General study");
      data.append("hours",hours);
      data.append("level",level);
      data.append("examFormat",format);
      data.append("classmateHints",hints);
      data.append("priorityTopics",topics);
      data.append("outputLanguage",studyLang);
      data.append("pastedText",pasted);
      files.forEach(f=>data.append("files",f));
      let json;
      try {
        const res = await fetch(`${import.meta.env.BASE_URL}api/study-plan`,{method:"POST",body:data});
        if (!res.ok) throw new Error("Backend unavailable");
        json = await res.json();
      } catch {
        const unsupported = files.filter(f => !/\\.(txt|md)$/i.test(f.name));
        if (unsupported.length) throw new Error("GitHub Pages è una versione statica: per ora carica file TXT/MD oppure incolla il testo. PDF e DOCX richiedono il server.");
        const fileText = (await Promise.all(files.map(f=>f.text()))).join("\\n\\n");
        const source = [pasted, fileText].filter(Boolean).join("\\n\\n").trim();
        const clean = source.replace(/\\r/g,"").replace(/[ \\t]+/g," ").replace(/\\n{3,}/g,"\\n\\n");
        const sentences = clean.split(/(?<=[.!?])\\s+|\\n+/).map(s=>s.trim()).filter(s=>s.length>35);
        const facts = sentences.slice(0,12);
        const chunks = clean.split(/\\n{2,}/).map(s=>s.trim()).filter(Boolean);
        const blocks = Math.max(1,Math.min(8,Math.ceil(Number(hours||1))));
        const perBlock = Math.max(1,Math.ceil(Number(hours||1)*60/blocks));
        json = {
          mode:"local",
          summary:"Piano creato in modalità locale. Per un'analisi AI completa serve un backend.",
          notes: clean.slice(0,14000),
          keyFacts: facts.length ? facts : chunks.slice(0,10),
          plan:Array.from({length:blocks},(_,i)=>({duration:`${perBlock} min`,title:i===0?"Prima lettura":i===blocks-1?"Ripasso finale":`Blocco ${i+1}`,task:i===0?"Leggi il materiale e individua i concetti principali.":i===blocks-1?"Ripeti senza guardare gli appunti e verifica i punti deboli.":"Studia una sezione, poi prova a riassumerla a voce.",priority:i===0?"HIGH":"FOCUS"})),
          quiz:facts.slice(0,8).map((f,i)=>({type:"OPEN",question:`Spiega con parole tue: ${f}`,answer:"Controlla la risposta confrontandola con il materiale originale.",explanation:"Questa domanda è generata localmente dal testo fornito."})),
          flashcards:facts.slice(0,10).map((f,i)=>({front:`Concetto ${i+1}: completa o spiega questa idea`,back:f}))
        };
      }
      setResult(json);
      setTab("notes");
      setAnswers({});
      setChecked({});
      window.scrollTo({top:0,behavior:"smooth"});
    } catch (err) {
      setError(err.message || t.error);
    } finally { setBusy(false); }
  }

  function downloadNotes() {
    if (!result) return;
    const body = `# ${subject || "Study notes"}\n\n${result.notes}\n\n## Key facts\n${(result.keyFacts||[]).map(x=>"- "+x).join("\n")}\n`;
    const blob = new Blob([body],{type:"text/markdown;charset=utf-8"});
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a"); a.href=url; a.download="lazystudy-notes.md"; a.click(); URL.revokeObjectURL(url);
  }

  return <div className="app-shell">
    <header className="topbar">
      <a className="brand" href="#"><span className="brand-mark"><Icon name="spark" size={19}/></span><span>lazy<span className="brand-light">study</span></span></a>
      <div className="top-actions"><span className="status"><i className={aiReady?"ai-on":""}/>{aiReady?"AI READY":"LOCAL MODE"}</span><button className="lang" onClick={()=>setLang(lang==="it"?"en":"it")}><Icon name="globe" size={15}/>{lang.toUpperCase()}</button></div>
    </header>

    {!result ? <main className="main">
      <section className="hero">
        <div className="eyebrow"><span className="eyebrow-dot"/>{t.badge}</div>
        <h1>{t.headline.split("\n").map((x,i)=><React.Fragment key={i}>{i>0&&<br/>}{i===1?<span className="gradient">{x}</span>:x}</React.Fragment>)}</h1>
        <p>{t.sub}</p>
        <div className="hero-glow"/>
      </section>

      <form className="workspace" onSubmit={generate}>
        <div className="form-column">
          <section className="panel">
            <div className="section-heading"><span className="number">01</span><div><h2>Session setup</h2><p>Tell us what you're preparing for.</p></div></div>
            <div className="field-grid">
              <label className="field"><span>{t.subject}</span><input value={subject} onChange={e=>setSubject(e.target.value)} placeholder={t.subjectPH}/></label>
              <label className="field"><span>{t.hours}</span><div className="input-suffix"><input type="number" min="0.5" max="72" step="0.5" value={hours} onChange={e=>setHours(e.target.value)}/><em>h</em></div></label>
            </div>
            <label className="field"><span>{t.level}</span><select value={level} onChange={e=>setLevel(e.target.value)}>{t.levels.map(x=><option key={x}>{x}</option>)}</select></label>
            <label className="field"><span>{t.language}</span><select value={studyLang} onChange={e=>setStudyLang(e.target.value)}>{["Italiano","English","Español","Français","Deutsch","Português"].map(x=><option key={x}>{x}</option>)}</select></label>
          </section>

          <section className="panel">
            <div className="section-heading"><span className="number">02</span><div><h2>Know the exam</h2><p>More context means more targeted practice.</p></div></div>
            <label className="field"><span>{t.format}</span><textarea rows="3" value={format} onChange={e=>setFormat(e.target.value)} placeholder={t.formatPH}/></label>
            <label className="field"><span>{t.intel}</span><textarea rows="4" value={hints} onChange={e=>setHints(e.target.value)} placeholder={t.intelPH}/></label>
            <label className="field"><span>{t.topics}</span><input value={topics} onChange={e=>setTopics(e.target.value)} placeholder={t.topicsPH}/></label>
            <div className="hint-box"><Icon name="spark" size={16}/><span>Tip: write down exactly what your classmate told you. LazyStudy will use it to shape the notes, priorities and mock test — and distinguish hints from facts in the uploaded material.</span></div>
          </section>
        </div>

        <div className="form-column">
          <section className="panel material-panel">
            <div className="section-heading"><span className="number">03</span><div><h2>{t.material}</h2><p>{t.materialSub}</p></div></div>
            <label
              className={dragging ? "dropzone dragging" : "dropzone"}
              onDragOver={e=>{e.preventDefault();setDragging(true);}}
              onDragLeave={()=>setDragging(false)}
              onDrop={e=>{e.preventDefault();setDragging(false);setFiles(Array.from(e.dataTransfer.files||[]).filter(f=>/\\.(pdf|docx|txt|md)$/i.test(f.name)));}}
            >
              <input type="file" multiple accept=".pdf,.docx,.txt,.md" onChange={e=>setFiles(Array.from(e.target.files||[]))}/>
              <span className="upload-icon"><Icon name="upload" size={23}/></span>
              <strong>{t.browse}</strong>
              <small>PDF · DOCX · TXT · MD · max 15 MB/file</small>
            </label>
            {fileNames.length>0&&<div className="file-list">{fileNames.map(n=><div className="file-chip" key={n}><Icon name="file" size={15}/><span>{n}</span><Icon name="check" size={14}/></div>)}</div>}
            <div className="or-line"><span>OR</span></div>
            <label className="field"><span>{t.pasted}</span><textarea className="paste-area" rows="10" value={pasted} onChange={e=>setPasted(e.target.value)} placeholder={t.pastedPH}/></label>
            <div className="privacy-note"><Icon name="check" size={15}/> Your files are processed by this server and are not saved to a database.</div>
          </section>
          {error&&<div className="error-box">{error}</div>}
          <button className="primary-button" disabled={busy} type="submit">{busy?<><span className="spinner"/>{t.generating}</>:<><Icon name="spark" size={18}/>{t.button}<Icon name="arrow" size={17}/></>}</button>
          <div className="under-button">No account needed · Open source · Your study, your pace</div>
        </div>
      </form>
      <footer>LAZYSTUDY <span>·</span> BUILT FOR THE NIGHT-BEFORE PANIC.</footer>
    </main> : <main className="results">
      <div className="result-top"><div><div className="eyebrow"><span className="eyebrow-dot"/>{t.ready}</div><h1>{subject || "Your study session"}</h1><p>{result.summary}</p></div><div className="result-actions"><span className="mode-pill"><i/> {result.mode==="gemini"?t.ai:t.local}</span><button className="secondary-button" onClick={downloadNotes}><Icon name="file" size={16}/>{t.download}</button><button className="secondary-button" onClick={()=>setResult(null)}>{t.reset}</button></div></div>
      <div className="stats-row"><div className="stat"><span>TIME AVAILABLE</span><strong>{hours}h</strong></div><div className="stat"><span>TOPICS FOUND</span><strong>{result.keyFacts?.length || 0}</strong></div><div className="stat"><span>QUIZ QUESTIONS</span><strong>{result.quiz?.length || 0}</strong></div></div>
      <div className="result-layout">
        <aside className="side-tabs">{[{id:"notes",label:t.notes,icon:"book"},{id:"plan",label:t.plan,icon:"clock"},{id:"quiz",label:t.quiz,icon:"brain"},{id:"cards",label:t.cards,icon:"zap"}].map(x=><button key={x.id} className={tab===x.id?"active":""} onClick={()=>setTab(x.id)}><Icon name={x.icon}/>{x.label}<Icon name="chevron" size={14}/></button>)}</aside>
        <section className="result-panel">
          {tab==="notes"&&<><div className="result-heading"><div><span className="mini-label">YOUR CRASH COURSE</span><h2>{t.notes}</h2></div></div><div className="markdown-content">{result.notes}</div><h3>Key facts to remember</h3><ul className="fact-list">{(result.keyFacts||[]).map((x,i)=><li key={i}><span>{String(i+1).padStart(2,"0")}</span>{x}</li>)}</ul></>}
          {tab==="plan"&&<><div className="result-heading"><div><span className="mini-label">MAKE EVERY MINUTE COUNT</span><h2>{t.plan}</h2></div></div><div className="timeline">{(result.plan||[]).map((x,i)=><div className="timeline-item" key={i}><div className="timeline-time">{x.duration}</div><div className="timeline-dot"/><div className="timeline-copy"><h3>{x.title}</h3><p>{x.task}</p><span className="priority">{x.priority||"FOCUS"}</span></div></div>)}</div><p className="fineprint">Take short breaks and adjust the plan if you need more time on a difficult topic.</p></>}
          {tab==="quiz"&&<><div className="result-heading"><div><span className="mini-label">PRACTICE LIKE IT'S THE REAL THING</span><h2>{t.quiz}</h2></div></div><div className="quiz-list">{(result.quiz||[]).map((q,i)=><article className="quiz-card" key={i}><div className="quiz-meta">QUESTION {String(i+1).padStart(2,"0")} · {q.type||"OPEN"}</div><h3>{q.question}</h3>{q.options?.length>0&&<div className="options">{q.options.map((o,j)=><label key={j}><input type="radio" name={"q"+i} checked={answers[i]===o} onChange={()=>setAnswers(a=>({...a,[i]:o}))}/>{o}</label>)}</div>}{!q.options?.length&&<textarea rows="3" value={answers[i]||""} onChange={e=>setAnswers(a=>({...a,[i]:e.target.value}))} placeholder={t.answer}/>}<button className="text-button" onClick={()=>setChecked(c=>({...c,[i]:true}))}>{t.check}<Icon name="arrow" size={14}/></button>{checked[i]&&<div className="answer-reveal"><strong>{t.feedback}</strong><p>{q.answer}</p><small>{q.explanation}</small></div>}</article>)}</div><p className="fineprint">{t.model}</p></>}
          {tab==="cards"&&<div className="flashcards"><div className="result-heading"><div><span className="mini-label">ACTIVE RECALL</span><h2>{t.cards}</h2></div></div>{(result.flashcards||[]).map((c,i)=><details className="flashcard" key={i}><summary><span>0{i+1}</span>{c.front}<Icon name="chevron" size={16}/></summary><p>{c.back}</p></details>)}</div>}
        </section>
      </div>
      <footer>LAZYSTUDY <span>·</span> KEEP GOING. YOU'RE MAKING PROGRESS.</footer>
    </main>}
  </div>;
}

createRoot(document.getElementById("root")).render(<App/>);
