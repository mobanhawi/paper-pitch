/* El Tashkeela lightweight offline/repeat-visit service worker */
const CACHE_NAME = "eltashkeela-v1";
const STATIC_EXT_RE = /\.(?:webp|png|ico|svg|woff2|wasm|json|css|js)$/i;

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  // Network-first for HTML navigations so deploys show up immediately
  if (req.mode === "navigate" || req.headers.get("accept")?.includes("text/html")) {
    event.respondWith(
      fetch(req).catch(() => caches.match(req))
    );
    return;
  }

  // Stale-while-revalidate for static assets, Wasm, and player catalog
  if (STATIC_EXT_RE.test(url.pathname)) {
    event.respondWith(
      caches.open(CACHE_NAME).then(async (cache) => {
        const cached = await cache.match(req);
        const netPromise = fetch(req).then((resp) => {
          if (resp && resp.ok && resp.type === "basic") {
            cache.put(req, resp.clone());
          }
          return resp;
        }).catch(() => cached);
        return cached || netPromise;
      })
    );
  }
});
