"""Build a demo class for the hackathon presentation: app/data/demo_class.json.

Children come from the synthetic dataset; their diagnostics are produced by running the REAL adaptive
engine on their simulated responses (round 1 two weeks ago, round 3 yesterday for some), and some get
practice history. The app labels this clearly as demo data. "Ayesha" is left out on purpose so the
presenter can add her and run a live diagnostic.

Usage (from repo root, after data.generate_synthetic and model.bkt):
    python -m model.demo_class
"""

import json
import random
from pathlib import Path

import pandas as pd

from model.adaptive_test import AdaptiveDiagnostic
from model.graph import load_graph

ROOT = Path(__file__).resolve().parent.parent
SYNTH = ROOT / "data" / "synthetic"
OUT = ROOT / "app" / "data" / "demo_class.json"
DAY = 86_400_000

NAMES = ["Ali", "Fatima", "Ahmed", "Zainab", "Hamza", "Maryam", "Bilal", "Hira", "Usman", "Sana",
         "Hassan", "Iqra", "Hamid", "Khadija", "Saad", "Noor", "Umar", "Mahnoor", "Zain", "Amna",
         "Fahad", "Laiba", "Danish", "Rabia"]
ERRORS_BY_SKILL = {
    "N2": ["digit_reversal", "place_value"], "N3": ["place_value"], "N4": ["tens_error"],
    "N5": ["forgot_carry", "carry_concat"], "N6": ["added_not_subtracted"], "N7": ["smaller_from_larger"],
    "N8": ["adjacent_fact", "added_not_multiplied"], "N9": ["off_by_one"], "N10": ["wrong_operation"],
    "R1": ["similar_letter"], "R2": ["similar_word"], "R3": ["meaning"], "R4": ["look_back"], "R6": ["inference"],
}


def run(responses: dict, child_class: int):
    d = AdaptiveDiagnostic(child_class=child_class)
    asked = []
    while (it := d.next_item()) is not None:
        asked.append({"item_id": it["id"], "correct": bool(responses[it["id"]])})
        d.record(it["id"], responses[it["id"]])
    r = d.result()
    return asked, {"mastered": r.mastered, "not_mastered": r.not_mastered, "root_gaps": r.root_gaps,
                   "items_used": r.items_used, "posteriors": r.posteriors, "complete": True}


def main(now_ms: int | None = None):
    rng = random.Random(7)
    g = load_graph()
    now = now_ms or int(pd.Timestamp.now().timestamp() * 1000)
    kids = pd.read_csv(SYNTH / "children.csv")
    s2 = kids[kids["school_id"] == "S2"]
    half = len(NAMES) // 2
    kids = pd.concat([s2[s2["class"] == 3].head(half), s2[s2["class"] == 4].head(len(NAMES) - half)])
    resp = pd.read_csv(SYNTH / "responses.csv")
    by = {(c, r): dict(zip(df["item_id"], df["correct"])) for (c, r), df in resp[resp["child_id"].isin(kids["child_id"])].groupby(["child_id", "round"])}

    children, diagnostics, practice = [], [], []
    for i, rec in enumerate(kids.to_dict("records")):
        cid = f"demo_{i:02d}"
        children.append({"id": cid, "name": NAMES[i], "cls": int(rec["class"]), "createdAt": now - 21 * DAY, "demo": True})
        asked, res1 = run(by[(rec["child_id"], 1)], int(rec["class"]))
        diagnostics.append({"id": f"{cid}_d1", "childId": cid, "childClass": int(rec["class"]), "date": now - 14 * DAY, "responses": asked, "result": res1})
        asked3, res3 = run(by[(rec["child_id"], 3)], int(rec["class"]))
        if i % 2 == 0 and len(res3["mastered"]) > len(res1["mastered"]):  # follow-up diagnostic shows real growth
            diagnostics.append({"id": f"{cid}_d2", "childId": cid, "childClass": int(rec["class"]), "date": now - 1 * DAY, "responses": asked3, "result": res3})
        elif res1["root_gaps"]:  # practice history on the earliest gap
            gap = res1["root_gaps"][0]
            sessions = rng.randint(2, 4)
            errors = {}
            for e in ERRORS_BY_SKILL.get(gap, []):
                errors[e] = rng.randint(1, 4)
            practice.append({
                "id": cid, "childId": cid, "mastered": [], "relearn": [], "known_letters": [], "missed_words": [],
                "skills": {gap: {"p": round(0.45 + 0.1 * sessions, 2), "mode": "practice", "sessions": sessions, "checks": 0}},
                "review": {}, "errors": errors,
                "log": [{"date": now - (10 - 2 * k) * DAY, "skill": gap, "mode": "practice", "correct": rng.randint(4, 7), "total": 8, "passed": None} for k in range(sessions)],
            })

    OUT.parent.mkdir(parents=True, exist_ok=True)
    data = {"demo": True, "note": "Simulated demo class. Not real children.", "children": children, "diagnostics": diagnostics, "practice": practice}
    OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    two = sum(1 for d in diagnostics if d["id"].endswith("_d2"))
    print(f"Wrote {OUT}: {len(children)} children, {len(diagnostics)} diagnostics ({two} follow-ups), {len(practice)} with practice history")


if __name__ == "__main__":
    main()
