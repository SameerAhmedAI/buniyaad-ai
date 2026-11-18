"""Buniyaad AI backend.

Run (from repo root):
    uvicorn api.main:app --reload --port 8000
Teacher app at http://localhost:8000/app/  ·  API docs at http://localhost:8000/docs

The diagnostic, grouping and offline bundle endpoints work without Gemini.
The AI endpoints (recommendations, summaries, reading score) use Gemini when GEMINI_API_KEY is set;
recommendations fall back to offline activities when it isn't.
"""

import json
from pathlib import Path

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from gemini import client as gemini_client
from gemini import services
from model.adaptive_test import next_step, run_from_responses
from model.bundle import build_bundle
from model.graph import load_graph, load_items
from model.grouping import group_class
from model import practice as learning

ROOT = Path(__file__).resolve().parent.parent

app = FastAPI(title="Buniyaad AI", version="0.1.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])


# ---- schemas ---------------------------------------------------------------------------------
class Response(BaseModel):
    item_id: str
    correct: bool


class DiagnoseRequest(BaseModel):
    child_class: int | None = Field(None, ge=1, le=10)
    responses: list[Response] = []


class ChildResponses(BaseModel):
    child_id: str
    name: str = ""
    child_class: int | None = None
    responses: list[Response]


class GroupRequest(BaseModel):
    children: list[ChildResponses]


class RecommendRequest(BaseModel):
    skill_id: str
    group_size: int = Field(10, ge=1, le=100)
    class_level: int = Field(3, ge=1, le=10)


class SummaryRequest(BaseModel):
    child_name: str
    child_class: int
    mastered: list[str]
    gaps: list[str]
    audience: str = Field("teacher", pattern="^(teacher|parent)$")


def _result_dict(res):
    g = load_graph()
    return {
        "mastered": res.mastered,
        "not_mastered": res.not_mastered,
        "root_gaps": res.root_gaps,
        "root_gaps_named": [{"id": s, "name_en": g.skills[s]["name_en"], "name_ur": g.skills[s]["name_ur"]} for s in res.root_gaps],
        "items_used": res.items_used,
        "posteriors": res.posteriors,
    }


def _validate(responses):
    items, _ = load_items()
    for r in responses:
        if r.item_id not in items:
            raise HTTPException(400, f"Unknown item_id: {r.item_id}")


# ---- core (offline-capable) ------------------------------------------------------------------
@app.get("/health")
def health():
    return {
        "status": "ok",
        "gemini_configured": gemini_client.is_configured(),
        "gemini_fake": gemini_client.fake_mode(),
        "gemini_model": gemini_client.model_name(),
    }


@app.get("/skills")
def skills():
    return load_graph().raw


@app.get("/items")
def items():
    all_items, _ = load_items()
    return list(all_items.values())


@app.get("/bundle")
def bundle():
    """Everything the offline app needs in one download (same as app/data/bundle.json)."""
    return build_bundle()


@app.post("/diagnose/next")
def diagnose_next(req: DiagnoseRequest):
    """Send all responses so far; get the next item to ask, or the final result when done."""
    _validate(req.responses)
    item, res = next_step([r.model_dump() for r in req.responses], req.child_class)
    return {"done": item is None, "next_item": item, "result": _result_dict(res)}


@app.post("/groups")
def groups(req: GroupRequest):
    """Diagnose every child from their recorded responses and group the class by earliest gap."""
    children = []
    for ch in req.children:
        _validate(ch.responses)
        res = run_from_responses([r.model_dump() for r in ch.responses], ch.child_class)
        children.append({"child_id": ch.child_id, "name": ch.name, "root_gaps": res.root_gaps})
    return {"groups": group_class(children), "children": children}


# ---- learning system (offline-capable) -------------------------------------------------------
class SessionRequest(BaseModel):
    skill_id: str
    seed: int = Field(..., ge=0, le=4294967295)
    mode: str = Field("practice", pattern="^(practice|check)$")
    review_skills: list[str] = []
    known_letters: list[str] = []


class Answer(BaseModel):
    correct: bool
    kind: str = "mcq"
    review: bool = False


class CheckRequest(BaseModel):
    answers: list[Answer]


class FinishRequest(BaseModel):
    p: float = Field(learning.PRACTICE_PRIOR, ge=0, le=1)
    answers: list[Answer]


@app.post("/practice/session")
def practice_session(req: SessionRequest):
    """Generate a practice session (8 items) or mastery check (5 items). Same seed = same items as the app."""
    g = load_graph()
    for s in [req.skill_id, *req.review_skills]:
        if s not in g.skills:
            raise HTTPException(404, f"Unknown skill_id: {s}")
    pool, _ = learning.load_content()
    return {"items": learning.build_session(req.skill_id, req.seed, req.mode, req.review_skills, req.known_letters, pool)}


@app.post("/practice/finish")
def practice_finish(req: FinishRequest):
    p = learning.finish_practice(req.p, [a.model_dump() for a in req.answers])
    return {"p": p, "ready_for_check": p >= learning.READY_FOR_CHECK}


@app.post("/practice/check")
def practice_check(req: CheckRequest):
    passed, p = learning.check_passed([a.model_dump() for a in req.answers])
    return {"passed": passed, "p": p}


@app.get("/lesson-card/{skill_id}")
def lesson_card(skill_id: str):
    with open(ROOT / "data" / "lesson_cards.json", encoding="utf-8") as f:
        cards = json.load(f)["cards"]
    if skill_id not in cards:
        raise HTTPException(404, f"No lesson card for {skill_id}")
    return {"skill_id": skill_id, **cards[skill_id]}


# ---- Gemini-powered --------------------------------------------------------------------------
@app.post("/ai/recommendations")
def recommendations(req: RecommendRequest):
    try:
        return services.recommend_activities(req.skill_id, req.group_size, req.class_level)
    except KeyError:
        raise HTTPException(404, f"Unknown skill_id: {req.skill_id}")


@app.post("/ai/summary")
def summary(req: SummaryRequest):
    if not gemini_client.is_configured():
        raise HTTPException(503, "Gemini not configured. Set GEMINI_API_KEY in .env")
    try:
        return services.child_summary(req.child_name, req.child_class, req.mastered, req.gaps, req.audience)
    except Exception as e:
        raise HTTPException(502, f"Gemini error: {str(e)[:200]}")


class StoryRequest(BaseModel):
    level: str = Field("story", pattern="^(paragraph|story)$")
    topic: str = Field("kindness and helping others", max_length=120)
    avoid: list[str] = []


@app.post("/ai/story")
def story(req: StoryRequest):
    """New leveled reading text with questions, for reading practice. Must be reviewed before classroom use."""
    if not gemini_client.is_configured():
        raise HTTPException(503, "Gemini not configured. Set GEMINI_API_KEY in .env")
    try:
        return services.generate_story(req.level, req.topic, req.avoid)
    except Exception as e:
        raise HTTPException(502, f"Gemini error: {str(e)[:200]}")


@app.post("/ai/reading-score")
async def reading_score(audio: UploadFile = File(...), expected_text: str = Form(...)):
    """Upload a recording of a child reading aloud; returns words read correctly and errors."""
    if not gemini_client.is_configured():
        raise HTTPException(503, "Gemini not configured. Set GEMINI_API_KEY in .env")
    data = await audio.read()
    if len(data) > 15 * 1024 * 1024:
        raise HTTPException(413, "Audio too large (max 15 MB)")
    mime = audio.content_type or "audio/webm"
    try:
        return services.score_reading(data, mime, expected_text)
    except Exception as e:
        raise HTTPException(502, f"Gemini error: {str(e)[:200]}")


# ---- teacher app (static PWA) ----------------------------------------------------------------
@app.get("/", include_in_schema=False)
def root():
    return RedirectResponse("/app/")


app.mount("/app", StaticFiles(directory=ROOT / "app", html=True), name="app")
