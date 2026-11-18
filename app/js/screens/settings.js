// Settings: server connection, backup/restore, demo data, reset.

import { h, bi, header, toast } from "../ui.js";
import { db } from "../db.js";
import { checkServer, state } from "../state.js";
import { exportAll, importAll } from "../data.js";

// Extension point: later phases add buttons (e.g. load demo class).
export const settingsHooks = [];

export async function settingsScreen() {
  const base = h("input", { type: "url", value: state.apiBase, placeholder: "خالی = یہی سرور · empty = same server", dir: "ltr" });
  const statusLine = h("p", {}, statusText());

  const save = async () => {
    await db.setMeta("apiBase", base.value.replace(/\/$/, ""));
    await checkServer();
    statusLine.textContent = statusText();
  };

  const download = async () => {
    const data = await exportAll();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = h("a", { href: URL.createObjectURL(blob), download: `buniyaad-backup-${new Date().toISOString().slice(0, 10)}.json` });
    a.click();
  };

  const file = h("input", {
    type: "file",
    accept: "application/json",
    onchange: async () => {
      const f = file.files[0];
      if (!f) return;
      await importAll(JSON.parse(await f.text()));
      toast("ڈیٹا بحال ہو گیا · Data restored");
    },
  });

  const reset = async () => {
    if (!confirmTwice()) return;
    for (const s of ["children", "diagnostics", "practice"]) await db.clear(s);
    await db.setMeta("demo", null);
    toast("سب ڈیٹا صاف · All data cleared");
  };

  return h(
    "main",
    {},
    header("ترتیبات", "Settings"),
    h("section", { class: "card" }, bi("سرور", "Server (optional, for AI features)", "section-title"), base, h("button", { class: "btn", onclick: save }, "جانچیں · Check"), statusLine),
    h(
      "section",
      { class: "card" },
      bi("ڈیٹا", "Data (stays on this device)", "section-title"),
      h("div", { class: "row-actions" }, h("button", { class: "btn ghost", onclick: download }, "بیک اپ ڈاؤن لوڈ · Export"), h("label", { class: "btn ghost file" }, "بیک اپ بحال · Import", file)),
      ...settingsHooks.map((fn) => fn()).filter(Boolean),
      h("button", { class: "btn danger", onclick: reset }, "سب ڈیٹا صاف کریں · Clear all data")
    ),
    h("section", { class: "card" }, h("p", { class: "muted" }, `Buniyaad AI · bundle v${state.bundle.version} · ${state.graph.ids.length} skills · ${state.bundle.items.length} items`))
  );
}

function statusText() {
  if (!state.online) return "● آف لائن: جانچ، نتائج اور گروپ بغیر انٹرنیٹ کام کرتے ہیں · Offline: core features still work";
  return state.gemini ? "● سرور اور AI دستیاب · Server + Gemini connected" : "● سرور دستیاب، AI کی چابی نہیں · Server connected, no Gemini key";
}

// Avoid browser dialogs (they can block automation); use a two-tap confirm instead.
let armed = 0;
function confirmTwice() {
  if (Date.now() - armed < 4000) return true;
  armed = Date.now();
  toast("تصدیق کے لیے دوبارہ دبائیں · Tap again to confirm");
  return false;
}
