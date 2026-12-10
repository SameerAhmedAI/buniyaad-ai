// Child result: skill map, root gaps, history.

import { h, bi, header, skillMap, skillName } from "../ui.js";
import { db } from "../db.js";
import { state } from "../state.js";
import { diagnosticsFor, gradesBehind, statusFn } from "../data.js";
import { primaryGaps } from "../engine/grouping.js";
import { t, domainLabel } from "../i18n.js";

export async function childScreen(childId) {
  const child = await db.get("children", childId);
  if (!child) return h("main", {}, header("بچہ نہیں ملا", "Child not found", "#/"));
  const diags = await diagnosticsFor(childId);
  const latest = diags[diags.length - 1];
  const prev = diags[diags.length - 2];
  let r = latest ? latest.result : null;
  for (const fn of childResultHooks) if (r) r = await fn(child, r);
  const g = state.graph;

  const content = [];
  if (!r) {
    content.push(h("section", { class: "card" }, h("p", {}, t("ابھی جانچ نہیں ہوئی۔", "Not tested yet.")), h("a", { class: "btn", href: `#/diagnose/${child.id}` }, t("جانچ شروع کریں", "Start diagnostic"))));
  } else {
    const primary = primaryGaps(g, r.root_gaps);
    const behind = gradesBehind(child, r);
    const gained = prev ? r.mastered.filter((s) => !prev.result.mastered.includes(s)) : [];
    content.push(
      h(
        "section",
        { class: "card summary" },
        h(
          "div",
          { class: "stats" },
          stat(r.mastered.length, "مہارتیں آتی ہیں", "Skills mastered"),
          stat(r.root_gaps.length, "یہاں سے شروع", "Root gaps"),
          stat(r.items_used, "سوالات", "Items used"),
          prev ? stat(`+${gained.length}`, "نئی مہارتیں", "New since last") : null
        ),
        behind >= 2 ? h("p", { class: "alert" }, t(`⚠ تقریباً ${behind} جماعت پیچھے`, `⚠ About ${behind} grades behind`)) : null,
        h("h3", {}, t("سب سے پہلے یہ سکھائیں", "Teach this first")),
        h(
          "ul",
          { class: "first-gaps" },
          Object.entries(primary).map(([d, s]) =>
            h("li", {}, h("span", { class: "chip gap" }, skillName(s)), h("span", { class: "muted" }, ` ${domainLabel(g.raw.domains[d])}`))
          ),
          Object.keys(primary).length ? null : h("li", {}, t("سب مہارتیں آتی ہیں 🎉", "On track"))
        ),
        h("div", { class: "row-actions" }, ...childActions(child, r))
      ),
      h("section", { class: "card" }, bi("مہارتوں کا نقشہ", "Skill map", "section-title"), skillMap(statusFn(r), { highlight: Object.values(primary) }))
    );
  }
  for (const fn of childCardHooks) {
    const card = await fn(child, r);
    if (card) content.push(card);
  }
  if (diags.length) {
    content.push(
      h(
        "section",
        { class: "card" },
        bi("جانچ کی تاریخ", "Diagnostic history", "section-title"),
        h(
          "ul",
          { class: "history" },
          diags
            .slice()
            .reverse()
            .map((d) => h("li", {}, new Date(d.date).toLocaleDateString("en-GB"), " · ", `${d.result.mastered.length}/${g.ids.length} ${t("مہارتیں", "skills")}`, " · ", `${d.result.items_used} ${t("سوالات", "items")}`))
        )
      )
    );
  }
  return h("main", {}, header(child.name, `${child.name} · Class ${child.cls}`, "#/"), ...content);
}

// Extension points used by later phases:
export const childActionHooks = []; // (child, result) -> element: buttons in the summary card
export const childCardHooks = []; // async (child, result) -> element: extra cards
export const childResultHooks = []; // async (child, result) -> result: e.g. merge practice mastery
function childActions(child, result) {
  return [
    h("a", { class: "btn ghost", href: `#/diagnose/${child.id}` }, t("دوبارہ جانچ", "Re-test")),
    ...childActionHooks.map((fn) => fn(child, result)).filter(Boolean),
  ];
}

function stat(value, ur, en) {
  return h("div", { class: "stat" }, h("div", { class: "value" }, String(value)), bi(ur, en));
}
