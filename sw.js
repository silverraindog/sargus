self.addEventListener('install', (e) => {
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(clients.claim());
});

self.addEventListener('fetch', (e) => {
  // Network-first strategy for dynamic API calls, cache-first for assets
  e.respondWith(
    fetch(e.request).catch(() => caches.match(e.request))
  );
});
