# 🚀 Buniyaad AI (بنیاد) - Offline, Urdu-First Foundational Learning Diagnostic & Tutor

Buniyaad is an offline, **Urdu-first Progressive Web App** for primary schools in Pakistan that finds each child's foundational gaps in **Urdu reading** and **maths** in about 10 minutes, groups the class by what each child needs, and then teaches to the gap with **lesson cards**, **mistake-specific practice hints**, **mastery checks**, and **spaced review**. Everything core runs on a single phone with no internet; **Google Gemini** adds optional features (read-aloud scoring, activities, progress notes, stories) when a connection is available. *"Buniyaad" (بنیاد) means "foundation" in Urdu.*


## ❗ The Problem

Pakistan has largely solved getting children into school, but not getting them to learn:

- More than **90%** of children aged 6-16 are enrolled (ASER Pakistan 2025).
- Only **7%** of Class 3 children can read a simple Urdu or Sindhi story, and only **8%** can do division (ASER Pakistan 2025).
- **77%** of 10-year-olds cannot read and understand a simple text (Pakistan Institute of Education, *Public Financing in Education 2025-26*).

Teachers teach the textbook for the grade, not the child's actual level, because they have no fast way to find out which child is missing which skill. Gaps compound every year. Buniyaad finds the exact gap and teaches to it.

---

## 🏗️ System Architecture & Workflow

Buniyaad has two roles on a shared device, with no accounts (an optional teacher PIN protects the teacher area):

1. **Teachers:** Manage the class list, run or assign diagnostics, view the class dashboard (mastery per skill, groups, children needing attention, heatmap), open group pages with lesson cards, assign retests or practice to a child, group, or whole class, and export/import backups. An optional **teacher PIN** keeps students out of the teacher area.
2. **Students:** Pick their name on the welcome screen, see a personal dashboard (progress ring, stars), complete **My tasks** sent by the teacher (🔔 badge, auto-completed on finish), take the diagnostic, and practise their gaps. Students can only open their own pages and have no Undo during tests.

### 🔄 Diagnose → Teach → Practise Loop (Workflow)

```mermaid
graph TD
    T([Teacher]) -->|Adds children / assigns retest| App[PWA Screens]
    App -->|Answers so far| Engine[JS Engine: Adaptive Test + BKT]
    Engine -->|Next item or final result| App
    Engine -->|Skill map per child| DB[(IndexedDB)]
    DB -->|Earliest gap per area| Groups[Class Grouping]
    Groups -->|Lesson card + common mistakes| T
    T -->|Assigns practice| S([Student])
    S -->|Practice session: 8 questions| Engine
    Engine -->|Wrong answer| Hint[Mistake-Specific Hint]
    Engine -->|P >= 0.85| Check[Mastery Check: 5 questions, 4 to pass]
    Check -->|Pass| Next[Next Skill Unlocked]
    Check -->|Fail| S
    Next -->|1, 3, 7, 14, 30 days| Review[Spaced Review]
    Review -->|2 failed reviews| S
    App -.->|AI features only, online| API[FastAPI Server]
    API -.-> Gemini[Google Gemini]
```

### 🧠 Skill Graph & Adaptive Diagnostic

16 foundational skills (6 reading, 10 numeracy) aligned to ASER levels. An arrow means "learn this first".

```mermaid
flowchart LR
  subgraph Reading["Urdu reading"]
    R1 --> R2 --> R3 --> R4 --> R5 --> R6
  end
  subgraph Numeracy
    N1 --> N2 --> N3
    N2 --> N4 --> N5 --> N8 --> N9
    N2 --> N6 --> N7 --> N9
    N4 --> N6
    N7 --> N10
  end
  R3 -. "reading needed for maths" .-> N10
```

- **Graph bisection:** The test picks the skill that splits unresolved skills best. Passing a skill resolves its prerequisites as mastered; failing resolves its dependents as not mastered.
- **Bayesian updates:** P(mastered) starts at 0.5 and updates after each answer using the item's guess chance and the skill's fitted slip rate. A skill resolves at P ≥ 0.95, P ≤ 0.05, or after 3 items.
- **Stateless engine:** It rebuilds from the list of answers, so a closed tab resumes exactly where it stopped.
- **Answer formats:** `choice` (tap 1 of 4), `number` (on-screen number pad), and `read_aloud` (listener marks ✓/✗, or Gemini scores the mic). Wrong options are built from common mistakes such as reversed digits and look-alike letters.

### 📈 Results on Simulated Data (`python -m model.evaluate`)

| **Metric** | **Value** |
| :--- | :--- |
| Questions per child (adaptive vs. full test) | 16.2 vs. 48 |
| Skill classification accuracy (adaptive vs. full test) | 0.96 vs. 0.95 |
| Earliest-gap match (adaptive vs. truth) | 0.81 |
| Risk AUC, children stuck by round 3 (adaptive vs. full-test score) | 0.75 vs. 0.76 |

> These numbers come from 450 simulated children and validate the pipeline only. They are **not** real-world results, and no learning gains are claimed.

### 🗄️ Client-Side Storage (IndexedDB `buniyaad`)

```mermaid
erDiagram
    CHILDREN {
        TEXT name
        INTEGER class
    }

    DIAGNOSTICS {
        JSON answers
        JSON results
    }

    PRACTICE {
        JSON progress
        JSON mastery
        JSON reviewSchedule
        JSON lettersKnown
        JSON misreadWords
        JSON errorCounts
    }

    ASSIGNMENTS {
        TEXT type "diagnostic | practice"
        TEXT area
        TEXT status
        BOOLEAN seen
        TIMESTAMP dates
    }

    META {
        TEXT language
        TEXT role
        TEXT teacherPin
        JSON cachedBundle
        JSON aiCache
        JSON inProgressTests
    }

    CHILDREN ||--o{ DIAGNOSTICS : "takes"
    CHILDREN ||--|| PRACTICE : "has progress"
    CHILDREN ||--o{ ASSIGNMENTS : "receives"
```

---

## 🛠️ Technology Stack

### Frontend (Offline PWA)
- **Core:** Plain JavaScript (ES modules), no framework, no build step
- **Offline:** Service worker (`app/sw.js`) and web app manifest for installable, Wi-Fi-off use
- **Storage:** IndexedDB (all records stay on the device; JSON backup export/import)
- **Charts & Diagrams:** Hand-built SVG and HTML (skill map, progress ring, bar charts, heatmap)
- **Languages:** English, Urdu (right-to-left), or both, via `app/js/i18n.js`

### Backend (Optional at Runtime)
- **Core Engine:** Python, FastAPI, Uvicorn
- **AI Core:** Google Gemini via the `google-genai` SDK (default model `gemini-2.5-flash`), with response caching in `gemini/.cache/`

### ML / Modelling
- **Knowledge Tracing:** Bayesian Knowledge Tracing fitted per skill by vectorised maximum likelihood (L-BFGS-B)
- **Libraries:** NumPy, SciPy, pandas, scikit-learn (evaluation)
- **Dual Engine:** The engine exists in Python (`model/`) and JavaScript (`app/js/engine/`), kept identical by parity tests, including identical exercises from the same seeded Mulberry32 generator

### Testing
- **Browser:** Playwright
- **Parity:** Node.js 18+

---

## 📂 Project Directory Structure

```
buniyaad-ai/
├── start.bat / start.sh        # One-click start (Windows / macOS, Linux)
├── requirements.txt            # Python dependencies
├── .env.example                # Gemini settings template (copy to .env)
├── api/
│   └── main.py                 # FastAPI: core, practice and AI endpoints; serves the app at /app/
├── app/                        # Offline PWA (plain JS, no build step)
│   ├── index.html, sw.js, manifest.webmanifest, icon.svg
│   ├── css/style.css
│   ├── data/                   # bundle.json, demo_class.json (generated)
│   └── js/
│       ├── main.js, app.js     # Entry, router, role guard, navigation
│       ├── state.js, db.js, data.js, learning.js, assignments.js, i18n.js, ui.js
│       ├── engine/             # graph, bkt, adaptive, grouping, practice (JS twin of model/)
│       ├── screens/            # welcome, student, dashboard, home, child, group, diagnose, practice, settings
│       └── features/           # roles, learning, ai, demo (registered via extension hooks)
├── data/                       # Skill graph, questions, reading pool, error catalogue, lesson cards,
│                               # activities, synthetic data generator
├── model/                      # graph, bkt, adaptive_test, grouping, practice, evaluate, bundle, demo_class
│   └── artifacts/              # bkt_params.json, evaluation.json
├── gemini/                     # client, prompts, cache, services, generate_questions, pregenerate, fake (tests)
├── tests/                      # Parity tests and browser end-to-end tests
└── docs/                       # DEMO.md, PITCH.md, ROADMAP.md
```

---

## 🚀 Installation & Local Setup

Follow these steps to set up Buniyaad AI on your local environment:

### Prerequisites
- **Python** (3.10 or higher)
- **Chrome or Edge** (for the app and microphone features)
- **Node.js** (v18.x or higher, only needed for parity tests)
- **Google Gemini API Key** (optional, AI controls hide themselves if absent)

### Step 1: Clone the Repository
```bash
git clone https://github.com/SameerAhmedAI/buniyaad-ai.git
cd buniyaad-ai
```

### Step 2: Configure the Environment
1. Copy the example environment template:
   ```bash
   cp .env.example .env
   ```
   *On Windows: `copy .env.example .env`*
2. Open `.env` and fill in your details:
   ```env
   GEMINI_API_KEY=your-key-here
   GEMINI_MODEL=gemini-2.5-flash
   GEMINI_FAKE=0
   ```
   *Note: The placeholder `your-key-here` is treated as "no key". `GEMINI_FAKE=1` returns canned `[TEST]` responses and is for automated tests only.*

### Step 3: Install Dependencies and Build the Bundle
1. Install Python dependencies:
   ```bash
   pip install -r requirements.txt
   ```
2. Pack the skill graph, questions, BKT parameters, and lesson cards into the offline bundle:
   ```bash
   python -m model.bundle
   ```

### Step 4: Run the Server
```bash
uvicorn api.main:app --port 8000
```
*If `uvicorn` isn't recognised, use `python -m uvicorn api.main:app --port 8000`.*

Open [http://localhost:8000/app/](http://localhost:8000/app/) in your browser. Interactive API docs are at [http://localhost:8000/docs](http://localhost:8000/docs).

### One-Click Alternative
- **Windows:** Double-click `start.bat`. The first run creates a virtual environment, installs dependencies, builds the data, and opens the app.
- **macOS / Linux:**
  ```bash
  ./start.sh
  ```

### First Steps
1. On the welcome screen, choose **Teacher**.
2. Go to Settings → **Load demo class** (tap twice) to load 24 simulated children, or add your own on the Class page.
3. Use the ⇄ chip in the top bar to switch to the student dashboard.

### Offline Use
Open the app once while connected so it is cached. After that, the diagnostic, practice, dashboards, groups, and lesson cards work with Wi-Fi off. Offline caching on a phone requires HTTPS (or `localhost`).

---

## ✨ Learning System

- **Generated exercises:** numeracy templates produce unlimited exercises for the child's current skill; reading uses letters, words, cloze sentences, paragraphs and stories from `data/reading_pool.json`.
- **Mistake-specific hints:** every wrong option carries one of 19 error types from `data/error_catalog.json` (e.g. `forgot_carry`: 38 + 47 = 75), so a wrong tap shows a hint for that exact mistake, in Urdu and English.
- **Decodable reading:** word practice prefers words built from letters the child already knows; words misread aloud come back first.
- **Mastery:** 8-question practice sessions → mastery check (5 questions, no hints, 4 correct to pass) → next skill unlocked.
- **Spaced review:** mastered skills return after 1, 3, 7, 14 and 30 days; 2 failed reviews mean the skill is re-learned.
- **Lesson cards:** 16 cards (`data/lesson_cards.json`) for group teaching: objects → pictures → symbols → quick check.

---

## 🤖 Gemini AI Features (Optional)

| Feature | Where in the app | Endpoint | Without Gemini |
| :--- | :--- | :--- | :--- |
| Read-aloud scoring | 🎤 on story-reading items | `POST /ai/reading-score` | Listener marks ✓/✗ |
| Group activities | Group page → *Generate activities* | `POST /ai/recommendations` | Built-in offline activities |
| Parent & teacher notes | Child page → *For parents* / *For teacher* | `POST /ai/summary` | Hidden |
| New reading stories | Settings → *Generate a story* | `POST /ai/story` | Hidden |

Code path: `app/js/features/ai.js` → `api/main.py` → `gemini/services.py` → `gemini/client.py`. AI stories reach children only after the teacher approves them. Audio goes to Gemini only when the teacher records it.

---

## 🔌 API Reference

Base URL `http://localhost:8000` · interactive docs at `/docs`.

| Method | Endpoint | Needs Gemini | Purpose |
| :--- | :--- | :--- | :--- |
| GET | `/health` | No | Status and Gemini configuration |
| GET | `/skills` | No | The skill graph |
| GET | `/items` | No | All diagnostic items |
| GET | `/bundle` | No | Everything the offline app needs |
| POST | `/diagnose/next` | No | Send answers so far, get the next item or the final result |
| POST | `/groups` | No | Diagnose a class from recorded answers and group by earliest gap |
| POST | `/practice/session` | No | Practice session or mastery check (same seed = same items as the app) |
| POST | `/practice/finish` | No | Update mastery after a practice session |
| POST | `/practice/check` | No | Score a mastery check (pass = 4 of 5) |
| GET | `/lesson-card/{skill_id}` | No | Lesson card for a skill |
| POST | `/ai/recommendations` | Optional | Activities for a group's skill |
| POST | `/ai/summary` | Yes | Progress note for a teacher or parent |
| POST | `/ai/story` | Yes | New leveled reading story with questions |
| POST | `/ai/reading-score` | Yes | Score a recording of a child reading aloud |

```bash
curl -X POST localhost:8000/diagnose/next -H "Content-Type: application/json" \
  -d '{"child_class": 3, "responses": [{"item_id": "N4-01", "correct": true}]}'
```

---

## 🧪 Testing

| Suite | Command | Checks |
| :--- | :--- | :--- |
| Diagnostic parity | `python -m tests.test_parity` | JS adaptive test and grouping match Python |
| Practice parity | `python -m tests.test_practice_parity` | JS generates identical exercises and mastery decisions |
| App (browser) | `python -m tests.e2e_app` | Diagnostic, dashboard, learning loop, English mode, demo, offline reload |
| Roles (browser) | `python -m tests.e2e_roles` | Teacher/student dashboards, PIN, assign retest → notification → done |
| AI (browser) | `python -m tests.e2e_ai` | Read-aloud scoring, AI activities, parent note, story approval |

Browser tests need the server running (`uvicorn api.main:app --port 8000`) and Playwright (`pip install playwright && playwright install chromium`). Run the AI test against `GEMINI_FAKE=1 uvicorn api.main:app --port 8000`.

---

## 🩺 Troubleshooting

| Problem | Fix |
| :--- | :--- |
| `'python' is not recognized` | Install Python from python.org and tick *Add Python to PATH* |
| `uvicorn` not recognized | Use `python -m uvicorn api.main:app --port 8000` |
| No AI buttons (top bar shows **● Online**) | Put a real key in `.env` and restart the server |
| Old version still showing | Hard refresh once (Ctrl+Shift+R) |
| Edited content doesn't appear | Run `python -m model.bundle`, then refresh |
| Offline doesn't work on a phone | Offline caching needs HTTPS; demo on the laptop |

---

## ⚠️ Limitations

- Validated on **simulated** children only; real learning impact needs a pilot.
- Urdu content should be reviewed by a fluent speaker and a primary teacher before use with children.
- Gemini features were tested with canned responses, not yet end to end with a real key.
- Records and notifications live on one device; syncing across devices needs a server.

---

## 🗺️ Roadmap

1. **Pilot** with 2 schools through an NGO partner (baseline → 8 weeks → follow-up, with consent).
2. **Content:** expert review, English and Sindhi tracks, native-speaker audio, pictures for early reading.
3. **Home channel:** weekly WhatsApp voice notes for parents.
4. **Grades 6-10** skills, then the same engine at university level using OBE course data.

See `docs/ROADMAP.md`, plus `docs/DEMO.md` for the 3-minute demo and `docs/PITCH.md` for the pitch outline.

---

## 🙏 Acknowledgements

**ASER Pakistan** for the learning-level framework, **Teaching at the Right Level** for grouping by level, and the **Pakistan Institute of Education** for learning-poverty figures.