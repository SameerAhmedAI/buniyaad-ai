"""High-level Gemini features used by the API. Each falls back gracefully when Gemini is unavailable."""

import json
from pathlib import Path

from gemini import client
from gemini.prompts import (
    question_generation_prompt, reading_score_prompt, recommendations_prompt, story_prompt, summary_prompt,
)
from model.graph import load_graph, load_items

FALLBACK_PATH = Path(__file__).resolve().parent.parent / "data" / "fallback_activities.json"


def _fallback_activity(skill_id: str):
    with open(FALLBACK_PATH, encoding="utf-8") as f:
        act = json.load(f)["activities"].get(skill_id)
    return {"skill_id": skill_id, "activities": [act] if act else [], "source": "offline_fallback"}


def recommend_activities(skill_id: str, group_size: int, class_level: int):
    g = load_graph()
    if skill_id not in g.skills:
        raise KeyError(skill_id)
    if not client.is_configured():
        return _fallback_activity(skill_id)
    skill = g.skills[skill_id]
    prereqs = [g.skills[s]["name_en"] for s in g.order if s in g.ancestors(skill_id)]
    try:
        data = client.generate_json(recommendations_prompt(skill, group_size, class_level, prereqs))
        data["source"] = "gemini"
        return data
    except Exception as e:  # network down, quota, malformed output
        out = _fallback_activity(skill_id)
        out["error"] = str(e)[:200]
        return out


def child_summary(child_name: str, child_class: int, mastered: list, gaps: list, audience: str = "teacher"):
    g = load_graph()
    names = lambda ids: [g.skills[s]["name_en"] for s in ids if s in g.skills]
    prompt = summary_prompt(child_name, child_class, names(mastered), names(gaps), audience)
    return client.generate_json(prompt, temperature=0.5)


def score_reading(audio_bytes: bytes, mime_type: str, expected_text: str):
    return client.generate_json_with_audio(reading_score_prompt(expected_text), audio_bytes, mime_type)


def generate_questions(skill_id: str, n: int = 10):
    g = load_graph()
    _, by_skill = load_items()
    fields = ("format", "instruction_ur", "instruction_en", "helper_ur", "helper_en", "text", "stimulus", "options", "answer")
    examples = [{k: it[k] for k in fields if k in it} for it in by_skill.get(skill_id, [])]
    data = client.generate_json(question_generation_prompt(g.skills[skill_id], examples, n), temperature=0.8, use_cache=False)
    items = []
    for it in data.get("items", []):
        fmt = it.get("format")
        if fmt == "choice" and (len(it.get("options", [])) != 4 or it.get("answer") not in it.get("options", [])):
            continue  # drop malformed choice items
        if fmt not in ("choice", "number", "read_aloud"):
            continue
        it["guess"] = {"choice": 0.25, "number": 0.02}.get(fmt)
        if it["guess"] is None:
            it.pop("guess")
        items.append(it)
    for i, it in enumerate(items, 1):
        it["id"] = f"{skill_id}-G{i:02d}"
        it["skill_id"] = skill_id
        it["reviewed"] = False
    return items


def generate_story(level: str = "story", topic: str = "kindness and helping others", avoid=()):
    """New leveled reading text with questions. level: 'paragraph' (R4) or 'story' (R5/R6)."""
    data = client.generate_json(story_prompt(level, topic, list(avoid)), temperature=0.9, use_cache=False)
    qs = [q for q in data.get("questions", []) if q.get("question") and q.get("answer") and len(q.get("distractors", [])) >= 2]
    if not data.get("text") or not qs:
        raise ValueError("Gemini returned an incomplete story")
    return {"text": data["text"], "questions": qs, "level": level, "source": "gemini", "reviewed": False}
