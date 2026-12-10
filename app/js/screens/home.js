// Class list: add children, start a diagnostic, open a child.

import { h, bi, header, skillName, toast } from "../ui.js";
import { addChild, listChildren, latestDiagnostic } from "../data.js";
import { t } from "../i18n.js";

export async function homeScreen() {
  const kids = await listChildren();
  const rows = await Promise.all(
    kids.map(async (c) => {
      const d = await latestDiagnostic(c.id);
      return h(
        "li",
        { class: "child-row" },
        h(
          "a",
          { href: `#/child/${c.id}`, class: "child-main" },
          h("strong", {}, c.name),
          h("span", { class: "muted" }, ` · ${t("جماعت", "Class")} ${c.cls}`),
          h(
            "div",
            { class: "gaps" },
            d
              ? d.result.root_gaps.length
                ? d.result.root_gaps.slice(0, 3).map((s) => h("span", { class: "chip gap small" }, skillName(s)))
                : h("span", { class: "chip mastered small" }, t("سب آتا ہے", "On track"))
              : h("span", { class: "chip unknown small" }, t("جانچ باقی ہے", "Not tested"))
          )
        ),
        h("a", { class: "btn small", href: `#/diagnose/${c.id}` }, d ? t("دوبارہ جانچ", "Re-test") : t("جانچ شروع", "Start test"))
      );
    })
  );

  const name = h("input", { type: "text", placeholder: t("بچے کا نام", "Child's name"), required: true, maxlength: 40 });
  const cls = h("select", {}, [1, 2, 3, 4, 5].map((n) => h("option", { value: n }, `${t("جماعت", "Class")} ${n}`)));
  const form = h(
    "form",
    {
      class: "add-child",
      onsubmit: async (e) => {
        e.preventDefault();
        if (!name.value.trim()) return;
        await addChild(name.value, cls.value);
        toast(t("بچہ شامل ہو گیا", "Child added"));
        location.hash = "#/";
        window.dispatchEvent(new HashChangeEvent("hashchange"));
      },
    },
    name,
    cls,
    h("button", { class: "btn", type: "submit" }, t("شامل کریں", "Add"))
  );

  return h(
    "main",
    {},
    header("میری کلاس", "My class"),
    h("section", { class: "card" }, bi("نیا بچہ", "Add a child", "section-title"), form),
    h(
      "section",
      { class: "card" },
      bi(`بچے (${kids.length})`, `Children (${kids.length})`, "section-title"),
      kids.length ? h("ul", { class: "child-list" }, rows) : h("p", { class: "muted" }, t("ابھی کوئی بچہ شامل نہیں۔ اوپر سے شامل کریں یا ترتیبات میں ڈیمو کلاس لوڈ کریں۔", "No children yet. Add one above, or load the demo class in Settings."))
    )
  );
}
