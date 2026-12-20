import React from "react";

// Bradi: LazyStudy's sloth. Moods: sleepy, awake, wow, happy, thinking.
export function Bradi({ mood = "awake", size = 64, className = "" }) {
  const eyes = {
    sleepy: <><path d="M37 66q6 4 12 0" /><path d="M71 66q6 4 12 0" /></>,
    happy: <><path d="M37 68q6-6 12 0" /><path d="M71 68q6-6 12 0" /></>,
    awake: <><circle cx="43" cy="66" r="4.2" className="b-eye" /><circle cx="77" cy="66" r="4.2" className="b-eye" /><circle cx="44.2" cy="64.8" r="1.3" className="b-glint" /><circle cx="78.2" cy="64.8" r="1.3" className="b-glint" /></>,
    wow: <><circle cx="43" cy="66" r="6" className="b-eye" /><circle cx="77" cy="66" r="6" className="b-eye" /><circle cx="45" cy="64" r="1.8" className="b-glint" /><circle cx="79" cy="64" r="1.8" className="b-glint" /></>,
    thinking: <><path d="M37 67h12" /><circle cx="77" cy="65" r="4.2" className="b-eye" /><circle cx="78.2" cy="63.8" r="1.3" className="b-glint" /></>
  }[mood] || null;
  const mouth = {
    wow: <ellipse cx="60" cy="90" rx="4" ry="5" className="b-dark" />,
    happy: <path d="M50 87q10 10 20 0" className="b-line" />,
    thinking: <path d="M53 90q6-3 13 0" className="b-line" />
  }[mood] || <path d="M52 88q8 6 16 0" className="b-line" />;
  return (
    <svg className={`bradi ${className}`} width={size} height={size} viewBox="0 0 120 120" role="img" aria-label="Bradi">
      <path className="b-fur" d="M60 16c-27 0-48 20-48 47 0 28 21 45 48 45s48-17 48-45c0-27-21-47-48-47Z" />
      <path className="b-fur-dark" d="M47 20c4-6 9-8 13-8 3 0 5 2 4 5 4-3 9-2 10 1-6 0-10 2-12 5-5-3-10-4-15-3Z" />
      <ellipse className="b-face" cx="60" cy="72" rx="38" ry="31" />
      <ellipse className="b-patch" cx="42" cy="68" rx="14" ry="8.5" transform="rotate(24 42 68)" />
      <ellipse className="b-patch" cx="78" cy="68" rx="14" ry="8.5" transform="rotate(-24 78 68)" />
      <g className="b-lids">{eyes}</g>
      <ellipse className="b-dark" cx="60" cy="79" rx="6.5" ry="4.6" />
      {mouth}
      {mood === "sleepy" && <text className="b-z" x="92" y="30">z</text>}
    </svg>
  );
}

export function Speech({ children, mood = "awake", size = 56 }) {
  return (
    <div className="speech">
      <Bradi mood={mood} size={size} />
      <div className="speech-bubble">{children}</div>
    </div>
  );
}

export const pick = list => list[Math.floor(Math.random() * list.length)];
