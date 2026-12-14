// Bump the version when offline.html changes. Never cache civic data or app code.
const prefix = 'vahtikissa-offline-';
const cacheName = prefix + 'v1';
const offlineURL = new URL('offline.html', self.registration.scope).href;

self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache =>
    cache.add(new Request(offlineURL, { cache: 'reload' }))
  ));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(prefix) && name !== cacheName) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || request.mode !== 'navigate'
    || new URL(request.url).origin !== self.location.origin) return;

  event.respondWith(fetch(request).catch(async error => {
    const fallback = await caches.match(offlineURL, { cacheName });
    if (!fallback) throw error;
    return fallback;
  }));
});
