// Teacher dashboard: whole-class view. KPIs, class mastery by skill, groups, children who need attention,
// assignments (pending / done), and the class heatmap with a labelled skill key.

import { h, bi, header, legend, barChart, toast, STATUS } from "../ui.js";
import { state } from "../state.js";
import { t as tr, skillLabel, domainLabel } from "../i18n.js";
import { gradesBehind, latestDiagnostic, listChildren, statusFn } from "../data.js";
import { groupClass } from "../engine/grouping.js";
import { allAssignments, assign } from "../assignments.js";

// Extension point: async () -> element, rendered after the KPI row.
export const dashboardHooks = [];
// Extension point: (child, result) -> result, e.g. merge practice mastery (registered by the learning feature).
export const dashboardResultHooks = [];

export async function dashboardScreen() {
  const g = state.graph;
  const kids = await listChildren();
  const tested = [];
  for (const c of kids) {
    const d = await latestDiagnostic(c.id);
    if (d) {
      let result = d.result;
      for (const fn of dashboardResultHooks) result = await fn(c, result);
      tested.push({ child: c, result });
    }
  }
  const tasks = await allAssignments();
  const pending = tasks.filter((a) => a.status === "pending");
  const names = Object.fromEntries(kids.map((c) => [c.id, c.name]));
  const sep = state.lang === "en" ? ", " : "، ";

  const assignClass = async () => {
    const made = await assign(kids.map((c) => c.id), "diagnostic");
    toast(tr(`${made.length} بچوں کو جانچ بھیج دی گئی`, `Retest sent to ${made.length} children`));
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  };

  const top = h("div", { class: "page-actions" },
    kids.length ? h("button", { class: "btn", onclick: assignClass }, tr("📝 پوری کلاس کو دوبارہ جانچ بھیجیں", "📝 Assign retest to whole class")) : null,
    h("a", { class: "btn ghost", href: "#/" }, tr("➕ بچے شامل کریں", "➕ Add children")));

  if (!tested.length) {
    return h("main", { class: "dash" }, header("ڈیش بورڈ", "Teacher dashboard"), top,
      h("section", { class: "card" }, h("p", {}, tr("ابھی کسی بچے کی جانچ نہیں ہوئی۔", "No diagnostics yet. Start a test from the class list, or assign one."))),
      assignmentsCard(pending, tasks, names));
  }

  const groups = groupClass(g, tested.map((x) => ({ child_id: x.child.id, name: x.child.name, root_gaps: x.result.root_gaps })));
  const behind = tested.filter((x) => gradesBehind(x.child, x.result) >= 2);
  const onLevel = tested.filter((x) => x.result.root_gaps.every((s) => g.skills[s].expected_class > Math.min(x.child.cls, 3)));
  const extra = (await Promise.all(dashboardHooks.map((fn) => fn()))).filter(Boolean);

  // Class mastery by skill (share of tested children who have mastered each skill)
  const chartRows = (d) =>
    g.order.filter((s) => g.skills[s].domain === d).map((s) => {
      const n = tested.filter((x) => x.result.mastered.includes(s)).length;
      return { label: `${skillLabel(g.skills[s])}`, value: n / tested.length, detail: `${s} · ${g.skills[s].name_en}: ${n} of ${tested.length} children` };
    });

  const kpis = h("section", { class: "kpis" },
    kpi("👧", `${tested.length}/${kids.length}`, "جانچ ہو چکی", "Children tested"),
    kpi("🎯", `${Math.round((100 * onLevel.length) / tested.length)}%`, "درست سطح پر", "At grade level"),
    kpi("⚠️", behind.length, "2+ جماعت پیچھے", "2+ grades behind", behind.length ? "warn" : ""),
    kpi("🔔", pending.length, "باقی کام", "Pending tasks"));

  const groupCards = Object.entries(groups).map(([d, list]) =>
    h("section", { class: "card" },
      bi(`${g.raw.domains[d].name_ur}: گروپ`, `${g.raw.domains[d].name_en}: groups by first skill to teach`, "section-title"),
      h("div", { class: "groups" },
        list.map((grp) =>
          h(grp.skill_id === "ON_TRACK" ? "div" : "a",
            { class: `group ${grp.skill_id === "ON_TRACK" ? "ontrack" : ""}`, href: grp.skill_id === "ON_TRACK" ? null : `#/group/${d}/${grp.skill_id}` },
            h("div", { class: "group-head" },
              h("strong", {}, state.lang === "en" ? grp.skill_name_en : grp.skill_name_ur),
              h("span", { class: "count", title: tr("بچے", "children") }, grp.size)),
            grp.skill_id !== "ON_TRACK" ? h("div", { class: "muted small" }, `${grp.skill_id} · ${tr("جماعت", "Class")} ${g.skills[grp.skill_id].expected_class}`) : null,
            h("div", { class: "names" }, grp.children.map((c) => c.name).join(sep)))))));

  const attention = h("section", { class: "card" },
    bi("خصوصی توجہ", "Needs extra attention", "section-title"),
    behind.length
      ? h("ul", { class: "child-list compact" },
          behind.slice(0, 8).map((x) => h("li", {},
            h("a", { href: `#/child/${x.child.id}` }, x.child.name),
            h("span", { class: "muted" }, ` · ${tr("جماعت", "Class")} ${x.child.cls} · ${tr(`${gradesBehind(x.child, x.result)} جماعت پیچھے`, `${gradesBehind(x.child, x.result)} grades behind`)}`))),
          behind.length > 8 ? h("li", { class: "muted" }, tr(`اور ${behind.length - 8} بچے`, `and ${behind.length - 8} more (see heatmap)`)) : null)
      : h("p", { class: "muted" }, tr("کوئی بچہ 2 جماعت سے زیادہ پیچھے نہیں۔", "No child is 2 or more grades behind.")));

  return h(
    "main",
    { class: "dash" },
    header("ڈیش بورڈ", "Teacher dashboard"),
    top,
    kpis,
    ...extra,
    h("div", { class: "dash-grid" },
      h("section", { class: "card" },
        ...Object.keys(g.raw.domains).map((d) =>
          barChart(chartRows(d), {
            titleUr: `${g.raw.domains[d].name_ur}: کلاس کی مہارت`,
            titleEn: `${g.raw.domains[d].name_en}: class mastery by skill`,
            noteUr: "ہر مہارت جاننے والے بچوں کا فیصد",
            noteEn: `% of the ${tested.length} tested children who have mastered each skill`,
          }))),
      h("div", { class: "stack" }, attention, assignmentsCard(pending, tasks, names))),
    ...groupCards,
    heatmapCard(tested)
  );
}

function kpi(icon, value, ur, en, cls = "") {
  return h("div", { class: `kpi ${cls}` }, h("span", { class: "kpi-icon", "aria-hidden": "true" }, icon), h("div", { class: "kpi-value" }, String(value)), bi(ur, en, "kpi-label"));
}

function assignmentsCard(pending, tasks, names) {
  const doneRecent = tasks.filter((a) => a.status === "done").slice(0, 6);
  const label = (a) => (a.type === "diagnostic" ? tr("📝 جانچ", "📝 Test") : `✏️ ${tr("مشق", "Practice")}: ${domainLabel(state.graph.raw.domains[a.domain])}`);
  return h("section", { class: "card" },
    h("div", { class: "card-head" }, bi("بھیجے گئے کام", "Assignments", "section-title"), pending.length ? h("span", { class: "count-badge" }, pending.length) : null),
    pending.length || doneRecent.length
      ? h("ul", { class: "assign-list" },
          pending.slice(0, 8).map((a) => h("li", {}, h("span", { class: "chip notyet small" }, tr("باقی", "Pending")), " ", h("a", { href: `#/child/${a.childId}` }, names[a.childId] || "?"), h("span", { class: "muted" }, ` · ${label(a)}`))),
          pending.length > 8 ? h("li", { class: "muted" }, tr(`اور ${pending.length - 8} باقی`, `and ${pending.length - 8} more pending`)) : null,
          doneRecent.map((a) => h("li", {}, h("span", { class: "chip mastered small" }, tr("مکمل", "Done")), " ", h("a", { href: `#/child/${a.childId}` }, names[a.childId] || "?"), h("span", { class: "muted" }, ` · ${label(a)}`))))
      : h("p", { class: "muted" }, tr("ابھی کوئی کام نہیں بھیجا گیا۔", "No assignments yet. Assign a retest from here, a child's page or a group.")));
}

function heatmapCard(tested) {
  const g = state.graph;
  const table = h("table", { class: "heatmap" },
    h("caption", { class: "sr-only" }, "Class heatmap: each row is a child, each column a skill"),
    h("thead", {}, h("tr", {}, h("th", { scope: "col" }, tr("بچہ", "Child")), g.order.map((s) => h("th", { scope: "col", title: `${s} · ${g.skills[s].name_en}` }, s)))),
    h("tbody", {},
      tested.map((x) => {
        const st = statusFn(x.result);
        return h("tr", {},
          h("th", { scope: "row" }, h("a", { href: `#/child/${x.child.id}` }, x.child.name), h("span", { class: "muted" }, ` ${x.child.cls}`)),
          g.order.map((s) => h("td", { class: st(s), title: `${x.child.name} · ${s} ${g.skills[s].name_en}: ${STATUS[st(s)].en}` }, STATUS[st(s)].icon)));
      })));
  const key = h("dl", { class: "skill-key" },
    g.order.map((s) => h("div", {}, h("dt", {}, s), h("dd", {}, skillLabel(g.skills[s])))));
  return h("section", { class: "card" },
    bi("کلاس کا نقشہ", "Class heatmap", "section-title"),
    h("p", { class: "muted chart-note" }, tr("ہر قطار ایک بچہ، ہر کالم ایک مہارت", "Each row is a child, each column a skill (key below)")),
    legend(),
    h("div", { class: "heatwrap" }, table),
    h("h4", { class: "key-title" }, tr("مہارتوں کی کلید", "Skill key")),
    key);
}
