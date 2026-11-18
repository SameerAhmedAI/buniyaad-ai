"""Pre-generate AI content while online so the offline demo has it: activities for every skill and new stories.

Writes data/ai_content.json, which `python -m model.bundle` packs into the app.
REVIEW EVERYTHING before using it with children: set "reviewed": true on each piece you've checked.
The app only shows unreviewed content to the teacher, marked as "needs review".

Usage (from repo root, needs GEMINI_API_KEY):
    python -m gemini.pregenerate --stories 4
"""

import argparse
import json
from pathlib import Path

from gemini import client
from gemini.services import generate_story, recommend_activities
from model.graph import load_graph

OUT = Path(__file__).resolve().parent.parent / "data" / "ai_content.json"
TOPICS = ["helping a friend", "a day at the bazaar", "looking after animals", "a rainy day in the village", "sharing food", "planting a tree"]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--stories", type=int, default=4)
    ap.add_argument("--class-level", type=int, default=3)
    ap.add_argument("--group-size", type=int, default=10)
    args = ap.parse_args()
    if not client.is_configured() or client.fake_mode():
        raise SystemExit("Set a real GEMINI_API_KEY in .env first (fake mode is not allowed here).")

    content = json.loads(OUT.read_text(encoding="utf-8")) if OUT.exists() else {"activities": {}, "stories": []}
    g = load_graph()
    for sid in g.ids:
        res = recommend_activities(sid, args.group_size, args.class_level)
        if res.get("source") == "gemini":
            content["activities"][sid] = {"activities": res["activities"], "reviewed": False}
            print(f"{sid}: {len(res['activities'])} activities")
        else:
            print(f"{sid}: skipped ({res.get('error', 'fallback')})")
    for i in range(args.stories):
        try:
            st = generate_story("story", TOPICS[i % len(TOPICS)], [s["text"][:40] for s in content["stories"]])
            st["id"] = f"AI{len(content['stories']) + 1}"
            content["stories"].append(st)
            print(f"story {st['id']}: {st['text'][:50]}...")
        except Exception as e:
            print(f"story failed: {e}")
    OUT.write_text(json.dumps(content, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Wrote {OUT}. Review it, then run: python -m model.bundle")


if __name__ == "__main__":
    main()
