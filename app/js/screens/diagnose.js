// Adaptive diagnostic. The child answers on screen and the app checks the answer:
//   choice     - tap 1 of 4 options (letters, words, numbers, reading questions)
//   number     - type the answer on a number pad (arithmetic, word problems)
//   read_aloud - a listener marks fluency (Gemini can score it from the microphone when online)
// No right/wrong feedback is shown to the child during the diagnostic, so it stays an assessment.

import { h, header, isNumericText, skillName } from "../ui.js";
import { db } from "../db.js";
import { state } from "../state.js";
import { t, L } from "../i18n.js";
import { replay } from "../engine/adaptive.js";
import { saveDiagnostic } from "../data.js";
import { completeMatching } from "../assignments.js";

// Extension point: (item, answer) -> element shown under the stimulus (Phase 3: read-aloud recording).
export const diagnoseItemHooks = [];

export async function diagnoseScreen(childId) {
  const child = await db.get("children", childId);
  if (!child) return h("main", {}, header("بچہ نہیں ملا", "Child not found", "#/"));

  const key = `inprogress_${childId}`;
  let responses = (await db.getMeta(key)) || [];
  const main = h("main", { class: "diagnose" });

  const render = async () => {
    const d = replay(state.graph, state.items, state.bundle.bkt_params, responses, child.cls);
    const item = d.nextItem();
    if (!item) {
      const row = await saveDiagnostic(child, responses, d.result());
      await db.setMeta(key, null);
      await completeMatching(child.id, "diagnostic", { resultId: row.id });
      location.hash = state.role === "student" ? `#/me?done=${row.id}` : `#/child/${child.id}?done=${row.id}`;
      return;
    }
    let locked = false;
    const answer = async (correct, given = null) => {
      if (locked) return;
      locked = true;
      responses = [...responses, { item_id: item.id, correct, given }];
      await db.setMeta(key, responses);
      render();
    };
    const undo = async () => {
      responses = responses.slice(0, -1);
      await db.setMeta(key, responses);
      render();
    };
    const ref = item.stimulus_ref ? state.items.byId[item.stimulus_ref] : null;
    const passage = item.text || (ref ? ref.stimulus : null);
    const format = item.format || "read_aloud";
    const numeric = isNumericText(item.stimulus);

    main.replaceChildren(
      header(child.name, `${child.name} · Test · Class ${child.cls}`, state.role === "student" ? "#/me" : `#/child/${child.id}`),
      h(
        "div",
        { class: "progress" },
        h("span", {}, `${t("سوال", "Question")} ${responses.length + 1}`),
        h("span", { class: "muted" }, ` · ${skillName(item.skill_id)} (${item.skill_id})`)
      ),
      h(
        "section",
        { class: "card stimulus-card" },
        h("p", { class: "instruction" }, L(item, "instruction")),
        item.helper_ur ? h("p", { class: "helper" }, `👩‍🏫 ${t("مددگار", "Helper")}: `, h("strong", {}, L(item, "helper"))) : null,
        passage ? h("p", { class: "ref-text", dir: "rtl" }, passage) : null,
        item.stimulus
          ? h("div", { class: `stimulus ${numeric ? "numeric" : ""} len-${Math.min(4, Math.ceil(item.stimulus.length / 40))}`, dir: numeric ? "ltr" : "rtl" }, item.stimulus)
          : null,
        format === "read_aloud" ? diagnoseItemHooks.map((fn) => fn(item, answer)) : null
      ),
      format === "choice" ? choiceInput(item, answer) : format === "number" ? numberPad(item, answer) : listenerButtons(answer),
      h(
        "div",
        { class: "row-actions" },
        responses.length && state.role !== "student" ? h("button", { class: "btn ghost", onclick: undo }, t("↶ پچھلا جواب واپس", "↶ Undo last answer")) : null
      )
    );
  };
  await render();
  return main;
}

// 4 options; the tap is checked against the answer. Neutral highlight only, no right/wrong shown.
function choiceInput(item, answer) {
  const numeric = item.options.every((o) => isNumericText(o));
  const buttons = item.options.map((o) =>
    h("button", {
      class: `option ${numeric ? "numeric" : ""}`,
      dir: numeric ? "ltr" : "rtl",
      "data-c": o === item.answer ? "1" : null,
      onclick: (e) => {
        buttons.forEach((b) => (b.disabled = true));
        e.currentTarget.classList.add("chosen");
        setTimeout(() => answer(o === item.answer, o), 350);
      },
    }, o)
  );
  return h("div", { class: "options n4" }, buttons);
}

// Number pad: digits, delete, submit. Works the same on phones and laptops (keyboard digits also work).
function numberPad(item, answer) {
  let value = "";
  const display = h("div", { class: "pad-display", dir: "ltr" }, " ");
  const submit = h("button", { class: "btn big pad-ok", disabled: true, onclick: () => send() }, t("✓ جواب دیں", "✓ Submit"));
  const set = (v) => {
    value = v.slice(0, 4);
    display.textContent = value || " ";
    submit.disabled = !value;
  };
  const send = () => {
    if (!value) return;
    document.removeEventListener("keydown", onKey);
    answer(Number(value) === Number(item.answer), value);
  };
  const onKey = (e) => {
    if (!document.body.contains(display)) return document.removeEventListener("keydown", onKey);
    if (/^[0-9]$/.test(e.key)) set(value + e.key);
    else if (e.key === "Backspace") set(value.slice(0, -1));
    else if (e.key === "Enter") send();
  };
  document.addEventListener("keydown", onKey);
  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "C"].map((k) =>
    h("button", {
      class: `pad-key ${/\d/.test(k) ? "" : "pad-fn"}`,
      "data-k": k,
      onclick: () => (k === "⌫" ? set(value.slice(0, -1)) : k === "C" ? set("") : set(value + k)),
    }, k)
  );
  return h("div", { class: "numpad", "data-a": item.answer }, display, h("div", { class: "pad-grid", dir: "ltr" }, keys), submit);
}

// Read-aloud: a listener (teacher or helper) marks fluency.
function listenerButtons(answer) {
  return h(
    "div",
    { class: "answer-buttons" },
    h("button", { class: "btn big yes", onclick: () => answer(true) }, t("✓ ٹھیک پڑھا", "✓ Read well")),
    h("button", { class: "btn big no", onclick: () => answer(false) }, t("✗ زیادہ غلطیاں", "✗ Many mistakes"))
  );
}
