// Group page: who is in the group and what to teach them.

import { h, bi, header } from "../ui.js";
import { state } from "../state.js";
import { latestDiagnostic, listChildren } from "../data.js";
import { primaryGaps } from "../engine/grouping.js";
import { t, L } from "../i18n.js";

// Extension point: later phases add lesson cards, practice links and AI activities here.
export const groupSectionHooks = [];

export async function groupScreen(domain, skillId) {
  const g = state.graph;
  const skill = g.skills[skillId];
  if (!skill) return h("main", {}, header("گروپ نہیں ملا", "Group not found", "#/dashboard"));

  const members = [];
  for (const c of await listChildren()) {
    const d = await latestDiagnostic(c.id);
    if (d && primaryGaps(g, d.result.root_gaps)[domain] === skillId) members.push(c);
  }
  const act = state.bundle.activities[skillId];
  const extra = await Promise.all(groupSectionHooks.map((fn) => fn({ domain, skillId, skill, members })));

  return h(
    "main",
    {},
    header(skill.name_ur, skill.name_en, "#/dashboard"),
    h(
      "section",
      { class: "card" },
      bi(`گروپ کے بچے (${members.length})`, `Children in this group (${members.length})`, "section-title"),
      h("p", { class: "muted" }, t(`عام طور پر جماعت ${skill.expected_class} میں آتا ہے`, `Normally expected by Class ${skill.expected_class}`)),
      h("ul", { class: "child-list" }, members.map((c) => h("li", {}, h("a", { href: `#/child/${c.id}` }, c.name), h("span", { class: "muted" }, ` · ${t("جماعت", "Class")} ${c.cls}`))))
    ),
    ...extra.filter(Boolean),
    act ? activityCard(act, "آج کی سرگرمی", "Today's activity (offline)") : null
  );
}

export function activityCard(act, ur, en) {
  return h(
    "section",
    { class: "card activity" },
    bi(ur, en, "section-title"),
    h("h3", {}, L(act, "title"), h("span", { class: "muted" }, ` · ${act.minutes || 10} ${t("منٹ", "min")}`)),
    L(act, "materials") ? h("p", {}, h("strong", {}, t("سامان: ", "Materials: ")), L(act, "materials")) : null,
    h("ol", {}, ((state.lang === "en" && act.steps_en) || act.steps_ur || []).map((s) => h("li", {}, s)))
  );
}
