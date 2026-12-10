"""Adaptive diagnostic: walks the skill graph to find each child's root gaps in as few items as possible.

How it works:
1. Pick the unresolved skill that splits the remaining unknowns best ("graph bisection"):
   passing it resolves its ancestors as mastered, failing it resolves its descendants as not mastered.
2. Ask items for that skill, updating P(mastered) with BKT slip/guess after each answer, until the
   posterior crosses a threshold or the skill runs out of items.
3. Propagate the decision through the graph and repeat until every skill is resolved.

The engine is stateless between calls: rebuild it from the list of responses so far. That makes it
easy to run on the device (port this logic to JS) or behind the API.
"""

from dataclasses import dataclass, field

from model.bkt import get_params, load_params, update_posterior
from model.graph import load_graph, load_items

PASS_THRESHOLD = 0.95
FAIL_THRESHOLD = 0.05
PRIOR = 0.5
MAX_ITEMS_PER_SKILL = 3


@dataclass
class DiagnosticResult:
    mastered: list
    not_mastered: list
    root_gaps: list
    items_used: int
    posteriors: dict = field(default_factory=dict)


class AdaptiveDiagnostic:
    def __init__(self, child_class: int | None = None, params: dict | None = None):
        self.g = load_graph()
        self.items, self.items_by_skill = load_items()
        self.params = params if params is not None else load_params()
        self.child_class = child_class
        self.status = {s: None for s in self.g.ids}  # True / False / None (unresolved)
        self.posterior = {s: PRIOR for s in self.g.ids}
        self.asked = {s: [] for s in self.g.ids}
        self.current = None
        self.n_items = 0

    # ---- core loop -------------------------------------------------------------------------
    def record(self, item_id: str, correct: bool):
        sid = self.items[item_id]["skill_id"]
        p = get_params(self.params, sid)
        guess = self.items[item_id].get("guess", p["p_guess"])  # e.g. 0.25 for a 4-option choice
        self.posterior[sid] = update_posterior(self.posterior[sid], bool(correct), p["p_slip"], guess)
        self.asked[sid].append(item_id)
        self.n_items += 1
        if self.status[sid] is None:
            self._maybe_resolve(sid)

    def next_item(self):
        """Return the next item dict to ask, or None when the diagnostic is complete."""
        if self.current is None or self.status[self.current] is not None:
            self.current = self._choose_skill()
        if self.current is None:
            return None
        remaining = [i for i in self.items_by_skill[self.current] if i["id"] not in self.asked[self.current]]
        if not remaining:  # out of items: decide on current posterior
            self._resolve(self.current, self.posterior[self.current] >= 0.5)
            return self.next_item()
        return remaining[0]

    def result(self) -> DiagnosticResult:
        mastered = {s for s, v in self.status.items() if v is True}
        return DiagnosticResult(
            mastered=[s for s in self.g.order if s in mastered],
            not_mastered=[s for s in self.g.order if self.status[s] is False],
            root_gaps=self.g.root_gaps(mastered),
            items_used=self.n_items,
            posteriors={s: round(v, 3) for s, v in self.posterior.items()},
        )

    # ---- internals ------------------------------------------------------------------------
    def _maybe_resolve(self, sid):
        p = self.posterior[sid]
        if p >= PASS_THRESHOLD:
            self._resolve(sid, True)
        elif p <= FAIL_THRESHOLD:
            self._resolve(sid, False)
        elif len(self.asked[sid]) >= MAX_ITEMS_PER_SKILL:
            self._resolve(sid, p >= 0.5)

    def _resolve(self, sid, mastered: bool):
        self.status[sid] = mastered
        spread = self.g.ancestors(sid) if mastered else self.g.descendants(sid)
        for s in spread:
            if self.status[s] is None:
                self.status[s] = mastered

    def _choose_skill(self):
        unresolved = [s for s in self.g.order if self.status[s] is None]
        if not unresolved:
            return None

        def score(s):
            up = sum(1 for a in self.g.ancestors(s) if self.status[a] is None)
            down = sum(1 for d in self.g.descendants(s) if self.status[d] is None)
            split = min(up, down) + 0.5 * max(up, down) / (up + down + 1)
            # Tie-break: prefer skills near the child's class level
            closeness = 0.0
            if self.child_class is not None:
                closeness = -0.1 * abs(self.g.skills[s]["expected_class"] - min(self.child_class, 3))
            return split + closeness

        return max(unresolved, key=score)


def run_from_responses(responses: list, child_class: int | None = None) -> DiagnosticResult:
    """Replay recorded responses [{item_id, correct}] and return the result so far."""
    d = AdaptiveDiagnostic(child_class=child_class)
    for r in responses:
        d.record(r["item_id"], r["correct"])
    return d.result()


def next_step(responses: list, child_class: int | None = None):
    """Given responses so far, return (next_item or None, partial result)."""
    d = AdaptiveDiagnostic(child_class=child_class)
    for r in responses:
        d.record(r["item_id"], r["correct"])
        d.current = d.items[r["item_id"]]["skill_id"]
    return d.next_item(), d.result()
