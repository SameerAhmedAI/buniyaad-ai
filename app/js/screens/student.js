// Student dashboard: the child's own record. Pending tasks from the teacher (notifications), taking a test,
// results over time, where they need help, practice, and progress.

import { h, bi, header, skillMap, progressRing } from "../ui.js";
import { db } from "../db.js";
import { state } from "../state.js";
import { t, L, skillLabel, domainLabel } from "../i18n.js";
import { diagnosticsFor } from "../data.js";
import { effectiveMastered, getProgress, currentTargets, reviewsDue } from "../learning.js";
import { forChild, markSeen } from "../assignments.js";
import { avatar } from "./welcome.js";

export async function studentScreen() {
  const child = await db.get("children", state.studentId);
  if (!child) {
    location.hash = "#/welcome";
    return h("main", {});
  }
  const g = state.graph;
  const diags = await diagnosticsFor(child.id);
  const latest = diags[diags.length - 1];
  const progress = await getProgress(child.id);
  const mastered = await effectiveMastered(child.id, progress);
  const targets = latest ? await currentTargets(child.id, progress) : {};
  const tasks = await forChild(child.id);
  const pending = tasks.filter((a) => a.status === "pending");
  const done = tasks.filter((a) => a.status === "done").slice(0, 5);
  const due = reviewsDue(progress);
  const stars = progress.log.reduce((s, l) => s + (l.correct || 0), 0);

  const statusOf = (s) => {
    if (!latest) return "unknown";
    if (mastered.has(s)) return "mastered";
    if (g.rootGaps(mastered).includes(s)) return "gap";
    return latest.result.not_mastered.includes(s) || latest.result.mastered.includes(s) ? "notyet" : "unknown";
  };

  // Notifications are shown as "new" once, then marked seen
  setTimeout(() => markSeen(child.id), 1500);

  const taskRow = (a) => {
    const isTest = a.type === "diagnostic";
    const href = isTest ? `#/diagnose/${child.id}` : `#/practice/${child.id}/${a.domain}`;
    return h(
      "li",
      { class: `task ${a.seen ? "" : "new"}` },
      h("span", { class: "task-icon" }, isTest ? "📝" : "✏️"),
      h("span", { class: "task-text" },
        h("strong", {}, isTest ? t("استاد نے نئی جانچ بھیجی ہے", "New test from your teacher") : `${t("مشق", "Practice")}: ${domainLabel(g.raw.domains[a.domain])}`),
        h("span", { class: "muted" }, ` · ${new Date(a.createdAt).toLocaleDateString("en-GB")}`),
        a.seen ? null : h("span", { class: "new-tag" }, t("نیا", "New"))),
      h("a", { class: "btn small", href }, isTest ? t("جانچ شروع کریں", "Start test") : t("شروع کریں", "Start"))
    );
  };

  const helpCards = Object.entries(targets).map(([d, s]) => {
    const card = state.bundle.lesson_cards?.cards?.[s];
    return h(
      "div",
      { class: "help-card" },
      h("div", { class: "help-domain" }, domainLabel(g.raw.domains[d])),
      h("h3", {}, skillLabel(g.skills[s])),
      card ? h("p", { class: "muted" }, L(card, "objective")) : null,
      h("a", { class: "btn", href: `#/practice/${child.id}/${d}` }, t("✏️ مشق کریں", "✏️ Practise this"))
    );
  });

  const results = diags.slice().reverse().map((d, k, arr) => {
    const prev = arr[k + 1];
    const gained = prev ? d.result.mastered.filter((s) => !prev.result.mastered.includes(s)) : [];
    const frac = d.result.mastered.length / g.ids.length;
    return h(
      "li",
      { class: "result" },
      h("div", { class: "result-head" },
        h("strong", {}, new Date(d.date).toLocaleDateString("en-GB")),
        h("span", { class: "muted" }, ` · ${d.result.items_used} ${t("سوالات", "questions")}`)),
      h("div", { class: "mini-bar", title: `${d.result.mastered.length} / ${g.ids.length}` },
        h("span", { class: "mini-fill", style: `width:${(frac * 100).toFixed(0)}%` })),
      h("div", { class: "result-meta" },
        `${d.result.mastered.length} / ${g.ids.length} ${t("مہارتیں", "skills")}`,
        gained.length ? h("span", { class: "chip mastered small" }, `+${gained.length} ${t("نئی", "new")}`) : null)
    );
  });

  return h(
    "main",
    { class: "student-dash" },
    header(child.name, child.name, null),
    h(
      "section",
      { class: "card hero" },
      h("div", { class: "hero-id" },
        avatar(child.name, "lg"),
        h("div", {},
          h("h2", {}, t(`السلام علیکم، ${child.name}!`, `Hello, ${child.name}!`)),
          h("p", { class: "muted" }, `${t("جماعت", "Class")} ${child.cls}`),
          h("div", { class: "hero-stats" },
            heroStat("📝", diags.length, t("جانچ", "tests")),
            heroStat("✏️", progress.log.length, t("مشق", "practice")),
            heroStat("⭐", stars, t("ستارے", "stars"))))),
      progressRing(mastered.size, g.ids.length, "مہارتیں آتی ہیں", "skills mastered")
    ),
    h(
      "section",
      { class: `card tasks-card ${pending.length ? "has-pending" : ""}` },
      h("div", { class: "card-head" },
        bi("میرے کام", "My tasks", "section-title"),
        pending.length ? h("span", { class: "count-badge" }, pending.length) : null),
      pending.length
        ? h("ul", { class: "tasks" }, pending.map(taskRow))
        : h("p", { class: "muted" }, t("کوئی نیا کام نہیں۔ شاباش!", "No pending tasks. Well done!")),
      due.length ? h("p", { class: "muted" }, `🔁 ${t("دہرائی باقی", "Reviews due")}: ${due.map((s) => skillLabel(g.skills[s])).join(state.lang === "en" ? ", " : "، ")}`) : null,
      done.length
        ? h("details", { class: "done-tasks" }, h("summary", {}, t("مکمل کام", "Completed tasks")),
            h("ul", {}, done.map((a) => h("li", {}, `✅ ${a.type === "diagnostic" ? t("جانچ", "Test") : `${t("مشق", "Practice")}: ${domainLabel(g.raw.domains[a.domain])}`} · ${new Date(a.completedAt).toLocaleDateString("en-GB")}`))))
        : null
    ),
    latest
      ? null
      : h("section", { class: "card center first-test" },
          h("p", { class: "big-emoji" }, "🚀"),
          h("h2", {}, t("اپنی پہلی جانچ دیں", "Take your first test")),
          h("p", { class: "muted" }, t("تقریباً 10 منٹ۔ ہر سوال کا جواب سکرین پر دیں۔", "About 10 minutes. Answer each question on the screen.")),
          h("a", { class: "btn big", href: `#/diagnose/${child.id}` }, t("جانچ شروع کریں", "Start test"))),
    latest
      ? h("section", { class: "card" },
          bi("مجھے یہ سیکھنا ہے", "Where I need help", "section-title"),
          helpCards.length ? h("div", { class: "help-grid" }, helpCards) : h("p", {}, t("سب مہارتیں آتی ہیں! 🎉", "You've mastered every skill! 🎉")))
      : null,
    latest ? h("section", { class: "card" }, bi("میری مہارتوں کا نقشہ", "My skill map", "section-title"), skillMap(statusOf, { highlight: Object.values(targets) })) : null,
    diags.length
      ? h("section", { class: "card" },
          h("div", { class: "card-head" },
            bi("میرے نتائج", "My results", "section-title"),
            h("a", { class: "btn ghost small", href: `#/diagnose/${child.id}` }, t("دوبارہ جانچ دیں", "Take a test"))),
          h("ul", { class: "results" }, results))
      : null,
    progress.mastered.length
      ? h("section", { class: "card" }, bi("مشق سے سیکھی مہارتیں", "Skills I mastered by practising", "section-title"),
          h("div", { class: "badges" }, progress.mastered.map((s) => h("span", { class: "skill-badge" }, "🏅 ", skillLabel(g.skills[s])))))
      : null
  );
}

function heroStat(icon, value, label) {
  return h("span", { class: "hero-stat" }, h("b", {}, `${icon} ${value}`), h("span", { class: "muted" }, ` ${label}`));
}
