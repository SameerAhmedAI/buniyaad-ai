# Demo script: 3 minutes

## Setup (do this before you go on stage)
1. Laptop: run `start.bat` (Windows) or `./start.sh`, then open http://localhost:8000/app/ in Chrome.
2. Pick the language for your audience with the top-bar button: English, اردو, or both. Children's reading
   items stay in Urdu in every mode.
3. Choose **Teacher** on the welcome screen, then Settings → **Load demo class** (tap twice). The dashboard now shows 24 simulated children.
4. Open every screen once while online so the service worker caches it, including a group page and a practice session.
5. With a real Gemini key: pre-generate content (`python -m gemini.pregenerate`), review it, rebuild the bundle.
6. Test the microphone in Chrome (padlock icon → allow microphone for localhost).
7. Zoom the browser to about 125% so the back of the room can read it.
8. Have the **backup video** (screen recording of this exact flow) ready on the desktop.

## The flow

| Time | Say | Do |
|---|---|---|
| 0:00 | "Ayesha is in Class 3. Her teacher has 45 children and no idea which skill Ayesha is missing." | Class screen |
| 0:15 | "Watch what happens when we switch the internet off." | **Turn Wi-Fi off.** Status shows آف لائن |
| 0:20 | "The teacher adds Ayesha and starts the diagnostic." | Add "Ayesha", Class 3 → جانچ شروع |
| 0:30 | "Ayesha answers on the screen: she taps letters, words and numbers the helper says, and types sums on the number pad. The app checks every answer, and each one picks the next question." | Answer about 20 items as Ayesha: correct for letters, words, sentences, numbers up to 999 and simple adding/subtracting; wrong for carrying, borrowing, paragraphs and stories (for a story, tap ✗ Many mistakes) |
| 1:00 | "20 questions instead of 48. Her root gap: addition with carrying. That's what to teach first, not the Class 3 textbook." | Child result: skill map, red root gap |
| 1:15 | "Now the whole class." | Dashboard: groups, heatmap |
| 1:30 | "The teacher gets a group and a lesson plan: objects, then pictures, then symbols." | Open a numeracy group → lesson card, common mistakes |
| 1:45 | "Then each child practises on the same phone, five minutes each." | Group page → ✏️ practice for a child |
| 1:55 | "Wrong answers aren't just wrong. This one shows she forgot to carry, so she gets that exact hint." | Pick the option that is exactly 10 too small (the "forgot to carry" answer) → hint appears |
| 2:15 | "When she's ready, a mastery check. Pass, and the next skill unlocks." | Finish → mastery check → 🏆 next skill |
| 2:30 | "The teacher can send a retest to any child. The child sees it on their own dashboard." | Ayesha's page → 📝 Assign retest → top bar ⇄ → Student → Ayesha: 🔔 1 and the task in **My tasks** |
| 2:40 | "Back online, Gemini adds read-aloud scoring and notes for parents on WhatsApp." | ⇄ back to Teacher → **Wi-Fi on** → child page → parent note (only if you have a real key) |
| 2:50 | "Diagnose, teach, practise, check, advance. Offline, in Urdu, one phone per teacher." | Back to dashboard |

## If something breaks
- App won't load offline → keep Wi-Fi on and say so; the offline claim is backed by `tests/e2e_app.py`.
- Gemini fails or is slow → skip the AI step. Every core feature works without it, which is the point.
- Anything else → play the backup video and talk over it.

## Reset between rehearsals
Settings → Clear all data (tap twice) → Load demo class.

## Never in a real demo
Don't run the server with `GEMINI_FAKE=1`. It returns canned test responses labelled `[TEST]` and exists only for automated tests.
