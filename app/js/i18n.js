// Language support: "en" (English), "ur" (Urdu) or "both" (Urdu with English underneath).
// Children's reading content stays in Urdu in every mode: Buniyaad teaches Urdu reading.

import { state } from "./state.js";
import { db } from "./db.js";

export const LANGS = [
  ["en", "English"],
  ["ur", "اردو"],
  ["both", "اردو + English"],
];

// UI text: pick by language
export function t(ur, en) {
  if (state.lang === "en") return en;
  if (state.lang === "ur") return ur;
  return `${ur} · ${en}`;
}

// Content field: obj.<key>_en / obj.<key>_ur, falling back to whichever exists
export function L(obj, key) {
  if (!obj) return "";
  const ur = obj[`${key}_ur`];
  const en = obj[`${key}_en`];
  if (state.lang === "en") return en ?? ur ?? "";
  return ur ?? en ?? "";
}

export function skillLabel(skill) {
  return state.lang === "en" ? skill.name_en : skill.name_ur;
}

export function domainLabel(domain) {
  return state.lang === "en" ? domain.name_en : domain.name_ur;
}

export async function loadLang() {
  state.lang = (await db.getMeta("lang")) || "en";
  applyLang();
}

export async function setLang(lang) {
  state.lang = lang;
  await db.setMeta("lang", lang);
  applyLang();
}

export function cycleLang() {
  const order = LANGS.map(([k]) => k);
  return setLang(order[(order.indexOf(state.lang) + 1) % order.length]);
}

function applyLang() {
  const html = document.documentElement;
  html.lang = state.lang === "en" ? "en" : "ur";
  html.dir = state.lang === "en" ? "ltr" : "rtl";
  html.dataset.lang = state.lang;
}
