// DOM helpers, labels, top bar, skill map, charts (progress ring, bar chart) and toasts.

import { state } from "./state.js";
import { t, cycleLang, skillLabel } from "./i18n.js";

export function h(tag, attrs = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "html") el.innerHTML = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

// Label in the chosen language; in "both" mode Urdu first with small English underneath
export function bi(ur, en, cls = "") {
  if (state.lang === "en") return h("span", { class: `bi ${cls}` }, h("span", { class: "ur main-en" }, en));
  if (state.lang === "ur") return h("span", { class: `bi ${cls}` }, h("span", { class: "ur" }, ur));
  return h("span", { class: `bi ${cls}` }, h("span", { class: "ur" }, ur), h("span", { class: "en" }, en));
}

// Extension point: elements added to the right side of the top bar (e.g. the role chip / notifications)
export const headerHooks = [];

export function header(titleUr, titleEn, backHref = null) {
  return h(
    "header",
    { class: "topbar" },
    backHref
      ? h("a", { class: "back", href: backHref, "aria-label": "Back" }, state.lang === "en" ? "←" : "→")
      : h("span", { class: "logo" }, state.lang === "en" ? "Buniyaad" : "بنیاد"),
    bi(titleUr, titleEn, "title"),
    h("span", { class: "topbar-right" },
      ...headerHooks.map((fn) => fn()).filter(Boolean),
      h(
        "span",
        { class: `status ${state.online ? "on" : "off"}`, title: state.online ? "Server connected" : "Offline" },
        state.online ? (state.gemini ? (state.geminiFake ? "AI (TEST) ●" : "AI ●") : t("● آن لائن", "● Online")) : t("● آف لائن", "● Offline")
      ),
      h("button", { class: "langbtn", title: "Language / زبان", onclick: async () => { await cycleLang(); window.dispatchEvent(new HashChangeEvent("hashchange")); } },
        state.lang === "en" ? "اردو" : state.lang === "ur" ? "Both" : "EN"))
  );
}

export function skillName(sid) {
  const s = state.graph.skills[sid];
  return s ? skillLabel(s) : sid;
}

export function isNumericText(text) {
  return /^[\d\s+\-×÷=?]+$/.test(String(text));
}

// ---- text measuring and wrapping for SVG -------------------------------------------------------
let _ctx = null;
function measure(text, font) {
  _ctx ??= document.createElement("canvas").getContext("2d");
  _ctx.font = font;
  return _ctx.measureText(text).width;
}

function wrap(text, font, maxWidth, maxLines) {
  const words = String(text).split(/\s+/).filter(Boolean);
  const lines = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (measure(test, font) <= maxWidth || !line) line = test;
    else {
      lines.push(line);
      line = w;
    }
  }
  if (line) lines.push(line);
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  let last = kept[maxLines - 1];
  while (last.length > 1 && measure(`${last}…`, font) > maxWidth) last = last.slice(0, -1);
  kept[maxLines - 1] = `${last}…`;
  return kept;
}

// ---- skill map -------------------------------------------------------------------------------
// Status colours validated for colour-blind readers (blue/orange), always paired with an icon.
export const STATUS = {
  mastered: { icon: "✓", ur: "آتا ہے", en: "Mastered" },
  gap: { icon: "!", ur: "یہاں سے شروع", en: "Start here (root gap)" },
  notyet: { icon: "–", ur: "ابھی نہیں", en: "Not yet" },
  unknown: { icon: "?", ur: "جانچ نہیں ہوئی", en: "Not tested" },
};

// statusOf(sid) -> "mastered" | "gap" | "notyet" | "unknown"
export function skillMap(statusOf, { onSkill = null, highlight = [] } = {}) {
  const g = state.graph;
  const en = state.lang === "en";
  const rtl = !en;
  const domains = Object.keys(g.raw.domains);
  const NAME_FONT = en ? "600 13px 'Noto Sans', system-ui, sans-serif" : "14px 'Noto Nastaliq Urdu', 'Urdu Typesetting', serif";
  const W = 156, H = 74, GX = 46, GY = 20, PAD = 18, TITLE = 34;
  const lineH = en ? 16 : 22;

  const pos = {};
  let y0 = PAD;
  const rows = [];
  for (const d of domains) {
    const ids = g.order.filter((s) => g.skills[s].domain === d);
    const byDepth = {};
    for (const s of ids) (byDepth[g.depth(s)] ??= []).push(s);
    const depths = Object.keys(byDepth).map(Number).sort((a, b) => a - b);
    const maxRows = Math.max(...depths.map((k) => byDepth[k].length));
    depths.forEach((dep, col) => byDepth[dep].forEach((s, row) => (pos[s] = { x: PAD + col * (W + GX), y: y0 + TITLE + row * (H + GY) })));
    rows.push({ d, y: y0, h: TITLE + maxRows * (H + GY) - GY });
    y0 += TITLE + maxRows * (H + GY) + 6;
  }
  const width = Math.max(...Object.values(pos).map((p) => p.x)) + W + PAD;
  const height = y0 + 4;
  if (rtl) for (const p of Object.values(pos)) p.x = width - p.x - W;

  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("class", "skillmap");
  // Geometry is computed explicitly (mirrored for Urdu above), so keep SVG text anchoring left-to-right;
  // otherwise RTL flips "start"/"end" and labels spill outside their boxes.
  svg.setAttribute("direction", "ltr");
  svg.setAttribute("dir", "ltr");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", en ? "Skill map: prerequisites lead to the skills that depend on them" : "مہارتوں کا نقشہ");
  const mk = (tag, attrs, text) => {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    if (text !== undefined) el.textContent = text;
    return el;
  };
  const defs = mk("defs", {});
  for (const [id, cls] of [["arrow", "arrowhead"], ["arrow-x", "arrowhead cross"]]) {
    const m = mk("marker", { id, viewBox: "0 0 10 10", refX: "9", refY: "5", markerWidth: "7", markerHeight: "7", orient: "auto-start-reverse" });
    m.append(mk("path", { d: "M0,0 L10,5 L0,10 z", class: cls }));
    defs.append(m);
  }
  svg.append(defs);

  // domain bands with titles
  for (const r of rows) {
    svg.append(mk("rect", { x: 4, y: r.y, width: width - 8, height: r.h + 10, rx: 14, class: "band" }));
    const dom = g.raw.domains[r.d];
    svg.append(mk("text", { x: rtl ? width - PAD : PAD, y: r.y + 22, class: "dom", "text-anchor": rtl ? "end" : "start" }, en ? dom.name_en : state.lang === "both" ? `${dom.name_ur} · ${dom.name_en}` : dom.name_ur));
  }
  // edges (prerequisite -> dependent), drawn under the nodes
  for (const [a, b] of g.raw.edges) {
    const pa = pos[a], pb = pos[b];
    const cross = g.skills[a].domain !== g.skills[b].domain;
    const x1 = rtl ? pa.x : pa.x + W, y1 = pa.y + H / 2;
    const x2 = rtl ? pb.x + W + 2 : pb.x - 2, y2 = pb.y + H / 2;
    const mx = (x1 + x2) / 2;
    svg.append(mk("path", { d: `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`, class: cross ? "edge cross" : "edge", "marker-end": `url(#${cross ? "arrow-x" : "arrow"})` }));
  }
  // nodes
  for (const s of g.order) {
    const p = pos[s];
    const st = statusOf(s);
    const skill = g.skills[s];
    const grp = mk("g", { class: `node ${st}${highlight.includes(s) ? " hl" : ""}`, transform: `translate(${p.x},${p.y})`, tabindex: "0" });
    grp.append(mk("title", {}, `${s} · ${skill.name_en} · ${STATUS[st].en} · Class ${skill.expected_class}`));
    grp.append(mk("rect", { width: W, height: H, rx: 12, class: "box" }));
    // status badge (icon) in the leading corner
    const bx = rtl ? W - 16 : 16;
    grp.append(mk("circle", { cx: bx, cy: 16, r: 10, class: "badge" }));
    grp.append(mk("text", { x: bx, y: 20.5, class: "badge-icon", "text-anchor": "middle" }, STATUS[st].icon));
    // skill id + class in the trailing corner
    grp.append(mk("text", { x: rtl ? 10 : W - 10, y: 20, class: "nid", "text-anchor": rtl ? "start" : "end" }, `${s} · ${en ? "Class" : "جماعت"} ${skill.expected_class}`));
    // name, wrapped to fit inside the box
    const name = en ? skill.name_en : skill.name_ur;
    const lines = wrap(name, NAME_FONT, W - 20, 2);
    const startY = 46 + (lines.length === 1 ? lineH / 2 - 4 : -4);
    lines.forEach((ln, k) =>
      grp.append(mk("text", { x: W / 2, y: startY + k * lineH, class: en ? "nname en" : "nname ur", "text-anchor": "middle", direction: en ? "ltr" : "rtl" }, ln))
    );
    if (onSkill) {
      grp.style.cursor = "pointer";
      grp.addEventListener("click", () => onSkill(s));
    }
    svg.append(grp);
  }
  return h("figure", { class: "mapwrap" }, svg, mapLegend());
}

export function mapLegend() {
  return h(
    "figcaption",
    { class: "legend" },
    Object.entries(STATUS).map(([k, v]) => h("span", { class: `chip ${k}` }, h("b", { class: "chip-icon" }, v.icon), " ", t(v.ur, v.en))),
    h("span", { class: "legend-edge" }, h("i", { class: "edge-sample" }), t("پہلے سیکھیں ← پھر", "Learn first → then")),
    h("span", { class: "legend-edge" }, h("i", { class: "edge-sample cross" }), t("پڑھنا حساب میں کام آتا ہے", "Reading needed for maths"))
  );
}

export function legend() {
  return h(
    "div",
    { class: "legend" },
    Object.entries(STATUS).map(([k, v]) => h("span", { class: `chip ${k}` }, h("b", { class: "chip-icon" }, v.icon), " ", t(v.ur, v.en)))
  );
}

// ---- progress ring (hero number) ------------------------------------------------------------
export function progressRing(value, total, labelUr, labelEn) {
  const r = 46, c = 2 * Math.PI * r;
  const frac = total ? value / total : 0;
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", "0 0 120 120");
  svg.setAttribute("class", "ring");
  svg.setAttribute("role", "img");
  svg.setAttribute("aria-label", `${value} of ${total} ${labelEn}`);
  svg.innerHTML = `<circle cx="60" cy="60" r="${r}" class="ring-track"/><circle cx="60" cy="60" r="${r}" class="ring-fill" stroke-dasharray="${(c * frac).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 60 60)"/><text x="60" y="58" text-anchor="middle" class="ring-value">${value}</text><text x="60" y="78" text-anchor="middle" class="ring-total">/ ${total}</text>`;
  return h("div", { class: "ring-wrap" }, svg, bi(labelUr, labelEn, "ring-label"));
}

// ---- horizontal bar chart (single series, so no legend: the title names it) -----------------
// rows: [{ label, value (0..1), detail }]
export function barChart(rows, { titleUr, titleEn, noteUr = "", noteEn = "" }) {
  return h(
    "figure",
    { class: "barchart" },
    h("figcaption", {}, bi(titleUr, titleEn, "section-title"), noteEn ? h("p", { class: "muted chart-note" }, t(noteUr, noteEn)) : null),
    h("div", { class: "bars", role: "table" },
      rows.map((r) =>
        h("div", { class: "bar-row", role: "row", title: r.detail || "" },
          h("span", { class: "bar-label", role: "rowheader" }, r.label),
          h("span", { class: "bar-track", role: "cell" }, h("span", { class: "bar-fill", style: `width:${Math.max(r.value * 100, r.value > 0 ? 2 : 0).toFixed(1)}%` })),
          h("span", { class: "bar-value", role: "cell" }, `${Math.round(r.value * 100)}%`))
      ))
  );
}

export function toast(msg) {
  const el = h("div", { class: "toast", role: "status" }, msg);
  document.body.append(el);
  setTimeout(() => el.remove(), 2600);
}
