const CACHE = "shelem-cache-v7";
const FILES = [
  "./",
  "./index.html",
  "./style.css",
  "./manifest.json",
  "./js/app.js",
  "./js/logic.js",
  "./js/state.js",
  "./js/qr.js",
  "./fonts/Vazirmatn.woff2",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
];
self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) =>
        c.addAll(FILES.map((f) => new Request(f, { cache: "reload" }))),
      ),
  );
});
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((k) =>
        Promise.all(k.filter((n) => n !== CACHE).map((n) => caches.delete(n))),
      )
      .then(() => self.clients.claim()),
  ),
);
self.addEventListener("fetch", (e) =>
  e.respondWith(
    caches
      .match(e.request, { ignoreSearch: true })
      .then((r) => r || fetch(e.request)),
  ),
);
