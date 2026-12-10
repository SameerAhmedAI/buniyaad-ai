// Teacher -> student tasks ("assignments"). The teacher assigns a retest or practice; it appears in the
// student's dashboard as a pending notification and is marked done automatically when the student finishes.
// Stored on the device (the teacher's phone is shared with the class), so no server is needed.

import { db, uid } from "./db.js";

export async function assign(childIds, type, { domain = null, note = "" } = {}) {
  const now = Date.now();
  const created = [];
  for (const childId of childIds) {
    // Don't stack duplicates: one pending task of the same kind per child is enough
    const existing = (await pendingFor(childId)).find((a) => a.type === type && a.domain === domain);
    if (existing) continue;
    const a = { id: uid("a"), childId, type, domain, note, createdAt: now, status: "pending", seen: false, completedAt: null, resultId: null };
    await db.put("assignments", a);
    created.push(a);
  }
  return created;
}

export async function forChild(childId) {
  const rows = await db.byIndex("assignments", "childId", childId);
  return rows.sort((a, b) => b.createdAt - a.createdAt);
}

export async function pendingFor(childId) {
  return (await forChild(childId)).filter((a) => a.status === "pending");
}

export async function allAssignments() {
  return (await db.all("assignments")).sort((a, b) => b.createdAt - a.createdAt);
}

// Called when a student finishes a test or a practice session
export async function completeMatching(childId, type, { domain = null, resultId = null } = {}) {
  for (const a of await pendingFor(childId)) {
    if (a.type === type && (type !== "practice" || a.domain === domain)) {
      await db.put("assignments", { ...a, status: "done", completedAt: Date.now(), resultId });
    }
  }
}

export async function markSeen(childId) {
  for (const a of await pendingFor(childId)) if (!a.seen) await db.put("assignments", { ...a, seen: true });
}

export async function cancel(id) {
  await db.del("assignments", id);
}
