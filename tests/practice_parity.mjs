// Generates practice sessions with the JS engine for the cases in a spec file and prints them as JSON.
import { readFileSync } from "node:fs";
import { buildSession, finishPractice, checkPassed, scheduleReview } from "../app/js/engine/practice.js";

const [poolPath, specPath] = process.argv.slice(2);
const pool = JSON.parse(readFileSync(poolPath, "utf8"));
const spec = JSON.parse(readFileSync(specPath, "utf8"));
const out = spec.cases.map((c) => buildSession(c.skill, c.seed, c.mode, c.review, c.known, pool, c.focus));
const mastery = spec.mastery.map((m) => ({
  finish: finishPractice(m.p, m.answers),
  check: checkPassed(m.answers),
  sched: scheduleReview(m.entry, m.correct, 1700000000000),
}));
process.stdout.write(JSON.stringify({ sessions: out, mastery }));
