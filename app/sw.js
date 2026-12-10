// Service worker: caches the app shell and offline bundle so everything core works without internet.
// Bump VERSION whenever app files change so devices pick up the new version.

const VERSION = "buniyaad-v8";
const SHELL = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "icon.svg",
  "css/style.css",
  "data/bundle.json",
  "js/main.js",
  "js/app.js",
  "js/state.js",
  "js/db.js",
  "js/data.js",
  "js/ui.js",
  "js/i18n.js",
  "js/assignments.js",
  "js/features/roles.js",
  "js/screens/welcome.js",
  "js/screens/student.js",
  "js/engine/graph.js",
  "js/engine/bkt.js",
  "js/engine/adaptive.js",
  "js/engine/grouping.js",
  "js/engine/practice.js",
  "js/learning.js",
  "js/features/learning.js",
  "js/features/ai.js",
  "js/features/demo.js",
  "data/demo_class.json",
  "js/screens/practice.js",
  "js/screens/home.js",
  "js/screens/diagnose.js",
  "js/screens/child.js",
  "js/screens/dashboard.js",
  "js/screens/group.js",
  "js/screens/settings.js",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET") return;

  // Fonts: cache on first use so Urdu text renders offline afterwards
  if (url.hostname.includes("fonts.googleapis.com") || url.hostname.includes("fonts.gstatic.com")) {
    e.respondWith(
      caches.open(VERSION).then(async (c) => {
        const hit = await c.match(e.request);
        if (hit) return hit;
        try {
          const res = await fetch(e.request);
          c.put(e.request, res.clone());
          return res;
        } catch (_) {
          return new Response("", { status: 504 });
        }
      })
    );
    return;
  }

  // App files: network first (so updates arrive), fall back to cache when offline
  const scope = new URL(self.registration.scope);
  if (url.origin === scope.origin && url.pathname.startsWith(scope.pathname)) {
    e.respondWith(
      fetch(e.request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone(); // clone before the page consumes the body
            caches.open(VERSION).then((c) => c.put(e.request, copy));
          }
          return res;
        })
        .catch(() => caches.match(e.request).then((hit) => hit || caches.match("index.html")))
    );
  }
  // Everything else (API calls) goes straight to the network
});
