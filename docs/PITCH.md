# Pitch outline: 10 slides

Keep slides visual and nearly wordless; the talking points carry the content.

## 1. Hook
**Slide:** A child's photo silhouette and one line: "Ayesha is in Class 5. She can't read a Class 2 sentence. Her teacher doesn't know."
**Say:** This is the typical Pakistani classroom, not the exception.

## 2. The problem
**Slide:** Two numbers. Over 90% enrolled. 7% of Class 3 children can read a simple story.
**Say:** Pakistan largely solved getting children into school. It hasn't solved learning. ASER 2025 found only 7% of Class 3 children can read a simple Urdu or Sindhi story and only 8% can do division. The Pakistan Institute of Education reports 77% of 10-year-olds can't read and understand a simple text.
**Sources:** ASER Pakistan 2025 National Report; PIE, *Public Financing in Education 2025-26*.

## 3. Why it happens
**Slide:** A textbook page vs. a child's actual level, with a gap between them.
**Say:** Teachers teach the textbook for the grade, not the child's level, because they have no fast way to find out which child is missing which skill. Gaps compound every year.

## 4. Why fix it at the root
**Slide:** Skill chain: letters → words → sentences → story; numbers → carrying → borrowing → division.
**Say:** A university can't fix what Class 2 broke. Every year a gap stays open, it costs more to fix.

## 5. Buniyaad
**Slide:** The loop: Diagnose → Group → Teach → Practise → Check → Advance.
**Say:** One phone per teacher. Offline. Urdu first.

## 6. How it works
**Slide:** Skill graph → adaptive diagnostic → knowledge tracing → groups → lesson cards → practice with error-specific hints → mastery check → spaced review. Gemini on top when online.
**Say:** The AI that matters most runs offline. Gemini adds read-aloud scoring, activities, parent notes and new stories when there's a connection.

## 7. Live demo (3 minutes)
Follow `docs/DEMO.md`.

## 8. Results (synthetic data)
**Slide:** 16 questions vs. 48 at the same accuracy (0.96 vs. 0.95). The child answers on screen; the app checks every answer.
**Say:** These numbers validate the pipeline on simulated children. They're not real-world results, and we won't claim learning gains until a pilot measures them.

## 9. Deployment
**Slide:** One teacher, one phone, no internet needed, no student devices, data stays on the phone.
**Say:** It fits how government schools actually work. NGOs that already run learning programmes are the route in.

## 10. Roadmap
**Slide:** Pilot with a partner school or NGO → English and Sindhi → Classes 6-10 → the same skill graph at university.
**Say:** Ask: introductions to a school or NGO for a pilot.

---

## Judge Q&A

**"How is this different from ASER?"**
ASER surveys a sample once a year for policy. Buniyaad diagnoses every child in the class, continuously, for the teacher, and then teaches.

**"How is this different from Teaching at the Right Level?"**
It builds on that method. TaRL groups children by level using paper tests. We make the diagnosis skill-specific, faster, trackable over time, and add practice with targeted hints.

**"Your data is synthetic."**
Yes, and we say so on the slide. The engine is validated; the learning impact needs a pilot. That's our next step.

**"Teachers are overloaded. Why would they use it?"**
It replaces guesswork. A class diagnostic takes under 20 minutes, and the app tells them exactly what to teach each group tomorrow.

**"What about devices?"**
One phone per teacher. Children practise in a 5-minute rotation on that same phone.

**"Why Gemini if it must work offline?"**
The core is offline by design. Gemini adds value when connected and is cached for offline use. Nothing breaks without it.

**"Is the Urdu content reliable?"**
The seed content is hand-written, and every AI-generated item must be approved by the teacher before children see it. A fluent reviewer is part of the workflow.

**"Privacy?"**
Data stays on the teacher's device. Read-aloud audio goes to Gemini only when the teacher records it; a real deployment needs school and parent consent first.
