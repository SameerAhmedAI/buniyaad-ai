// Class dashboard: heatmap of children x skills, groups by earliest gap, children far behind.

import { h, bi, header, legend } from "../ui.js";
import { state } from "../state.js";
import { gradesBehind, latestDiagnostic, listChildren, statusFn } from "../data.js";
import { groupClass } from "../engine/grouping.js";

// Extension point: async () -> element, rendered after the stats card.
export const dashboardHooks = [];

export async function dashboardScreen() {
  const g = state.graph;
  const kids = await listChildren();
  const tested = [];
  for (const c of kids) {
    const d = await latestDiagnostic(c.id);
    if (d) tested.push({ child: c, result: d.result });
  }
  if (!tested.length) {
    return h("main", {}, header("ڈیش بورڈ", "Class dashboard"), h("section", { class: "card" }, h("p", {}, "ابھی کسی بچے کی جانچ نہیں ہوئی۔ · No diagnostics yet.")));
  }

  const groups = groupClass(g, tested.map((t) => ({ child_id: t.child.id, name: t.child.name, root_gaps: t.result.root_gaps })));
  const behind = tested.filter((t) => gradesBehind(t.child, t.result) >= 2);
  const onLevel = tested.filter((t) => t.result.root_gaps.every((s) => g.skills[s].expected_class > Math.min(t.child.cls, 3)));

  const heat = h(
    "div",
    { class: "heatwrap" },
    h(
      "table",
      { class: "heatmap" },
      h("thead", {}, h("tr", {}, h("th", {}, "بچہ"), g.order.map((s) => h("th", { title: g.skills[s].name_en }, s)))),
      h(
        "tbody",
        {},
        tested.map((t) => {
          const st = statusFn(t.result);
          return h(
            "tr",
            {},
            h("th", {}, h("a", { href: `#/child/${t.child.id}` }, t.child.name), h("span", { class: "muted" }, ` ${t.child.cls}`)),
            g.order.map((s) => h("td", { class: st(s), title: `${t.child.name} · ${g.skills[s].name_en}` }))
          );
        })
      )
    )
  );

  const groupCards = Object.entries(groups).map(([d, list]) =>
    h(
      "section",
      { class: "card" },
      bi(`${g.raw.domains[d].name_ur} کے گروپ`, `${g.raw.domains[d].name_en} groups`, "section-title"),
      h(
        "div",
        { class: "groups" },
        list.map((grp) =>
          h(
            grp.skill_id === "ON_TRACK" ? "div" : "a",
            { class: `group ${grp.skill_id === "ON_TRACK" ? "ontrack" : ""}`, href: grp.skill_id === "ON_TRACK" ? null : `#/group/${d}/${grp.skill_id}` },
            h("div", { class: "group-head" }, h("strong", {}, grp.skill_name_ur), h("span", { class: "count" }, grp.size)),
            h("div", { class: "muted" }, grp.skill_name_en),
            h("div", { class: "names" }, grp.children.map((c) => c.name).join("، "))
          )
        )
      )
    )
  );

  const extra = (await Promise.all(dashboardHooks.map((fn) => fn()))).filter(Boolean);
  return h(
    "main",
    {},
    header("ڈیش بورڈ", "Class dashboard"),
    h(
      "section",
      { class: "card" },
      h(
        "div",
        { class: "stats" },
        statBox(tested.length, "جانچ ہو چکی", "Diagnosed"),
        statBox(`${Math.round((100 * onLevel.length) / tested.length)}%`, "درست سطح پر", "At grade level"),
        statBox(behind.length, "2+ جماعت پیچھے", "2+ grades behind")
      )
    ),
    ...extra,
    ...groupCards,
    behind.length
      ? h(
          "section",
          { class: "card" },
          bi("خصوصی توجہ", "Needs extra attention", "section-title"),
          h("ul", { class: "child-list" }, behind.slice(0, 8).map((t) => h("li", {}, h("a", { href: `#/child/${t.child.id}` }, t.child.name), h("span", { class: "muted" }, ` · جماعت ${t.child.cls} · ${gradesBehind(t.child, t.result)} جماعت پیچھے`)))),
          behind.length > 8 ? h("p", { class: "muted" }, `اور ${behind.length - 8} بچے · and ${behind.length - 8} more (see heatmap)`) : null
        )
      : null,
    h("section", { class: "card" }, bi("کلاس کا نقشہ", "Class heatmap", "section-title"), legend(), heat)
  );
}

function statBox(value, ur, en) {
  return h("div", { class: "stat" }, h("div", { class: "value" }, String(value)), bi(ur, en));
}
