// Tiny DOM helpers, shared labels and the skill map renderer.

import { state } from "./state.js";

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

// Bilingual label: Urdu first, small English underneath (for judges and non-Urdu readers)
export function bi(ur, en, cls = "") {
  return h("span", { class: `bi ${cls}` }, h("span", { class: "ur" }, ur), h("span", { class: "en" }, en));
}

export function header(titleUr, titleEn, backHref = null) {
  return h(
    "header",
    { class: "topbar" },
    backHref ? h("a", { class: "back", href: backHref, "aria-label": "Back" }, "→") : h("span", { class: "logo" }, "بنیاد"),
    bi(titleUr, titleEn, "title"),
    h(
      "span",
      { class: `status ${state.online ? "on" : "off"}`, title: state.online ? "Server connected" : "Offline" },
      state.online ? (state.gemini ? (state.geminiFake ? "AI (TEST) ●" : "AI ●") : "● آن لائن") : "● آف لائن"
    )
  );
}

export function skillName(sid) {
  const s = state.graph.skills[sid];
  return s ? s.name_ur : sid;
}

export function isNumericText(text) {
  return /^[\d\s+\-×÷=?]+$/.test(String(text));
}

// Skill map: columns by graph depth per domain, coloured by status.
// statusOf(sid) -> "mastered" | "gap" | "notyet" | "unknown"
export function skillMap(statusOf, { onSkill = null, highlight = [] } = {}) {
  const g = state.graph;
  const domains = Object.keys(g.raw.domains);
  const W = 120, H = 58, GX = 34, GY = 18, PAD = 16;
  const pos = {};
  let y0 = PAD;
  const rows = [];
  for (const d of domains) {
    const ids = g.order.filter((s) => g.skills[s].domain === d);
    const byDepth = {};
    for (const s of ids) (byDepth[g.depth(s)] ??= []).push(s);
    const depths = Object.keys(byDepth).map(Number).sort((a, b) => a - b);
    const maxRows = Math.max(...depths.map((k) => byDepth[k].length));
    depths.forEach((dep, col) => {
      byDepth[dep].forEach((s, row) => {
        pos[s] = { x: PAD + col * (W + GX), y: y0 + 26 + row * (H + GY) };
      });
    });
    rows.push({ d, y: y0 });
    y0 += 26 + maxRows * (H + GY) + 10;
  }
  const width = Math.max(...Object.values(pos).map((p) => p.x)) + W + PAD;
  const height = y0;
  // Mirror so learning progresses right-to-left, the natural reading direction in Urdu
  for (const p of Object.values(pos)) p.x = width - p.x - W;
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  svg.setAttribute("class", "skillmap");
  svg.setAttribute("direction", "ltr");
  const mk = (tag, attrs, text) => {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    if (text !== undefined) el.textContent = text;
    return el;
  };
  for (const r of rows) {
    svg.append(mk("text", { x: width - PAD, y: r.y + 14, class: "dom", "text-anchor": "end" }, `${g.raw.domains[r.d].name_ur} · ${g.raw.domains[r.d].name_en}`));
  }
  for (const [a, b] of g.raw.edges) {
    const pa = pos[a], pb = pos[b];
    const x1 = pa.x, y1 = pa.y + H / 2, x2 = pb.x + W, y2 = pb.y + H / 2;
    const cross = g.skills[a].domain !== g.skills[b].domain;
    const mx = (x1 + x2) / 2;
    svg.append(mk("path", { d: `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`, class: cross ? "edge cross" : "edge" }));
  }
  for (const s of g.order) {
    const p = pos[s];
    const st = statusOf(s);
    const grp = mk("g", { class: `node ${st}${highlight.includes(s) ? " hl" : ""}`, transform: `translate(${p.x},${p.y})` });
    grp.append(mk("rect", { width: W, height: H, rx: 10 }));
    grp.append(mk("text", { x: W / 2, y: 22, class: "nur" }, g.skills[s].name_ur));
    grp.append(mk("text", { x: W / 2, y: 44, class: "nen" }, `${s} · ${g.skills[s].name_en}`.slice(0, 26)));
    if (onSkill) {
      grp.style.cursor = "pointer";
      grp.addEventListener("click", () => onSkill(s));
    }
    svg.append(grp);
  }
  return h("div", { class: "mapwrap" }, svg);
}

export function legend() {
  return h(
    "div",
    { class: "legend" },
    h("span", { class: "chip mastered" }, "آتا ہے · Mastered"),
    h("span", { class: "chip gap" }, "یہاں سے شروع · Root gap"),
    h("span", { class: "chip notyet" }, "ابھی نہیں · Not yet"),
    h("span", { class: "chip unknown" }, "جانچ نہیں ہوئی · Not tested")
  );
}

export function toast(msg) {
  const t = h("div", { class: "toast" }, msg);
  document.body.append(t);
  setTimeout(() => t.remove(), 2600);
}
