import React, { createContext, useContext, useEffect, useState } from "react";

export const I18n = createContext(null);
export const useT = () => useContext(I18n);

const ICONS = {
  today: <><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /><path d="m9 15 2 2 4-4" /></>,
  library: <><path d="M5 4h3v16H5zM10 4h3v16h-3z" /><path d="m15.2 5.1 2.9-.8 3.4 15.3-2.9.7z" /></>,
  plus: <path d="M12 5v14M5 12h14" />,
  review: <><rect x="6" y="3.5" width="12" height="15" rx="2" /><path d="M3.5 7v11.5a2 2 0 0 0 2 2H15" /><path d="M9.5 9.5h5M9.5 13h3" /></>,
  settings: <><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" /></>,
  back: <path d="m15 5-7 7 7 7" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  upload: <><path d="M12 15V4M7.5 8.5 12 4l4.5 4.5" /><path d="M4 15v3.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V15" /></>,
  file: <><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /></>,
  image: <><rect x="3.5" y="4.5" width="17" height="15" rx="2" /><circle cx="9" cy="10" r="1.6" /><path d="m20.5 16-5-5-8.5 8.5" /></>,
  trash: <><path d="M4 7h16M10 11v6M14 11v6" /><path d="M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></>,
  share: <><path d="M12 4v11M7.5 8.5 12 4l4.5 4.5" /><path d="M6 12H5a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-6a1 1 0 0 0-1-1h-1" /></>,
  download: <><path d="M12 4v11M7.5 10.5 12 15l4.5-4.5" /><path d="M4 18v1.5A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5V18" /></>,
  play: <path d="M8 5.5v13l10-6.5z" />,
  pause: <path d="M8 5v14M16 5v14" />,
  timer: <><circle cx="12" cy="13" r="8" /><path d="M12 9v4l2.5 2M10 2.5h4" /></>,
  flame: <path d="M12 21c-3.9 0-6.5-2.6-6.5-6.2 0-3.3 2.4-5.4 3.8-7.7.6 1.5 1.4 2.4 2.4 3 .2-2.8 1.5-5.3 3.4-7.1.2 3.4 2.4 5.2 3.4 7.6.5 1.3.5 2.6.5 4.2 0 3.6-3.1 6.2-7 6.2Z" />,
  refresh: <><path d="M20 11a8 8 0 0 0-14.3-4.5L4 8.5" /><path d="M4 4v4.5h4.5M4 13a8 8 0 0 0 14.3 4.5l1.7-2" /><path d="M20 20v-4.5h-4.5" /></>,
  spark: <><path d="M12 3.5 13.9 9 19.5 11l-5.6 2L12 18.5 10.1 13 4.5 11l5.6-2Z" /><path d="M18.5 3.5v3M17 5h3" /></>,
  send: <><path d="M5 12h13" /><path d="m12 5 7 7-7 7" /></>,
  user: <><circle cx="12" cy="8.5" r="3.8" /><path d="M4.5 20c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5" /></>,
  google: <><path d="M20.5 12.2c0-.6-.1-1.2-.2-1.7H12v3.3h4.8a4.1 4.1 0 0 1-1.8 2.7v2.2h2.9c1.7-1.6 2.6-3.9 2.6-6.5Z" /><path d="M12 21c2.4 0 4.4-.8 5.9-2.2L15 16.5c-.8.5-1.8.9-3 .9-2.3 0-4.3-1.6-5-3.7H4v2.3A9 9 0 0 0 12 21Z" /><path d="M7 13.7a5.4 5.4 0 0 1 0-3.4V8H4a9 9 0 0 0 0 8z" /><path d="M12 6.6c1.3 0 2.5.5 3.4 1.3l2.6-2.6A9 9 0 0 0 4 8l3 2.3c.7-2.1 2.7-3.7 5-3.7Z" /></>,
  discord: <><path d="M8.5 7.5c-1.3.3-2.5.8-3.5 1.4-1.6 2.6-2 5.1-1.8 7.6 1.4 1 2.8 1.7 4.2 2.1l.9-1.5" /><path d="M15.5 7.5c1.3.3 2.5.8 3.5 1.4 1.6 2.6 2 5.1 1.8 7.6-1.4 1-2.8 1.7-4.2 2.1l-.9-1.5" /><path d="M7.5 16c2.9 1.3 6.1 1.3 9 0M8.5 7.5c2.3-.6 4.7-.6 7 0" /><circle cx="9.5" cy="12.5" r="1.1" /><circle cx="14.5" cy="12.5" r="1.1" /></>,
  mail: <><rect x="3.5" y="5.5" width="17" height="13" rx="2" /><path d="m4 7 8 6 8-6" /></>,
  cloud: <path d="M7.5 18.5h9.5a4 4 0 0 0 .4-8 5.5 5.5 0 0 0-10.7 1.3A3.4 3.4 0 0 0 7.5 18.5Z" />,
  more: <><circle cx="5" cy="12" r="1.3" /><circle cx="12" cy="12" r="1.3" /><circle cx="19" cy="12" r="1.3" /></>
};

export function Icon({ name, size = 20, className }) {
  const filled = name === "play";
  return (
    <svg className={className} width={size} height={size} viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {ICONS[name]}
    </svg>
  );
}

// ---------- tiny router (hash based, works on GitHub Pages) ----------
const parse = () => window.location.hash.replace(/^#\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
export function useRoute() {
  const [route, setRoute] = useState(parse);
  useEffect(() => {
    const on = () => { setRoute(parse()); window.scrollTo(0, 0); };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route;
}
export const go = path => { window.location.hash = "#/" + path; };
export const back = fallback => (window.history.length > 1 ? window.history.back() : go(fallback));

// ---------- markdown (headings, lists, bold as highlighter, blanks) ----------
export function Inline({ text }) {
  const parts = String(text || "").split(/(\*\*[^*]+\*\*|`[^`]+`|_{3,})/g);
  return parts.map((p, i) => {
    if (/^\*\*[^*]+\*\*$/.test(p)) return <mark key={i}>{p.slice(2, -2)}</mark>;
    if (/^`[^`]+`$/.test(p)) return <code key={i}>{p.slice(1, -1)}</code>;
    if (/^_{3,}$/.test(p)) return <span key={i} className="blank" aria-label="blank" />;
    return <React.Fragment key={i}>{p.replace(/(^|\s)\*([^*\s][^*]*)\*(?=\s|[.,;:!?]|$)/g, "$1$2")}</React.Fragment>;
  });
}

export function Markdown({ text }) {
  const blocks = [];
  let list = null;
  const flush = () => { if (list) { blocks.push(list); list = null; } };
  String(text || "").split("\n").forEach(raw => {
    const line = raw.trimEnd();
    const h = line.match(/^(#{1,4})\s+(.*)/);
    const li = line.match(/^\s*(?:[-*•]|(\d+)[.)])\s+(.*)/);
    if (h) { flush(); blocks.push({ type: h[1].length <= 2 ? "h2" : "h3", text: h[2] }); }
    else if (li) {
      const ordered = Boolean(li[1]);
      if (!list || list.ordered !== ordered) { flush(); list = { type: "list", ordered, items: [] }; }
      list.items.push(li[2]);
    } else if (!line.trim()) flush();
    else { flush(); blocks.push({ type: "p", text: line }); }
  });
  flush();
  return (
    <div className="md">
      {blocks.map((b, i) => {
        if (b.type === "list") {
          const Tag = b.ordered ? "ol" : "ul";
          return <Tag key={i}>{b.items.map((x, j) => <li key={j}><Inline text={x} /></li>)}</Tag>;
        }
        const Tag = b.type;
        return <Tag key={i}><Inline text={b.text} /></Tag>;
      })}
    </div>
  );
}

export function Progress({ value, label }) {
  return <div className="progress" role="progressbar" aria-valuenow={Math.round(value * 100)} aria-valuemin="0" aria-valuemax="100" aria-label={label}><i style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} /></div>;
}

export function Toast({ message, onDone, kind = "" }) {
  useEffect(() => {
    if (!message) return;
    const id = setTimeout(onDone, kind === "error" ? 6000 : 3600);
    return () => clearTimeout(id);
  }, [message, onDone, kind]);
  if (!message) return null;
  return (
    <div className={`toast ${kind}`} role="status">
      {kind && <Icon name={kind === "ok" ? "check" : "close"} size={18} />}
      <span>{message}</span>
    </div>
  );
}

export function downloadFile(name, content, type = "application/json") {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const slug = s => String(s || "set").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "set";
