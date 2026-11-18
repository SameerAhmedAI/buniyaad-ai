// Replays Python-generated diagnostic cases through the JS engine and checks identical behaviour.
// Run via tests/test_parity.py (which generates the cases first).
import { readFileSync } from "node:fs";
import { SkillGraph, indexItems } from "../app/js/engine/graph.js";
import { AdaptiveDiagnostic, replay } from "../app/js/engine/adaptive.js";
import { groupClass } from "../app/js/engine/grouping.js";

const [bundlePath, casesPath] = process.argv.slice(2);
const bundle = JSON.parse(readFileSync(bundlePath, "utf8"));
const cases = JSON.parse(readFileSync(casesPath, "utf8"));
const g = new SkillGraph(bundle.skill_graph);
const idx = indexItems(bundle.items);

let failures = 0;
const children = [];
for (const c of cases.cases) {
  const d = new AdaptiveDiagnostic(g, idx, bundle.bkt_params, c.child_class);
  const asked = [];
  for (let it = d.nextItem(); it; it = d.nextItem()) {
    asked.push(it.id);
    d.record(it.id, c.oracle[it.id]);
  }
  const r = d.result();
  const same =
    JSON.stringify(asked) === JSON.stringify(c.asked) &&
    JSON.stringify(r.mastered) === JSON.stringify(c.result.mastered) &&
    JSON.stringify(r.root_gaps) === JSON.stringify(c.result.root_gaps);
  // Replay from half the responses must continue identically
  const half = c.asked.slice(0, Math.floor(c.asked.length / 2)).map((id) => ({ item_id: id, correct: c.oracle[id] }));
  const rd = replay(g, idx, bundle.bkt_params, half, c.child_class);
  const nxt = rd.nextItem();
  const expectedNext = c.asked[half.length] ?? null;
  const replayOk = (nxt ? nxt.id : null) === expectedNext;
  if (!same || !replayOk) {
    failures++;
    if (failures <= 3) console.error("MISMATCH", c.child_id, { asked, expected: c.asked, replayOk });
  }
  children.push({ child_id: c.child_id, name: c.child_id, root_gaps: r.root_gaps });
}
const groupsOk = JSON.stringify(groupClass(g, children)) === JSON.stringify(cases.groups);
console.log(JSON.stringify({ cases: cases.cases.length, failures, groupsOk }));
process.exit(failures === 0 && groupsOk ? 0 : 1);
