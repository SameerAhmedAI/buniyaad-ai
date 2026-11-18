"""Bayesian Knowledge Tracing (BKT), one model per skill.

Data structure: each child-skill pair is a sequence of diagnostic rounds; each round holds several
item responses. Within a round the child's knowledge state is fixed; learning (the transition from
not-mastered to mastered) happens between rounds.

Parameters per skill:
    p_init  - probability the skill is mastered at the first round
    p_learn - probability of learning it between rounds
    p_slip  - probability of a wrong answer despite mastery
    p_guess - probability of a right answer without mastery

Usage (from repo root):
    python -m model.bkt            # fits on data/synthetic and writes model/artifacts/bkt_params.json
"""

import json
from pathlib import Path

import numpy as np
import pandas as pd
from scipy.optimize import minimize

ARTIFACTS = Path(__file__).resolve().parent / "artifacts"
PARAMS_PATH = ARTIFACTS / "bkt_params.json"
SYNTH = Path(__file__).resolve().parent.parent / "data" / "synthetic"

DEFAULT_PARAMS = {"p_init": 0.4, "p_learn": 0.15, "p_slip": 0.1, "p_guess": 0.15}
BOUNDS = [(0.01, 0.99), (0.01, 0.6), (0.01, 0.3), (0.01, 0.3)]  # guess/slip capped for identifiability


def update_posterior(p_mastered: float, correct: bool, p_slip: float, p_guess: float) -> float:
    """Bayes update of P(mastered) after one response."""
    if correct:
        num = p_mastered * (1 - p_slip)
        den = num + (1 - p_mastered) * p_guess
    else:
        num = p_mastered * p_slip
        den = num + (1 - p_mastered) * (1 - p_guess)
    return num / den if den > 0 else p_mastered


def to_tensor(df: pd.DataFrame, n_rounds: int, n_items: int):
    """Turn long-format responses for ONE skill into an array (sequences, rounds, items), -1 = missing."""
    df = df.copy()
    df["item_idx"] = df.groupby(["child_id", "round"]).cumcount()
    keys = df["child_id"].unique()
    index = {k: i for i, k in enumerate(keys)}
    arr = -np.ones((len(keys), n_rounds, n_items), dtype=np.int8)
    rows = df["child_id"].map(index).to_numpy()
    arr[rows, df["round"].to_numpy() - 1, df["item_idx"].to_numpy()] = df["correct"].to_numpy()
    return arr, keys


def forward(arr: np.ndarray, p_init, p_learn, p_slip, p_guess):
    """Vectorized forward pass. Returns (log-likelihood, posterior after each round)."""
    n, R, _ = arr.shape
    p = np.full(n, p_init)
    ll = 0.0
    posts = np.zeros((n, R))
    for r in range(R):
        obs = arr[:, r, :]
        like_m = np.where(obs == 1, 1 - p_slip, np.where(obs == 0, p_slip, 1.0)).prod(axis=1)
        like_n = np.where(obs == 1, p_guess, np.where(obs == 0, 1 - p_guess, 1.0)).prod(axis=1)
        evidence = p * like_m + (1 - p) * like_n
        ll += np.log(np.clip(evidence, 1e-12, None)).sum()
        p = p * like_m / np.clip(evidence, 1e-12, None)
        posts[:, r] = p
        p = p + (1 - p) * p_learn
    return ll, posts


def fit_skill(arr: np.ndarray):
    def nll(x):
        return -forward(arr, *x)[0]

    x0 = [DEFAULT_PARAMS[k] for k in ("p_init", "p_learn", "p_slip", "p_guess")]
    res = minimize(nll, x0, bounds=BOUNDS, method="L-BFGS-B")
    p_init, p_learn, p_slip, p_guess = res.x
    return {
        "p_init": round(float(p_init), 4), "p_learn": round(float(p_learn), 4),
        "p_slip": round(float(p_slip), 4), "p_guess": round(float(p_guess), 4),
        "neg_log_likelihood": round(float(res.fun), 2), "n_sequences": int(arr.shape[0]),
    }


def fit_all(responses: pd.DataFrame):
    n_rounds = int(responses["round"].max())
    n_items = int(responses.groupby(["child_id", "round", "skill_id"]).size().max())
    params = {}
    for sid, df in responses.groupby("skill_id"):
        arr, _ = to_tensor(df, n_rounds, n_items)
        params[sid] = fit_skill(arr)
    return params


def load_params():
    if PARAMS_PATH.exists():
        with open(PARAMS_PATH, encoding="utf-8") as f:
            return json.load(f)
    return {}


def get_params(params: dict, sid: str):
    return params.get(sid, DEFAULT_PARAMS)


def main():
    responses = pd.read_csv(SYNTH / "responses.csv")
    params = fit_all(responses)
    ARTIFACTS.mkdir(parents=True, exist_ok=True)
    with open(PARAMS_PATH, "w", encoding="utf-8") as f:
        json.dump(params, f, indent=2)
    print(f"{'skill':<5} {'init':>6} {'learn':>6} {'slip':>6} {'guess':>6}")
    for sid, p in params.items():
        print(f"{sid:<5} {p['p_init']:>6.2f} {p['p_learn']:>6.2f} {p['p_slip']:>6.2f} {p['p_guess']:>6.2f}")
    print(f"Wrote {PARAMS_PATH}")


if __name__ == "__main__":
    main()
