import React, { useEffect, useRef, useState } from "react";
import { useStore, updateSet, deleteSet, cardState, daysUntil, exportableSet, logActivity } from "../lib/store.js";
import { useT, Icon, go, Markdown, Inline, Progress, downloadFile, slug } from "../ui.jsx";
import { askBradi, activeProvider, useLocalAi } from "../lib/ai.js";
import { Bradi } from "../Bradi.jsx";
import { AiJobBanner, ImproveButton } from "../AiJob.jsx";

const TABS = ["notes", "plan", "quiz", "cards", "bradi"];

export default function SetView({ id, tab = "notes" }) {
  const t = useT();
  const set = useStore(s => s.sets.find(x => x.id === id));
  const [menu, setMenu] = useState(false);
  if (!set) {
    return <div className="page"><p className="empty">{t.noResults}</p><a className="btn ghost" href="#/library">{t.navLibrary}</a></div>;
  }
  const r = set.result;
  const d = daysUntil(set.inputs?.examDate);
  const active = TABS.includes(tab) ? tab : "notes";

  function downloadNotes() {
    const md = `# ${set.title}\n\n${r.summary ? r.summary + "\n\n" : ""}${r.notes}\n\n## ${t.keyFacts}\n${r.keyFacts.map(x => `- ${x}`).join("\n")}\n`;
    downloadFile(`${slug(set.title)}.md`, md, "text/markdown;charset=utf-8");
    setMenu(false);
  }
  async function share() {
    setMenu(false);
    const json = JSON.stringify(exportableSet(set));
    const name = `${slug(set.title)}.lazystudy.json`;
    try {
      const file = new File([json], name, { type: "application/json" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: set.title, text: t.shareText(set.title) });
        return;
      }
    } catch (e) {
      if (e.name === "AbortError") return;
    }
    downloadFile(name, json);
  }
  function remove() {
    if (!window.confirm(t.deleteConfirm)) return;
    deleteSet(set.id);
    go("library");
  }

  const labels = { notes: t.tabNotes, plan: t.tabPlan, quiz: t.tabQuiz, cards: t.tabCards, bradi: t.tabBradi };

  return (
    <div className="page set-page">
      <header className="set-head">
        <a className="icon-btn" href="#/library" aria-label={t.navLibrary}><Icon name="back" /></a>
        <div className="set-title">
          <h1>{set.title}</h1>
          <p className="set-row-meta">
            {set.inputs?.subject && <span>{set.inputs.subject}</span>}
            {d != null && <span className={d >= 0 && d <= 2 ? "soon" : ""}>{d >= 0 ? t.examIn(d) : t.examPast}</span>}
            <span>{r.mode === "ai" ? t.modeAi : r.mode === "ai-local" ? t.modeAiLocal : t.modeLocal}</span>
          </p>
        </div>
        <div className="menu-wrap">
          <button className="icon-btn" onClick={() => setMenu(m => !m)} aria-expanded={menu} aria-label="Menu"><Icon name="more" /></button>
          {menu && (
            <div className="menu" role="menu">
              <button role="menuitem" onClick={share}><Icon name="share" size={18} />{t.share}</button>
              <button role="menuitem" onClick={downloadNotes}><Icon name="download" size={18} />{t.downloadNotes}</button>
              <button role="menuitem" className="danger" onClick={remove}><Icon name="trash" size={18} />{t.delete}</button>
            </div>
          )}
        </div>
      </header>

      <AiJobBanner setId={set.id} />

      <nav className="tabs" aria-label={set.title}>
        {TABS.map(k => <a key={k} href={`#/set/${set.id}/${k}`} className={active === k ? "on" : ""} aria-current={active === k ? "page" : undefined}>{labels[k]}</a>)}
      </nav>

      {active === "notes" && <Notes set={set} />}
      {active === "plan" && <Plan set={set} />}
      {active === "quiz" && <QuizTab set={set} />}
      {active === "cards" && <CardsTab set={set} />}
      {active === "bradi" && <Chat set={set} />}
    </div>
  );
}

function Notes({ set }) {
  const t = useT();
  const r = set.result;
  return (
    <article className="notes paper">
      <ImproveButton set={set} />
      {r.summary && <p className="summary">{r.summary}</p>}
      <Markdown text={r.notes} />
      {r.keyFacts.length > 0 && (
        <section className="facts">
          <h2>{t.keyFacts}</h2>
          <ul>{r.keyFacts.map((x, i) => <li key={i}><Inline text={x} /></li>)}</ul>
        </section>
      )}
    </article>
  );
}

function Plan({ set }) {
  const t = useT();
  const plan = set.result.plan;
  const done = set.progress?.planDone || {};
  const [timer, setTimer] = useState(null);
  const total = plan.reduce((n, x) => n + x.minutes, 0);
  const doneCount = plan.filter((_, i) => done[i]).length;

  const toggle = (i, value) => {
    updateSet(set.id, s => ({ ...s, progress: { ...s.progress, planDone: { ...(s.progress?.planDone || {}), [i]: value } } }));
    if (value) logActivity();
  };

  let clock = 0;
  return (
    <section>
      <p className="muted">{t.planTotal(total, `${doneCount}/${plan.length}`)}</p>
      <Progress value={plan.length ? doneCount / plan.length : 0} label={t.tabPlan} />
      <ol className="plan">
        {plan.map((x, i) => {
          const at = clock;
          clock += x.minutes;
          return (
            <li key={i} className={`${x.kind} ${done[i] ? "done" : ""}`}>
              <button className="check" onClick={() => toggle(i, !done[i])} aria-pressed={Boolean(done[i])} aria-label={done[i] ? t.undo : t.done}>
                {done[i] && <Icon name="check" size={16} />}
              </button>
              <div className="plan-main">
                <div className="plan-top">
                  <span className="plan-time">{fmtClock(at)}</span>
                  <span className="kind">{t.kinds[x.kind]}</span>
                </div>
                <h3>{x.title}</h3>
                {x.task && <p>{x.task}</p>}
                {!done[i] && <button className="btn small" onClick={() => setTimer(i)}><Icon name="timer" size={16} />{t.start} {x.minutes} min</button>}
              </div>
            </li>
          );
        })}
      </ol>
      {timer != null && <Timer item={plan[timer]} onClose={() => setTimer(null)} onDone={() => { toggle(timer, true); setTimer(null); }} />}
    </section>
  );
}

const fmtClock = m => `+${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;

function beep() {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.25, 0.5].forEach(d => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.18, ctx.currentTime + d);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + d + 0.2);
      o.connect(g).connect(ctx.destination);
      o.start(ctx.currentTime + d);
      o.stop(ctx.currentTime + d + 0.2);
    });
  } catch {}
  navigator.vibrate?.([200, 100, 200]);
}

function Timer({ item, onClose, onDone }) {
  const t = useT();
  const totalMs = item.minutes * 60000;
  const [endAt, setEndAt] = useState(() => Date.now() + totalMs);
  const [pausedLeft, setPausedLeft] = useState(null);
  const [now, setNow] = useState(Date.now());
  const rang = useRef(false);
  const closeBtn = useRef(null);

  useEffect(() => {
    closeBtn.current?.focus();
    const id = setInterval(() => setNow(Date.now()), 250);
    const onKey = e => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => { clearInterval(id); window.removeEventListener("keydown", onKey); };
  }, [onClose]);

  const left = pausedLeft ?? Math.max(0, endAt - now);
  const finished = left <= 0;
  useEffect(() => {
    if (finished && !rang.current) { rang.current = true; beep(); }
  }, [finished]);

  const mm = Math.floor(left / 60000);
  const ss = Math.floor((left % 60000) / 1000);
  const frac = 1 - left / totalMs;
  const R = 108;
  const C = 2 * Math.PI * R;

  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label={item.title}>
      <div className="timer">
        <button ref={closeBtn} className="icon-btn corner" onClick={onClose} aria-label={t.close}><Icon name="close" /></button>
        <p className="kind">{t.kinds[item.kind]}</p>
        <h2>{item.title}</h2>
        <div className="ring">
          <svg viewBox="0 0 240 240" aria-hidden="true">
            <circle cx="120" cy="120" r={R} className="ring-bg" />
            <circle cx="120" cy="120" r={R} className="ring-fg" strokeDasharray={C} strokeDashoffset={C * (1 - frac)} />
          </svg>
          <div className="ring-label" aria-live="off">
            <strong>{finished ? "0:00" : `${mm}:${String(ss).padStart(2, "0")}`}</strong>
            <span>{finished ? t.timeUp : pausedLeft != null ? t.timerPaused : ""}</span>
          </div>
        </div>
        {item.task && <p className="timer-task">{item.task}</p>}
        <div className="timer-actions">
          {!finished && (pausedLeft == null
            ? <button className="btn ghost" onClick={() => setPausedLeft(Math.max(0, endAt - Date.now()))}><Icon name="pause" size={16} />{t.pause}</button>
            : <button className="btn ghost" onClick={() => { setEndAt(Date.now() + pausedLeft); setPausedLeft(null); }}><Icon name="play" size={14} />{t.resume}</button>)}
          <button className="btn primary" onClick={onDone}><Icon name="check" size={16} />{t.markDone}</button>
        </div>
      </div>
    </div>
  );
}

function QuizTab({ set }) {
  const t = useT();
  const quiz = set.result.quiz;
  const best = set.progress?.quizBest;
  return (
    <section className="launch">
      <div className="launch-card">
        <h2>{t.tabQuiz}</h2>
        <p>{t.quizIntro(quiz.length, best ? `${best.score}/${best.total}` : "")}</p>
        <div className="type-mix">
          {["mcq", "tf", "open"].map(k => {
            const n = quiz.filter(q => q.type === k).length;
            return n ? <span key={k}>{n} {t.qTypes[k]}</span> : null;
          })}
        </div>
        <button className="btn primary big" onClick={() => go(`set/${set.id}/quiz/play`)} disabled={!quiz.length}><Icon name="play" size={16} />{t.startQuiz}</button>
      </div>
    </section>
  );
}

function CardsTab({ set }) {
  const t = useT();
  const cs = cardState(set);
  const cards = set.result.flashcards;
  const prog = set.progress?.cards || {};
  const [nw, due, ok] = t.cardsStats(cs.fresh, cs.due, cs.learned);
  const toStudy = cs.fresh + cs.due;
  return (
    <section className="launch">
      <div className="launch-card">
        <h2>{t.tabCards}</h2>
        <ul className="card-stats"><li>{nw}</li><li>{due}</li><li>{ok}</li></ul>
        <Progress value={cs.total ? cs.learned / cs.total : 0} label={ok} />
        {toStudy > 0
          ? <button className="btn primary big" onClick={() => go(`set/${set.id}/cards/play`)}><Icon name="play" size={16} />{t.studyCards}</button>
          : <button className="btn ghost big" onClick={() => go(`set/${set.id}/cards/all`)}><Icon name="refresh" size={16} />{t.studyAll}</button>}
      </div>
      <h3 className="list-title">{t.allCards}</h3>
      <ul className="card-list">
        {cards.map((c, i) => (
          <li key={i}>
            <details>
              <summary><Inline text={c.front} /><span className={`box b${prog[i]?.box ?? "n"}`} aria-hidden="true" /></summary>
              <p><Inline text={c.back} /></p>
            </details>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Chat({ set }) {
  const t = useT();
  const settings = useStore(s => s.settings);
  const localAi = useLocalAi();
  const [provider, setProvider] = useState("none");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [typed, setTyped] = useState(0);
  const endRef = useRef(null);
  const messages = set.chat || [];
  useEffect(() => { activeProvider(settings).then(setProvider); }, [settings]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" }); }, [messages.length, busy]);

  const save = list => updateSet(set.id, s => ({ ...s, chat: list.slice(-40) }));

  async function send(q) {
    const question = (q ?? text).trim();
    if (!question || busy) return;
    setText("");
    const history = [...messages, { role: "user", text: question, at: Date.now() }];
    save(history);
    setBusy(true);
    try {
      setTyped(0);
      const r = await askBradi({ set, history: messages, question, settings, onTokens: setTyped, lang: set.inputs?.outputLanguage || (settings.uiLang === "it" ? "Italiano" : "English") });
      const reply = r.offline ? (r.text ? `${t.chatOffline}\n${r.text}` : t.chatNotFound) : r.text || "…";
      save([...history, { role: "assistant", text: reply, at: Date.now(), offline: r.offline }]);
      logActivity();
    } catch (e) {
      save([...history, { role: "assistant", text: t.chatError(e.message === "webgpu" ? t.noWebgpu : t.jobReasons[e.message] || e.message), at: Date.now(), error: true }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="chat">
      <div className="chat-log">
        <div className="msg assistant intro">
          <Bradi mood="awake" size={40} />
          <div className="bubble">{t.chatIntro(set.title)}</div>
        </div>
        {messages.map((m, i) => (
          <div key={i} className={`msg ${m.role}${m.error ? " error-msg" : ""}`}>
            {m.role === "assistant" && <Bradi mood={m.error ? "wow" : "happy"} size={40} />}
            <div className="bubble"><Markdown text={m.text} /></div>
          </div>
        ))}
        {busy && (
          <div className="msg assistant">
            <Bradi mood="thinking" size={40} />
            <div className="bubble muted">{provider === "local" && localAi.status === "loading" ? t.modelProgress(Math.round(localAi.progress * 100)) : typed ? t.writing("·".repeat(1 + (typed % 3))) : t.thinking}</div>
          </div>
        )}
        {provider === "none" && messages.length > 0 && <a className="btn ghost small-pill" href="#/settings">{t.enableAi}</a>}
        <div ref={endRef} />
      </div>
      {!messages.length && (
        <div className="chips suggestions">
          {t.chatSuggestions.map(sg => <button key={sg} className="chip" onClick={() => send(sg)}>{sg}</button>)}
        </div>
      )}
      <form className="composer" onSubmit={e => { e.preventDefault(); send(); }}>
        <input value={text} onChange={e => setText(e.target.value)} placeholder={t.chatPH} aria-label={t.chatPH} enterKeyHint="send" />
        <button className="btn primary round" disabled={!text.trim() || busy} aria-label={t.send}><Icon name="send" size={18} /></button>
      </form>
      {messages.length > 0 && <button className="link-btn" onClick={() => save([])}>{t.clearChat}</button>}
    </section>
  );
}
