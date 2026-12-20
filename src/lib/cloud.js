// Accounts and sync with Supabase. Everything still works without an account:
// sets live on the device and, once signed in, are mirrored to the cloud.
import { useSyncExternalStore } from "react";
import { createClient } from "@supabase/supabase-js";
import { getState, update, subscribeStore } from "./store.js";

const SUPABASE_URL = "https://nipjiebcwxbkwwgdalcq.supabase.co";
const SUPABASE_KEY = "sb_publishable_js4KFmLeSO6gZbn1mRHL5w_wEwCzfWE";

export const supabase = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true, autoRefreshToken: true }
});

let cloud = { ready: false, user: null, profile: null, syncing: false, lastSync: 0, error: "" };
const listeners = new Set();
const setCloud = patch => { cloud = { ...cloud, ...patch }; listeners.forEach(l => l()); };
export const useCloud = () => useSyncExternalStore(fn => (listeners.add(fn), () => listeners.delete(fn)), () => cloud);

// Where OAuth and email links come back to: this page, without the hash route.
export const redirectUrl = () => window.location.origin + window.location.pathname;

const synced = new Map(); // set id -> updatedAt known to be in the cloud
let knownIds = new Set(getState().sets.map(s => s.id));
let applyingRemote = false;
let pushTimer = null;

const stamp = s => s.updatedAt || s.createdAt || 0;

async function pull() {
  const { data, error } = await supabase.from("study_sets").select("id,data,deleted,updated_at");
  if (error) throw error;
  let sets = [...getState().sets];
  const byId = new Map(sets.map(s => [s.id, s]));
  for (const row of data) {
    const remoteAt = row.deleted ? new Date(row.updated_at).getTime() : stamp(row.data) || new Date(row.updated_at).getTime();
    const mine = byId.get(row.id);
    if (row.deleted) {
      if (mine && stamp(mine) <= remoteAt) sets = sets.filter(s => s.id !== row.id);
    } else if (!mine) {
      sets.push(row.data);
    } else if (stamp(mine) < remoteAt) {
      sets = sets.map(s => (s.id === row.id ? row.data : s));
    }
    synced.set(row.id, remoteAt);
  }
  sets.sort((a, b) => stamp(b) - stamp(a));
  applyingRemote = true;
  update(s => ({ ...s, sets }));
  applyingRemote = false;
  knownIds = new Set(sets.map(s => s.id));
}

async function push() {
  if (!cloud.user) return;
  const sets = getState().sets;
  const current = new Set(sets.map(s => s.id));
  const rows = sets
    .filter(s => (synced.get(s.id) || 0) < stamp(s))
    .map(s => ({ id: s.id, user_id: cloud.user.id, data: s, deleted: false, updated_at: new Date(stamp(s)).toISOString() }));
  const removed = [...knownIds].filter(id => !current.has(id));
  const now = Date.now();
  removed.forEach(id => rows.push({ id, user_id: cloud.user.id, data: {}, deleted: true, updated_at: new Date(now).toISOString() }));
  knownIds = current;
  if (!rows.length) return;
  setCloud({ syncing: true });
  const { error } = await supabase.from("study_sets").upsert(rows, { onConflict: "user_id,id" });
  if (error) {
    setCloud({ syncing: false, error: error.message });
    rows.forEach(r => synced.delete(r.id));
    return;
  }
  rows.forEach(r => synced.set(r.id, r.deleted ? now : stamp(r.data)));
  setCloud({ syncing: false, lastSync: Date.now(), error: "" });
}

export async function syncNow() {
  if (!cloud.user) return;
  setCloud({ syncing: true, error: "" });
  try {
    await pull();
    await push();
    setCloud({ syncing: false, lastSync: Date.now() });
  } catch (e) {
    setCloud({ syncing: false, error: e.message || String(e) });
  }
}

async function loadProfile(user) {
  const { data } = await supabase.from("profiles").select("display_name,avatar_url").eq("id", user.id).maybeSingle();
  const meta = user.user_metadata || {};
  setCloud({
    profile: {
      name: data?.display_name || meta.full_name || meta.name || meta.user_name || user.email?.split("@")[0] || "",
      avatar: data?.avatar_url || meta.avatar_url || ""
    }
  });
}

function onUser(user) {
  const changed = user?.id !== cloud.user?.id;
  setCloud({ user, ready: true });
  if (!user) { setCloud({ profile: null }); synced.clear(); return; }
  if (changed) {
    synced.clear();
    loadProfile(user);
    syncNow();
  }
}

export function initCloud() {
  supabase.auth.getSession().then(({ data }) => onUser(data.session?.user || null));
  supabase.auth.onAuthStateChange((_event, session) => {
    onUser(session?.user || null);
    // drop ?code=… from the address bar after a sign-in redirect
    if (window.location.search.includes("code=")) {
      window.history.replaceState(null, "", window.location.pathname + (window.location.hash || "#/"));
    }
  });
  subscribeStore(() => {
    if (applyingRemote || !cloud.user) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(push, 1500);
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && cloud.user && Date.now() - cloud.lastSync > 60000) syncNow();
  });
}

// ---------------------------------------------------------------- auth actions
export async function signInWithProvider(provider) {
  const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: redirectUrl() } });
  if (error) throw error;
}
export async function signInWithPassword(email, password) {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
}
export async function signUpWithPassword(email, password) {
  const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: redirectUrl() } });
  if (error) throw error;
  return { needsConfirm: !data.session };
}
export async function sendMagicLink(email) {
  const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: redirectUrl() } });
  if (error) throw error;
}
export async function signOut() {
  await push().catch(() => {});
  await supabase.auth.signOut();
}
