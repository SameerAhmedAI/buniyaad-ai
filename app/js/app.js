// App entry: load offline bundle, check server, register service worker, route.

import { h } from "./ui.js";
import { checkServer, loadBundle } from "./state.js";
import { homeScreen } from "./screens/home.js";
import { diagnoseScreen } from "./screens/diagnose.js";
import { childScreen } from "./screens/child.js";
import { dashboardScreen } from "./screens/dashboard.js";
import { groupScreen } from "./screens/group.js";
import { settingsScreen } from "./screens/settings.js";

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

const NAV = [
  ["#/", "کلاس", "Class"],
  ["#/dashboard", "ڈیش بورڈ", "Dashboard"],
  ["#/settings", "ترتیبات", "Settings"],
];

function nav(hash) {
  return h(
    "nav",
    { class: "bottomnav" },
    NAV.map(([href, ur, en]) =>
      h("a", { href, class: (href === "#/" ? hash === "#/" || hash === "" : hash.startsWith(href)) ? "active" : "" }, h("span", { class: "ur" }, ur), h("span", { class: "en" }, en))
    )
  );
}

let rendering = 0;
async function render() {
  const ticket = ++rendering;
  const hash = location.hash || "#/";
  const root = document.getElementById("app");
  for (const [re, fn] of routes) {
    const m = hash.match(re);
    if (m) {
      try {
        const screen = await fn(m);
        if (ticket !== rendering) return; // a newer navigation won
        root.replaceChildren(screen, nav(hash));
        window.scrollTo(0, 0);
      } catch (e) {
        console.error(e);
        root.replaceChildren(h("main", {}, h("section", { class: "card" }, h("p", { class: "alert" }, `خرابی · Error: ${e.message}`))), nav(hash));
      }
      return;
    }
  }
  location.hash = "#/";
}

export async function start(extensions = []) {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("sw.js").catch((e) => console.warn("SW registration failed", e));
  }
  try {
    await loadBundle();
  } catch (e) {
    document.getElementById("app").replaceChildren(h("main", {}, h("p", { class: "alert" }, e.message)));
    return;
  }
  await checkServer();
  for (const ext of extensions) await ext();
  window.addEventListener("hashchange", render);
  window.addEventListener("online", async () => { await checkServer(); render(); });
  window.addEventListener("offline", async () => { await checkServer(); render(); });
  render();
}
