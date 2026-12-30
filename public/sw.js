/* File: public/sw.js
   Purpose: Minimal, safe service worker for installability + offline fallback.
   Strategy: network first for pages. Public guides, tool pages and the check-up you have already
   opened stay readable offline. Private pages, search results and API answers are never kept. */

const VERSION = "launchlayer-v3";
const STATIC_CACHE = `${VERSION}-static`;
const PAGES_CACHE = `${VERSION}-pages`;
const MAX_PAGES = 40;
const KEEP = /^\/(?:|checkup|tasks|lumi|help|tools\/[a-z0-9-]+|tasks\/[a-z0-9-]+|articles\/[a-z0-9-]+)$/;
const OFFLINE_URL = "/offline.html";
const PRECACHE = [
  OFFLINE_URL,
  "/manifest.webmanifest",
  "/icons/lumi.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(STATIC_CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);

  // Never intercept Firebase/Google APIs — auth and Firestore must always be live.
  if (url.origin !== self.location.origin) return;

  // Navigations: network first, offline fallback.
  if (request.mode === "navigate") {
    const keep = KEEP.test(url.pathname) && !url.search;
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (keep && response.ok && !response.redirected) {
            const copy = response.clone();
            event.waitUntil(
              caches.open(PAGES_CACHE).then(async (cache) => {
                await cache.put(url.pathname, copy);
                const keys = await cache.keys();
                await Promise.all(keys.slice(0, Math.max(0, keys.length - MAX_PAGES)).map((k) => cache.delete(k)));
              }),
            );
          }
          return response;
        })
        .catch(async () => (keep && (await caches.match(url.pathname))) || (await caches.match(OFFLINE_URL)) || Response.error()),
    );
    return;
  }

  // Hashed build assets and icons: cache first (immutable by content hash).
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ??
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(STATIC_CACHE).then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
  }
});
