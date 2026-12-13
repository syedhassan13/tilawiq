/* Tilawiq service worker: offline cache for the app shell + bundled Quran data, and Web Push. */
const VERSION = "tilawiq-v1";
const STATIC = `${VERSION}-static`;
const DATA = `${VERSION}-data`;
const PAGES = `${VERSION}-pages`;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(DATA).then((c) => c.addAll(["/quran/meta.json", "/quran/weights.json"]).catch(() => {})));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

async function staleWhileRevalidate(cacheName, req) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  const net = fetch(req).then((r) => { if (r && r.ok) cache.put(req, r.clone()); return r; }).catch(() => hit);
  return hit || net;
}

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) {
    // tafsir responses are immutable per pinned commit: cache them so tafsir works offline once seen
    if (url.pathname.startsWith("/api/tafsir/")) e.respondWith(staleWhileRevalidate(DATA, req));
    return;
  }
  if (url.pathname.startsWith("/quran/") || url.pathname.startsWith("/geo/") || url.pathname.startsWith("/icons/") || url.pathname.startsWith("/brand/")) {
    e.respondWith(staleWhileRevalidate(DATA, req));
    return;
  }
  if (url.pathname.startsWith("/_next/static/")) {
    e.respondWith(caches.open(STATIC).then(async (c) => (await c.match(req)) || fetch(req).then((r) => { if (r.ok) c.put(req, r.clone()); return r; })));
    return;
  }
  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req).then((r) => { const copy = r.clone(); caches.open(PAGES).then((c) => c.put(req, copy)); return r; }).catch(async () => (await caches.match(req)) || (await caches.match("/today")) || (await caches.match("/")) || Response.error()),
    );
  }
});

self.addEventListener("push", (e) => {
  let data = {};
  try { data = e.data ? e.data.json() : {}; } catch { data = { title: "Tilawiq", body: e.data ? e.data.text() : "" }; }
  e.waitUntil(
    self.registration.showNotification(data.title || "Tilawiq", {
      body: data.body || "Time for your Quran reading.",
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-192.png",
      tag: data.tag || "tilawiq-reminder",
      data: { url: data.url || "/today" },
    }),
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "/today";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) if ("focus" in c) { c.navigate(url).catch(() => {}); return c.focus(); }
      return self.clients.openWindow(url);
    }),
  );
});

self.addEventListener("message", (e) => {
  // in-page reminder scheduling (best effort while the PWA is open): { type: 'notify', title, body, url }
  if (e.data && e.data.type === "notify") {
    self.registration.showNotification(e.data.title, { body: e.data.body, icon: "/icons/icon-192.png", tag: e.data.tag, data: { url: e.data.url || "/today" } });
  }
});
