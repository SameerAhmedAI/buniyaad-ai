// Practice mode: the child works through exercises on the shared device, with a helper reading instructions.
// Wrong answers show a hint targeted at the specific mistake. Ends with a mastery check when ready.

import { h, header, toast } from "../ui.js";
import { db } from "../db.js";
import { state } from "../state.js";
import { t, L, skillLabel, domainLabel } from "../i18n.js";
import { buildSession, hintFor } from "../engine/practice.js";
import { applySession, currentTargets, getProgress, newSeed, reviewsDue, saveProgress, skillState } from "../learning.js";
import { completeMatching } from "../assignments.js";

// Extension point: Phase 3 adds read-aloud recording for read_aloud items. (item, mark, ctx) -> element
export const readAloudHooks = [];

export async function practiceScreen(childId, domain) {
  const child = await db.get("children", childId);
  if (!child) return h("main", {}, header("بچہ نہیں ملا", "Child not found", "#/"));
  const g = state.graph;
  const progress = await getProgress(childId);
  const targets = await currentTargets(childId, progress);
  const target = targets[domain];
  const main = h("main", { class: "practice" });
  const home = state.role === "student" ? "#/me" : `#/child/${childId}`;
  const title = (en) => header(child.name, `${child.name} · ${en}`, home);
  const sep = state.lang === "en" ? ", " : "، ";

  if (!target) {
    return h(
      "main",
      {},
      title("Practice"),
      h("section", { class: "card center" }, h("p", { class: "big-emoji" }, "🌟"),
        h("p", {}, t(`${g.raw.domains[domain].name_ur} کی سب مہارتیں مکمل!`, `All ${g.raw.domains[domain].name_en} skills mastered!`)))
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
      title(mode === "check" ? "Mastery check" : "Practice"),
      h(
        "section",
        { class: "card center" },
        h("p", { class: "muted" }, mode === "check" ? t("مہارت کی جانچ", "Mastery check") : t("مشق", "Practice")),
        h("h2", {}, skillLabel(g.skills[target])),
        state.lang === "both" ? h("p", { class: "muted" }, g.skills[target].name_en) : null,
        mode === "check"
          ? h("p", {}, t("5 سوال، کوئی اشارہ نہیں۔ 4 صحیح ہوں تو مہارت مکمل!", "5 questions, no hints. 4 correct = mastered."))
          : h("p", {}, t(`${items.length} سوال۔ غلطی ہو تو اشارہ ملے گا۔`, `${items.length} questions. Mistakes get a hint.`)),
        reviews.length ? h("p", { class: "muted" }, `${t("دہرائی", "Review")}: ${reviews.map((s) => skillLabel(g.skills[s])).join(sep)}`) : null,
        h("button", { class: "btn big start", onclick: () => show() }, t("شروع کریں ▶", "Start ▶"))
      )
    );
  };

  const show = () => {
    if (i >= items.length) return finish();
    const it = items[i];
    const numeric = it.dir === "ltr";
    const stimulus = state.lang === "en" && it.stimulus_en ? it.stimulus_en : it.stimulus;
    let answered = false;

    const optionButtons = it.options.map((o) =>
      h("button", { class: `option ${numeric ? "numeric" : ""}`, dir: numeric ? "ltr" : "rtl", "data-c": o.correct ? "1" : null, onclick: (e) => pick(o, e.currentTarget) }, optionText(o))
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
            h("div", { class: "hint" }, h("p", { class: "hint-ur" }, "💡 ", L(hint, "hint")), state.lang === "both" ? h("p", { class: "en" }, hint.hint_en) : null),
            h("button", { class: "btn", onclick: next }, t("اگلا ◀", "Next ▶"))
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
      title(`${mode === "check" ? "Check" : "Practice"} · ${i + 1}/${items.length}`),
      h("div", { class: "dots" }, items.map((_, k) => h("span", { class: k < i ? (answers[k].correct ? "dot ok" : "dot no") : k === i ? "dot now" : "dot" }))),
      h(
        "section",
        { class: "card stimulus-card" },
        it.review ? h("span", { class: "chip notyet small" }, t("دہرائی", "Review")) : null,
        h("p", { class: "instruction" }, L(it, "prompt")),
        it.helper_ur ? h("p", { class: "helper" }, `👩‍🏫 ${t("مددگار", "Helper")}: `, h("strong", {}, L(it, "helper"))) : null,
        it.text ? h("p", { class: "ref-text story", dir: "rtl" }, it.text) : null,
        stimulus ? h("div", { class: `stimulus ${numeric ? "numeric" : ""} len-${Math.min(4, Math.ceil(stimulus.length / 40))}`, dir: numeric ? "ltr" : state.lang === "en" && it.stimulus_en ? "ltr" : "rtl" }, stimulus) : null,
        it.kind === "read_aloud" ? readAloudHooks.map((fn) => fn(it, (correct) => pick(it.options[correct ? 0 : 1], optionButtons[correct ? 0 : 1]), { childId, progress })) : null
      ),
      h("div", { class: `options n${optionButtons.length}` }, optionButtons),
      feedback
    );
  };

  const finish = async () => {
    const summary = applySession(progress, target, mode, answers);
    await saveProgress(progress);
    await completeMatching(childId, "practice", { domain });
    const nextTargets = await currentTargets(childId, progress);
    const stars = summary.total ? Math.round((3 * summary.correct) / summary.total) : 0;
    let message;
    if (mode === "check" && summary.passed) {
      message = [
        h("p", { class: "big-emoji" }, "🏆"),
        h("h2", { class: "mastered-title" }, t("نئی مہارت مکمل!", "New skill mastered!")),
        nextTargets[domain]
          ? h("p", {}, `${t("اگلی مہارت", "Next skill")}: `, h("strong", {}, skillLabel(g.skills[nextTargets[domain]])))
          : h("p", {}, t("اس حصے کی سب مہارتیں مکمل!", `All ${domainLabel(g.raw.domains[domain])} skills mastered!`)),
      ];
      toast(t("شاباش! 🌟", "Well done! 🌟"));
    } else if (mode === "check") {
      message = [h("p", { class: "big-emoji" }, "💪"), h("h2", {}, t("تقریباً!", "Almost!")), h("p", {}, t("تھوڑی اور مشق، پھر دوبارہ جانچ۔", "A bit more practice, then try again."))];
    } else {
      message = [
        h("p", { class: "big-emoji" }, "⭐".repeat(Math.max(1, stars))),
        h("h2", {}, `${summary.correct} / ${summary.total} ${t("صحیح", "correct")}`),
        summary.readyForCheck
          ? h("p", { class: "alert ok" }, t("اگلی بار مہارت کی جانچ ہوگی!", "Ready for the mastery check next time!"))
          : h("p", {}, t("بہت اچھے! مشق جاری رکھیں۔", "Well done! Keep practising.")),
      ];
    }
    if (summary.relearn) message.push(h("p", { class: "alert" }, `${t("دوبارہ سیکھنی ہے", "Needs relearning")}: ${summary.relearn.map((s) => skillLabel(g.skills[s])).join(sep)}`));
    main.replaceChildren(
      title("Done"),
      h("section", { class: "card center" }, ...message,
        h("div", { class: "row-actions center" },
          h("button", { class: "btn again", onclick: () => { location.hash = `#/practice/${childId}/${domain}?r=${Date.now()}`; } }, t("دوبارہ مشق", "Practise again")),
          h("a", { class: "btn ghost", href: home }, t("نتیجہ دیکھیں", "View progress"))))
    );
  };

  intro();
  return main;
}

// Read-aloud marking buttons have Urdu labels in the item; translate them for the English UI.
function optionText(o) {
  if (state.lang === "en" && o.text_en) return o.text_en;
  return o.text;
}

const PRAISE_UR = ["شاباش! 🌟", "بہت خوب! 👏", "زبردست! ✨", "بالکل صحیح! ✅", "واہ! 🎉"];
const PRAISE_EN = ["Well done! 🌟", "Great! 👏", "Excellent! ✨", "Exactly right! ✅", "Wow! 🎉"];
function praise() {
  const k = Math.floor(Math.random() * PRAISE_UR.length);
  return state.lang === "en" ? PRAISE_EN[k] : PRAISE_UR[k];
}
