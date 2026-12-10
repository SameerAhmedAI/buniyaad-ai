"""Learning system: exercise generation, error-based hints, mastery checks and spaced review.

Every practice item is multiple choice (3 options) or helper-marked read-aloud. Wrong options are built
from COMMON ERRORS (data/error_catalog.json), so a wrong tap tells us why the child got it wrong and
which targeted hint to show.

The JS port (app/js/engine/practice.js) must generate identical items from the same seed;
tests/test_practice_parity.py checks this. Both use the same Mulberry32 random generator.

Loop per child and skill:
    practice sessions (8 items, hints on) -> posterior >= READY_FOR_CHECK
    -> mastery check (5 items, no hints, fresh prior) -> pass: mastered, scheduled for spaced review
    -> next skill = next root gap in the graph
"""

import json
import math
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "data"

SESSION_SIZE = 8
CHECK_SIZE = 5
MAX_REVIEW_PER_SESSION = 2
REVIEW_POSITIONS = (2, 5)
PRACTICE_SLIP = 0.10
PRACTICE_GUESS = {"mcq": 0.33, "read_aloud": 0.15}
PRACTICE_LEARN = 0.15          # learning transition applied after each practice session
PRACTICE_PRIOR = 0.30          # starting P(mastered) for a skill that the diagnostic marked as a gap
READY_FOR_CHECK = 0.85         # practice posterior that triggers a mastery check
CHECK_PRIOR = 0.50
CHECK_PASS = 0.85              # 4 of 5 correct passes, 3 of 5 does not
REVIEW_INTERVALS_DAYS = (1, 3, 7, 14, 30)
LAPSES_TO_RELEARN = 2
DAY_MS = 86_400_000

_M = 0xFFFFFFFF


# ---- shared deterministic RNG (Mulberry32), identical in JS ------------------------------------
def _imul(a, b):
    return (a * b) & _M


class Rng:
    def __init__(self, seed: int):
        self.a = seed & _M

    def random(self) -> float:
        self.a = (self.a + 0x6D2B79F5) & _M
        t = self.a
        t = _imul(t ^ (t >> 15), t | 1)
        t = (t ^ ((t + _imul(t ^ (t >> 7), t | 61)) & _M)) & _M
        return ((t ^ (t >> 14)) & _M) / 4294967296

    def randint(self, lo: int, hi: int) -> int:
        return lo + math.floor(self.random() * (hi - lo + 1))

    def choice(self, seq):
        return seq[math.floor(self.random() * len(seq))]

    def shuffle(self, seq):
        seq = list(seq)
        for i in range(len(seq) - 1, 0, -1):
            j = math.floor(self.random() * (i + 1))
            seq[i], seq[j] = seq[j], seq[i]
        return seq


# ---- content -----------------------------------------------------------------------------------
def load_content():
    with open(DATA / "reading_pool.json", encoding="utf-8") as f:
        pool = json.load(f)
    with open(DATA / "error_catalog.json", encoding="utf-8") as f:
        errors = json.load(f)["errors"]
    return pool, errors


def word_letters(word: str, letter_names: dict) -> list:
    out = []
    for ch in word:
        if ch in letter_names and ch not in out:
            out.append(ch)
    return out


# ---- item builders -----------------------------------------------------------------------------
def _options(rng, answer, distractors, shuffle=True):
    """answer: str; distractors: [(text, error)]. Keeps 2 unique distractors."""
    opts = [{"text": str(answer), "correct": True, "error": None}]
    seen = {str(answer)}
    for text, err in distractors:
        t = str(text)
        if t not in seen and len(opts) < 3:
            seen.add(t)
            opts.append({"text": t, "correct": False, "error": err})
    return rng.shuffle(opts) if shuffle else opts


def _num_fill(answer, distractors):
    """Make sure numeric items have enough distinct, positive distractors."""
    out = [(d, e) for d, e in distractors if isinstance(d, int) and d > 0 and d != answer]
    k = 1
    while len({d for d, _ in out}) < 2:
        cand = answer + k if k > 0 else answer + k
        if cand > 0 and cand != answer and cand not in {d for d, _ in out}:
            out.append((cand, "generic"))
        k = -k if k > 0 else -k + 1
    return out


def _mcq(skill, prompt, stimulus, answer, distractors, rng, dir_="rtl", helper=None, text=None, en=None):
    """en: optional dict with English versions: prompt, helper, stimulus."""
    en = en or {}
    return {
        "skill_id": skill, "kind": "mcq", "prompt_ur": prompt, "helper_ur": helper, "text": text,
        "stimulus": stimulus, "dir": dir_, "answer": str(answer),
        "prompt_en": en.get("prompt"), "helper_en": en.get("helper"), "stimulus_en": en.get("stimulus"),
        "options": _options(rng, answer, distractors),
    }


def gen_numeracy(skill, rng, pool):
    if skill == "N1":
        k = rng.randint(1, 9)
        d = _num_fill(k, [(k + 1, "miscount"), (k - 1, "miscount")])
        return _mcq(skill, "کتنے نقطے ہیں؟", " ".join(["●"] * k), k, d, rng, "ltr", en={"prompt": "How many dots?"})
    if skill == "N2":
        t, o = rng.randint(1, 9), rng.randint(1, 9)
        if o == t:
            o = o % 9 + 1
        ans = 10 * t + o
        d = _num_fill(ans, [(10 * o + t, "digit_reversal"), (t + o, "place_value")])
        return _mcq(skill, "یہ کون سا عدد ہے؟", f"{t} دہائیاں اور {o} اکائیاں", ans, d, rng,
                    en={"prompt": "Which number is this?", "stimulus": f"{t} tens and {o} ones"})
    if skill == "N3":
        h, t, o = rng.randint(1, 9), rng.randint(0, 9), rng.randint(1, 9)
        if o == h:
            o = o % 9 + 1
        ans = 100 * h + 10 * t + o
        d = _num_fill(ans, [(100 * o + 10 * t + h, "place_value"), (100 * h + 10 * o + t, "place_value")])
        return _mcq(skill, "یہ کون سا عدد ہے؟", f"{h} سینکڑے، {t} دہائیاں، {o} اکائیاں", ans, d, rng,
                    en={"prompt": "Which number is this?", "stimulus": f"{h} hundreds, {t} tens, {o} ones"})
    if skill == "N4":
        a1, a0 = rng.randint(1, 8), rng.randint(0, 8)
        b1, b0 = rng.randint(1, 9 - a1), rng.randint(0, 9 - a0)
        a, b = 10 * a1 + a0, 10 * b1 + b0
        ans = a + b
        d = _num_fill(ans, [(ans + 10, "tens_error"), (ans - 10, "tens_error")])
        return _mcq(skill, "جمع کریں", f"{a} + {b}", ans, d, rng, "ltr", en={"prompt": "Add"})
    if skill == "N5":
        a0 = rng.randint(2, 9)
        b0 = rng.randint(10 - a0, 9)
        a1 = rng.randint(1, 7)
        b1 = rng.randint(1, 8 - a1)
        a, b = 10 * a1 + a0, 10 * b1 + b0
        ans = a + b
        forgot = (a1 + b1) * 10 + (a0 + b0 - 10)
        concat = int(f"{a1 + b1}{a0 + b0}")
        d = _num_fill(ans, [(forgot, "forgot_carry"), (concat, "carry_concat")])
        return _mcq(skill, "جمع کریں", f"{a} + {b}", ans, d, rng, "ltr", en={"prompt": "Add"})
    if skill == "N6":
        a1, a0 = rng.randint(2, 9), rng.randint(1, 9)
        b1, b0 = rng.randint(1, a1 - 1), rng.randint(0, a0)
        a, b = 10 * a1 + a0, 10 * b1 + b0
        ans = a - b
        d = _num_fill(ans, [(a + b, "added_not_subtracted"), (ans + 10, "tens_error")])
        return _mcq(skill, "تفریق کریں", f"{a} - {b}", ans, d, rng, "ltr", en={"prompt": "Subtract"})
    if skill == "N7":
        a1, a0 = rng.randint(3, 9), rng.randint(0, 8)
        b0 = rng.randint(a0 + 1, 9)
        b1 = rng.randint(1, a1 - 2)
        a, b = 10 * a1 + a0, 10 * b1 + b0
        ans = a - b
        smaller = (a1 - b1) * 10 + (b0 - a0)
        d = _num_fill(ans, [(smaller, "smaller_from_larger"), (a + b, "added_not_subtracted")])
        return _mcq(skill, "تفریق کریں", f"{a} - {b}", ans, d, rng, "ltr", en={"prompt": "Subtract"})
    if skill == "N8":
        x, y = rng.randint(2, 9), rng.randint(2, 9)
        ans = x * y
        d = _num_fill(ans, [(x * (y + 1), "adjacent_fact"), (x + y, "added_not_multiplied")])
        return _mcq(skill, "ضرب کریں", f"{x} × {y}", ans, d, rng, "ltr", en={"prompt": "Multiply"})
    if skill == "N9":
        dv = rng.randint(2, 9)
        q = rng.randint(max(2, math.ceil(10 / dv)), 99 // dv)
        n = dv * q
        d = _num_fill(q, [(q + 1, "off_by_one"), (n - dv, "subtracted_not_divided")])
        return _mcq(skill, "تقسیم کریں", f"{n} ÷ {dv}", q, d, rng, "ltr", en={"prompt": "Divide"})
    if skill == "N10":
        tpl = rng.choice(pool["word_problems"])
        name = rng.choice(pool["names"])
        if tpl["op"] == "sub":
            a = rng.randint(21, 60)
            b = rng.randint(5, a - 10)
            ans = a - b
            a1, a0, b1, b0 = a // 10, a % 10, b // 10, b % 10
            second = ((a1 - b1) * 10 + (b0 - a0), "smaller_from_larger") if b0 > a0 else (ans + 10, "generic")
            d = _num_fill(ans, [(a + b, "wrong_operation"), second])
        else:
            a, b = rng.randint(11, 40), rng.randint(5, 30)
            ans = a + b
            d = _num_fill(ans, [(abs(a - b), "wrong_operation"), (ans + 10, "tens_error")])
        text = tpl["template"].replace("{name}", name).replace("{a}", str(a)).replace("{b}", str(b)).replace("{obj}", tpl["obj"])
        return _mcq(skill, "سوال پڑھ کر جواب چنیں", text, ans, d, rng, en={"prompt": "Read the problem and choose the answer"})
    raise KeyError(skill)


def gen_reading(skill, rng, pool, known_letters, focus_words=()):
    names = pool["letters"]["names"]
    order = pool["letters"]["teaching_order"]
    groups = pool["letters"]["similar_groups"]
    if skill == "R1":
        unknown = [l for l in order if l not in known_letters]
        target = rng.choice(unknown[:3]) if unknown else rng.choice(order)
        group = next((g for g in groups if target in g), [target])
        similar = [l for l in group if l != target]
        others = [l for l in order if l not in group]
        d = [(l, "similar_letter") for l in rng.shuffle(similar)] + [(l, "generic") for l in rng.shuffle(others)[:2]]
        return _mcq(skill, "مددگار جو حرف بولے، وہ حرف چنیں", "", target, d, rng,
                    helper=f"حرف کا نام بولیں: «{names[target]}»",
                    en={"prompt": "Choose the letter the helper says", "helper": f"Say the letter name: «{names[target]}»"})
    if skill == "R2":
        words = pool["words"]
        known = set(known_letters)
        decodable = [w for w in words if len([l for l in word_letters(w, names) if l not in known]) <= 1]
        base = decodable if len(decodable) >= 3 and known else words
        focus = [w for w in base if w in focus_words]  # words the child misread aloud come first
        target = rng.choice(focus if focus else base)
        first_group = next((g for g in groups if target[0] in g), [target[0]])
        similar = [w for w in words if w != target and (w[0] in first_group or w[-1] == target[-1])]
        others = [w for w in words if w != target and w not in similar]
        d = [(w, "similar_word") for w in rng.shuffle(similar)[:2]] + [(w, "generic") for w in rng.shuffle(others)[:2]]
        return _mcq(skill, "مددگار جو لفظ بولے، وہ لفظ چنیں", "", target, d, rng,
                    helper=f"یہ لفظ بولیں: «{target}»",
                    en={"prompt": "Choose the word the helper says", "helper": f"Say this word: «{target}»"})
    if skill == "R3":
        c = rng.choice(pool["cloze"])
        return _mcq(skill, "خالی جگہ کے لیے صحیح لفظ چنیں", c["sentence"], c["answer"], [(x, "meaning") for x in c["distractors"]], rng,
                    en={"prompt": "Choose the right word for the blank"})
    if skill == "R4":
        p = rng.choice(pool["paragraphs"])
        return _mcq(skill, "پیراگراف پڑھیں اور جواب چنیں", p["question"], p["answer"], [(x, "look_back") for x in p["distractors"]], rng, text=p["text"],
                    en={"prompt": "Read the paragraph and choose the answer"})
    if skill == "R5":
        s = rng.choice(pool["stories"])
        return {
            "skill_id": skill, "kind": "read_aloud", "prompt_ur": "کہانی بلند آواز سے پڑھیں۔ مددگار سنے اور بتائے۔",
            "helper_ur": "تین یا کم غلطیاں ہوں تو ✓ دبائیں", "text": s["text"], "stimulus": "", "dir": "rtl", "answer": "",
            "prompt_en": "Read the story aloud. The helper listens and marks it.",
            "helper_en": "Tap ✓ if there are 3 or fewer mistakes", "stimulus_en": None,
            "options": [
                {"text": "✓ ٹھیک پڑھا", "text_en": "✓ Read well", "correct": True, "error": None},
                {"text": "✗ زیادہ غلطیاں", "text_en": "✗ Many mistakes", "correct": False, "error": "similar_word"},
            ],
        }
    if skill == "R6":
        s = rng.choice(pool["stories"])
        q = rng.choice(s["questions"])
        err = "inference" if q["kind"] == "inferential" else "look_back"
        return _mcq(skill, "کہانی پڑھیں اور جواب چنیں", q["question"], q["answer"], [(x, err) for x in q["distractors"]], rng, text=s["text"],
                    en={"prompt": "Read the story and choose the answer"})
    raise KeyError(skill)


def generate_item(skill, rng, pool, known_letters=(), focus_words=()):
    if skill.startswith("N"):
        return gen_numeracy(skill, rng, pool)
    return gen_reading(skill, rng, pool, list(known_letters), list(focus_words))


def build_session(target_skill, seed, mode="practice", review_skills=(), known_letters=(), pool=None, focus_words=()):
    """Return a list of items. mode: 'practice' (8 items, may include review) or 'check' (5 target items)."""
    if pool is None:
        pool, _ = load_content()
    rng = Rng(seed)
    review = list(review_skills)[:MAX_REVIEW_PER_SESSION] if mode == "practice" else []
    n = SESSION_SIZE if mode == "practice" else CHECK_SIZE
    items, seen = [], set()
    for i in range(n):
        skill = target_skill
        if i in REVIEW_POSITIONS and review:
            skill = review.pop(0)
        for _ in range(6):  # avoid repeating the same exercise in one session
            it = generate_item(skill, rng, pool, known_letters, focus_words)
            key = (it["skill_id"], it["stimulus"], it["text"], it["answer"])
            if key not in seen:
                break
        seen.add(key)
        it["id"] = f"{skill}-{seed}-{i}"
        it["review"] = skill != target_skill
        items.append(it)
    return items


# ---- mastery -----------------------------------------------------------------------------------
def update_posterior(p, correct, kind="mcq"):
    guess = PRACTICE_GUESS.get(kind, 0.33)
    if correct:
        num, den = p * (1 - PRACTICE_SLIP), p * (1 - PRACTICE_SLIP) + (1 - p) * guess
    else:
        num, den = p * PRACTICE_SLIP, p * PRACTICE_SLIP + (1 - p) * (1 - guess)
    return num / den if den > 0 else p


def finish_practice(p, answers):
    """answers: [{kind, correct, review}] -> posterior after the session (target items only) + learning."""
    for a in answers:
        if not a.get("review"):
            p = update_posterior(p, a["correct"], a.get("kind", "mcq"))
    return p + (1 - p) * PRACTICE_LEARN


def check_passed(answers):
    p = CHECK_PRIOR
    for a in answers:
        p = update_posterior(p, a["correct"], a.get("kind", "mcq"))
    return p >= CHECK_PASS, p


def schedule_review(entry, correct, now_ms):
    """entry: {idx, due, lapses} or None (newly mastered). Returns (entry, relearn: bool)."""
    if entry is None:
        return {"idx": 0, "due": now_ms + REVIEW_INTERVALS_DAYS[0] * DAY_MS, "lapses": 0}, False
    if correct:
        idx = min(entry["idx"] + 1, len(REVIEW_INTERVALS_DAYS) - 1)
        return {"idx": idx, "due": now_ms + REVIEW_INTERVALS_DAYS[idx] * DAY_MS, "lapses": entry["lapses"]}, False
    lapses = entry["lapses"] + 1
    return {"idx": 0, "due": now_ms + DAY_MS, "lapses": lapses}, lapses >= LAPSES_TO_RELEARN


def due_reviews(schedule, now_ms):
    return [s for s, e in sorted(schedule.items(), key=lambda kv: kv[1]["due"]) if e["due"] <= now_ms]


def hint_for(option, errors):
    return errors.get(option.get("error") or "generic", errors["generic"])
