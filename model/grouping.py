"""Group a class by each child's earliest root gap per domain (Teaching at the Right Level style)."""

from collections import defaultdict

from model.graph import load_graph


def primary_gaps(root_gaps: list) -> dict:
    """Earliest root gap per domain, e.g. {'reading_ur': 'R3', 'numeracy': 'N6'}."""
    g = load_graph()
    out = {}
    for s in root_gaps:
        d = g.skills[s]["domain"]
        if d not in out or g.skills[s]["expected_class"] < g.skills[out[d]]["expected_class"]:
            out[d] = s
    return out


def group_class(children: list) -> dict:
    """children: [{child_id, name, root_gaps}] -> groups per domain, ordered from earliest skill."""
    g = load_graph()
    groups = {d: defaultdict(list) for d in g.raw["domains"]}
    for ch in children:
        gaps = primary_gaps(ch["root_gaps"])
        for d in g.raw["domains"]:
            key = gaps.get(d, "ON_TRACK")
            groups[d][key].append({"child_id": ch["child_id"], "name": ch.get("name", "")})

    result = {}
    for d, gmap in groups.items():
        ordered = sorted(gmap.items(), key=lambda kv: (kv[0] == "ON_TRACK", g.order.index(kv[0]) if kv[0] in g.skills else 0))
        result[d] = [
            {
                "skill_id": k,
                "skill_name_en": g.skills[k]["name_en"] if k in g.skills else "On track",
                "skill_name_ur": g.skills[k]["name_ur"] if k in g.skills else "درست سطح پر",
                "size": len(v),
                "children": v,
            }
            for k, v in ordered
        ]
    return result
