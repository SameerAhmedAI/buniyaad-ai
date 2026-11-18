"""Generate new Urdu question items with Gemini for review.

Writes to data/generated/questions_<SKILL>.json with "reviewed": false on every item.
A fluent Urdu speaker must review each item and set reviewed=true before merging it into
data/question_bank.json.

Usage (from repo root):
    python -m gemini.generate_questions --skill R3 --n 10
    python -m gemini.generate_questions --all --n 5
"""

import argparse
import json
from pathlib import Path

from gemini.services import generate_questions
from model.graph import load_graph

OUT = Path(__file__).resolve().parent.parent / "data" / "generated"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--skill", help="Skill id, e.g. R3")
    ap.add_argument("--all", action="store_true", help="Generate for every skill")
    ap.add_argument("--n", type=int, default=10)
    args = ap.parse_args()

    g = load_graph()
    skills = g.ids if args.all else [args.skill]
    if not skills or skills == [None]:
        ap.error("Pass --skill <ID> or --all")

    OUT.mkdir(parents=True, exist_ok=True)
    for sid in skills:
        items = generate_questions(sid, args.n)
        path = OUT / f"questions_{sid}.json"
        with open(path, "w", encoding="utf-8") as f:
            json.dump({"skill_id": sid, "items": items}, f, ensure_ascii=False, indent=2)
        print(f"{sid}: {len(items)} items -> {path}")


if __name__ == "__main__":
    main()
