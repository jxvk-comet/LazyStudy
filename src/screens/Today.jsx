import React from "react";
import { useStore, streak, cardState, dueCards, daysUntil } from "../lib/store.js";
import { useT, Icon, go, Progress } from "../ui.jsx";
import { Bradi, Speech, pick } from "../Bradi.jsx";
import { useCloud } from "../lib/cloud.js";

export function AccountChip() {
  const t = useT();
  const { user, profile } = useCloud();
  if (!user) return <a className="account-chip" href="#/settings"><Icon name="user" size={18} />{t.signIn}</a>;
  return (
    <a className="account-chip in" href="#/settings" aria-label={t.accountTitle}>
      {profile?.avatar ? <img src={profile.avatar} alt="" referrerPolicy="no-referrer" /> : <span className="initial">{(profile?.name || user.email || "?")[0].toUpperCase()}</span>}
    </a>
  );
}

export function SetRow({ set }) {
  const t = useT();
  const cs = cardState(set);
  const d = daysUntil(set.inputs?.examDate);
  return (
    <a className="set-row" href={`#/set/${set.id}`}>
      <span className="set-tab" data-subject={set.inputs?.subject ? set.inputs.subject[0].toUpperCase() : "·"} aria-hidden="true" />
      <span className="set-row-main">
        <strong>{set.title || t.untitled}</strong>
        <span className="set-row-meta">
          {set.inputs?.subject && <span>{set.inputs.subject}</span>}
          {d != null && d >= 0 && <span className={d <= 2 ? "soon" : ""}>{t.examIn(d)}</span>}
          <span>{t.learned(cs.learned, cs.total)}</span>
        </span>
        <Progress value={cs.total ? cs.learned / cs.total : 0} label={t.learned(cs.learned, cs.total)} />
      </span>
    </a>
  );
}

export default function Today() {
  const t = useT();
  const sets = useStore(s => s.sets);
  const activity = useStore(s => s.activity);
  const st = streak(activity);
  const due = sets.reduce((n, s) => n + dueCards(s).length, 0);
  const lang = useStore(s => s.settings.uiLang);
  const [hello] = React.useState(() => pick(t.bradiHello));
  const dateLabel = new Date().toLocaleDateString(lang === "it" ? "it-IT" : "en-GB", { weekday: "long", day: "numeric", month: "long" });

  if (!sets.length) {
    return (
      <div className="page today-empty">
        <header className="top-row"><span className="wordmark">lazystudy</span><AccountChip /></header>
        <div className="intro">
          <h1 className="display"><span className="dim">{t.emptyTitleA}</span> {t.emptyTitleB}</h1>
          <p className="lead">{t.emptyText}</p>
          <button className="btn primary big" onClick={() => go("new")}><Icon name="plus" />{t.emptyCta}</button>
        </div>
        <Speech mood="sleepy" size={72}>{t.bradiEmpty}</Speech>
        <section className="how">
          <h2>{t.howTitle}</h2>
          <ol>{t.how.map((x, i) => <li key={i}>{x}</li>)}</ol>
        </section>
      </div>
    );
  }

  const exams = sets
    .map(s => ({ s, d: daysUntil(s.inputs?.examDate) }))
    .filter(x => x.d != null && x.d >= 0)
    .sort((a, b) => a.d - b.d)
    .slice(0, 4);
  const recent = [...sets].sort((a, b) => (b.updatedAt || b.createdAt) - (a.updatedAt || a.createdAt)).slice(0, 4);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="date">{dateLabel}</p>
          <h1>{t.todayTitle}</h1>
        </div>
        <AccountChip />
      </header>

      <Speech mood={due ? "awake" : "happy"}>{hello}</Speech>
      <p className={st ? "streak on" : "streak"}><Icon name="flame" size={18} />{st ? t.streak(st) : t.noStreak}</p>

      <section className={due ? "due-card" : "due-card calm"}>
        <div>
          <h2>{due ? t.dueTitle(due) : t.dueNone}</h2>
          {due > 0 && <p>{t.dueText}</p>}
        </div>
        {due > 0 && <button className="btn primary" onClick={() => go("review/play")}>{t.reviewNow}</button>}
      </section>

      {exams.length > 0 && (
        <section className="block">
          <h2>{t.examsTitle}</h2>
          <ul className="exam-list">
            {exams.map(({ s, d }) => (
              <li key={s.id}>
                <a href={`#/set/${s.id}`}>
                  <span className={d <= 2 ? "exam-days soon" : "exam-days"}>{t.examIn(d)}</span>
                  <span>{s.inputs.subject || s.title}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="block">
        <div className="block-head"><h2>{t.continueTitle}</h2>{sets.length > 4 && <a href="#/library">{t.seeAll}</a>}</div>
        <div className="set-list">{recent.map(s => <SetRow key={s.id} set={s} />)}</div>
      </section>
    </div>
  );
}
