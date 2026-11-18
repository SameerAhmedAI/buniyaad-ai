"""Evaluate the adaptive diagnostic and the risk predictor on synthetic data.

Reports:
1. Efficiency: items needed by the adaptive test vs. the full test, and accuracy of each against
   the true (simulated) mastery.
2. Root-gap accuracy: how often the adaptive test finds the child's true earliest gap per domain.
3. Risk prediction: AUC for predicting which children stay stuck on their earliest gap by round 3,
   from the round-1 diagnostic only,
   compared with a baseline using only the total test score.

All numbers are pipeline validation on simulated data, not real-world results.

Usage (from repo root):
    python -m model.evaluate
"""

import json
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import cross_val_predict
from sklearn.metrics import roc_auc_score

from model.adaptive_test import AdaptiveDiagnostic
from model.graph import load_graph
from model.grouping import primary_gaps

SYNTH = Path(__file__).resolve().parent.parent / "data" / "synthetic"
ARTIFACTS = Path(__file__).resolve().parent / "artifacts"


def run_adaptive(child_resp: dict, child_class: int):
    d = AdaptiveDiagnostic(child_class=child_class)
    while True:
        item = d.next_item()
        if item is None:
            break
        d.record(item["id"], child_resp[item["id"]])
    return d.result()


def main():
    g = load_graph()
    children = pd.read_csv(SYNTH / "children.csv")
    truth = pd.read_csv(SYNTH / "true_mastery.csv")
    resp = pd.read_csv(SYNTH / "responses.csv")

    r1 = resp[resp["round"] == 1]
    t1 = truth[truth["round"] == 1].pivot(index="child_id", columns="skill_id", values="mastered")
    t3 = truth[truth["round"] == 3].pivot(index="child_id", columns="skill_id", values="mastered")
    resp_by_child = {cid: dict(zip(df["item_id"], df["correct"])) for cid, df in r1.groupby("child_id")}
    full_test = r1.groupby(["child_id", "skill_id"])["correct"].sum().unstack() >= 2
    n_full_items = r1.groupby("child_id").size().iloc[0]

    rows, feats = [], []
    for rec in children.to_dict("records"):
        cid = rec["child_id"]
        res = run_adaptive(resp_by_child[cid], rec["class"])
        mastered = set(res.mastered)
        true_m = {s for s in g.ids if t1.loc[cid, s] == 1}
        adaptive_acc = np.mean([(s in mastered) == (s in true_m) for s in g.ids])
        full_acc = np.mean([bool(full_test.loc[cid, s]) == (s in true_m) for s in g.ids])

        pred_gaps = primary_gaps(res.root_gaps)
        true_gaps = primary_gaps(g.root_gaps(true_m))
        gap_match = np.mean([pred_gaps.get(d) == true_gaps.get(d) for d in g.raw["domains"]])

        rows.append({
            "child_id": cid, "items": res.items_used,
            "adaptive_acc": adaptive_acc, "full_acc": full_acc, "gap_match": gap_match,
        })
        feats.append({"child_id": cid, **{f"m_{s}": int(s in mastered) for s in g.ids}})

    ev = pd.DataFrame(rows)

    # ---- risk prediction -------------------------------------------------------------------
    cls = children.set_index("child_id")["class"]
    # Label: "stuck" - the child's earliest true gap (per domain) at round 1 is still not mastered at round 3.
    # This is what a teacher needs flagged: children who will not catch up without extra help.
    def stuck(cid):
        m1 = {s for s in g.ids if t1.loc[cid, s] == 1}
        gaps = primary_gaps(g.root_gaps(m1)).values()
        return int(any(t3.loc[cid, s] == 0 for s in gaps))
    y = np.array([stuck(cid) for cid in children["child_id"]])
    X_graph = pd.DataFrame(feats).set_index("child_id").loc[children["child_id"]].copy()
    X_graph["class"] = cls.loc[children["child_id"]].values
    total = r1.groupby("child_id")["correct"].sum().loc[children["child_id"]]
    X_base = pd.DataFrame({"total_score": total.values, "class": cls.loc[children["child_id"]].values})

    lr = LogisticRegression(max_iter=1000)
    p_graph = cross_val_predict(lr, X_graph, y, cv=5, method="predict_proba")[:, 1]
    p_base = cross_val_predict(lr, X_base, y, cv=5, method="predict_proba")[:, 1]
    auc_graph, auc_base = roc_auc_score(y, p_graph), roc_auc_score(y, p_base)

    summary = {
        "children": int(len(ev)),
        "full_test_items": int(n_full_items),
        "adaptive_items_mean": round(float(ev["items"].mean()), 1),
        "adaptive_items_p90": int(ev["items"].quantile(0.9)),
        "adaptive_accuracy_vs_truth": round(float(ev["adaptive_acc"].mean()), 3),
        "full_test_accuracy_vs_truth": round(float(ev["full_acc"].mean()), 3),
        "root_gap_match_rate": round(float(ev["gap_match"].mean()), 3),
        "risk_label_rate": round(float(y.mean()), 3),
        "risk_auc_skill_graph": round(float(auc_graph), 3),
        "risk_auc_total_score_baseline": round(float(auc_base), 3),
        "note": "Pipeline validation on synthetic data. Not a real-world result.",
    }
    ARTIFACTS.mkdir(parents=True, exist_ok=True)
    with open(ARTIFACTS / "evaluation.json", "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2)
    for k, v in summary.items():
        print(f"{k:<32} {v}")


if __name__ == "__main__":
    main()
