// Skill graph utilities. Mirrors model/graph.py exactly (same topological order and tie-breaking).

export class SkillGraph {
  constructor(raw) {
    this.raw = raw;
    this.skills = Object.fromEntries(raw.skills.map((s) => [s.id, s]));
    this.ids = raw.skills.map((s) => s.id);
    this.parents = Object.fromEntries(this.ids.map((id) => [id, []]));
    this.children = Object.fromEntries(this.ids.map((id) => [id, []]));
    for (const [a, b] of raw.edges) {
      this.parents[b].push(a);
      this.children[a].push(b);
    }
    this.order = this._topologicalOrder();
    this._anc = {};
    this._desc = {};
    this._depth = {};
  }

  _topologicalOrder() {
    const indeg = Object.fromEntries(this.ids.map((s) => [s, this.parents[s].length]));
    const queue = this.ids.filter((s) => indeg[s] === 0);
    const order = [];
    while (queue.length) {
      const s = queue.shift();
      order.push(s);
      for (const c of this.children[s]) {
        indeg[c] -= 1;
        if (indeg[c] === 0) queue.push(c);
      }
    }
    if (order.length !== this.ids.length) throw new Error("Skill graph has a cycle");
    return order;
  }

  _walk(start, next) {
    const seen = new Set();
    const stack = [...next[start]];
    while (stack.length) {
      const s = stack.pop();
      if (!seen.has(s)) {
        seen.add(s);
        stack.push(...next[s]);
      }
    }
    return seen;
  }

  ancestors(sid) {
    return (this._anc[sid] ??= this._walk(sid, this.parents));
  }

  descendants(sid) {
    return (this._desc[sid] ??= this._walk(sid, this.children));
  }

  depth(sid) {
    if (this._depth[sid] !== undefined) return this._depth[sid];
    const ps = this.parents[sid];
    const d = ps.length ? 1 + Math.max(...ps.map((p) => this.depth(p))) : 0;
    return (this._depth[sid] = d);
  }

  rootGaps(mastered) {
    return this.order.filter(
      (s) => !mastered.has(s) && this.parents[s].every((p) => mastered.has(p))
    );
  }
}

export function indexItems(items) {
  const byId = {};
  const bySkill = {};
  for (const it of items) {
    byId[it.id] = it;
    (bySkill[it.skill_id] ??= []).push(it);
  }
  return { byId, bySkill };
}
