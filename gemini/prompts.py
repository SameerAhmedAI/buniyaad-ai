"""Prompt templates. Instructions are in English. Teacher-facing output comes in both simple Urdu and English
(the app has a language switch); children's reading content (stories) is Urdu only."""

import json

SYSTEM_CONTEXT = (
    "You are an expert in foundational literacy and numeracy for government primary schools in Pakistan. "
    "Teachers have large classes (30-60 children), few materials (chalk, board, notebooks, everyday objects), "
    "and limited time. Children are aged 6-12 and many are behind their grade level. "
    "Use the Teaching at the Right Level approach: teach children at their actual skill level, in groups."
)


def recommendations_prompt(skill: dict, group_size: int, class_level: int, prerequisite_names: list) -> str:
    return f"""{SYSTEM_CONTEXT}

A teacher has a group of {group_size} children from Class {class_level}. Their earliest missing skill is:
- Skill: {skill['name_en']} ({skill['name_ur']})
- Normally expected by: Class {skill['expected_class']}
- They have already mastered: {', '.join(prerequisite_names) or 'nothing earlier in this area'}

Suggest exactly 3 short classroom activities (10-15 minutes each) to teach this skill to this group.
Each activity must need only chalk, board, paper, or everyday objects.

Write every field in both simple Urdu and plain English (same meaning, same number of steps).
Return JSON only, in this shape:
{{
  "skill_id": "{skill['id']}",
  "activities": [
    {{
      "title_ur": "short title in simple Urdu",
      "title_en": "the same title in English",
      "steps_ur": ["step 1 in simple Urdu", "step 2", "step 3"],
      "steps_en": ["step 1 in English", "step 2", "step 3"],
      "materials_ur": "materials in Urdu",
      "materials_en": "materials in English",
      "minutes": 10
    }}
  ]
}}"""


def summary_prompt(child_name: str, child_class: int, mastered: list, gaps: list, audience: str) -> str:
    who = "the class teacher" if audience == "teacher" else "the child's parents (who may have little schooling)"
    return f"""{SYSTEM_CONTEXT}

Write a short note for {who} about {child_name}, a Class {child_class} child, in simple Urdu AND in plain English.
- Skills mastered: {', '.join(mastered) or 'none yet'}
- Skills to work on next (earliest first): {', '.join(gaps) or 'none, on track'}

Rules: 3-4 sentences, warm and encouraging, no jargon, one concrete thing to practice this week.
Return JSON only: {{"summary_ur": "...", "practice_tip_ur": "...", "summary_en": "...", "practice_tip_en": "..."}}"""


def question_generation_prompt(skill: dict, examples: list, n: int) -> str:
    ex = json.dumps(examples, ensure_ascii=False, indent=2)
    return f"""{SYSTEM_CONTEXT}

Create {n} new assessment items for this skill:
- Skill: {skill['name_en']} ({skill['name_ur']}), expected by Class {skill['expected_class']}
- ASER level: {skill['aser_level']}

Items are shown on a phone and the child answers on screen: "choice" items have exactly 4 options (one correct,
three based on common mistakes such as look-alike letters or reversed digits), "number" items are typed on a
number pad, "read_aloud" items are marked by a listener. helper_* text is read aloud by an adult.
Match the format, fields and difficulty of these existing items exactly:
{ex}

Rules: simple, common Urdu words children in Pakistan know; culturally familiar names and objects;
no item may repeat an example; numbers use Western digits (0-9).

Return JSON only: {{"items": [{{"format": "...", "instruction_ur": "...", "instruction_en": "...", "stimulus": "...", "options": ["...", "...", "...", "..."], "answer": "..."}}]}}
Include helper_ur / helper_en / text only when the examples use them."""


def reading_score_prompt(expected_text: str) -> str:
    return f"""You are assessing a young child in Pakistan reading Urdu aloud.
The child was asked to read this exact text:
"{expected_text}"

Listen to the audio and compare what the child read with the expected text.
Count a word as correct if it is pronounced recognisably, even with a regional accent.
Do not count self-corrections as errors.

Return JSON only:
{{
  "transcript_ur": "what the child actually said",
  "words_total": 0,
  "words_correct": 0,
  "accuracy": 0.0,
  "missed_or_wrong_words": ["..."],
  "fluent": true,
  "notes_en": "one short sentence for the teacher"
}}"""


def story_prompt(level: str, topic: str, avoid_titles: list) -> str:
    length = "4-5 short sentences (Class 1 level)" if level == "paragraph" else "8-9 short sentences (Class 2 level)"
    return f"""{SYSTEM_CONTEXT}

Write one new reading text in simple Urdu for children in Pakistan: {length}.
Topic: {topic}. Use everyday words, familiar names and places (home, school, village, bazaar).
Do not reuse these existing stories: {', '.join(avoid_titles) or 'none'}.

Then write 2 multiple-choice questions about it: one literal (answer is stated in the text) and one
inferential (why / what does it teach). Each question has 1 correct answer and 2 plausible wrong answers.

Return JSON only:
{{
  "text": "the full text in Urdu",
  "questions": [
    {{"question": "...", "answer": "...", "distractors": ["...", "..."], "kind": "literal"}},
    {{"question": "...", "answer": "...", "distractors": ["...", "..."], "kind": "inferential"}}
  ]
}}"""
