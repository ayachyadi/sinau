// App-shell service worker.
//
// Three separate caches/strategies instead of one blanket rule, because
// different resource types have different freshness needs:
//
//  1. Next.js build output under /_next/static/** — filenames are
//     content-hashed by the build, so a given URL's content never changes.
//     Safe (and fastest) to serve cache-first forever.
//  2. Navigations (actual page loads) — should show the latest deploy when
//     online, but still render *something* (the last-seen shell) when
//     offline. Network-first with a cached fallback.
//  3. Everything else same-origin (manifest, icons, logo SVGs, etc.) —
//     stale-while-revalidate: answer instantly from cache if we have it,
//     and refresh the cache in the background for next time.
//
// Cross-origin requests (Firebase/Firestore, Cloudinary, Gemini via our own
// API route is same-origin but POST-only so it's excluded by the method
// check below) are never touched — caching live data or auth calls would be
// actively wrong, not just unnecessary.

const SHELL_CACHE = "sinau-shell-v3";
const RUNTIME_CACHE = "sinau-runtime-v3";
const CURRENT_CACHES = [SHELL_CACHE, RUNTIME_CACHE];

// Known-ahead-of-time shell assets. The hashed /_next/static/** build files
// can't be enumerated here (their names change every deploy) — those get
// cached opportunistically the first time they're fetched instead.
//
// The four main app-shell routes are included even though they're
// auth-gated: Firebase Auth runs entirely client-side, so the server hands
// out the same HTML/JS shell to every request regardless of login state —
// the client then decides what to render (or redirect to) once it knows the
// real auth state. Precaching them means the shell itself is available
// offline from the very first install, not just after a first online visit.
// Deeper per-instance routes (/practice/[id], /admin/[grade]/[id], etc.)
// can't be listed here since their URLs aren't known ahead of time — those
// fall through to the opportunistic navigation caching below instead.
const PRECACHE_URLS = [
  "/",
  "/dashboard",
  "/belajar",
  "/analytics",
  "/profile",
  "/manifest.json",
  "/icon.svg",
  "/apple-icon.png",
  "/logo/icon.svg",
  "/logo/horizontal.svg",
  "/logo/stacked.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) =>
      // Individual cache.add() calls (not cache.addAll()) so one URL failing
      // (a flaky deploy, a briefly-404ing asset) doesn't abort caching every
      // other shell asset — each one succeeds or fails independently.
      Promise.allSettled(PRECACHE_URLS.map((url) => cache.add(url)))
    )
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => !CURRENT_CACHES.includes(k)).map((k) => caches.delete(k))))
  );
  self.clients.claim();
});

function isSameOrigin(url) {
  try {
    return new URL(url).origin === self.location.origin;
  } catch {
    return false;
  }
}

function isBuildAsset(pathname) {
  return pathname.startsWith("/_next/static/");
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  if (!isSameOrigin(request.url)) return; // let Firebase/Cloudinary/etc. pass through untouched

  const url = new URL(request.url);

  // 1. Content-hashed build assets: cache-first, cache forever.
  if (isBuildAsset(url.pathname)) {
    event.respondWith(
      caches.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          const copy = response.clone();
          caches.open(RUNTIME_CACHE).then((cache) => cache.put(request, copy));
          return response;
        });
      })
    );
    return;
  }

  // 2. Page navigations: network-first, fall back to the cached page or the
  // cached shell root if this exact URL was never cached.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(SHELL_CACHE).then((cache) => cache.put(request, copy));
          return response;
        })
        .catch(() => caches.match(request).then((cached) => cached || caches.match("/")))
    );
    return;
  }

  // 3. Everything else same-origin: stale-while-revalidate.
  event.respondWith(
    caches.match(request).then((cached) => {
      const networkFetch = fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(RUNTIME_CACHE).then((cache) => cache.put(request, copy));
          return response;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
