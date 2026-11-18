"""Build the offline bundle: everything the app needs to run without a server.

Usage (from repo root):
    python -m model.bundle        # writes app/data/bundle.json
Run this again whenever the skill graph, items, BKT params or content files change.
"""

import json
from pathlib import Path

from model.bkt import load_params
from model.graph import load_graph, load_items

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
OUT = ROOT / "app" / "data" / "bundle.json"

# Optional content files; included when present (added in later phases)
OPTIONAL = {
    "lesson_cards": "lesson_cards.json",
    "reading_pool": "reading_pool.json",
    "error_catalog": "error_catalog.json",
    "ai_content": "ai_content.json",
}


def _load(name):
    with open(DATA / name, encoding="utf-8") as f:
        return json.load(f)


def build_bundle() -> dict:
    items, _ = load_items()
    bundle = {
        "version": load_graph().raw["version"],
        "skill_graph": load_graph().raw,
        "items": list(items.values()),
        "bkt_params": load_params(),
        "activities": _load("fallback_activities.json")["activities"],
    }
    for key, fname in OPTIONAL.items():
        if (DATA / fname).exists():
            bundle[key] = _load(fname)
    return bundle


def main():
    OUT.parent.mkdir(parents=True, exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(build_bundle(), f, ensure_ascii=False, separators=(",", ":"))
    print(f"Wrote {OUT} ({OUT.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
