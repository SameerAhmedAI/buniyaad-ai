// Learning system on the device. Mirrors model/practice.py exactly (same seed -> same exercises);
// tests/test_practice_parity.py checks this.

export const SESSION_SIZE = 8;
export const CHECK_SIZE = 5;
export const MAX_REVIEW_PER_SESSION = 2;
export const REVIEW_POSITIONS = [2, 5];
export const PRACTICE_SLIP = 0.1;
export const PRACTICE_GUESS = { mcq: 0.33, read_aloud: 0.15 };
export const PRACTICE_LEARN = 0.15;
export const PRACTICE_PRIOR = 0.3;
export const READY_FOR_CHECK = 0.85;
export const CHECK_PRIOR = 0.5;
export const CHECK_PASS = 0.85;
export const REVIEW_INTERVALS_DAYS = [1, 3, 7, 14, 30];
export const LAPSES_TO_RELEARN = 2;
export const DAY_MS = 86400000;

// ---- shared deterministic RNG (Mulberry32) ------------------------------------------------------
export class Rng {
  constructor(seed) {
    this.a = seed >>> 0;
  }
  random() {
    this.a = (this.a + 0x6d2b79f5) >>> 0;
    let t = this.a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  randint(lo, hi) {
    return lo + Math.floor(this.random() * (hi - lo + 1));
  }
  choice(seq) {
    return seq[Math.floor(this.random() * seq.length)];
  }
  shuffle(seq) {
    const a = [...seq];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(this.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
}

export function wordLetters(word, letterNames) {
  const out = [];
  for (const ch of word) if (ch in letterNames && !out.includes(ch)) out.push(ch);
  return out;
}

// ---- item builders -------------------------------------------------------------------------------
function options(rng, answer, distractors) {
  const opts = [{ text: String(answer), correct: true, error: null }];
  const seen = new Set([String(answer)]);
  for (const [text, err] of distractors) {
    const t = String(text);
    if (!seen.has(t) && opts.length < 3) {
      seen.add(t);
      opts.push({ text: t, correct: false, error: err });
    }
  }
  return rng.shuffle(opts);
}

function numFill(answer, distractors) {
  const out = distractors.filter(([d]) => Number.isInteger(d) && d > 0 && d !== answer);
  let k = 1;
  while (new Set(out.map(([d]) => d)).size < 2) {
    const cand = answer + k;
    if (cand > 0 && cand !== answer && !out.some(([d]) => d === cand)) out.push([cand, "generic"]);
    k = k > 0 ? -k : -k + 1;
  }
  return out;
}

function mcq(skill, prompt, stimulus, answer, distractors, rng, dir = "rtl", helper = null, text = null, en = {}) {
  // en: optional English versions: prompt, helper, stimulus
  return {
    skill_id: skill, kind: "mcq", prompt_ur: prompt, helper_ur: helper, text,
    stimulus, dir, answer: String(answer),
    prompt_en: en.prompt ?? null, helper_en: en.helper ?? null, stimulus_en: en.stimulus ?? null,
    options: options(rng, answer, distractors),
  };
}

function genNumeracy(skill, rng, pool) {
  switch (skill) {
    case "N1": {
      const k = rng.randint(1, 9);
      const d = numFill(k, [[k + 1, "miscount"], [k - 1, "miscount"]]);
      return mcq(skill, "کتنے نقطے ہیں؟", Array(k).fill("●").join(" "), k, d, rng, "ltr", null, null, { prompt: "How many dots?" });
    }
    case "N2": {
      const t = rng.randint(1, 9);
      let o = rng.randint(1, 9);
      if (o === t) o = (o % 9) + 1;
      const ans = 10 * t + o;
      const d = numFill(ans, [[10 * o + t, "digit_reversal"], [t + o, "place_value"]]);
      return mcq(skill, "یہ کون سا عدد ہے؟", `${t} دہائیاں اور ${o} اکائیاں`, ans, d, rng, "rtl", null, null,
        { prompt: "Which number is this?", stimulus: `${t} tens and ${o} ones` });
    }
    case "N3": {
      const h = rng.randint(1, 9), t = rng.randint(0, 9);
      let o = rng.randint(1, 9);
      if (o === h) o = (o % 9) + 1;
      const ans = 100 * h + 10 * t + o;
      const d = numFill(ans, [[100 * o + 10 * t + h, "place_value"], [100 * h + 10 * o + t, "place_value"]]);
      return mcq(skill, "یہ کون سا عدد ہے؟", `${h} سینکڑے، ${t} دہائیاں، ${o} اکائیاں`, ans, d, rng, "rtl", null, null,
        { prompt: "Which number is this?", stimulus: `${h} hundreds, ${t} tens, ${o} ones` });
    }
    case "N4": {
      const a1 = rng.randint(1, 8), a0 = rng.randint(0, 8);
      const b1 = rng.randint(1, 9 - a1), b0 = rng.randint(0, 9 - a0);
      const a = 10 * a1 + a0, b = 10 * b1 + b0, ans = a + b;
      const d = numFill(ans, [[ans + 10, "tens_error"], [ans - 10, "tens_error"]]);
      return mcq(skill, "جمع کریں", `${a} + ${b}`, ans, d, rng, "ltr", null, null, { prompt: "Add" });
    }
    case "N5": {
      const a0 = rng.randint(2, 9);
      const b0 = rng.randint(10 - a0, 9);
      const a1 = rng.randint(1, 7);
      const b1 = rng.randint(1, 8 - a1);
      const a = 10 * a1 + a0, b = 10 * b1 + b0, ans = a + b;
      const forgot = (a1 + b1) * 10 + (a0 + b0 - 10);
      const concat = parseInt(`${a1 + b1}${a0 + b0}`, 10);
      const d = numFill(ans, [[forgot, "forgot_carry"], [concat, "carry_concat"]]);
      return mcq(skill, "جمع کریں", `${a} + ${b}`, ans, d, rng, "ltr", null, null, { prompt: "Add" });
    }
    case "N6": {
      const a1 = rng.randint(2, 9), a0 = rng.randint(1, 9);
      const b1 = rng.randint(1, a1 - 1), b0 = rng.randint(0, a0);
      const a = 10 * a1 + a0, b = 10 * b1 + b0, ans = a - b;
      const d = numFill(ans, [[a + b, "added_not_subtracted"], [ans + 10, "tens_error"]]);
      return mcq(skill, "تفریق کریں", `${a} - ${b}`, ans, d, rng, "ltr", null, null, { prompt: "Subtract" });
    }
    case "N7": {
      const a1 = rng.randint(3, 9), a0 = rng.randint(0, 8);
      const b0 = rng.randint(a0 + 1, 9);
      const b1 = rng.randint(1, a1 - 2);
      const a = 10 * a1 + a0, b = 10 * b1 + b0, ans = a - b;
      const smaller = (a1 - b1) * 10 + (b0 - a0);
      const d = numFill(ans, [[smaller, "smaller_from_larger"], [a + b, "added_not_subtracted"]]);
      return mcq(skill, "تفریق کریں", `${a} - ${b}`, ans, d, rng, "ltr", null, null, { prompt: "Subtract" });
    }
    case "N8": {
      const x = rng.randint(2, 9), y = rng.randint(2, 9), ans = x * y;
      const d = numFill(ans, [[x * (y + 1), "adjacent_fact"], [x + y, "added_not_multiplied"]]);
      return mcq(skill, "ضرب کریں", `${x} × ${y}`, ans, d, rng, "ltr", null, null, { prompt: "Multiply" });
    }
    case "N9": {
      const dv = rng.randint(2, 9);
      const q = rng.randint(Math.max(2, Math.ceil(10 / dv)), Math.floor(99 / dv));
      const n = dv * q;
      const d = numFill(q, [[q + 1, "off_by_one"], [n - dv, "subtracted_not_divided"]]);
      return mcq(skill, "تقسیم کریں", `${n} ÷ ${dv}`, q, d, rng, "ltr", null, null, { prompt: "Divide" });
    }
    case "N10": {
      const tpl = rng.choice(pool.word_problems);
      const name = rng.choice(pool.names);
      let a, b, ans, d;
      if (tpl.op === "sub") {
        a = rng.randint(21, 60);
        b = rng.randint(5, a - 10);
        ans = a - b;
        const a1 = Math.floor(a / 10), a0 = a % 10, b1 = Math.floor(b / 10), b0 = b % 10;
        const second = b0 > a0 ? [(a1 - b1) * 10 + (b0 - a0), "smaller_from_larger"] : [ans + 10, "generic"];
        d = numFill(ans, [[a + b, "wrong_operation"], second]);
      } else {
        a = rng.randint(11, 40);
        b = rng.randint(5, 30);
        ans = a + b;
        d = numFill(ans, [[Math.abs(a - b), "wrong_operation"], [ans + 10, "tens_error"]]);
      }
      const text = tpl.template.replaceAll("{name}", name).replaceAll("{a}", String(a)).replaceAll("{b}", String(b)).replaceAll("{obj}", tpl.obj);
      return mcq(skill, "سوال پڑھ کر جواب چنیں", text, ans, d, rng, "rtl", null, null, { prompt: "Read the problem and choose the answer" });
    }
  }
  throw new Error(`Unknown skill ${skill}`);
}

function genReading(skill, rng, pool, knownLetters, focusWords = []) {
  const names = pool.letters.names;
  const order = pool.letters.teaching_order;
  const groups = pool.letters.similar_groups;
  switch (skill) {
    case "R1": {
      const unknown = order.filter((l) => !knownLetters.includes(l));
      const target = unknown.length ? rng.choice(unknown.slice(0, 3)) : rng.choice(order);
      const group = groups.find((g) => g.includes(target)) || [target];
      const similar = group.filter((l) => l !== target);
      const others = order.filter((l) => !group.includes(l));
      const d = [...rng.shuffle(similar).map((l) => [l, "similar_letter"]), ...rng.shuffle(others).slice(0, 2).map((l) => [l, "generic"])];
      return mcq(skill, "مددگار جو حرف بولے، وہ حرف چنیں", "", target, d, rng, "rtl", `حرف کا نام بولیں: «${names[target]}»`, null,
        { prompt: "Choose the letter the helper says", helper: `Say the letter name: «${names[target]}»` });
    }
    case "R2": {
      const words = pool.words;
      const known = new Set(knownLetters);
      const decodable = words.filter((w) => wordLetters(w, names).filter((l) => !known.has(l)).length <= 1);
      const base = decodable.length >= 3 && known.size ? decodable : words;
      const focus = base.filter((w) => focusWords.includes(w)); // words the child misread aloud come first
      const target = rng.choice(focus.length ? focus : base);
      const firstGroup = groups.find((g) => g.includes(target[0])) || [target[0]];
      const similar = words.filter((w) => w !== target && (firstGroup.includes(w[0]) || w[w.length - 1] === target[target.length - 1]));
      const others = words.filter((w) => w !== target && !similar.includes(w));
      const d = [...rng.shuffle(similar).slice(0, 2).map((w) => [w, "similar_word"]), ...rng.shuffle(others).slice(0, 2).map((w) => [w, "generic"])];
      return mcq(skill, "مددگار جو لفظ بولے، وہ لفظ چنیں", "", target, d, rng, "rtl", `یہ لفظ بولیں: «${target}»`, null,
        { prompt: "Choose the word the helper says", helper: `Say this word: «${target}»` });
    }
    case "R3": {
      const c = rng.choice(pool.cloze);
      return mcq(skill, "خالی جگہ کے لیے صحیح لفظ چنیں", c.sentence, c.answer, c.distractors.map((x) => [x, "meaning"]), rng, "rtl", null, null,
        { prompt: "Choose the right word for the blank" });
    }
    case "R4": {
      const p = rng.choice(pool.paragraphs);
      return mcq(skill, "پیراگراف پڑھیں اور جواب چنیں", p.question, p.answer, p.distractors.map((x) => [x, "look_back"]), rng, "rtl", null, p.text,
        { prompt: "Read the paragraph and choose the answer" });
    }
    case "R5": {
      const s = rng.choice(pool.stories);
      return {
        skill_id: skill, kind: "read_aloud", prompt_ur: "کہانی بلند آواز سے پڑھیں۔ مددگار سنے اور بتائے۔",
        helper_ur: "تین یا کم غلطیاں ہوں تو ✓ دبائیں", text: s.text, stimulus: "", dir: "rtl", answer: "",
        prompt_en: "Read the story aloud. The helper listens and marks it.",
        helper_en: "Tap ✓ if there are 3 or fewer mistakes", stimulus_en: null,
        options: [
          { text: "✓ ٹھیک پڑھا", text_en: "✓ Read well", correct: true, error: null },
          { text: "✗ زیادہ غلطیاں", text_en: "✗ Many mistakes", correct: false, error: "similar_word" },
        ],
      };
    }
    case "R6": {
      const s = rng.choice(pool.stories);
      const q = rng.choice(s.questions);
      const err = q.kind === "inferential" ? "inference" : "look_back";
      return mcq(skill, "کہانی پڑھیں اور جواب چنیں", q.question, q.answer, q.distractors.map((x) => [x, err]), rng, "rtl", null, s.text,
        { prompt: "Read the story and choose the answer" });
    }
  }
  throw new Error(`Unknown skill ${skill}`);
}

export function generateItem(skill, rng, pool, knownLetters = [], focusWords = []) {
  return skill.startsWith("N") ? genNumeracy(skill, rng, pool) : genReading(skill, rng, pool, [...knownLetters], [...focusWords]);
}

export function buildSession(targetSkill, seed, mode = "practice", reviewSkills = [], knownLetters = [], pool, focusWords = []) {
  const rng = new Rng(seed);
  const review = mode === "practice" ? reviewSkills.slice(0, MAX_REVIEW_PER_SESSION) : [];
  const n = mode === "practice" ? SESSION_SIZE : CHECK_SIZE;
  const items = [];
  const seen = new Set();
  for (let i = 0; i < n; i++) {
    let skill = targetSkill;
    if (REVIEW_POSITIONS.includes(i) && review.length) skill = review.shift();
    let it, key;
    for (let tries = 0; tries < 6; tries++) {
      it = generateItem(skill, rng, pool, knownLetters, focusWords);
      key = JSON.stringify([it.skill_id, it.stimulus, it.text, it.answer]);
      if (!seen.has(key)) break;
    }
    seen.add(key);
    it.id = `${skill}-${seed}-${i}`;
    it.review = skill !== targetSkill;
    items.push(it);
  }
  return items;
}

// ---- mastery -----------------------------------------------------------------------------------
export function updatePosterior(p, correct, kind = "mcq") {
  const guess = PRACTICE_GUESS[kind] ?? 0.33;
  let num, den;
  if (correct) {
    num = p * (1 - PRACTICE_SLIP);
    den = num + (1 - p) * guess;
  } else {
    num = p * PRACTICE_SLIP;
    den = num + (1 - p) * (1 - guess);
  }
  return den > 0 ? num / den : p;
}

export function finishPractice(p, answers) {
  for (const a of answers) if (!a.review) p = updatePosterior(p, a.correct, a.kind || "mcq");
  return p + (1 - p) * PRACTICE_LEARN;
}

export function checkPassed(answers) {
  let p = CHECK_PRIOR;
  for (const a of answers) p = updatePosterior(p, a.correct, a.kind || "mcq");
  return [p >= CHECK_PASS, p];
}

export function scheduleReview(entry, correct, nowMs) {
  if (!entry) return [{ idx: 0, due: nowMs + REVIEW_INTERVALS_DAYS[0] * DAY_MS, lapses: 0 }, false];
  if (correct) {
    const idx = Math.min(entry.idx + 1, REVIEW_INTERVALS_DAYS.length - 1);
    return [{ idx, due: nowMs + REVIEW_INTERVALS_DAYS[idx] * DAY_MS, lapses: entry.lapses }, false];
  }
  const lapses = entry.lapses + 1;
  return [{ idx: 0, due: nowMs + DAY_MS, lapses }, lapses >= LAPSES_TO_RELEARN];
}

export function dueReviews(schedule, nowMs) {
  return Object.entries(schedule)
    .sort((a, b) => a[1].due - b[1].due)
    .filter(([, e]) => e.due <= nowMs)
    .map(([s]) => s);
}

export function hintFor(option, errors) {
  return errors[(option && option.error) || "generic"] || errors.generic;
}
