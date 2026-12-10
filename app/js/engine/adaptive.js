// Adaptive diagnostic. Mirrors model/adaptive_test.py exactly; tests/test_parity.py checks this.

import { getParams, updatePosterior } from "./bkt.js";

export const PASS_THRESHOLD = 0.95;
export const FAIL_THRESHOLD = 0.05;
export const PRIOR = 0.5;
export const MAX_ITEMS_PER_SKILL = 3;

export class AdaptiveDiagnostic {
  constructor(graph, itemIndex, params, childClass = null) {
    this.g = graph;
    this.items = itemIndex.byId;
    this.itemsBySkill = itemIndex.bySkill;
    this.params = params || {};
    this.childClass = childClass;
    this.status = Object.fromEntries(graph.ids.map((s) => [s, null]));
    this.posterior = Object.fromEntries(graph.ids.map((s) => [s, PRIOR]));
    this.asked = Object.fromEntries(graph.ids.map((s) => [s, []]));
    this.current = null;
    this.nItems = 0;
  }

  record(itemId, correct) {
    const sid = this.items[itemId].skill_id;
    const p = getParams(this.params, sid);
    const guess = this.items[itemId].guess ?? p.p_guess; // e.g. 0.25 for a 4-option choice
    this.posterior[sid] = updatePosterior(this.posterior[sid], !!correct, p.p_slip, guess);
    this.asked[sid].push(itemId);
    this.nItems += 1;
    if (this.status[sid] === null) this._maybeResolve(sid);
  }

  nextItem() {
    for (;;) {
      if (this.current === null || this.status[this.current] !== null) {
        this.current = this._chooseSkill();
      }
      if (this.current === null) return null;
      const remaining = this.itemsBySkill[this.current].filter(
        (i) => !this.asked[this.current].includes(i.id)
      );
      if (remaining.length) return remaining[0];
      this._resolve(this.current, this.posterior[this.current] >= 0.5);
    }
  }

  result() {
    const mastered = new Set(this.g.ids.filter((s) => this.status[s] === true));
    return {
      mastered: this.g.order.filter((s) => mastered.has(s)),
      not_mastered: this.g.order.filter((s) => this.status[s] === false),
      root_gaps: this.g.rootGaps(mastered),
      items_used: this.nItems,
      posteriors: Object.fromEntries(
        this.g.ids.map((s) => [s, Math.round(this.posterior[s] * 1000) / 1000])
      ),
      complete: this.g.ids.every((s) => this.status[s] !== null),
    };
  }

  _maybeResolve(sid) {
    const p = this.posterior[sid];
    if (p >= PASS_THRESHOLD) this._resolve(sid, true);
    else if (p <= FAIL_THRESHOLD) this._resolve(sid, false);
    else if (this.asked[sid].length >= MAX_ITEMS_PER_SKILL) this._resolve(sid, p >= 0.5);
  }

  _resolve(sid, mastered) {
    this.status[sid] = mastered;
    const spread = mastered ? this.g.ancestors(sid) : this.g.descendants(sid);
    for (const s of spread) if (this.status[s] === null) this.status[s] = mastered;
  }

  _chooseSkill() {
    const unresolved = this.g.order.filter((s) => this.status[s] === null);
    if (!unresolved.length) return null;
    const score = (s) => {
      let up = 0;
      let down = 0;
      for (const a of this.g.ancestors(s)) if (this.status[a] === null) up++;
      for (const d of this.g.descendants(s)) if (this.status[d] === null) down++;
      const split = Math.min(up, down) + (0.5 * Math.max(up, down)) / (up + down + 1);
      let closeness = 0;
      if (this.childClass !== null && this.childClass !== undefined) {
        closeness = -0.1 * Math.abs(this.g.skills[s].expected_class - Math.min(this.childClass, 3));
      }
      return split + closeness;
    };
    let best = unresolved[0];
    let bestScore = score(best);
    for (const s of unresolved.slice(1)) {
      const sc = score(s);
      if (sc > bestScore) {
        best = s;
        bestScore = sc;
      }
    }
    return best;
  }
}

// Rebuild state from saved responses (same as model.adaptive_test.next_step).
export function replay(graph, itemIndex, params, responses, childClass = null) {
  const d = new AdaptiveDiagnostic(graph, itemIndex, params, childClass);
  for (const r of responses) {
    d.record(r.item_id, r.correct);
    d.current = itemIndex.byId[r.item_id].skill_id;
  }
  return d;
}
