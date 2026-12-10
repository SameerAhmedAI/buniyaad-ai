// App entry: language, offline bundle, server check, role, service worker, routing.
// Roles: teachers see every screen; students only see their own dashboard, tests and practice.

import { h } from "./ui.js";
import { checkServer, loadBundle, state } from "./state.js";
import { loadLang, t } from "./i18n.js";
import { homeScreen } from "./screens/home.js";
import { diagnoseScreen } from "./screens/diagnose.js";
import { childScreen } from "./screens/child.js";
import { dashboardScreen } from "./screens/dashboard.js";
import { groupScreen } from "./screens/group.js";
import { settingsScreen } from "./screens/settings.js";
import { loadRole } from "./screens/welcome.js";
import { pendingFor } from "./assignments.js";

// Routes: later phases register more with addRoute().
const routes = [
  [/^#?\/?$/, () => homeScreen()],
  [/^#\/diagnose\/([\w-]+)/, (m) => diagnoseScreen(m[1])],
  [/^#\/child\/([\w-]+)/, (m) => childScreen(m[1])],
  [/^#\/dashboard/, () => dashboardScreen()],
  [/^#\/group\/(\w+)\/(\w+)/, (m) => groupScreen(m[1], m[2])],
  [/^#\/settings/, () => settingsScreen()],
];
export function addRoute(re, fn) {
  routes.unshift([re, fn]);
}

const TEACHER_NAV = [
  ["#/dashboard", "ڈیش بورڈ", "Dashboard", "📊"],
  ["#/", "کلاس", "Class", "👧"],
  ["#/settings", "ترتیبات", "Settings", "⚙️"],
];
const STUDENT_NAV = [
  ["#/me", "میرا صفحہ", "My dashboard", "🏠"],
  ["#/welcome", "صارف بدلیں", "Switch user", "⇄"],
];

function nav(hash, badge) {
  if (!state.role) return null;
  const items = state.role === "student" ? STUDENT_NAV : TEACHER_NAV;
  return h(
    "nav",
    { class: "bottomnav" },
    items.map(([href, ur, en, icon]) => {
      const active = href === "#/" ? hash === "#/" || hash === "" : hash.startsWith(href);
      const label = state.lang === "en" ? h("span", { class: "ur" }, en) : state.lang === "ur" ? h("span", { class: "ur" }, ur) : [h("span", { class: "ur" }, ur), h("span", { class: "en" }, en)];
      return h("a", { href, class: active ? "active" : "" },
        h("span", { class: "nav-icon", "aria-hidden": "true" }, icon, href === "#/me" && badge ? h("span", { class: "nav-badge" }, badge) : null),
        label);
    })
  );
}

// Students may only open their own pages.
function allowed(hash) {
  if (!state.role) return /^#\/welcome/.test(hash);
  if (state.role === "teacher") return !/^#\/me/.test(hash);
  const id = state.studentId;
  return /^#\/(me|welcome)/.test(hash) || hash.startsWith(`#/diagnose/${id}`) || hash.startsWith(`#/practice/${id}/`);
}

let rendering = 0;
async function render() {
  const ticket = ++rendering;
  let hash = location.hash || "#/";
  if (!allowed(hash)) {
    location.hash = !state.role ? "#/welcome" : state.role === "student" ? "#/me" : "#/dashboard";
    return;
  }
  const root = document.getElementById("app");
  const badge = state.role === "student" ? (await pendingFor(state.studentId)).length : 0;
  for (const [re, fn] of routes) {
    const m = hash.match(re);
    if (m) {
      try {
        const screen = await fn(m);
        if (ticket !== rendering) return; // a newer navigation won
        root.replaceChildren(screen, nav(hash, badge) || "");
        document.body.dataset.role = state.role || "none";
        window.scrollTo(0, 0);
      } catch (e) {
        console.error(e);
        root.replaceChildren(h("main", {}, h("section", { class: "card" }, h("p", { class: "alert" }, `${t("خرابی", "Error")}: ${e.message}`))), nav(hash, badge) || "");
      }
      return;
    }
  }
  location.hash = state.role === "student" ? "#/me" : "#/dashboard";
}

export async function start(extensions = []) {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch((e) => console.warn("SW registration failed", e));
  }
  await loadLang();
  try {
    await loadBundle();
  } catch (e) {
    document.getElementById("app").replaceChildren(h("main", {}, h("p", { class: "alert" }, e.message)));
    return;
  }
  await loadRole();
  await checkServer();
  for (const ext of extensions) await ext();
  window.addEventListener("hashchange", render);
  window.addEventListener("online", async () => { await checkServer(); render(); });
  window.addEventListener("offline", async () => { await checkServer(); render(); });
  render();
}
