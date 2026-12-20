import React, { useEffect, useMemo, useState } from "react";
import { useStore, getState, updateSet, gradeCard, dueCards, logActivity } from "../lib/store.js";
import { useT, Icon, go, Inline, Progress } from "../ui.jsx";
import { Speech } from "../Bradi.jsx";

function PlayerFrame({ title, pos, total, onClose, children }) {
  const t = useT();
  useEffect(() => {
    const onKey = e => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="player">
      <header className="player-head">
        <button className="icon-btn" onClick={onClose} aria-label={t.close}><Icon name="close" /></button>
        <div className="player-progress">
          <span>{title}</span>
          {total > 0 && <Progress value={pos / total} label={t.of(pos, total)} />}
        </div>
        {total > 0 && <span className="count">{t.of(Math.min(pos + 1, total), total)}</span>}
      </header>
      <div className="player-body">{children}</div>
    </div>
  );
}

// ---------------- quiz ----------------
export function QuizPlayer({ id }) {
  const t = useT();
  const set = useStore(s => s.sets.find(x => x.id === id));
  const quiz = set?.result.quiz || [];
  const [order, setOrder] = useState(() => quiz.map((_, i) => i));
  const [pos, setPos] = useState(0);
  const [results, setResults] = useState({});
  const [pick, setPick] = useState(null);
  const [text, setText] = useState("");
  const [revealed, setRevealed] = useState(false);
  const [finished, setFinished] = useState(false);

  if (!set) return null;
  const close = () => go(`set/${id}/quiz`);
  const qi = order[pos];
  const q = quiz[qi];

  function answer(ok, given) {
    setResults(r => ({ ...r, [qi]: { ok, given } }));
    setRevealed(true);
  }
  function next() {
    setPick(null); setText(""); setRevealed(false);
    if (pos + 1 < order.length) { setPos(pos + 1); return; }
    const all = { ...results };
    const score = order.filter(i => all[i]?.ok).length;
    if (order.length === quiz.length) {
      updateSet(id, s => {
        const best = s.progress?.quizBest;
        const better = !best || score / order.length >= best.score / best.total;
        return { ...s, progress: { ...s.progress, quizBest: better ? { score, total: order.length, at: Date.now() } : best, quizLast: { score, total: order.length, at: Date.now() } } };
      });
    }
    logActivity();
    setFinished(true);
  }
  function restart(indices) {
    setOrder(indices); setPos(0); setResults({}); setFinished(false);
  }

  if (finished) {
    const score = order.filter(i => results[i]?.ok).length;
    const wrong = order.filter(i => !results[i]?.ok);
    return (
      <PlayerFrame title={set.title} pos={order.length} total={0} onClose={close}>
        <section className="result">
          <p className="muted">{t.resultTitle}</p>
          <p className="score"><strong>{score}</strong>/{order.length}</p>
          {(() => { const p = order.length ? score / order.length : 0; return <Speech mood={p >= 0.7 ? "happy" : p >= 0.5 ? "thinking" : "sleepy"}>{t.quizBradi(p)}</Speech>; })()}
          {wrong.length > 0 && (
            <>
              <h2 className="mistakes-title">{t.mistakes}</h2>
              <ul className="mistakes">
                {wrong.map(i => {
                  const x = quiz[i];
                  const right = x.type === "mcq" ? x.options[x.correct] : x.type === "tf" ? (x.correct ? t.trueLabel : t.falseLabel) : x.answer;
                  return <li key={i}><p><Inline text={x.question} /></p><p className="right"><strong>{t.rightAnswer}:</strong> <Inline text={right} /></p></li>;
                })}
              </ul>
            </>
          )}
          <div className="result-actions">
            {wrong.length > 0 && <button className="btn primary" onClick={() => restart(wrong)}><Icon name="refresh" size={16} />{t.retryWrong}</button>}
            <button className="btn ghost" onClick={() => restart(quiz.map((_, i) => i))}>{t.retryAll}</button>
            <button className="btn ghost" onClick={close}>{t.backToSet}</button>
          </div>
        </section>
      </PlayerFrame>
    );
  }

  const res = results[qi];
  return (
    <PlayerFrame title={set.title} pos={pos} total={order.length} onClose={close}>
      <article className="question" key={`${qi}-${pos}`}>
        <p className="kind">{t.qTypes[q.type]}</p>
        <h2><Inline text={q.question} /></h2>

        {q.type === "mcq" && (
          <div className="options">
            {q.options.map((o, j) => {
              let cls = "option";
              if (revealed && j === q.correct) cls += " right";
              else if (revealed && j === pick) cls += " wrong";
              return (
                <button key={j} className={cls} disabled={revealed} onClick={() => { setPick(j); answer(j === q.correct, o); }}>
                  <span className="opt-key">{String.fromCharCode(65 + j)}</span><Inline text={o} />
                </button>
              );
            })}
          </div>
        )}

        {q.type === "tf" && (
          <div className="options tf">
            {[true, false].map(v => {
              let cls = "option";
              if (revealed && v === q.correct) cls += " right";
              else if (revealed && v === pick) cls += " wrong";
              return <button key={String(v)} className={cls} disabled={revealed} onClick={() => { setPick(v); answer(v === q.correct, v); }}>{v ? t.trueLabel : t.falseLabel}</button>;
            })}
          </div>
        )}

        {q.type === "open" && (
          <>
            <textarea className="answer" rows="5" value={text} onChange={e => setText(e.target.value)} placeholder={t.writeAnswer} disabled={revealed} aria-label={t.yourAnswer} />
            {!revealed && <button className="btn ghost" onClick={() => setRevealed(true)}>{t.showSolution}</button>}
            {revealed && (
              <div className="solution">
                <h3>{t.modelAnswer}</h3>
                <p><Inline text={q.answer} /></p>
                {q.explanation && <p className="muted"><Inline text={q.explanation} /></p>}
                {!res && (
                  <div className="self-grade">
                    <p>{t.selfGrade}</p>
                    <button className="btn bad" onClick={() => answer(false, text)}>{t.missedIt}</button>
                    <button className="btn good" onClick={() => answer(true, text)}>{t.knewIt}</button>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {revealed && res && q.type !== "open" && (
          <div className={res.ok ? "feedback ok" : "feedback ko"} role="status">
            <strong>{res.ok ? t.correct : t.wrong}</strong>
            {q.explanation && <p><Inline text={q.explanation} /></p>}
          </div>
        )}
      </article>
      {res && <div className="player-foot"><button className="btn primary big" onClick={next} autoFocus>{pos + 1 < order.length ? t.nextQ : t.finish}</button></div>}
    </PlayerFrame>
  );
}

// ---------------- flashcards ----------------
export function CardPlayer({ id, all }) {
  const t = useT();
  const initial = useMemo(() => {
    const sets = getState().sets.filter(s => !id || s.id === id);
    const q = [];
    sets.forEach(s => {
      const idx = all ? s.result.flashcards.map((_, i) => i) : dueCards(s);
      idx.forEach(i => q.push({ setId: s.id, i }));
    });
    return id ? q : q.slice(0, 80);
  }, [id, all]);
  const sets = useStore(s => s.sets);
  const [queue, setQueue] = useState(initial);
  const [pos, setPos] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [reviewed, setReviewed] = useState(0);

  const close = () => go(id ? `set/${id}/cards` : "review");
  const item = queue[pos];
  const set = item && sets.find(s => s.id === item.setId);
  const card = set?.result.flashcards[item.i];
  const title = id ? sets.find(s => s.id === id)?.title : t.reviewTitle;

  function grade(g) {
    if (!flipped || !item) return;
    updateSet(item.setId, s => {
      const cards = s.progress?.cards || {};
      return { ...s, progress: { ...s.progress, cards: { ...cards, [item.i]: gradeCard(cards[item.i], g) } } };
    });
    logActivity();
    setReviewed(n => n + 1);
    if (g === "again" && !item.requeued) setQueue(q => [...q, { ...item, requeued: true }]);
    setFlipped(false);
    setPos(p => p + 1);
  }

  useEffect(() => {
    const onKey = e => {
      if (e.target.closest?.("button") && (e.key === " " || e.key === "Enter")) return;
      if (e.key === " " || e.key === "Enter") { e.preventDefault(); setFlipped(f => !f); }
      if (e.key === "1") grade("again");
      if (e.key === "2") grade("hard");
      if (e.key === "3") grade("good");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!card) {
    return (
      <PlayerFrame title={title} pos={1} total={0} onClose={close}>
        <section className="result">
          <h2 className="display small">{reviewed ? t.sessionDone : t.reviewEmpty}</h2>
          {reviewed > 0 && <p className="lead">{t.sessionStats(reviewed)}</p>}
          <Speech mood={reviewed ? "happy" : "sleepy"}>{reviewed ? t.cardsBradi : t.reviewEmpty}</Speech>
          <div className="result-actions"><button className="btn primary" onClick={close}>{id ? t.backToSet : t.close}</button></div>
        </section>
      </PlayerFrame>
    );
  }

  return (
    <PlayerFrame title={title} pos={pos} total={queue.length} onClose={close}>
      {!id && <p className="muted center">{set.title}</p>}
      <button className={flipped ? "flashcard flipped" : "flashcard"} onClick={() => setFlipped(f => !f)} aria-label={t.tapToFlip} aria-live="polite">
        <span className="face front"><span className="face-text"><Inline text={card.front} /></span><small>{t.tapToFlip}</small></span>
        <span className="face back" aria-hidden={!flipped}><span className="face-text"><Inline text={card.back} /></span></span>
      </button>
      <div className="grades" aria-hidden={!flipped}>
        <button className="btn bad" disabled={!flipped} onClick={() => grade("again")}>{t.again}</button>
        <button className="btn meh" disabled={!flipped} onClick={() => grade("hard")}>{t.hard}</button>
        <button className="btn good" disabled={!flipped} onClick={() => grade("good")}>{t.good}</button>
      </div>
    </PlayerFrame>
  );
}

export function Review() {
  const t = useT();
  const sets = useStore(s => s.sets);
  const rows = sets.map(s => ({ s, n: dueCards(s).length })).filter(x => x.n > 0);
  const total = rows.reduce((a, x) => a + x.n, 0);
  return (
    <div className="page">
      <header className="page-head"><h1>{t.reviewTitle}</h1></header>
      <p className="lead">{t.reviewText}</p>
      {total > 0 ? (
        <>
          <section className="due-card">
            <div><h2>{t.dueTitle(total)}</h2></div>
            <button className="btn primary" onClick={() => go("review/play")}>{t.reviewNow}</button>
          </section>
          <ul className="due-list">
            {rows.map(({ s, n }) => (
              <li key={s.id}><a href={`#/set/${s.id}/cards/play`}><span>{s.title}</span><span className="pill">{n}</span></a></li>
            ))}
          </ul>
        </>
      ) : <p className="empty">{sets.length ? t.reviewEmpty : t.librarEmpty}</p>}
    </div>
  );
}
