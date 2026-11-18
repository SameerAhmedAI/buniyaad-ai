"""Canned Gemini responses for automated tests (GEMINI_FAKE=1).

Never use this for a demo: every response is marked "[TEST]" so it can't be mistaken for real AI output.
"""


def fake_response(prompt: str, audio_bytes: int = 0):
    p = prompt.lower()
    if audio_bytes or "reading urdu aloud" in p:
        return {"transcript_ur": "[TEST] یہ میرا گھر ہے", "words_total": 4, "words_correct": 3, "accuracy": 0.75,
                "missed_or_wrong_words": ["کتاب"], "fluent": False, "notes_en": "[TEST] canned reading score"}
    if "suggest exactly 3 short classroom activities" in p:
        sid = prompt.split('"skill_id": "')[1].split('"')[0] if '"skill_id": "' in prompt else "X"
        act = {"title_ur": "[TEST] سرگرمی", "title_en": "[TEST] activity", "steps_ur": ["قدم ۱", "قدم ۲", "قدم ۳"], "materials_ur": "چاک", "minutes": 10}
        return {"skill_id": sid, "activities": [act, dict(act, title_en="[TEST] activity 2"), dict(act, title_en="[TEST] activity 3")]}
    if "write a short note in simple urdu" in p:
        return {"summary_ur": "[TEST] بچہ اچھی محنت کر رہا ہے۔", "practice_tip_ur": "[TEST] روز دس منٹ پڑھیں۔"}
    if "write one new reading text" in p:
        return {"text": "[TEST] احمد باغ میں گیا۔ اس نے پھول دیکھے۔ وہ خوش ہوا۔ اس نے امی کو بتایا۔",
                "questions": [{"question": "احمد کہاں گیا؟", "answer": "باغ میں", "distractors": ["بازار", "اسکول"], "kind": "literal"},
                              {"question": "احمد کیوں خوش ہوا؟", "answer": "اس نے پھول دیکھے", "distractors": ["بارش ہوئی", "وہ سو گیا"], "kind": "inferential"}]}
    if "create" in p and "assessment items" in p:
        return {"items": [{"type": "read_aloud", "instruction_ur": "یہ لفظ پڑھیں", "stimulus": "[TEST]", "answer": "[TEST]"}]}
    return {"note": "[TEST] unhandled prompt"}
