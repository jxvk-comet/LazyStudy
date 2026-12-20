import React, { useEffect, useState } from "react";
import { useStore, setSettings, resetAll, getState, exportableSet } from "../lib/store.js";
import { checkServerAi } from "../lib/generate.js";
import { DEFAULT_MODEL } from "../lib/prompt.js";
import { useT, downloadFile } from "../ui.jsx";

export default function Settings() {
  const t = useT();
  const s = useStore(x => x.settings);
  const count = useStore(x => x.sets.length);
  const [serverAi, setServerAi] = useState(false);
  const [key, setKey] = useState(s.geminiKey);
  const [test, setTest] = useState({ state: "idle", msg: "" });
  useEffect(() => { checkServerAi().then(setServerAi); }, []);
  useEffect(() => setKey(s.geminiKey), [s.geminiKey]);

  async function testKey() {
    setTest({ state: "busy", msg: "" });
    try {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(s.model || DEFAULT_MODEL)}`, { headers: { "x-goog-api-key": key.trim() } });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(data?.error?.message || `HTTP ${r.status}`);
      setSettings({ geminiKey: key.trim() });
      setTest({ state: "ok", msg: t.keyOk });
    } catch (e) {
      setTest({ state: "bad", msg: t.keyBad(e.message) });
    }
  }

  function exportAll() {
    const { sets } = getState();
    const data = { app: "lazystudy", version: 2, exportedAt: new Date().toISOString(), sets: sets.map(x => exportableSet(x).set) };
    downloadFile(`lazystudy-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data));
  }

  return (
    <div className="page settings">
      <header className="page-head"><h1>{t.settingsTitle}</h1></header>

      <section className="block">
        <div className="field">
          <span id="ui-lang">{t.uiLang}</span>
          <div className="segmented" role="radiogroup" aria-labelledby="ui-lang">
            {[["it", "Italiano"], ["en", "English"]].map(([k, l]) => (
              <label key={k} className={s.uiLang === k ? "on" : ""}><input type="radio" name="ui" checked={s.uiLang === k} onChange={() => setSettings({ uiLang: k })} />{l}</label>
            ))}
          </div>
        </div>
        <div className="field">
          <span id="theme">{t.theme}</span>
          <div className="segmented" role="radiogroup" aria-labelledby="theme">
            {["auto", "light", "dark"].map(k => (
              <label key={k} className={s.theme === k ? "on" : ""}><input type="radio" name="theme" checked={s.theme === k} onChange={() => setSettings({ theme: k })} />{t.themes[k]}</label>
            ))}
          </div>
        </div>
      </section>

      <section className="block">
        <h2>{t.aiTitle}</h2>
        {serverAi ? <p className="note ai">{t.aiServer}</p> : (
          <>
            <p className="help">{t.aiKeyHelp} <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">Google AI Studio</a></p>
            <label className="field">
              <span>{t.aiKey}</span>
              <input type="password" autoComplete="off" spellCheck="false" value={key} onChange={e => { setKey(e.target.value); setTest({ state: "idle", msg: "" }); }} placeholder="AIza…" />
            </label>
            <label className="field">
              <span>{t.aiModel}</span>
              <input value={s.model} onChange={e => setSettings({ model: e.target.value.trim() || DEFAULT_MODEL })} spellCheck="false" />
            </label>
            <div className="row-actions">
              <button className="btn primary" disabled={!key.trim() || test.state === "busy"} onClick={testKey}>{test.state === "busy" ? t.testing : t.testKey}</button>
              {s.geminiKey && <button className="btn ghost" onClick={() => { setSettings({ geminiKey: "" }); setKey(""); setTest({ state: "idle", msg: "" }); }}>{t.removeKey}</button>}
            </div>
            {test.msg && <p className={test.state === "ok" ? "note ai" : "error"} role="status">{test.msg}</p>}
          </>
        )}
        <p className="muted small">{t.aiPrivacy}</p>
      </section>

      <section className="block">
        <h2>{t.dataTitle}</h2>
        <p className="help">{t.dataText(count)}</p>
        <div className="row-actions">
          <button className="btn ghost" onClick={exportAll} disabled={!count}>{t.exportAll}</button>
          <button className="btn danger" onClick={() => window.confirm(t.deleteAllConfirm) && resetAll()}>{t.deleteAll}</button>
        </div>
      </section>

      <p className="muted small about">{t.about} <a href="https://github.com/jxvk-comet/LazyStudy" target="_blank" rel="noreferrer">{t.sourceCode}</a></p>
    </div>
  );
}
