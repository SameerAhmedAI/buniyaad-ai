"""Skill graph utilities: loading, prerequisites, ancestors, descendants, topological order."""

import json
from functools import lru_cache
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
GRAPH_PATH = ROOT / "data" / "skill_graph.json"
ITEMS_PATH = ROOT / "data" / "question_bank.json"


class SkillGraph:
    def __init__(self, path: Path = GRAPH_PATH):
        with open(path, encoding="utf-8") as f:
            raw = json.load(f)
        self.raw = raw
        self.skills = {s["id"]: s for s in raw["skills"]}
        self.ids = [s["id"] for s in raw["skills"]]
        self.parents = {sid: [] for sid in self.ids}
        self.children = {sid: [] for sid in self.ids}
        for a, b in raw["edges"]:
            if a not in self.skills or b not in self.skills:
                raise ValueError(f"Edge references unknown skill: {a} -> {b}")
            self.parents[b].append(a)
            self.children[a].append(b)
        self.order = self._topological_order()

    def _topological_order(self):
        indeg = {s: len(p) for s, p in self.parents.items()}
        queue = [s for s in self.ids if indeg[s] == 0]
        order = []
        while queue:
            s = queue.pop(0)
            order.append(s)
            for c in self.children[s]:
                indeg[c] -= 1
                if indeg[c] == 0:
                    queue.append(c)
        if len(order) != len(self.ids):
            raise ValueError("Skill graph has a cycle")
        return order

    def ancestors(self, sid):
        seen, stack = set(), list(self.parents[sid])
        while stack:
            s = stack.pop()
            if s not in seen:
                seen.add(s)
                stack.extend(self.parents[s])
        return seen

    def descendants(self, sid):
        seen, stack = set(), list(self.children[sid])
        while stack:
            s = stack.pop()
            if s not in seen:
                seen.add(s)
                stack.extend(self.children[s])
        return seen

    def depth(self, sid):
        """Longest path from any root to this skill."""
        ps = self.parents[sid]
        return 0 if not ps else 1 + max(self.depth(p) for p in ps)

    def root_gaps(self, mastered: set):
        """Unmastered skills whose prerequisites are all mastered: the frontier to teach next."""
        return [
            s for s in self.order
            if s not in mastered and all(p in mastered for p in self.parents[s])
        ]


@lru_cache(maxsize=1)
def load_graph() -> SkillGraph:
    return SkillGraph()


@lru_cache(maxsize=1)
def load_items():
    with open(ITEMS_PATH, encoding="utf-8") as f:
        items = json.load(f)["items"]
    by_skill = {}
    for it in items:
        by_skill.setdefault(it["skill_id"], []).append(it)
    return {it["id"]: it for it in items}, by_skill
