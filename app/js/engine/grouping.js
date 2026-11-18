// Group a class by each child's earliest root gap per domain. Mirrors model/grouping.py.

export function primaryGaps(graph, rootGaps) {
  const out = {};
  for (const s of rootGaps) {
    const d = graph.skills[s].domain;
    if (!(d in out) || graph.skills[s].expected_class < graph.skills[out[d]].expected_class) {
      out[d] = s;
    }
  }
  return out;
}

export function groupClass(graph, children) {
  const domains = Object.keys(graph.raw.domains);
  const groups = Object.fromEntries(domains.map((d) => [d, new Map()]));
  for (const ch of children) {
    const gaps = primaryGaps(graph, ch.root_gaps);
    for (const d of domains) {
      const key = gaps[d] ?? "ON_TRACK";
      if (!groups[d].has(key)) groups[d].set(key, []);
      groups[d].get(key).push({ child_id: ch.child_id, name: ch.name || "" });
    }
  }
  const result = {};
  for (const d of domains) {
    const entries = [...groups[d].entries()].sort((a, b) => {
      const ka = [a[0] === "ON_TRACK" ? 1 : 0, graph.skills[a[0]] ? graph.order.indexOf(a[0]) : 0];
      const kb = [b[0] === "ON_TRACK" ? 1 : 0, graph.skills[b[0]] ? graph.order.indexOf(b[0]) : 0];
      return ka[0] - kb[0] || ka[1] - kb[1];
    });
    result[d] = entries.map(([k, v]) => ({
      skill_id: k,
      skill_name_en: graph.skills[k] ? graph.skills[k].name_en : "On track",
      skill_name_ur: graph.skills[k] ? graph.skills[k].name_ur : "درست سطح پر",
      size: v.length,
      children: v,
    }));
  }
  return result;
}
