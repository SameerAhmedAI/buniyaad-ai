// Teacher / student roles: role chip in the top bar, student dashboard route, teacher assignment controls
// (retest / practice for a child, a group or the whole class), assignment status, and the optional teacher PIN.

import { h, bi, headerHooks, toast } from "../ui.js";
import { db } from "../db.js";
import { state } from "../state.js";
import { t, domainLabel } from "../i18n.js";
import { addRoute } from "../app.js";
import { childActionHooks, childCardHooks } from "../screens/child.js";
import { groupSectionHooks } from "../screens/group.js";
import { settingsHooks } from "../screens/settings.js";
import { welcomeScreen } from "../screens/welcome.js";
import { studentScreen } from "../screens/student.js";
import { assign, cancel, forChild, pendingFor } from "../assignments.js";
import { currentTargets } from "../learning.js";

export async function rolesFeature() {
  addRoute(/^#\/welcome/, () => welcomeScreen());
  addRoute(/^#\/me/, () => studentScreen());

  // Top bar: who is using the app; tap to switch. Students also see a notification bell.
  headerHooks.push(() => {
    if (!state.role) return null;
    if (state.role === "teacher") return h("a", { class: "role-chip", href: "#/welcome", title: t("صارف بدلیں", "Switch user") }, "👩‍🏫 ", h("span", { class: "rc-label" }, `${t("استاد", "Teacher")} `), "⇄");
    const box = h("span", { class: "role-wrap" });
    const chip = h("a", { class: "role-chip", href: "#/welcome", title: t("صارف بدلیں", "Switch user") }, "🎒 ", h("span", { class: "rc-label" }, `${t("طالب علم", "Student")} `), "⇄");
    const bell = h("a", { class: "bell", href: "#/me", title: t("نئے کام", "New tasks") }, "🔔");
    box.append(bell, chip);
    pendingFor(state.studentId).then((p) => {
      if (p.length) bell.append(h("span", { class: "bell-count" }, p.length));
    });
    return box;
  });

  // Child page (teacher): assign a retest or practice
  childActionHooks.push((child, result) => {
    if (state.role !== "teacher") return null;
    const box = h("span", { class: "assign-buttons" });
    box.append(h("button", { class: "btn ghost", onclick: async () => {
      const made = await assign([child.id], "diagnostic");
      toast(made.length ? t(`${child.name} کو جانچ بھیج دی گئی`, `Retest sent to ${child.name}`) : t("پہلے سے بھیجی ہوئی ہے", "Already pending"));
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    } }, t("📝 دوبارہ جانچ بھیجیں", "📝 Assign retest")));
    if (result) {
      currentTargets(child.id).then((targets) => {
        for (const d of Object.keys(targets)) {
          box.append(h("button", { class: "btn ghost", onclick: async () => {
            const made = await assign([child.id], "practice", { domain: d });
            toast(made.length ? t("مشق بھیج دی گئی", "Practice assigned") : t("پہلے سے بھیجی ہوئی ہے", "Already pending"));
            window.dispatchEvent(new HashChangeEvent("hashchange"));
          } }, `📨 ${t("مشق بھیجیں", "Assign practice")}: ${domainLabel(state.graph.raw.domains[d])}`));
        }
      });
    }
    return box;
  });

  // Child page (teacher): assignment status
  childCardHooks.push(async (child) => {
    if (state.role !== "teacher") return null;
    const tasks = await forChild(child.id);
    if (!tasks.length) return null;
    const label = (a) => (a.type === "diagnostic" ? t("📝 جانچ", "📝 Test") : `✏️ ${t("مشق", "Practice")}: ${domainLabel(state.graph.raw.domains[a.domain])}`);
    return h("section", { class: "card" },
      bi("بھیجے گئے کام", "Assignments", "section-title"),
      h("ul", { class: "assign-list" },
        tasks.slice(0, 10).map((a) =>
          h("li", {},
            h("span", { class: `chip small ${a.status === "done" ? "mastered" : "notyet"}` }, a.status === "done" ? t("مکمل", "Done") : a.seen ? t("دیکھ لیا", "Seen") : t("باقی", "Pending")),
            " ", label(a),
            h("span", { class: "muted" }, ` · ${new Date(a.createdAt).toLocaleDateString("en-GB")}${a.completedAt ? ` → ${new Date(a.completedAt).toLocaleDateString("en-GB")}` : ""}`),
            a.status === "pending" ? h("button", { class: "linkbtn", onclick: async () => { await cancel(a.id); window.dispatchEvent(new HashChangeEvent("hashchange")); } }, t("منسوخ", "Cancel")) : null))));
  });

  // Group page (teacher): assign practice to the whole group
  groupSectionHooks.unshift(async ({ domain, skill, members }) => {
    if (state.role !== "teacher" || !members.length) return null;
    return h("div", { class: "page-actions" },
      h("button", { class: "btn", onclick: async () => {
        const made = await assign(members.map((c) => c.id), "practice", { domain });
        toast(t(`${made.length} بچوں کو مشق بھیج دی گئی`, `Practice sent to ${made.length} children`));
      } }, `📨 ${t("پورے گروپ کو مشق بھیجیں", "Assign practice to this group")}`),
      h("button", { class: "btn ghost", onclick: async () => {
        const made = await assign(members.map((c) => c.id), "diagnostic");
        toast(t(`${made.length} بچوں کو جانچ بھیج دی گئی`, `Retest sent to ${made.length} children`));
      } }, `📝 ${t("گروپ کو دوبارہ جانچ", "Assign retest to group")}`));
  });

  // Settings: optional teacher PIN so students can't open the teacher area
  settingsHooks.unshift(() => {
    const input = h("input", { type: "password", inputmode: "numeric", maxlength: 6, placeholder: t("4 سے 6 ہندسے", "4-6 digits"), dir: "ltr", class: "pin" });
    const status = h("p", { class: "muted" });
    db.getMeta("teacherPin").then((p) => (status.textContent = p ? t("پن لگا ہوا ہے", "A PIN is set") : t("کوئی پن نہیں", "No PIN set")));
    return h("div", { class: "pin-tools" },
      h("h3", {}, t("استاد کا پن", "Teacher PIN")),
      h("p", { class: "muted" }, t("طالب علم استاد کا حصہ نہ کھول سکیں", "Stops students opening the teacher area")),
      h("div", { class: "row-actions" }, input,
        h("button", { class: "btn small", onclick: async () => {
          if (!/^\d{4,6}$/.test(input.value)) return toast(t("4 سے 6 ہندسے لکھیں", "Enter 4-6 digits"));
          await db.setMeta("teacherPin", input.value);
          input.value = "";
          status.textContent = t("پن لگا ہوا ہے", "A PIN is set");
          toast(t("پن محفوظ", "PIN saved"));
        } }, t("محفوظ کریں", "Save")),
        h("button", { class: "btn ghost small", onclick: async () => {
          await db.setMeta("teacherPin", null);
          status.textContent = t("کوئی پن نہیں", "No PIN set");
        } }, t("ہٹائیں", "Remove"))),
      status);
  });
}
