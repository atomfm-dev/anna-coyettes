const CACHE_NAME = 'anna-coyettes-shell-v1';
const APP_ROOT = new URL(self.registration.scope);
const SHELL_FILES = [
  './',
  'index.html',
  'offline.html',
  'manifest.webmanifest',
  'assets/css/styles.css',
  'assets/js/script.js',
  'assets/logos/favicon.ico',
  'assets/logos/app-icon-192.png',
  'assets/logos/app-icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(SHELL_FILES.map((file) => new URL(file, APP_ROOT).href)))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((cacheNames) => Promise.all(
        cacheNames
          .filter((cacheName) => cacheName.startsWith('anna-coyettes-') && cacheName !== CACHE_NAME)
          .map((cacheName) => caches.delete(cacheName)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const requestUrl = new URL(request.url);

  if (request.method !== 'GET' || requestUrl.origin !== APP_ROOT.origin) {
    return;
  }

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const responseCopy = response.clone();
            event.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.put(request, responseCopy)));
          }
          return response;
        })
        .catch(async () => (
          await caches.match(request)
          || await caches.match(new URL('offline.html', APP_ROOT))
        )),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cachedResponse) => cachedResponse || fetch(request)),
  );
});
