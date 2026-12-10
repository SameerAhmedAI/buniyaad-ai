// Role picker: who is using the device? Teacher (optionally PIN-protected) or a student.

import { h, bi, toast } from "../ui.js";
import { db } from "../db.js";
import { state } from "../state.js";
import { t, cycleLang } from "../i18n.js";
import { listChildren } from "../data.js";
import { pendingFor } from "../assignments.js";

export async function setRole(role, studentId = null) {
  state.role = role;
  state.studentId = studentId;
  await db.setMeta("role", role);
  await db.setMeta("studentId", studentId);
}

export async function loadRole() {
  state.role = await db.getMeta("role");
  state.studentId = await db.getMeta("studentId");
  if (state.role === "student" && !(state.studentId && (await db.get("children", state.studentId)))) {
    state.role = null;
    state.studentId = null;
  }
}

export async function welcomeScreen() {
  const pin = await db.getMeta("teacherPin");
  const kids = await listChildren();
  const pending = Object.fromEntries(await Promise.all(kids.map(async (c) => [c.id, (await pendingFor(c.id)).length])));

  const pinInput = pin ? h("input", { type: "password", inputmode: "numeric", maxlength: 6, placeholder: t("استاد کا پن", "Teacher PIN"), class: "pin", dir: "ltr" }) : null;
  const goTeacher = async () => {
    if (pin && pinInput.value !== pin) {
      toast(t("غلط پن", "Wrong PIN"));
      pinInput.value = "";
      return;
    }
    await setRole("teacher");
    location.hash = "#/dashboard";
  };
  const goStudent = async (child) => {
    await setRole("student", child.id);
    location.hash = "#/me";
  };

  return h(
    "main",
    { class: "welcome" },
    h("div", { class: "welcome-top" },
      h("span", { class: "logo big" }, state.lang === "en" ? "Buniyaad" : "بنیاد"),
      h("button", { class: "langbtn dark", onclick: async () => { await cycleLang(); window.dispatchEvent(new HashChangeEvent("hashchange")); } },
        state.lang === "en" ? "اردو" : state.lang === "ur" ? "Both" : "EN")),
    h("h1", {}, t("کون استعمال کر رہا ہے؟", "Who is using Buniyaad?")),
    h(
      "div",
      { class: "role-grid" },
      h(
        "section",
        { class: "card role-card teacher" },
        h("div", { class: "role-icon" }, "👩‍🏫"),
        bi("استاد", "Teacher", "role-title"),
        h("p", { class: "muted" }, t("پوری کلاس کا ریکارڈ، گروپ، دوبارہ جانچ بھیجیں", "All records, groups, assign retests and practice")),
        pinInput,
        h("button", { class: "btn big role-teacher", onclick: goTeacher }, t("استاد کے طور پر کھولیں", "Open as teacher"))
      ),
      h(
        "section",
        { class: "card role-card student" },
        h("div", { class: "role-icon" }, "🎒"),
        bi("طالب علم", "Student", "role-title"),
        h("p", { class: "muted" }, t("اپنا نام چنیں", "Tap your name")),
        kids.length
          ? h("div", { class: "kid-grid" },
              kids.map((c) =>
                h("button", { class: "kid", onclick: () => goStudent(c), "data-name": c.name },
                  avatar(c.name),
                  h("span", { class: "kid-name" }, c.name),
                  h("span", { class: "muted kid-class" }, `${t("جماعت", "Class")} ${c.cls}`),
                  pending[c.id] ? h("span", { class: "notif-dot", title: t("نیا کام", "New task") }, pending[c.id]) : null)))
          : h("p", {}, t("ابھی کوئی طالب علم نہیں۔ استاد پہلے بچے شامل کریں۔", "No students yet. The teacher adds children first."))
      )
    )
  );
}

// Coloured initial avatar; colour follows the name (stable), drawn from a fixed order.
const AVATAR = ["#2a78d6", "#eb6834", "#1baf7a", "#c98500", "#d55181", "#6250d6", "#008300"];
export function avatar(name, size = "") {
  let hsh = 0;
  for (const ch of name) hsh = (hsh * 31 + ch.codePointAt(0)) >>> 0;
  return h("span", { class: `avatar ${size}`, style: `background:${AVATAR[hsh % AVATAR.length]}`, "aria-hidden": "true" }, [...name][0] || "?");
}
