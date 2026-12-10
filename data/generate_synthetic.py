"""Generate a synthetic dataset of children, true skill mastery, and diagnostic responses.

Simulates schools x classes x children over several diagnostic rounds. Mastery follows the
skill graph (a skill can only be mastered once its prerequisites are), with planted "broken"
skills to create realistic root gaps. One school is flagged as using grouped remediation
(Buniyaad-style), which raises learning rates so progress can be shown in the demo.

Rough calibration target (ASER-style): few Class 3 children read a story; around half of
Class 5 children can. Tune the constants below to change the distribution.

Usage (from repo root):
    python -m data.generate_synthetic --seed 42
"""

import argparse
import csv
import random
from pathlib import Path

import numpy as np

from model.graph import load_graph, load_items

OUT_DIR = Path(__file__).resolve().parent / "synthetic"

N_SCHOOLS = 3
CLASSES = [1, 2, 3, 4, 5]
CHILDREN_PER_CLASS = 30
N_ROUNDS = 3

ABILITY_BY_CLASS = {1: -1.6, 2: -0.9, 3: -0.35, 4: 0.25, 5: 0.8}  # mean latent ability
DIFFICULTY_PER_DEPTH = 0.45   # each step deeper in the graph is harder
BASE_DIFFICULTY = -1.4
P_BROKEN_SKILL = 0.30         # chance a child has a planted gap
P_LEARN = 0.25                # per-round chance of learning a ready skill (average ability)
LEARN_ABILITY_SLOPE = 0.9     # how strongly ability drives learning speed
REMEDIATION_MULTIPLIER = 2.5  # grouped teaching boosts learning on root gaps
P_SLIP = 0.08
P_GUESS = 0.12

FIRST_NAMES = [
    "Ayesha", "Ali", "Fatima", "Ahmed", "Zainab", "Hamza", "Maryam", "Bilal", "Hira", "Usman",
    "Sana", "Hassan", "Iqra", "Hamid", "Khadija", "Saad", "Noor", "Umar", "Mahnoor", "Zain",
    "Amna", "Fahad", "Laiba", "Danish", "Rabia", "Shahzaib", "Areeba", "Taha", "Kinza", "Asad",
]


def simulate(seed: int):
    rng = np.random.default_rng(seed)
    random.seed(seed)
    g = load_graph()
    _, items_by_skill = load_items()

    difficulty = {s: BASE_DIFFICULTY + DIFFICULTY_PER_DEPTH * g.depth(s) for s in g.ids}

    children, mastery_rows, response_rows = [], [], []
    cid = 0
    for school in range(1, N_SCHOOLS + 1):
        remediation = school == 1
        for cls in CLASSES:
            for _ in range(CHILDREN_PER_CLASS):
                cid += 1
                child_id = f"C{cid:04d}"
                ability = {
                    d: rng.normal(ABILITY_BY_CLASS[cls], 0.9) for d in g.raw["domains"]
                }
                broken = None
                if rng.random() < P_BROKEN_SKILL:
                    broken = rng.choice(
                        [s for s in g.ids if g.skills[s]["expected_class"] <= cls]
                    )

                mastered = set()
                for s in g.order:
                    if s == broken:
                        continue
                    if not all(p in mastered for p in g.parents[s]):
                        continue
                    a = ability[g.skills[s]["domain"]]
                    if a + rng.normal(0, 0.5) > difficulty[s]:
                        mastered.add(s)

                children.append({
                    "child_id": child_id,
                    "name": random.choice(FIRST_NAMES),
                    "school_id": f"S{school}",
                    "class": cls,
                    "remediation": int(remediation),
                    "planted_gap": broken or "",
                })

                for rnd in range(1, N_ROUNDS + 1):
                    if rnd > 1:
                        for s in g.root_gaps(mastered):  # list, not set: keeps runs reproducible
                            a = ability[g.skills[s]["domain"]]
                            # Stronger children learn faster; grouped remediation helps everyone
                            p = P_LEARN * np.exp(LEARN_ABILITY_SLOPE * a)
                            p *= REMEDIATION_MULTIPLIER if remediation else 1.0
                            if s == broken:
                                p *= 0.5 if not remediation else 1.0
                            if rng.random() < min(p, 0.9):
                                mastered.add(s)

                    for s in g.ids:
                        m = s in mastered
                        mastery_rows.append({
                            "child_id": child_id, "round": rnd, "skill_id": s, "mastered": int(m),
                        })
                        for it in items_by_skill[s]:
                            p_correct = (1 - P_SLIP) if m else it.get("guess", P_GUESS)
                            response_rows.append({
                                "child_id": child_id, "round": rnd, "skill_id": s,
                                "item_id": it["id"], "correct": int(rng.random() < p_correct),
                            })
    return children, mastery_rows, response_rows


def write_csv(path: Path, rows):
    with open(path, "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=list(rows[0].keys()))
        w.writeheader()
        w.writerows(rows)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--seed", type=int, default=42)
    args = ap.parse_args()

    children, mastery, responses = simulate(args.seed)
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    write_csv(OUT_DIR / "children.csv", children)
    write_csv(OUT_DIR / "true_mastery.csv", mastery)
    write_csv(OUT_DIR / "responses.csv", responses)

    # Calibration printout
    import pandas as pd
    ch = pd.DataFrame(children)
    m = pd.DataFrame(mastery).merge(ch[["child_id", "class"]], on="child_id")
    r1 = m[m["round"] == 1]
    table = r1.pivot_table(index="class", columns="skill_id", values="mastered", aggfunc="mean")
    print(f"Children: {len(children)} | responses: {len(responses)}")
    print("Round-1 mastery rate by class (story R5, division N9):")
    print((table[["R5", "N9"]] * 100).round(0).astype(int).to_string())
    print(f"Wrote files to {OUT_DIR}")


if __name__ == "__main__":
    main()
