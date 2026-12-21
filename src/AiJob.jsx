import React, { useEffect, useState } from "react";
import { useAiJob, cancelAiJob, dismissAiJob, upgradeSet, activeProvider, useLocalAi } from "./lib/ai.js";
import { useStore } from "./lib/store.js";
import { useT, Icon } from "./ui.jsx";
import { Bradi } from "./Bradi.jsx";

// Live status of the background AI upgrade for one set (or any set, on Today).
export function AiJobBanner({ setId, compact = false }) {
  const t = useT();
  const job = useAiJob();
  const local = useLocalAi();
  const settings = useStore(s => s.settings);
  const title = useStore(s => s.sets.find(x => x.id === job.setId)?.title);

  useEffect(() => {
    if (job.status !== "done" || (setId && job.setId !== setId)) return;
    const id = setTimeout(dismissAiJob, 8000);
    return () => clearTimeout(id);
  }, [job.status, job.setId, setId]);

  if (job.status === "idle" || (setId && job.setId !== setId)) return null;

  if (job.status === "running") {
    const loadingModel = job.step === "model";
    const pct = Math.round((loadingModel ? local.progress : job.progress) * 100);
    const overall = job.steps ? (job.stepIndex + (loadingModel ? local.progress : job.progress)) / job.steps : 0;
    return (
      <section className="job running" aria-live="polite">
        <Bradi mood={loadingModel ? "sleepy" : "thinking"} size={46} />
        <div className="job-main">
          <strong>{compact && title ? `${t.workingOn}: ${title}` : t.jobRunning}</strong>
          <span>{t.jobStepOf(job.stepIndex + 1, job.steps)} · {t.jobSteps[job.step]}{pct > 0 ? ` ${pct}%` : ""}</span>
          <div className="progress"><i style={{ width: `${Math.max(3, overall * 100)}%` }} /></div>
        </div>
        {compact ? <a className="btn small" href={`#/set/${job.setId}`}>{t.tabNotes}</a> : <button className="btn ghost small-btn" onClick={cancelAiJob}>{t.cancel}</button>}
      </section>
    );
  }

  const reason = t.jobReasons[job.error] || job.error;
  const ok = job.status === "done";
  return (
    <section className={`job ${ok ? "ok" : "ko"}`} role="status">
      <span className="job-icon"><Icon name={ok ? "check" : "close"} size={20} /></span>
      <div className="job-main">
        <strong>{ok ? t.jobDone : job.status === "cancelled" ? t.jobCancelled : t.jobError(reason)}</strong>
        {ok && <span>{t.jobDoneText}</span>}
      </div>
      {!ok && job.status !== "cancelled" && <button className="btn ghost small-btn" onClick={() => { dismissAiJob(); upgradeSet(job.setId, settings); }}>{t.retryAi}</button>}
      <button className="icon-btn" onClick={dismissAiJob} aria-label={t.hide}><Icon name="close" size={18} /></button>
    </section>
  );
}

// "Improve with AI" for sets that were made without it.
export function ImproveButton({ set }) {
  const t = useT();
  const job = useAiJob();
  const settings = useStore(s => s.settings);
  const [provider, setProvider] = useState("none");
  useEffect(() => { activeProvider(settings).then(setProvider); }, [settings]);
  if (provider === "none" || set.result.mode !== "local" || !set.source || job.status === "running") return null;
  return <button className="btn small improve" onClick={() => upgradeSet(set.id, settings)}><Icon name="spark" size={16} />{t.improveAi}</button>;
}
