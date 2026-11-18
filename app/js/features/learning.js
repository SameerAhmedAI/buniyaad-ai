// Phase 2 feature: registers the learning system (practice route, lesson cards, progress, error insights).

import { h, bi } from "../ui.js";
import { state } from "../state.js";
import { addRoute } from "../app.js";
import { childActionHooks, childCardHooks, childResultHooks } from "../screens/child.js";
import { groupSectionHooks } from "../screens/group.js";
import { dashboardHooks } from "../screens/dashboard.js";
import { practiceScreen } from "../screens/practice.js";
import { currentTargets, effectiveMastered, getProgress, reviewsDue, skillState, topErrors } from "../learning.js";
import { listChildren } from "../data.js";

export async function learningFeature() {
  addRoute(/^#\/practice\/([\w-]+)\/(\w+)/, (m) => practiceScreen(m[1], m[2]));

  // Child page: show skills mastered through practice on the map and in the stats
  childResultHooks.push(async (child, result) => {
    const mastered = await effectiveMastered(child.id);
    const g = state.graph;
    return {
      ...result,
      mastered: g.order.filter((s) => mastered.has(s)),
      not_mastered: result.not_mastered.filter((s) => !mastered.has(s)).concat(result.mastered.filter((s) => !mastered.has(s))),
      root_gaps: g.rootGaps(mastered),
    };
  });

  // Child page: practice buttons per area
  childActionHooks.push((child, result) => {
    if (!result) return null;
    const box = h("span", { class: "practice-buttons" });
    currentTargets(child.id).then(async (targets) => {
      const progress = await getProgress(child.id);
      for (const [d, s] of Object.entries(targets)) {
        const mode = skillState(progress, s).mode;
        box.append(h("a", { class: "btn", href: `#/practice/${child.id}/${d}` }, `${mode === "check" ? "🏁 جانچ" : "✏️ مشق"}: ${state.graph.raw.domains[d].name_ur}`));
      }
    });
    return box;
  });

  // Child page: progress card
  childCardHooks.push(async (child) => {
    const p = await getProgress(child.id);
    if (!p.log.length) return null;
    const g = state.graph;
    const errs = topErrors([p], 3);
    const due = reviewsDue(p);
    return h(
      "section",
      { class: "card" },
      bi("مشق کی پیش رفت", "Practice progress", "section-title"),
      h(
        "div",
        { class: "stats" },
        stat(p.log.length, "سیشن", "Sessions"),
        stat(p.mastered.length, "مشق سے نئی مہارتیں", "Skills mastered through practice"),
        stat(due.length, "دہرائی باقی", "Reviews due")
      ),
      p.mastered.length ? h("p", {}, "نئی مہارتیں: ", p.mastered.map((s) => h("span", { class: "chip mastered small" }, g.skills[s].name_ur))) : null,
      errs.length
        ? h("div", {}, h("h3", {}, "عام غلطیاں · Common mistakes"), h("ul", {}, errs.map(([k, n]) => h("li", {}, `${state.bundle.error_catalog.errors[k].teacher_en} (${n}×)`))))
        : null
    );
  });

  // Group page: lesson card + common mistakes + practice links
  groupSectionHooks.push(async ({ skillId, domain, members }) => {
    const card = state.bundle.lesson_cards?.cards?.[skillId];
    const progresses = await Promise.all(members.map((c) => getProgress(c.id)));
    const errs = topErrors(progresses, 3);
    return h(
      "div",
      {},
      card ? lessonCard(card) : null,
      errs.length
        ? h("section", { class: "card" }, bi("اس گروپ کی عام غلطیاں", "Common mistakes in this group", "section-title"),
            h("ul", {}, errs.map(([k, n]) => h("li", {}, h("strong", {}, state.bundle.error_catalog.errors[k].hint_ur), h("div", { class: "en" }, `${state.bundle.error_catalog.errors[k].teacher_en} · ${n}×`)))))
        : null,
      members.length
        ? h("section", { class: "card" }, bi("مشق کی باری", "Practice rotation (5 min each)", "section-title"),
            h("div", { class: "row-actions" }, members.map((c) => h("a", { class: "btn ghost small", href: `#/practice/${c.id}/${domain}` }, `✏️ ${c.name}`))))
        : null
    );
  });

  // Dashboard: practice summary
  dashboardHooks.push(async () => {
    const kids = await listChildren();
    const ps = await Promise.all(kids.map((c) => getProgress(c.id)));
    const sessions = ps.reduce((a, p) => a + p.log.length, 0);
    if (!sessions) return null;
    const gained = ps.reduce((a, p) => a + p.mastered.length, 0);
    const errs = topErrors(ps, 3);
    return h(
      "section",
      { class: "card" },
      bi("مشق کا خلاصہ", "Practice summary", "section-title"),
      h("div", { class: "stats" }, stat(sessions, "سیشن", "Practice sessions"), stat(gained, "نئی مہارتیں", "Skills mastered through practice")),
      errs.length ? h("p", { class: "muted" }, "کلاس کی عام غلطیاں · Class-wide mistakes: ", errs.map(([k]) => state.bundle.error_catalog.errors[k].teacher_en).join(" · ")) : null
    );
  });
}

export function lessonCard(card) {
  const stage = (ur, en, steps, cls) =>
    h("div", { class: `stage ${cls}` }, h("h4", {}, ur, h("span", { class: "en" }, ` ${en}`)), h("ol", {}, steps.map((s) => h("li", {}, s))));
  return h(
    "section",
    { class: "card lesson" },
    bi("سبق کا کارڈ", `Lesson card · ${card.minutes} min`, "section-title"),
    h("p", { class: "objective" }, "🎯 ", card.objective_ur, h("span", { class: "en" }, ` ${card.objective_en}`)),
    h("p", {}, h("strong", {}, "سامان: "), card.materials_ur),
    stage("۱۔ چیزوں سے", "Concrete", card.concrete_ur, "concrete"),
    stage("۲۔ تصویروں سے", "Pictorial", card.pictorial_ur, "pictorial"),
    stage("۳۔ علامتوں سے", "Abstract", card.abstract_ur, "abstract"),
    h("p", { class: "check" }, "✅ ", card.check_ur)
  );
}

function stat(value, ur, en) {
  return h("div", { class: "stat" }, h("div", { class: "value" }, String(value)), bi(ur, en));
}
