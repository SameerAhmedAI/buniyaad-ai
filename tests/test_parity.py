"""Check that the JS engine (app/js/engine) behaves exactly like the Python engine.

Usage (from repo root, needs Node 18+):
    python -m tests.test_parity
"""

import json
import subprocess
import sys
import tempfile
from pathlib import Path

import pandas as pd

from model.adaptive_test import AdaptiveDiagnostic
from model.bundle import OUT as BUNDLE_PATH, main as build_bundle
from model.grouping import group_class

ROOT = Path(__file__).resolve().parent.parent
SYNTH = ROOT / "data" / "synthetic"


def make_cases(n=200):
    children = pd.read_csv(SYNTH / "children.csv").head(n)
    resp = pd.read_csv(SYNTH / "responses.csv")
    r1 = resp[resp["round"] == 1]
    oracle_by_child = {cid: {k: bool(v) for k, v in zip(df["item_id"], df["correct"])} for cid, df in r1.groupby("child_id")}
    cases, kids = [], []
    for rec in children.to_dict("records"):
        oracle = oracle_by_child[rec["child_id"]]
        d = AdaptiveDiagnostic(child_class=int(rec["class"]))
        asked = []
        while (it := d.next_item()) is not None:
            asked.append(it["id"])
            d.record(it["id"], oracle[it["id"]])
        res = d.result()
        cases.append({
            "child_id": rec["child_id"], "child_class": int(rec["class"]), "oracle": oracle,
            "asked": asked, "result": {"mastered": res.mastered, "root_gaps": res.root_gaps},
        })
        kids.append({"child_id": rec["child_id"], "name": rec["child_id"], "root_gaps": res.root_gaps})
    return {"cases": cases, "groups": group_class(kids)}


def main():
    build_bundle()
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as f:
        json.dump(make_cases(), f, ensure_ascii=False)
        cases_path = f.name
    out = subprocess.run(["node", str(ROOT / "tests" / "parity.mjs"), str(BUNDLE_PATH), cases_path], capture_output=True, text=True)
    print(out.stdout.strip() or out.stderr.strip())
    if out.returncode != 0:
        print(out.stderr.strip())
        sys.exit(1)
    print("Parity OK: JS engine matches Python.")


if __name__ == "__main__":
    main()
