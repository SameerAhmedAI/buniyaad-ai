// Phase 2 feature: registers the learning system (practice route, lesson cards, progress, error insights).

import { h, bi } from "../ui.js";
import { state } from "../state.js";
import { addRoute } from "../app.js";
import { childActionHooks, childCardHooks, childResultHooks } from "../screens/child.js";
import { groupSectionHooks } from "../screens/group.js";
import { dashboardHooks, dashboardResultHooks } from "../screens/dashboard.js";
import { practiceScreen } from "../screens/practice.js";
import { currentTargets, effectiveMastered, getProgress, reviewsDue, skillState, topErrors } from "../learning.js";
import { listChildren } from "../data.js";
import { t, L, skillLabel, domainLabel } from "../i18n.js";

export async function learningFeature() {
  addRoute(/^#\/practice\/([\w-]+)\/(\w+)/, (m) => practiceScreen(m[1], m[2]));

  // Child page and dashboard: include skills mastered through practice
  const mergePractice = async (child, result) => {
    const mastered = await effectiveMastered(child.id);
    const g = state.graph;
    return {
      ...result,
      mastered: g.order.filter((s) => mastered.has(s)),
      not_mastered: result.not_mastered.filter((s) => !mastered.has(s)).concat(result.mastered.filter((s) => !mastered.has(s))),
      root_gaps: g.rootGaps(mastered),
    };
  };
  childResultHooks.push(mergePractice);
  dashboardResultHooks.push(mergePractice);

  // Child page: practice buttons per area
  childActionHooks.push((child, result) => {
    if (!result) return null;
    const box = h("span", { class: "practice-buttons" });
    currentTargets(child.id).then(async (targets) => {
      const progress = await getProgress(child.id);
      for (const [d, s] of Object.entries(targets)) {
        const mode = skillState(progress, s).mode;
        box.append(h("a", { class: "btn", href: `#/practice/${child.id}/${d}` }, `${mode === "check" ? t("🏁 جانچ", "🏁 Check") : t("✏️ مشق", "✏️ Practise")}: ${domainLabel(state.graph.raw.domains[d])}`));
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
      p.mastered.length ? h("p", {}, t("نئی مہارتیں: ", "New skills: "), p.mastered.map((s) => h("span", { class: "chip mastered small" }, skillLabel(g.skills[s])))) : null,
      errs.length
        ? h("div", {}, h("h3", {}, t("عام غلطیاں", "Common mistakes")), h("ul", {}, errs.map(([k, n]) => h("li", {}, `${state.bundle.error_catalog.errors[k].teacher_en} (${n}×)`))))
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
            h("ul", {}, errs.map(([k, n]) => h("li", {}, h("strong", {}, L(state.bundle.error_catalog.errors[k], "hint")), h("div", { class: "en" }, `${state.bundle.error_catalog.errors[k].teacher_en} · ${n}×`)))))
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
      errs.length ? h("p", { class: "muted" }, t("کلاس کی عام غلطیاں: ", "Class-wide mistakes: "), errs.map(([k]) => state.bundle.error_catalog.errors[k].teacher_en).join(" · ")) : null
    );
  });
}

export function lessonCard(card) {
  const en = state.lang === "en";
  const steps = (key) => (en && card[`${key}_en`]) || card[`${key}_ur`];
  const stage = (ur, enLabel, key, cls) =>
    h("div", { class: `stage ${cls}` }, h("h4", {}, t(ur, enLabel)), h("ol", {}, steps(key).map((s) => h("li", {}, s))));
  return h(
    "section",
    { class: "card lesson" },
    bi("سبق کا کارڈ", `Lesson card · ${card.minutes} min`, "section-title"),
    h("p", { class: "objective" }, "🎯 ", L(card, "objective")),
    h("p", {}, h("strong", {}, t("سامان: ", "Materials: ")), L(card, "materials")),
    stage("۱۔ چیزوں سے", "1. With objects", "concrete", "concrete"),
    stage("۲۔ تصویروں سے", "2. With pictures", "pictorial", "pictorial"),
    stage("۳۔ علامتوں سے", "3. With symbols", "abstract", "abstract"),
    h("p", { class: "check" }, "✅ ", L(card, "check"))
  );
}

function stat(value, ur, en) {
  return h("div", { class: "stat" }, h("div", { class: "value" }, String(value)), bi(ur, en));
}
