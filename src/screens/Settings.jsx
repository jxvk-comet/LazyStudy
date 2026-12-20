import React, { useEffect, useState } from "react";
import { useStore, setSettings, resetAll, getState, exportableSet } from "../lib/store.js";
import { checkServerAi, LOCAL_MODELS, useLocalAi, loadLocalModel, isLocalModelCached, deleteLocalModel, webgpuInfo } from "../lib/ai.js";
import { DEFAULT_MODEL } from "../lib/prompt.js";
import { useCloud, signInWithProvider, signInWithPassword, signUpWithPassword, sendMagicLink, signOut, syncNow } from "../lib/cloud.js";
import { useT, Icon, downloadFile } from "../ui.jsx";
import { Bradi } from "../Bradi.jsx";

function Account() {
  const t = useT();
  const { user, profile, syncing, lastSync, error } = useCloud();
  const lang = useStore(s => s.settings.uiLang);
  const [mode, setMode] = useState("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState({ kind: "", text: "" });
  const [busy, setBusy] = useState(false);

  async function run(fn) {
    setBusy(true);
    setMsg({ kind: "", text: "" });
    try { await fn(); } catch (e) { setMsg({ kind: "error", text: t.authError(e.message) }); }
    setBusy(false);
  }
  const oauth = (provider, label) => run(async () => {
    try { await signInWithProvider(provider); } catch (e) {
      if (/not enabled|unsupported provider/i.test(e.message)) throw new Error(t.providerOff(label));
      throw e;
    }
  });

  if (user) {
    const time = lastSync ? new Date(lastSync).toLocaleTimeString(lang === "it" ? "it-IT" : "en-GB", { hour: "2-digit", minute: "2-digit" }) : "";
    return (
      <section className="block account">
        <h2>{t.accountTitle}</h2>
        <div className="me">
          {profile?.avatar ? <img src={profile.avatar} alt="" referrerPolicy="no-referrer" /> : <span className="initial big">{(profile?.name || user.email || "?")[0].toUpperCase()}</span>}
          <div>
            <strong>{profile?.name}</strong>
            <span className="muted small">{user.email}</span>
          </div>
        </div>
        <p className="muted small sync-line"><Icon name="cloud" size={16} />{syncing ? t.syncing : lastSync ? t.synced(time) : ""}</p>
        {error && <p className="error">{error}</p>}
        <div className="row-actions">
          <button className="btn ghost" onClick={syncNow} disabled={syncing}>{t.syncNow}</button>
          <button className="btn ghost" onClick={signOut}>{t.logout}</button>
        </div>
      </section>
    );
  }

  return (
    <section className="block account">
      <h2>{t.accountTitle}</h2>
      <p className="help">{t.accountPitch}</p>
      <div className="oauth">
        <button className="btn ghost wide" disabled={busy} onClick={() => oauth("google", "Google")}><Icon name="google" />{t.continueGoogle}</button>
        <button className="btn ghost wide" disabled={busy} onClick={() => oauth("discord", "Discord")}><Icon name="discord" />{t.continueDiscord}</button>
      </div>
      <p className="divider"><span>{t.orEmail}</span></p>
      <form
        className="email-form"
        onSubmit={e => {
          e.preventDefault();
          run(async () => {
            if (mode === "login") await signInWithPassword(email.trim(), password);
            else {
              const r = await signUpWithPassword(email.trim(), password);
              if (r.needsConfirm) setMsg({ kind: "ok", text: t.confirmSent });
            }
          });
        }}
      >
        <label className="field"><span>{t.email}</span><input type="email" autoComplete="email" required value={email} onChange={e => setEmail(e.target.value)} /></label>
        <label className="field">
          <span>{t.password}</span>
          <input type="password" autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={6} required value={password} onChange={e => setPassword(e.target.value)} />
          {mode === "signup" && <small>{t.passwordMin}</small>}
        </label>
        <div className="row-actions">
          <button className="btn primary" disabled={busy}>{mode === "login" ? t.login : t.signup}</button>
          <button type="button" className="link-btn" onClick={() => { setMode(mode === "login" ? "signup" : "login"); setMsg({ kind: "", text: "" }); }}>{mode === "login" ? t.toSignup : t.toLogin}</button>
        </div>
        <button type="button" className="link-btn" disabled={busy || !email.includes("@")} onClick={() => run(async () => { await sendMagicLink(email.trim()); setMsg({ kind: "ok", text: t.magicSent }); })}>
          <Icon name="mail" size={16} />{t.magicLink}
        </button>
      </form>
      {msg.text && <p className={msg.kind === "ok" ? "note ai" : "error"} role="status">{msg.text}</p>}
    </section>
  );
}

function LocalModel() {
  const t = useT();
  const s = useStore(x => x.settings);
  const local = useLocalAi();
  const [gpu, setGpu] = useState(null);
  const [cached, setCached] = useState(false);
  useEffect(() => { webgpuInfo().then(setGpu); }, []);
  useEffect(() => { isLocalModelCached(s.localModel).then(setCached); }, [s.localModel, local.status]);

  if (gpu && !gpu.ok) return <p className="error">{t.noWebgpu}</p>;
  const loading = local.status === "loading";
  return (
    <div className="sub">
      <div className="segmented">
        {LOCAL_MODELS.map(m => (
          <label key={m.key} className={s.localModel === m.key ? "on" : ""}>
            <input type="radio" name="lm" checked={s.localModel === m.key} onChange={() => setSettings({ localModel: m.key })} disabled={loading} />
            <span>{t.localModels[m.key]}</span>
            <small>{t.gb(m.size)}</small>
          </label>
        ))}
      </div>
      {local.status === "ready" ? <p className="note ai">{t.modelReady}</p> : cached && !loading ? <p className="muted small">{t.modelCached}</p> : !loading && <p className="muted small">{t.wifiWarn}</p>}
      {loading && <div className="dl"><div className="progress"><i style={{ width: `${local.progress * 100}%` }} /></div><span className="small">{t.modelProgress(Math.round(local.progress * 100))}</span></div>}
      {local.status === "error" && <p className="error">{local.error}</p>}
      <div className="row-actions">
        {local.status !== "ready" && <button className="btn primary" disabled={loading} onClick={() => loadLocalModel(s.localModel).catch(() => {})}>{cached ? t.start : t.downloadModel}</button>}
        {cached && !loading && <button className="btn ghost" onClick={() => deleteLocalModel(s.localModel).then(() => setCached(false))}>{t.deleteModel}</button>}
      </div>
    </div>
  );
}

function KeyField({ label, value, onSave, test, placeholder }) {
  const t = useT();
  const [key, setKey] = useState(value);
  const [state, setState] = useState({ s: "idle", msg: "" });
  useEffect(() => setKey(value), [value]);
  async function check() {
    setState({ s: "busy", msg: "" });
    try { await test(key.trim()); onSave(key.trim()); setState({ s: "ok", msg: t.keyOk }); } catch (e) { setState({ s: "bad", msg: t.keyBad(e.message) }); }
  }
  return (
    <div className="sub">
      <label className="field"><span>{label}</span><input type="password" autoComplete="off" spellCheck="false" value={key} onChange={e => { setKey(e.target.value); setState({ s: "idle", msg: "" }); }} placeholder={placeholder} /></label>
      <div className="row-actions">
        <button className="btn primary" disabled={!key.trim() || state.s === "busy"} onClick={check}>{state.s === "busy" ? t.testing : t.testKey}</button>
        {value && <button className="btn ghost" onClick={() => { onSave(""); setKey(""); }}>{t.removeKey}</button>}
      </div>
      {state.msg && <p className={state.s === "ok" ? "note ai" : "error"} role="status">{state.msg}</p>}
    </div>
  );
}

async function testGemini(key, model) {
  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model || DEFAULT_MODEL)}`, { headers: { "x-goog-api-key": key } });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d?.error?.message || `HTTP ${r.status}`);
}
async function testPollinations(key, model) {
  const r = await fetch("https://gen.pollinations.ai/v1/chat/completions", {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
    body: JSON.stringify({ model: model || "openai", messages: [{ role: "user", content: "ok" }], max_tokens: 5 })
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d?.error?.message || `HTTP ${r.status}`);
}

export default function Settings() {
  const t = useT();
  const s = useStore(x => x.settings);
  const count = useStore(x => x.sets.length);
  const [serverAi, setServerAi] = useState(false);
  useEffect(() => { checkServerAi().then(setServerAi); }, []);

  function exportAll() {
    const { sets } = getState();
    const data = { app: "lazystudy", version: 2, exportedAt: new Date().toISOString(), sets: sets.map(x => exportableSet(x).set) };
    downloadFile(`lazystudy-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data));
  }

  return (
    <div className="page settings">
      <header className="page-head"><h1>{t.settingsTitle}</h1></header>

      <Account />

      <section className="block">
        <div className="block-title"><Bradi mood="thinking" size={44} /><h2>{t.aiChoose}</h2></div>
        {serverAi ? <p className="note ai">{t.aiServer}</p> : (
          <div className="ai-options" role="radiogroup" aria-label={t.aiChoose}>
            {["local", "gemini", "pollinations", "none"].map(k => (
              <div key={k} className={s.ai === k ? "ai-option on" : "ai-option"}>
                <label>
                  <input type="radio" name="ai" checked={s.ai === k} onChange={() => setSettings({ ai: k })} />
                  <span><strong>{t.aiOptions[k][0]}</strong><small>{t.aiOptions[k][1]}</small></span>
                </label>
                {s.ai === k && k === "local" && <LocalModel />}
                {s.ai === k && k === "gemini" && (
                  <KeyField label={t.aiKey} value={s.geminiKey} placeholder="AIza…" onSave={v => setSettings({ geminiKey: v })} test={key => testGemini(key, s.model)} />
                )}
                {s.ai === k && k === "gemini" && <p className="muted small sub"><a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">Google AI Studio</a></p>}
                {s.ai === k && k === "pollinations" && (
                  <KeyField label={t.pollKey} value={s.pollinationsKey} placeholder="pk_… / sk_…" onSave={v => setSettings({ pollinationsKey: v })} test={key => testPollinations(key, s.pollinationsModel)} />
                )}
                {s.ai === k && k === "pollinations" && <p className="muted small sub"><a href="https://enter.pollinations.ai" target="_blank" rel="noreferrer">enter.pollinations.ai</a></p>}
              </div>
            ))}
          </div>
        )}
        <p className="muted small">{t.aiPrivacy}</p>
      </section>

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
