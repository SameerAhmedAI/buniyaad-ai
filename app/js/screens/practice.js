// Practice mode: the child works through exercises on the shared device, with a helper reading instructions.
// Wrong answers show a hint targeted at the specific mistake. Ends with a mastery check when ready.

import { h, header, toast } from "../ui.js";
import { db } from "../db.js";
import { state } from "../state.js";
import { buildSession, hintFor } from "../engine/practice.js";
import { applySession, currentTargets, getProgress, newSeed, reviewsDue, saveProgress, skillState } from "../learning.js";

// Extension point: Phase 3 adds read-aloud recording for read_aloud items.
export const readAloudHooks = [];

export async function practiceScreen(childId, domain) {
  const child = await db.get("children", childId);
  if (!child) return h("main", {}, header("بچہ نہیں ملا", "Child not found", "#/"));
  const g = state.graph;
  const progress = await getProgress(childId);
  const targets = await currentTargets(childId, progress);
  const target = targets[domain];
  const main = h("main", { class: "practice" });

  if (!target) {
    return h(
      "main",
      {},
      header(child.name, "Practice", `#/child/${childId}`),
      h("section", { class: "card center" }, h("p", { class: "big-emoji" }, "🌟"), h("p", {}, `${g.raw.domains[domain].name_ur} کی سب مہارتیں مکمل! · All skills in this area mastered.`))
    );
  }

  const st = skillState(progress, target);
  const mode = st.mode === "check" ? "check" : "practice";
  const reviews = mode === "practice" ? reviewsDue(progress).filter((s) => s !== target) : [];
  const items = buildSession(target, newSeed(), mode, reviews, progress.known_letters, state.bundle.reading_pool, progress.missed_words || []);
  const answers = [];
  let i = 0;

  const intro = () => {
    main.replaceChildren(
      header(child.name, mode === "check" ? "Mastery check" : "Practice", `#/child/${childId}`),
      h(
        "section",
        { class: "card center" },
        h("p", { class: "muted" }, mode === "check" ? "مہارت کی جانچ · Mastery check" : "مشق · Practice"),
        h("h2", {}, g.skills[target].name_ur),
        h("p", { class: "muted" }, g.skills[target].name_en),
        mode === "check"
          ? h("p", {}, "5 سوال، کوئی اشارہ نہیں۔ 4 صحیح ہوں تو مہارت مکمل! · 5 questions, no hints. 4 correct = mastered.")
          : h("p", {}, `${items.length} سوال۔ غلطی ہو تو اشارہ ملے گا۔ · ${items.length} questions with hints.`),
        reviews.length ? h("p", { class: "muted" }, `دہرائی: ${reviews.map((s) => g.skills[s].name_ur).join("، ")} · includes review`) : null,
        h("button", { class: "btn big", onclick: () => show() }, "شروع کریں ▶")
      )
    );
  };

  const show = () => {
    if (i >= items.length) return finish();
    const it = items[i];
    const numeric = it.dir === "ltr";
    let answered = false;

    const optionButtons = it.options.map((o) =>
      h("button", { class: `option ${numeric ? "numeric" : ""}`, dir: numeric ? "ltr" : "rtl", "data-c": o.correct ? "1" : null, onclick: (e) => pick(o, e.currentTarget) }, o.text)
    );
    const feedback = h("div", { class: "feedback" });

    const pick = (o, btn) => {
      if (answered) return;
      answered = true;
      answers.push({ item_id: it.id, skill_id: it.skill_id, kind: it.kind, correct: o.correct, error: o.error, review: it.review, answer: it.answer });
      optionButtons.forEach((b, k) => {
        b.disabled = true;
        if (it.options[k].correct && it.kind === "mcq") b.classList.add("right");
      });
      if (o.correct) {
        btn.classList.add("right");
        feedback.replaceChildren(h("p", { class: "praise" }, praise()));
        setTimeout(next, 900);
      } else {
        btn.classList.add("wrong");
        if (mode === "practice") {
          const hint = hintFor(o, state.bundle.error_catalog.errors);
          feedback.replaceChildren(
            h("div", { class: "hint" }, h("p", { class: "hint-ur" }, "💡 ", hint.hint_ur), h("p", { class: "en" }, hint.hint_en)),
            h("button", { class: "btn", onclick: next }, "اگلا ◀ · Next")
          );
        } else {
          setTimeout(next, 700);
        }
      }
    };
    const next = () => {
      i += 1;
      show();
    };

    main.replaceChildren(
      header(child.name, `${mode === "check" ? "Check" : "Practice"} · ${i + 1}/${items.length}`, `#/child/${childId}`),
      h("div", { class: "dots" }, items.map((_, k) => h("span", { class: k < i ? (answers[k].correct ? "dot ok" : "dot no") : k === i ? "dot now" : "dot" }))),
      h(
        "section",
        { class: "card stimulus-card" },
        it.review ? h("span", { class: "chip notyet small" }, "دہرائی · Review") : null,
        h("p", { class: "instruction" }, it.prompt_ur),
        it.helper_ur ? h("p", { class: "helper" }, "👩‍🏫 مددگار: ", h("strong", {}, it.helper_ur)) : null,
        it.text ? h("p", { class: "ref-text story" }, it.text) : null,
        it.stimulus ? h("div", { class: `stimulus ${numeric ? "numeric" : ""} len-${Math.min(4, Math.ceil(it.stimulus.length / 40))}`, dir: numeric ? "ltr" : "rtl" }, it.stimulus) : null,
        it.kind === "read_aloud" ? readAloudHooks.map((fn) => fn(it, (correct) => pick(it.options[correct ? 0 : 1], optionButtons[correct ? 0 : 1]), { childId, progress })) : null
      ),
      h("div", { class: `options n${optionButtons.length}` }, optionButtons),
      feedback
    );
  };

  const finish = async () => {
    const summary = applySession(progress, target, mode, answers);
    await saveProgress(progress);
    const nextTargets = await currentTargets(childId, progress);
    const stars = summary.total ? Math.round((3 * summary.correct) / summary.total) : 0;
    let message;
    if (mode === "check" && summary.passed) {
      message = [h("p", { class: "big-emoji" }, "🏆"), h("h2", {}, "نئی مہارت مکمل!"), h("p", { class: "muted" }, "New skill mastered!"),
        nextTargets[domain] ? h("p", {}, "اگلی مہارت: ", h("strong", {}, g.skills[nextTargets[domain]].name_ur)) : h("p", {}, "اس حصے کی سب مہارتیں مکمل!")];
      toast("شاباش! 🌟");
    } else if (mode === "check") {
      message = [h("p", { class: "big-emoji" }, "💪"), h("h2", {}, "تقریباً!"), h("p", {}, "تھوڑی اور مشق، پھر دوبارہ جانچ۔ · A bit more practice, then try again.")];
    } else {
      message = [h("p", { class: "big-emoji" }, "⭐".repeat(Math.max(1, stars))), h("h2", {}, `${summary.correct} / ${summary.total} صحیح`),
        summary.readyForCheck ? h("p", { class: "alert ok" }, "اگلی بار مہارت کی جانچ ہوگی! · Ready for the mastery check next time.") : h("p", {}, "بہت اچھے! مشق جاری رکھیں۔ · Keep practising.")];
    }
    if (summary.relearn) message.push(h("p", { class: "alert" }, `دوبارہ سیکھنی ہے: ${summary.relearn.map((s) => g.skills[s].name_ur).join("، ")}`));
    main.replaceChildren(
      header(child.name, "Done", `#/child/${childId}`),
      h("section", { class: "card center" }, ...message,
        h("div", { class: "row-actions center" },
          h("button", { class: "btn", onclick: () => { location.hash = `#/practice/${childId}/${domain}?r=${Date.now()}`; } }, "دوبارہ مشق · Practise again"),
          h("a", { class: "btn ghost", href: `#/child/${childId}` }, "نتیجہ دیکھیں · View progress")))
    );
  };

  intro();
  return main;
}

const PRAISE = ["شاباش! 🌟", "بہت خوب! 👏", "زبردست! ✨", "بالکل صحیح! ✅", "واہ! 🎉"];
function praise() {
  return PRAISE[Math.floor(Math.random() * PRAISE.length)];
}
