// The production build injects all page chunks and a content-based cache name.
const files = ["/index.html", "/icon.svg", "/manifest.webmanifest" /* ASSETS */];
const name = "masrofy-cache-BUILD_ID";

self.addEventListener("install", event => {
  event.waitUntil(caches.open(name).then(cache => cache.addAll(files)));
});

self.addEventListener("activate", event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(k => k.startsWith("masrofy-cache-") && k !== name).map(k => caches.delete(k))
  )).then(() => self.clients.claim()));
});

self.addEventListener("fetch", event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  const path = request.mode === "navigate" ? "/index.html" : url.pathname;
  if (!files.includes(path)) return;
  event.respondWith(caches.open(name).then(async cache => (await cache.match(path)) ?? fetch(request)));
});
