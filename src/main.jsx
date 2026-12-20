import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "@fontsource-variable/schibsted-grotesk";
import "./style.css";
import { dictionaries } from "./i18n.js";
import { useStore, dueCards, hasStorageError } from "./lib/store.js";
import { I18n, Icon, useRoute } from "./ui.jsx";
import Today from "./screens/Today.jsx";
import Library from "./screens/Library.jsx";
import Create from "./screens/Create.jsx";
import SetView from "./screens/SetView.jsx";
import Settings from "./screens/Settings.jsx";
import { QuizPlayer, CardPlayer, Review } from "./screens/Players.jsx";

function Nav({ section, due, t }) {
  const items = [
    ["", "today", t.navToday],
    ["library", "library", t.navLibrary],
    ["new", "plus", t.navNew],
    ["review", "review", t.navReview],
    ["settings", "settings", t.navSettings]
  ];
  return (
    <nav className="nav" aria-label="LazyStudy">
      <a className="logo" href="#/" aria-label="LazyStudy">
        <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true"><rect x="3" y="5" width="26" height="22" rx="4" className="logo-card" /><path d="M8 19.5h16" className="logo-mark" /><path d="M8 12h10" className="logo-line" /></svg>
        <span>lazystudy</span>
      </a>
      <ul>
        {items.map(([path, icon, label]) => (
          <li key={icon}>
            <a href={`#/${path}`} className={`${section === path ? "on" : ""} ${icon === "plus" ? "new" : ""}`} aria-current={section === path ? "page" : undefined}>
              <span className="nav-icon"><Icon name={icon} size={icon === "plus" ? 24 : 22} />{icon === "review" && due > 0 && <span className="badge">{due > 99 ? "99+" : due}</span>}</span>
              <span className="nav-label">{label}</span>
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function App() {
  const settings = useStore(s => s.settings);
  const sets = useStore(s => s.sets);
  const t = dictionaries[settings.uiLang] || dictionaries.it;
  const route = useRoute();
  const [storageFull, setStorageFull] = useState(false);

  useEffect(() => {
    document.documentElement.lang = settings.uiLang;
    document.documentElement.dataset.theme = settings.theme;
  }, [settings.uiLang, settings.theme]);
  useEffect(() => { setStorageFull(hasStorageError()); }, [sets]);

  const [a, b, c, d] = route;
  let screen;
  let immersive = false;
  let section = a || "";
  if (a === "set" && b && c === "quiz" && d === "play") { screen = <QuizPlayer id={b} />; immersive = true; }
  else if (a === "set" && b && c === "cards" && (d === "play" || d === "all")) { screen = <CardPlayer id={b} all={d === "all"} />; immersive = true; }
  else if (a === "set" && b) { screen = <SetView id={b} tab={c} key={b} />; section = "library"; }
  else if (a === "review" && b === "play") { screen = <CardPlayer />; immersive = true; }
  else if (a === "review") screen = <Review />;
  else if (a === "library") screen = <Library />;
  else if (a === "new") screen = <Create />;
  else if (a === "settings") screen = <Settings />;
  else { screen = <Today />; section = ""; }

  const due = sets.reduce((n, s) => n + dueCards(s).length, 0);

  return (
    <I18n.Provider value={t}>
      <div className={immersive ? "shell immersive" : "shell"}>
        {!immersive && <Nav section={section} due={due} t={t} />}
        <main className="content" id="main">
          {storageFull && <p className="error banner" role="alert">{t.storageFull}</p>}
          {screen}
        </main>
      </div>
    </I18n.Provider>
  );
}

createRoot(document.getElementById("root")).render(<App />);

if ("serviceWorker" in navigator && import.meta.env.PROD) {
  window.addEventListener("load", () => navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`).catch(() => {}));
}
