# Buniyaad AI (بنیاد)

**Fixing learning at the root.** An offline, Urdu-first teacher app that finds each child's foundational
learning gaps in about 10 minutes, groups the class by what each child needs, and then teaches: lesson cards
for the teacher, practice with targeted hints for the child, mastery checks, and spaced review.

## The problem
More than 90% of Pakistani children aged 6-16 are enrolled in school, but ASER 2025 found only 7% of Class 3
children can read a simple Urdu story and only 8% can do division. Teachers teach the textbook for the grade,
not the child's actual level, because they have no fast way to find out which child is missing which skill.
Gaps compound every year.

## Quick start
Windows: double-click `start.bat`. macOS/Linux: `./start.sh`.
The first run creates a virtual environment, installs dependencies, builds the data and opens
http://localhost:8000/app/. Add your Gemini key to `.env` for AI features (optional).

Then: **Settings → Load demo class**, or add children yourself. See [`docs/DEMO.md`](docs/DEMO.md) for the
3-minute demo and [`docs/PITCH.md`](docs/PITCH.md) for the pitch outline and judge Q&A.

## How it works
```
Diagnose ──► Group ──► Teach ──► Practise ──► Mastery check ──► Next skill
   ▲                                                               │
   └──────────── Re-diagnose ◄──── Spaced review of old skills ◄───┘
```

| Part | What it does | Where |
|---|---|---|
| **Skill graph** | 16 skills: Urdu reading (letters → words → sentences → paragraph → story → comprehension) and numeracy (numbers → carrying/borrowing → multiplication → division → word problems), aligned to ASER levels | `data/skill_graph.json` |
| **Adaptive diagnostic** | Picks the skill that best splits what's still unknown; passing a skill marks its prerequisites mastered, failing marks its dependents not mastered | `model/adaptive_test.py`, `app/js/engine/adaptive.js` |
| **Knowledge tracing** | Bayesian Knowledge Tracing per skill, fitted on diagnostic rounds | `model/bkt.py` |
| **Grouping** | Groups the class by each child's earliest gap per area (Teaching at the Right Level) | `model/grouping.py` |
| **Learning system** | Generated 3-option exercises at the child's current skill. Wrong options come from common errors, so each mistake gets a targeted hint. Practice → mastery check (4/5) → next skill, with spaced review at 1, 3, 7, 14 and 30 days. Reading practice uses words built from letters the child already knows | `model/practice.py`, `app/js/engine/practice.js`, `data/error_catalog.json`, `data/reading_pool.json` |
| **Lesson cards** | One per skill for group teaching: objects → pictures → symbols → quick check | `data/lesson_cards.json` |
| **Teacher app** | Offline PWA: class list, diagnostic, skill map, dashboard with groups and heatmap, practice mode, progress | `app/` |
| **Gemini (optional)** | Read-aloud scoring (auto-marks items; misread words come back in practice), group activities, notes for parents with WhatsApp share, new reading stories the teacher approves | `gemini/`, `app/js/features/ai.js` |

The diagnostic and learning engines exist in both Python and JavaScript. The app runs them on the device,
so everything except the Gemini features works with no internet. Parity tests check the two produce identical
results (same seed → same exercises).

## Results on synthetic data
From `python -m model.evaluate` (450 simulated children, 3 schools, Classes 1-5):

| Metric | Value |
|---|---|
| Items per child: adaptive vs. full test | ~16 vs. 48 |
| Skill classification accuracy: adaptive vs. full test | 0.98 vs. 0.97 |
| Earliest-gap match rate (adaptive vs. truth) | 0.91 |
| Risk AUC (children who stay stuck by round 3): adaptive vs. full-test total score | 0.75 vs. 0.77 |

**The adaptive test matches the full test's accuracy, and comes close to its predictive power, with a third
of the items.** These numbers validate the pipeline on simulated data. They are not real-world results, and
no learning gains are claimed; measuring those needs a pilot with a partner school or NGO.

## Manual setup and commands
```bash
python -m venv .venv
.venv\Scripts\activate             # Windows  (macOS/Linux: source .venv/bin/activate)
pip install -r requirements.txt
copy .env.example .env             # add GEMINI_API_KEY  (macOS/Linux: cp)

python -m data.generate_synthetic  # simulated children -> data/synthetic/
python -m model.bkt                # fit BKT -> model/artifacts/bkt_params.json
python -m model.evaluate           # metrics -> model/artifacts/evaluation.json
python -m model.demo_class         # demo class -> app/data/demo_class.json
python -m model.bundle             # offline bundle -> app/data/bundle.json (rerun after changing data/)
uvicorn api.main:app --port 8000   # app: http://localhost:8000/app/  ·  API docs: /docs
```

Gemini content tools (need a real key; **review everything before children see it**):
```bash
python -m gemini.generate_questions --skill R3 --n 10   # more diagnostic items -> data/generated/
python -m gemini.pregenerate --stories 4               # activities + stories -> data/ai_content.json
python -m model.bundle                                 # pack reviewed content into the offline app
```

## Tests
```bash
python -m tests.test_parity             # JS diagnostic engine matches Python (needs Node 18+)
python -m tests.test_practice_parity    # JS learning engine generates identical exercises
# browser tests (need Playwright: pip install playwright && playwright install chromium)
uvicorn api.main:app --port 8000
python -m tests.e2e_app                 # diagnostic, dashboard, learning loop, offline reload
GEMINI_FAKE=1 uvicorn api.main:app --port 8000   # canned AI responses marked [TEST]: tests only
python -m tests.e2e_ai                  # read-aloud scoring, AI activities, parent notes, stories
```

## API
| Method | Endpoint | Needs Gemini | Purpose |
|---|---|---|---|
| GET | `/health` | No | Status and Gemini config |
| GET | `/bundle` | No | Everything the offline app needs |
| POST | `/diagnose/next` | No | Send responses so far, get the next item or the final result |
| POST | `/groups` | No | Diagnose a class from recorded responses and group by earliest gap |
| POST | `/practice/session` | No | Practice session or mastery check (same seed = same items as the app) |
| POST | `/practice/finish` | No | Update mastery after a practice session |
| POST | `/practice/check` | No | Score a mastery check (pass = 4 of 5) |
| GET | `/lesson-card/{skill}` | No | Teacher lesson card for a skill |
| POST | `/ai/recommendations` | Optional | Activities for a group's skill (offline fallback without a key) |
| POST | `/ai/summary` | Yes | Urdu note for the teacher or parents |
| POST | `/ai/reading-score` | Yes | Score a recording of a child reading aloud |
| POST | `/ai/story` | Yes | New leveled story with questions (teacher approves before use) |

## Project structure
```
app/         offline teacher PWA, plain JS, no build step (see app/README.md)
api/         FastAPI backend; also serves the app at /app/
data/        skill graph, question bank, lesson cards, reading pool, error catalog, synthetic data generator
model/       graph, BKT, adaptive diagnostic, grouping, learning system, evaluation, demo class, bundle builder
gemini/      Gemini client, prompts, cache, services, question generator, pregeneration, test-only fake
tests/       parity tests (Python vs JS) and browser end-to-end tests
docs/        demo script, pitch outline, roadmap
```

## Important notes
- **Urdu review:** a fluent speaker should review all seed content, and every Gemini-generated question,
  activity or story before children see it. The app only shows AI stories the teacher has approved.
- **Privacy:** data stays on the teacher's device. Read-aloud audio goes to Gemini only when the teacher records
  it. The demo uses simulated children; a real deployment needs school and parent consent.
- **Gemini model:** set `GEMINI_MODEL` in `.env`; check AI Studio for the latest Flash model name.
- **Test mode:** `GEMINI_FAKE=1` returns canned responses marked `[TEST]`. Never use it for a demo.

## Roadmap
See [`docs/ROADMAP.md`](docs/ROADMAP.md): pilot → English and Sindhi → Classes 6-10 → university tier.
