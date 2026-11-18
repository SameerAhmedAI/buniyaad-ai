# Roadmap

## Built (hackathon, Phases 0-4)
| Phase | What | Status |
|---|---|---|
| 0 | Skill graph, adaptive diagnostic, BKT, grouping, Gemini backend, synthetic evaluation | Done |
| 1 | Offline teacher PWA with on-device diagnostic, dashboard and groups | Done |
| 2 | Learning system: generated exercises, error-specific hints, mastery checks, spaced review, lesson cards | Done |
| 3 | Gemini: read-aloud scoring, group activities, parent notes, approved AI stories | Done (tested with canned responses; needs a run with a real key) |
| 4 | Demo class, start scripts, demo script, pitch outline | Done |

## Phase 5: after the hackathon

### 5.1 Pilot (most important, 2-3 months)
The only way to show real learning gains.
- **Partner:** an NGO already running learning programmes in government schools, or a low-fee private school network.
- **Scope:** 2 schools, Classes 3-5, about 6 teachers and 200 children.
- **Before starting:** written consent from schools and parents; an agreement on data (stays on teacher devices,
  anonymised exports only); no cloud audio without explicit consent.
- **Design:** baseline diagnostic → 8 weeks of Buniyaad (lesson cards + practice rotation) → follow-up diagnostic.
  Compare with classrooms that teach as usual, assessed with the same diagnostic.
- **Measure:** skills gained per child, share of children at grade level, teacher time per diagnostic,
  how many practice sessions actually happen per week, teacher feedback.
- **Fix during the pilot:** Urdu content issues, confusing screens, items that are too easy or too hard
  (refit BKT on real responses with `python -m model.bkt`).

### 5.2 Content and languages
- Fluent-speaker review of all seed content (questions, lesson cards, reading pool, error hints).
- English and Sindhi skill tracks and content, using the same engine.
- Audio prompts recorded by native speakers, so children can practise letters and words without a helper.
- Pictures for early-reading items (letters with objects, word-picture matching).

### 5.3 Home channel
- Weekly WhatsApp voice notes for parents, in Urdu, with one 10-minute activity using household objects.
- Measure whether home activities change practice outcomes before scaling it.

### 5.4 Grade expansion
- Classes 6-10 skills: fractions, decimals, ratios, algebra readiness; longer texts and inference.
- The skill graph extends naturally: new nodes link to the existing foundations.

### 5.5 Platform
- Optional sync to a school or district dashboard (only aggregated, anonymised data).
- On-device speech scoring so read-aloud works offline and audio never leaves the phone.
- Android packaging (TWA) for distribution without a browser.

### 5.6 University tier
The original idea, built on the same engine: a skill graph across a degree programme, fed by existing
OBE course data, predicting which students will struggle in upcoming courses because of weak prerequisites.

## Risks to watch
- **Teacher adoption:** if a diagnostic takes longer than 20 minutes per class, teachers will stop.
- **Device sharing:** practice rotation depends on one phone; track whether rotations actually happen.
- **Content quality:** bad Urdu items damage trust quickly; review before scale.
- **Over-claiming:** report pilot results honestly, including what didn't work.
