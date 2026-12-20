import React, { useRef, useState } from "react";
import { useStore, importSets } from "../lib/store.js";
import { useT, Icon, go, Toast } from "../ui.jsx";
import { SetRow } from "./Today.jsx";

export default function Library() {
  const t = useT();
  const sets = useStore(s => s.sets);
  const [q, setQ] = useState("");
  const [toast, setToast] = useState("");
  const input = useRef(null);

  const query = q.trim().toLowerCase();
  const filtered = sets.filter(s => !query || [s.title, s.inputs?.subject, s.result?.summary].some(x => x?.toLowerCase().includes(query)));
  const groups = {};
  filtered.forEach(s => {
    const k = s.inputs?.subject?.trim() || t.otherSubject;
    (groups[k] ||= []).push(s);
  });

  async function onImport(e) {
    const files = Array.from(e.target.files || []);
    let n = 0;
    for (const f of files) {
      try { n += importSets(JSON.parse(await f.text())); } catch {}
    }
    setToast(n ? t.importDone(n) : t.importFail);
    e.target.value = "";
  }

  return (
    <div className="page">
      <header className="page-head row">
        <h1>{t.libraryTitle}</h1>
        <button className="btn ghost" onClick={() => input.current.click()}><Icon name="download" size={18} />{t.importSet}</button>
        <input ref={input} type="file" accept=".json,application/json" hidden multiple onChange={onImport} />
      </header>

      {sets.length > 3 && <input className="search" type="search" value={q} onChange={e => setQ(e.target.value)} placeholder={t.search} aria-label={t.search} />}

      {!sets.length && (
        <div className="empty">
          <p>{t.librarEmpty}</p>
          <button className="btn primary" onClick={() => go("new")}><Icon name="plus" />{t.navNew}</button>
        </div>
      )}
      {sets.length > 0 && !filtered.length && <p className="empty">{t.noResults}</p>}

      {Object.entries(groups).sort(([a], [b]) => a.localeCompare(b)).map(([subject, list]) => (
        <section className="block" key={subject}>
          <h2 className="subject-head">{subject}</h2>
          <div className="set-list">{list.map(s => <SetRow key={s.id} set={s} />)}</div>
        </section>
      ))}
      <Toast message={toast} onDone={() => setToast("")} />
    </div>
  );
}
