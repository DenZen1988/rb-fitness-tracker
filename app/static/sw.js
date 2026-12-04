const CACHE_NAME = "fittrack-shell-v1";

self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", (event) => {
  // Network-first passthrough so self-hosted updates are always immediate
  event.respondWith(fetch(event.request));
});
