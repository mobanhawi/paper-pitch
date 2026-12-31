const CACHE_NAME = "eltashkeela-v2";
const STATIC_EXT_RE = /\.(?:webp|png|jpe?g|ico|svg|woff2|wasm|json|css|js)$/i;
self.addEventListener("install", () => {
  self.skipWaiting();
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then(
      (keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});
self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;
  const acceptHeader = req.headers.get("accept") || "";
  if (req.mode === "navigate" || acceptHeader.indexOf("text/html") !== -1) {
    event.respondWith(
      fetch(req).catch(() => caches.match(req))
    );
    return;
  }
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
