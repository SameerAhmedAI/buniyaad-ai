"""Check that the JS learning engine generates exactly the same exercises and mastery decisions as Python.

Usage (from repo root, needs Node 18+):
    python -m tests.test_practice_parity
"""

import json
import subprocess
import sys
import tempfile
from pathlib import Path

from model.graph import load_graph
from model.practice import build_session, check_passed, finish_practice, load_content, schedule_review

ROOT = Path(__file__).resolve().parent.parent


def main():
    pool, _ = load_content()
    g = load_graph()
    known_sets = [[], ["ا", "ب", "م", "ن", "ر"], list(pool["letters"]["teaching_order"])]
    cases = []
    for sid in g.ids:
        for seed in (1, 7, 42, 1234567, 4294967295):
            for mode in ("practice", "check"):
                for known in known_sets if sid in ("R1", "R2") else [[]]:
                    for focus in ([], ["کتاب", "پانی", "نہیں-ہے"]) if sid == "R2" else [[]]:
                        cases.append({"skill": sid, "seed": seed, "mode": mode, "review": ["N2", "R2"] if mode == "practice" else [], "known": known, "focus": focus})
    mastery = []
    for i in range(30):
        answers = [{"kind": "mcq" if (i + j) % 4 else "read_aloud", "correct": (i * 7 + j * 3) % 5 != 0, "review": j == 2} for j in range(5)]
        entry = None if i % 3 == 0 else {"idx": i % 5, "due": 0, "lapses": i % 2}
        mastery.append({"p": 0.1 + 0.025 * i, "answers": answers, "entry": entry, "correct": i % 2 == 0})

    py_sessions = [build_session(c["skill"], c["seed"], c["mode"], c["review"], c["known"], pool, c["focus"]) for c in cases]
    py_mastery = [{
        "finish": finish_practice(m["p"], m["answers"]),
        "check": list(check_passed(m["answers"])),
        "sched": list(schedule_review(m["entry"], m["correct"], 1700000000000)),
    } for m in mastery]

    with tempfile.TemporaryDirectory() as d:
        pool_path, spec_path = Path(d) / "pool.json", Path(d) / "spec.json"
        pool_path.write_text(json.dumps(pool, ensure_ascii=False), encoding="utf-8")
        spec_path.write_text(json.dumps({"cases": cases, "mastery": mastery}, ensure_ascii=False), encoding="utf-8")
        out = subprocess.run(["node", str(ROOT / "tests" / "practice_parity.mjs"), str(pool_path), str(spec_path)], capture_output=True, text=True, encoding="utf-8")
    if out.returncode != 0:
        print(out.stderr)
        sys.exit(1)
    js = json.loads(out.stdout)

    bad = 0
    for c, a, b in zip(cases, py_sessions, js["sessions"]):
        if json.dumps(a, sort_keys=True, ensure_ascii=False) != json.dumps(b, sort_keys=True, ensure_ascii=False):
            bad += 1
            if bad <= 3:
                print("SESSION MISMATCH", c["skill"], c["seed"], c["mode"])
                for x, y in zip(a, b):
                    if x != y:
                        print(" py:", json.dumps(x, ensure_ascii=False, sort_keys=True)[:300])
                        print(" js:", json.dumps(y, ensure_ascii=False, sort_keys=True)[:300])
                        break
    for a, b in zip(py_mastery, js["mastery"]):
        if abs(a["finish"] - b["finish"]) > 1e-12 or a["check"][0] != b["check"][0] or abs(a["check"][1] - b["check"][1]) > 1e-12 or a["sched"] != b["sched"]:
            bad += 1
            print("MASTERY MISMATCH", a, b)
    print(f"{len(cases)} sessions, {sum(len(s) for s in py_sessions)} items, {len(mastery)} mastery cases, mismatches: {bad}")
    if bad:
        sys.exit(1)
    print("Practice parity OK: JS learning engine matches Python.")


if __name__ == "__main__":
    main()
