# 🚀 Buniyaad AI (بنیاد) - Offline, Urdu-First Foundational Learning Diagnostic & Tutor

Buniyaad is an offline, **Urdu-first Progressive Web App** for primary schools in Pakistan that finds each child's foundational gaps in **Urdu reading** and **maths** in about 10 minutes, groups the class by what each child needs, and then teaches to the gap with **lesson cards**, **mistake-specific practice hints**, **mastery checks**, and **spaced review**. Everything core runs on a single phone with no internet; **Google Gemini** adds optional features (read-aloud scoring, activities, progress notes, stories) when a connection is available. *"Buniyaad" (بنیاد) means "foundation" in Urdu.*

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

### Rebuild Commands

| **Command** | **What it does** |
| :--- | :--- |
| `python -m data.generate_synthetic` | Simulated children → `data/synthetic/` |
| `python -m model.bkt` | Fit BKT → `model/artifacts/bkt_params.json` |
| `python -m model.evaluate` | Metrics → `model/artifacts/evaluation.json` |
| `python -m model.demo_class` | Demo class → `app/data/demo_class.json` |
| `python -m model.bundle` | Offline bundle → `app/data/bundle.json` (rerun after editing anything in `data/`) |

### Running the Tests
```bash
# Parity tests (Node 18+)
python -m tests.test_parity
python -m tests.test_practice_parity

# Browser tests (pip install playwright && playwright install chromium)
uvicorn api.main:app --port 8000
python -m tests.e2e_app
python -m tests.e2e_roles

# AI test against canned responses (no key, no network)
GEMINI_FAKE=1 uvicorn api.main:app --port 8000      # Windows cmd: set GEMINI_FAKE=1 && uvicorn api.main:app --port 8000
python -m tests.e2e_ai
```

---

## 📡 API Endpoint Reference

The server is optional at runtime. It serves the app, exposes the engine over HTTP, and is the only component that talks to Gemini. No endpoint requires authentication.

### Core (`no Gemini needed`)
| HTTP Method | Endpoint | Access Level | Description |
| :--- | :--- | :--- | :--- |
| **GET** | `/health` | Public | Status, Gemini configured, fake mode, model name |
| **GET** | `/skills` | Public | Fetch the skill graph |
| **GET** | `/items` | Public | Fetch all diagnostic items |
| **GET** | `/bundle` | Public | Everything the offline app needs |
| **POST** | `/diagnose/next` | Public | Send answers so far, get the next item or the final result |
| **POST** | `/groups` | Public | Diagnose a class from recorded answers and group by earliest gap |
| **POST** | `/practice/session` | Public | Generate a practice session or mastery check (same seed = same items as the app) |
| **POST** | `/practice/finish` | Public | Update mastery after a practice session |
| **POST** | `/practice/check` | Public | Score a mastery check |
| **GET** | `/lesson-card/{skill_id}` | Public | Fetch the lesson card for a skill |

### AI (`Gemini`)
| HTTP Method | Endpoint | Access Level | Description |
| :--- | :--- | :--- | :--- |
| **POST** | `/ai/recommendations` | Public | 3 activities for a group's skill (offline fallback without a key) |
| **POST** | `/ai/summary` | Public | Progress note for a teacher or parent |
| **POST** | `/ai/story` | Public | New leveled Urdu reading story with questions |
| **POST** | `/ai/reading-score` | Public | Score an audio recording of a child reading aloud (multipart upload) |

### Example Requests
```bash
# Next diagnostic item
curl -X POST localhost:8000/diagnose/next -H "Content-Type: application/json" \
  -d '{"child_class": 3, "responses": [{"item_id": "N4-01", "correct": true}]}'

# Practice session for subtraction with borrowing
curl -X POST localhost:8000/practice/session -H "Content-Type: application/json" \
  -d '{"skill_id": "N7", "seed": 42, "mode": "practice", "review_skills": ["N2"]}'
```

---

## 🔒 Security Best Practices Implemented
- **API Key Isolation:** The Gemini key lives in the server's `.env` (gitignored) and never reaches the browser; all Gemini calls go through the FastAPI server.
- **On-Device Data:** Children's records are stored in the browser's IndexedDB on that device only, with no server-side student database.
- **Role Guard:** Students are redirected to `#/me` from any route other than their own diagnostic and practice pages, and an optional teacher PIN protects the teacher area. *This is a client-side classroom control, not hardened authentication.*
- **Teacher Review of AI Content:** AI-generated stories reach children only after the teacher approves them.
- **Controlled Audio Upload:** Audio is sent to Gemini only when the teacher records it.

---


## 👤 Author

**Sameer Ahmed** — BSAI student at SZABIST Karachi (2023–2027).

- **GitHub:** [SameerAhmedAI](https://github.com/SameerAhmedAI)
- **LinkedIn:** [sameer-ahmed-ai](https://linkedin.com/in/sameer-ahmed-ai)
- **Portfolio:** [sameerahmed.me](https://sameerahmed.me)
- **Email:** [sameerahmedrahi@gmail.com](mailto:sameerahmedrahi@gmail.com)

---