// Adaptive diagnostic: one item at a time, the teacher taps correct / incorrect.

import { h, header, isNumericText, skillName } from "../ui.js";
import { db } from "../db.js";
import { state } from "../state.js";
import { replay } from "../engine/adaptive.js";
import { saveDiagnostic } from "../data.js";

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
      location.hash = `#/child/${child.id}?done=${row.id}`;
      return;
    }
    const answer = async (correct) => {
      responses = [...responses, { item_id: item.id, correct }];
      await db.setMeta(key, responses);
      render();
    };
    const undo = async () => {
      responses = responses.slice(0, -1);
      await db.setMeta(key, responses);
      render();
    };
    const ref = item.stimulus_ref ? state.items.byId[item.stimulus_ref] : null;
    const numeric = isNumericText(item.stimulus);

    main.replaceChildren(
      header(child.name, `Diagnostic · Class ${child.cls}`, `#/child/${child.id}`),
      h(
        "div",
        { class: "progress" },
        h("span", {}, `سوال ${responses.length + 1}`),
        h("span", { class: "muted" }, ` · ${skillName(item.skill_id)} (${item.skill_id})`)
      ),
      h(
        "section",
        { class: "card stimulus-card" },
        h("p", { class: "instruction" }, item.instruction_ur),
        ref ? h("p", { class: "ref-text" }, ref.stimulus) : null,
        h("div", { class: `stimulus ${numeric ? "numeric" : ""} len-${Math.min(4, Math.ceil(item.stimulus.length / 40))}`, dir: numeric ? "ltr" : "rtl" }, item.stimulus),
        item.answer ? h("details", { class: "answer" }, h("summary", {}, "جواب دیکھیں · Show answer"), h("span", {}, item.answer)) : null,
        diagnoseItemHooks.map((fn) => fn(item, answer))
      ),
      h(
        "div",
        { class: "answer-buttons" },
        h("button", { class: "btn big yes", onclick: () => answer(true) }, "✓ درست"),
        h("button", { class: "btn big no", onclick: () => answer(false) }, "✗ غلط")
      ),
      h(
        "div",
        { class: "row-actions" },
        responses.length ? h("button", { class: "btn ghost", onclick: undo }, "↶ پچھلا جواب واپس · Undo") : null
      )
    );
  };
  await render();
  return main;
}
