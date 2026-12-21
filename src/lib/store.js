import { useSyncExternalStore } from "react";
import { DEFAULT_MODEL } from "./prompt.js";

const KEY = "lazystudy:v2";
const DAY = 86400000;

const defaults = () => ({
  sets: [],
  activity: [],
  settings: { uiLang: "it", theme: "dark", ai: "local", aiChosen: false, geminiKey: "", model: DEFAULT_MODEL, pollinationsKey: "", pollinationsModel: "openai", localModel: "balanced" }
});

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return defaults();
    const s = JSON.parse(raw);
    const d = defaults();
    const settings = { ...d.settings, ...s.settings };
    // local AI is the default until the user picks something else
    if (!settings.aiChosen) settings.ai = settings.geminiKey ? "gemini" : "local";
    return { ...d, ...s, settings };
  } catch {
    return defaults();
  }
}

let state = load();
const listeners = new Set();
let storageError = false;

function save() {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    storageError = false;
  } catch {
    storageError = true;
  }
}

export const getState = () => state;
export const hasStorageError = () => storageError;
const subscribe = fn => (listeners.add(fn), () => listeners.delete(fn));

export function update(fn) {
  state = fn(state);
  save();
  listeners.forEach(l => l());
}

export function useStore(select = s => s) {
  return select(useSyncExternalStore(subscribe, getState));
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

export const dayStart = (t = Date.now()) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
const dayKey = (t = Date.now()) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export function logActivity() {
  const k = dayKey();
  if (state.activity.includes(k)) return;
  update(s => ({ ...s, activity: [...s.activity, k].slice(-400) }));
}

export function streak(activity) {
  const set = new Set(activity);
  let n = 0;
  let t = Date.now();
  if (!set.has(dayKey(t))) t -= DAY; // yesterday still counts until today ends
  while (set.has(dayKey(t))) { n++; t -= DAY; }
  return n;
}

export function addSet(set) {
  update(s => ({ ...s, sets: [set, ...s.sets] }));
}
export function updateSet(id, fn) {
  update(s => ({ ...s, sets: s.sets.map(x => (x.id === id ? { ...fn(x), updatedAt: Date.now() } : x)) }));
}
export function deleteSet(id) {
  update(s => ({ ...s, sets: s.sets.filter(x => x.id !== id) }));
}
export function setSettings(patch) {
  update(s => ({ ...s, settings: { ...s.settings, ...patch } }));
}
export function resetAll() {
  state = defaults();
  try { localStorage.removeItem(KEY); } catch {}
  listeners.forEach(l => l());
}

// Spaced repetition (Leitner boxes). New cards have no entry and are due immediately.
export const INTERVALS = [0, 1, 3, 7, 14, 30];
export function gradeCard(prev = {}, g) {
  let box = prev.box || 0;
  if (g === "again") box = 0;
  else if (g === "hard") box = Math.max(1, box);
  else box = Math.min(INTERVALS.length - 1, box + 1);
  const due = g === "again" ? Date.now() : dayStart() + INTERVALS[box] * DAY;
  return { box, due, seen: (prev.seen || 0) + 1 };
}
export function cardState(set) {
  const cards = set.result.flashcards || [];
  const prog = set.progress?.cards || {};
  let fresh = 0, due = 0, learned = 0;
  const now = Date.now();
  cards.forEach((_, i) => {
    const c = prog[i];
    if (!c) fresh++;
    else if (c.due <= now) due++;
    if (c && c.box >= 3) learned++;
  });
  return { total: cards.length, fresh, due, learned };
}
export function dueCards(set) {
  const prog = set.progress?.cards || {};
  const now = Date.now();
  return (set.result.flashcards || []).map((_, i) => i).filter(i => !prog[i] || prog[i].due <= now);
}

export function daysUntil(dateStr) {
  if (!dateStr) return null;
  const [y, m, d] = dateStr.split("-").map(Number);
  return Math.round((new Date(y, m - 1, d).getTime() - dayStart()) / DAY);
}

// Sharing: a set without personal progress.
export function exportableSet(set) {
  const { progress, chat, ...rest } = set;
  return { app: "lazystudy", version: 2, set: rest };
}
export function importSets(json) {
  const items = json?.app === "lazystudy" ? (json.sets || (json.set ? [json.set] : [])) : [];
  const valid = items.filter(x => x?.result && Array.isArray(x.result.flashcards));
  if (!valid.length) return 0;
  update(s => ({ ...s, sets: [...valid.map(x => ({ ...x, id: uid(), progress: {}, chat: [], importedAt: Date.now(), updatedAt: Date.now() })), ...s.sets] }));
  return valid.length;
}
