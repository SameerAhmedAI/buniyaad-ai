// Learning-system state per child: practice progress, mastery, spaced review, letters known, error counts.

import { db } from "./db.js";
import { state } from "./state.js";
import { latestDiagnostic } from "./data.js";
import { primaryGaps } from "./engine/grouping.js";
import {
  PRACTICE_PRIOR, READY_FOR_CHECK, dueReviews, finishPractice, checkPassed, scheduleReview,
  wordLetters,
} from "./engine/practice.js";

export function emptyProgress(childId) {
  return { id: childId, childId, mastered: [], relearn: [], skills: {}, review: {}, known_letters: [], errors: {}, log: [] };
}

export async function getProgress(childId) {
  return (await db.get("practice", childId)) || emptyProgress(childId);
}

export async function saveProgress(p) {
  await db.put("practice", p);
}

// Mastered = latest diagnostic + skills mastered through practice, minus skills that lapsed in review.
export async function effectiveMastered(childId, progress = null) {
  const p = progress || (await getProgress(childId));
  const d = await latestDiagnostic(childId);
  const set = new Set(d ? d.result.mastered : []);
  for (const s of p.mastered) set.add(s);
  for (const s of p.relearn) set.delete(s);
  return set;
}

export async function currentTargets(childId, progress = null) {
  const mastered = await effectiveMastered(childId, progress);
  return primaryGaps(state.graph, state.graph.rootGaps(mastered));
}

export function skillState(progress, sid) {
  return progress.skills[sid] || { p: PRACTICE_PRIOR, mode: "practice", sessions: 0, checks: 0 };
}

export function reviewsDue(progress, now = Date.now()) {
  return dueReviews(progress.review, now);
}

// Apply one answered session to the child's progress. Returns a summary for the end screen.
export function applySession(progress, target, mode, answers, now = Date.now()) {
  const g = state.graph;
  const pool = state.bundle.reading_pool;
  const st = { ...skillState(progress, target) };
  const summary = { target, mode, correct: answers.filter((a) => a.correct && !a.review).length, total: answers.filter((a) => !a.review).length };

  // error counts (for teacher insights) and known letters (for decodable reading)
  for (const a of answers) {
    if (!a.correct && a.error) progress.errors[a.error] = (progress.errors[a.error] || 0) + 1;
    if (a.correct && a.skill_id === "R1") addLetters(progress, [a.answer]);
    if (a.correct && a.skill_id === "R2") addLetters(progress, wordLetters(a.answer, pool.letters.names));
  }

  // spaced review results
  for (const a of answers.filter((x) => x.review)) {
    const [entry, relearn] = scheduleReview(progress.review[a.skill_id], a.correct, now);
    progress.review[a.skill_id] = entry;
    if (relearn) {
      progress.relearn = [...new Set([...progress.relearn, a.skill_id])];
      progress.mastered = progress.mastered.filter((s) => s !== a.skill_id);
      delete progress.review[a.skill_id];
      summary.relearn = [...(summary.relearn || []), a.skill_id];
    }
  }

  if (mode === "practice") {
    st.p = finishPractice(st.p, answers);
    st.sessions += 1;
    if (st.p >= READY_FOR_CHECK) st.mode = "check";
    summary.readyForCheck = st.mode === "check";
  } else {
    const [passed, p] = checkPassed(answers.filter((a) => !a.review));
    st.checks += 1;
    summary.passed = passed;
    if (passed) {
      st.mode = "done";
      progress.mastered = [...new Set([...progress.mastered, target])];
      progress.relearn = progress.relearn.filter((s) => s !== target);
      progress.review[target] = scheduleReview(null, true, now)[0];
    } else {
      st.mode = "practice";
      st.p = Math.min(p, 0.6);
    }
  }
  progress.skills[target] = st;
  progress.log.push({ date: now, skill: target, mode, correct: summary.correct, total: summary.total, passed: summary.passed ?? null });
  summary.skillName = g.skills[target].name_ur;
  return summary;
}

function addLetters(progress, letters) {
  progress.known_letters = [...new Set([...progress.known_letters, ...letters])];
}

export function topErrors(progresses, n = 3) {
  const counts = {};
  for (const p of progresses) for (const [k, v] of Object.entries(p.errors || {})) counts[k] = (counts[k] || 0) + v;
  return Object.entries(counts).filter(([k]) => k !== "generic").sort((a, b) => b[1] - a[1]).slice(0, n);
}

export function newSeed() {
  return (Date.now() ^ Math.floor(Math.random() * 0xffffffff)) >>> 0;
}
