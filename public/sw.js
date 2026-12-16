'use strict';
const cacheName = 'ih-public-15-1';
self.addEventListener('install', (event) =>
  event.waitUntil(
    caches
      .open(cacheName)
      .then((c) => c.add('/offline.html'))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));
self.addEventListener('fetch', (event) => {
  const r = event.request;
  if (r.method === 'GET' && r.mode === 'navigate' && new URL(r.url).origin === self.location.origin)
    event.respondWith(fetch(r).catch(() => caches.match('/offline.html')));
});
