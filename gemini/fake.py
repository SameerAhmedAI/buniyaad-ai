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
        act = {"title_ur": "[TEST] سرگرمی", "title_en": "[TEST] activity", "steps_ur": ["قدم ۱", "قدم ۲", "قدم ۳"],
               "steps_en": ["[TEST] step 1", "step 2", "step 3"], "materials_ur": "چاک", "materials_en": "Chalk", "minutes": 10}
        return {"skill_id": sid, "activities": [act, dict(act, title_en="[TEST] activity 2"), dict(act, title_en="[TEST] activity 3")]}
    if "write a short note for" in p:
        return {"summary_ur": "[TEST] بچہ اچھی محنت کر رہا ہے۔", "practice_tip_ur": "[TEST] روز دس منٹ پڑھیں۔",
                "summary_en": "[TEST] The child is working hard.", "practice_tip_en": "[TEST] Read for ten minutes every day."}
    if "write one new reading text" in p:
        return {"text": "[TEST] احمد باغ میں گیا۔ اس نے پھول دیکھے۔ وہ خوش ہوا۔ اس نے امی کو بتایا۔",
                "questions": [{"question": "احمد کہاں گیا؟", "answer": "باغ میں", "distractors": ["بازار", "اسکول"], "kind": "literal"},
                              {"question": "احمد کیوں خوش ہوا؟", "answer": "اس نے پھول دیکھے", "distractors": ["بارش ہوئی", "وہ سو گیا"], "kind": "inferential"}]}
    if "create" in p and "assessment items" in p:
        return {"items": [{"format": "choice", "instruction_ur": "یہ لفظ چنیں", "instruction_en": "[TEST] choose", "stimulus": "",
                           "options": ["[TEST]", "a", "b", "c"], "answer": "[TEST]"}]}
    return {"note": "[TEST] unhandled prompt"}
