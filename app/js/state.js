// App state: the offline bundle, the engine objects built from it, and server connectivity.

import { SkillGraph, indexItems } from "./engine/graph.js";
import { db } from "./db.js";

export const state = {
  bundle: null,
  graph: null,
  items: null,
  online: false,
  gemini: false,
  geminiFake: false,
  lang: "en",
  role: null, // "teacher" | "student"
  studentId: null,
  apiBase: "",
};

export async function loadBundle() {
  // 1. Bundled file (cached by the service worker, so it works offline)
  let bundle = null;
  try {
    const res = await fetch("data/bundle.json");
    if (res.ok) bundle = await res.json();
  } catch (_) {
    /* offline and not cached yet */
  }
  // 2. Last saved copy in IndexedDB
  if (!bundle) bundle = await db.getMeta("bundle");
  if (!bundle) throw new Error("No offline data. Open the app once while connected.");
  await db.setMeta("bundle", bundle);
  setBundle(bundle);
}

export function setBundle(bundle) {
  state.bundle = bundle;
  state.graph = new SkillGraph(bundle.skill_graph);
  state.items = indexItems(bundle.items);
}

export async function checkServer() {
  state.apiBase = (await db.getMeta("apiBase", "")) || "";
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 2500);
    const res = await fetch(`${state.apiBase}/health`, { signal: ctrl.signal, cache: "no-store" });
    clearTimeout(t);
    const h = await res.json();
    state.online = true;
    state.gemini = !!h.gemini_configured;
    state.geminiFake = !!h.gemini_fake;
  } catch (_) {
    state.online = false;
    state.gemini = false;
  }
  return state.online;
}

export async function api(path, body, { form = false } = {}) {
  const opts = { method: body ? "POST" : "GET" };
  if (body && form) opts.body = body;
  else if (body) {
    opts.headers = { "Content-Type": "application/json" };
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(`${state.apiBase}${path}`, opts);
  if (!res.ok) throw new Error(`${res.status}: ${(await res.text()).slice(0, 200)}`);
  return res.json();
}
