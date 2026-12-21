import React, { useEffect, useRef, useState } from "react";
import { useStore, addSet, uid, logActivity } from "../lib/store.js";
import { readFile, isSupported, isImageFile, countWords, ACCEPT } from "../lib/extract.js";
import { activeProvider, quickSet, generateFromImages, upgradeSet, supportsImages, isLocalModelCached, LOCAL_MODELS } from "../lib/ai.js";
import { Bradi, pick } from "../Bradi.jsx";
import { OUTPUT_LANGUAGES } from "../lib/prompt.js";
import { useT, Icon, go, back } from "../ui.jsx";

const LEVELS = ["none", "some", "good", "review"];

export default function Create() {
  const t = useT();
  const settings = useStore(s => s.settings);
  const [provider, setProvider] = useState("none");
  useEffect(() => { activeProvider(settings).then(setProvider); }, [settings]);
  const aiAvailable = provider !== "none";
  const readsImages = supportsImages(provider);
  const [quip, setQuip] = useState("");
  const [modelCached, setModelCached] = useState(true);
  useEffect(() => { if (provider === "local") isLocalModelCached(settings.localModel).then(setModelCached); }, [provider, settings.localModel]);

  const [step, setStep] = useState(0);
  const [items, setItems] = useState([]);
  const [pasted, setPasted] = useState("");
  const [dragging, setDragging] = useState(false);
  const [f, setF] = useState({
    subject: "", examDate: "", format: "", hints: "", topics: "",
    hours: 2, level: "none", outputLanguage: settings.uiLang === "it" ? "Italiano" : "English"
  });
  const [phase, setPhase] = useState(null);
  const [error, setError] = useState("");
  const fileInput = useRef(null);
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));

  function addFiles(list) {
    const files = Array.from(list || []).filter(isSupported);
    files.forEach(file => {
      const id = uid();
      setItems(xs => [...xs, { id, name: file.name, image: isImageFile(file), status: "reading" }]);
      readFile(file)
        .then(r => setItems(xs => xs.map(x => (x.id === id ? { ...x, ...r, status: "ok", words: countWords(r.text || "") } : x))))
        .catch(() => setItems(xs => xs.map(x => (x.id === id ? { ...x, status: "error" } : x))));
    });
  }

  const ready = items.filter(x => x.status === "ok");
  const text = [...ready.filter(x => x.text?.trim()).map(x => `FILE: ${x.name}\n${x.text}`), pasted.trim() && `PASTED TEXT\n${pasted}`].filter(Boolean).join("\n\n");
  const images = ready.flatMap(x => x.images || []).slice(0, 8);
  const reading = items.some(x => x.status === "reading");
  const hasMaterial = Boolean(text.trim()) || (readsImages && images.length > 0);
  const needsAiOnly = !readsImages && images.length > 0;

  function toggleChip(chip) {
    const parts = f.format.split(/,\s*/).map(s => s.trim()).filter(Boolean);
    const next = parts.includes(chip) ? parts.filter(p => p !== chip) : [...parts, chip];
    set("format", next.join(", "));
  }

  function nextStep() {
    setError("");
    if (step === 0 && !hasMaterial) {
      setError(!text.trim() && images.length ? t.needText : t.needMaterial);
      return;
    }
    setStep(s => s + 1);
  }

  async function create() {
    setError("");
    const payload = { ...f, text };
    const save = (result, upgrade) => {
      const id = uid();
      addSet({
        id,
        title: result.title || f.subject || t.untitled,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        inputs: { ...f, files: items.map(x => x.name), chars: text.length },
        source: text.slice(0, 60000),
        result,
        progress: {},
        chat: []
      });
      logActivity();
      window.location.replace(`#/set/${id}`);
      if (upgrade) upgradeSet(id, settings);
    };

    // Text available: the set is ready instantly, AI improves it in the background.
    if (text.trim()) {
      save(quickSet(payload), aiAvailable);
      return;
    }

    // Only photos or scans: an online model has to read them first.
    setPhase("ai");
    setQuip(pick(t.loadingQuips));
    const quips = setInterval(() => setQuip(pick(t.loadingQuips)), 4500);
    try {
      save(await generateFromImages({ payload, images, settings }), false);
    } catch (e) {
      setPhase(null);
      setError(e.code === "no-text" ? t.needText : `${t.genError} ${e.message || ""}`.trim());
    } finally {
      clearInterval(quips);
    }
  }

  if (phase) {
    return (
      <div className="page generating" aria-live="polite">
        <Bradi mood="thinking" size={112} />
        <p className="quip">{quip}</p>
        <div className="gen-card">
          <h1>{f.subject || t.newTitle}</h1>
          <ol className="gen-steps">
            <li className="done"><span className="gen-dot"><Icon name="check" size={14} /></span><span>{t.genReading}</span></li>
            <li className="now"><span className="gen-dot" /><span>{t.genAi}</span></li>
          </ol>
        </div>
      </div>
    );
  }

  const steps = [t.stepMaterial, t.stepExam, t.stepTime];

  return (
    <div className="page create">
      <header className="page-head">
        <button className="icon-btn" onClick={() => (step ? setStep(step - 1) : back(""))} aria-label={t.back}><Icon name="back" /></button>
        <h1>{t.newTitle}</h1>
      </header>

      <ol className="stepper" aria-label={t.newTitle}>
        {steps.map((s, i) => (
          <li key={s} className={i === step ? "now" : i < step ? "done" : ""} aria-current={i === step ? "step" : undefined}>
            <button type="button" onClick={() => i < step && setStep(i)} disabled={i > step}><span>{i + 1}</span>{s}</button>
          </li>
        ))}
      </ol>

      {step === 0 && (
        <section className="step">
          <p className="help">{t.materialHelp}</p>
          <div
            className={dragging ? "drop dragging" : "drop"}
            onDragOver={e => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={e => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files); }}
          >
            <button type="button" className="btn primary" onClick={() => fileInput.current.click()}><Icon name="upload" />{t.addFiles}</button>
            <p>{t.fileTypes}</p>
            {!readsImages && <p className="muted small">{t.photoNeedsAi}</p>}
            <input ref={fileInput} type="file" multiple accept={ACCEPT} hidden onChange={e => { addFiles(e.target.files); e.target.value = ""; }} />
          </div>

          {items.length > 0 && (
            <ul className="file-list">
              {items.map(x => (
                <li key={x.id} className={x.status}>
                  {x.images?.[0]?.preview && x.image ? <img src={x.images[0].preview} alt="" /> : <Icon name={x.image ? "image" : "file"} />}
                  <span className="file-main">
                    <strong>{x.name}</strong>
                    <small>
                      {x.status === "reading" && t.reading}
                      {x.status === "error" && t.readError}
                      {x.status === "ok" && (x.scanned ? t.scanned : x.image ? (readsImages ? "" : t.photoNeedsAi) : [x.pages && t.pages(x.pages), t.words(x.words || 0)].filter(Boolean).join(", "))}
                    </small>
                  </span>
                  <button className="icon-btn" onClick={() => setItems(xs => xs.filter(y => y.id !== x.id))} aria-label={`${t.remove} ${x.name}`}><Icon name="close" size={18} /></button>
                </li>
              ))}
            </ul>
          )}

          <label className="field">
            <span>{t.pasteLabel}</span>
            <textarea rows="7" value={pasted} onChange={e => setPasted(e.target.value)} placeholder={t.pastePH} />
          </label>
          {needsAiOnly && <p className="note">{t.photoNeedsAi}</p>}
        </section>
      )}

      {step === 1 && (
        <section className="step">
          <div className="two">
            <label className="field"><span>{t.subject}</span><input value={f.subject} onChange={e => set("subject", e.target.value)} placeholder={t.subjectPH} /></label>
            <label className="field"><span>{t.examDate}</span><input type="date" value={f.examDate} onChange={e => set("examDate", e.target.value)} /></label>
          </div>
          <div className="field">
            <label htmlFor="fmt">{t.format}</label>
            <div className="chips">
              {t.formatChips.map(c => {
                const on = f.format.split(/,\s*/).includes(c);
                return <button type="button" key={c} className={on ? "chip on" : "chip"} aria-pressed={on} onClick={() => toggleChip(c)}>{c}</button>;
              })}
            </div>
            <textarea id="fmt" rows="2" value={f.format} onChange={e => set("format", e.target.value)} placeholder={t.formatPH} />
          </div>
          <label className="field">
            <span>{t.hints}</span>
            <textarea rows="3" value={f.hints} onChange={e => set("hints", e.target.value)} placeholder={t.hintsPH} />
            <small>{t.hintsHelp}</small>
          </label>
          <label className="field"><span>{t.topics}</span><input value={f.topics} onChange={e => set("topics", e.target.value)} placeholder={t.topicsPH} /></label>
        </section>
      )}

      {step === 2 && (
        <section className="step">
          <div className="field">
            <label htmlFor="hours">{t.hours}</label>
            <div className="hours">
              <input id="hours" type="range" min="0.5" max="12" step="0.5" value={f.hours} onChange={e => set("hours", Number(e.target.value))} />
              <output htmlFor="hours">{t.hoursValue(f.hours)}</output>
            </div>
          </div>
          <fieldset className="field">
            <legend>{t.level}</legend>
            <div className="segmented">
              {LEVELS.map(l => (
                <label key={l} className={f.level === l ? "on" : ""}>
                  <input type="radio" name="level" value={l} checked={f.level === l} onChange={() => set("level", l)} />{t.levels[l]}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="field">
            <span>{t.outputLang}</span>
            <select value={f.outputLanguage} onChange={e => set("outputLanguage", e.target.value)}>
              {OUTPUT_LANGUAGES.map(l => <option key={l}>{l}</option>)}
            </select>
          </label>
          <p className={aiAvailable ? "note ai" : "note"}>{aiAvailable ? t.instantNote : <>{t.aiOff} <a href="#/settings">{t.navSettings}</a></>}</p>
          {provider === "local" && !modelCached && <p className="muted small">{t.firstDownload(t.gb((LOCAL_MODELS.find(m => m.key === settings.localModel) || LOCAL_MODELS[0]).size))}</p>}
        </section>
      )}

      {error && <p className="error" role="alert">{error}</p>}

      <div className="step-actions">
        {step > 0 && <button className="btn ghost" onClick={() => setStep(step - 1)}>{t.back}</button>}
        {step < 2
          ? <button className="btn primary" onClick={nextStep} disabled={reading}>{t.next}</button>
          : <button className="btn primary" onClick={create} disabled={reading}>{error ? t.retry : t.generate}</button>}
      </div>
    </div>
  );
}
