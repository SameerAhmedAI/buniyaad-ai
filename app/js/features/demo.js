// Phase 4 feature: load a demo class for the presentation, clearly labelled as demo data.

import { h, toast } from "../ui.js";
import { db } from "../db.js";
import { importAll } from "../data.js";
import { settingsHooks } from "../screens/settings.js";
import { dashboardHooks } from "../screens/dashboard.js";
import { t } from "../i18n.js";

export async function demoFeature() {
  settingsHooks.push(() =>
    h(
      "div",
      { class: "demo-tools" },
      h("h3", {}, t("ڈیمو", "Demo")),
      h("p", { class: "muted" }, t("24 فرضی بچوں کی کلاس، اصل انجن سے جانچی گئی", "24 simulated children, diagnosed by the real engine. Replaces current data.")),
      h("button", {
        class: "btn ghost",
        onclick: async (e) => {
          const btn = e.currentTarget;
          if (btn.dataset.armed !== "1") {
            btn.dataset.armed = "1";
            btn.textContent = t("تصدیق کے لیے دوبارہ دبائیں", "Tap again to replace data");
            return;
          }
          const res = await fetch("data/demo_class.json");
          if (!res.ok) return toast(t("ڈیمو فائل نہیں ملی", "Run python -m model.demo_class"));
          await importAll(await res.json(), { replace: true });
          await db.clear("assignments");
          await db.setMeta("demo", true);
          for (const k of ["ai_stories"]) await db.setMeta(k, null);
          toast(t("ڈیمو کلاس لوڈ ہو گئی", "Demo class loaded"));
          location.hash = "#/dashboard";
        },
      }, t("🎬 ڈیمو کلاس لوڈ کریں", "Load demo class"))
    )
  );

  dashboardHooks.unshift(async () => ((await db.getMeta("demo")) ? h("p", { class: "demo-banner" }, t("🎬 ڈیمو ڈیٹا: فرضی بچے", "Demo data: simulated children, not real results")) : null));
}
