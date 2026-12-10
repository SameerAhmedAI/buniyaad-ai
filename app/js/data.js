// Data access helpers on top of IndexedDB.

import { db, uid } from "./db.js";
import { state } from "./state.js";

export async function listChildren() {
  const kids = await db.all("children");
  return kids.sort((a, b) => a.cls - b.cls || a.name.localeCompare(b.name));
}

export async function addChild(name, cls) {
  const child = { id: uid("c"), name: name.trim(), cls: Number(cls), createdAt: Date.now() };
  await db.put("children", child);
  return child;
}

export async function diagnosticsFor(childId) {
  const rows = await db.byIndex("diagnostics", "childId", childId);
  return rows.sort((a, b) => a.date - b.date);
}

export async function latestDiagnostic(childId) {
  const rows = await diagnosticsFor(childId);
  return rows[rows.length - 1] || null;
}

export async function saveDiagnostic(child, responses, result) {
  const row = { id: uid("d"), childId: child.id, childClass: child.cls, date: Date.now(), responses, result };
  await db.put("diagnostics", row);
  return row;
}

// Status of each skill for a diagnostic result: mastered | gap | notyet | unknown
export function statusFn(result) {
  if (!result) return () => "unknown";
  const m = new Set(result.mastered);
  const n = new Set(result.not_mastered);
  const gaps = new Set(result.root_gaps);
  return (s) => (m.has(s) ? "mastered" : gaps.has(s) ? "gap" : n.has(s) ? "notyet" : "unknown");
}

// "Two or more grades behind": earliest gap is expected at least 2 classes below the child's class
export function gradesBehind(child, result) {
  if (!result || !result.root_gaps.length) return 0;
  const g = state.graph;
  const earliest = Math.min(...result.root_gaps.map((s) => g.skills[s].expected_class));
  return Math.max(0, Math.min(child.cls, 4) - earliest);
}

export async function exportAll() {
  const out = {};
  for (const s of ["children", "diagnostics", "practice", "assignments"]) out[s] = await db.all(s);
  out.exportedAt = new Date().toISOString();
  return out;
}

export async function importAll(data, { replace = false } = {}) {
  for (const s of ["children", "diagnostics", "practice", "assignments"]) {
    if (replace) await db.clear(s);
    for (const row of data[s] || []) await db.put(s, row);
  }
}
