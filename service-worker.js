const CACHE_NAME = 'anna-coyettes-shell-v2';
const ASSET_CACHE_NAME = 'anna-coyettes-assets-v1';
const MAX_CACHED_ASSETS = 100;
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
          .filter((cacheName) => (
            cacheName.startsWith('anna-coyettes-')
            && ![CACHE_NAME, ASSET_CACHE_NAME].includes(cacheName)
          ))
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
    const networkResponsePromise = fetch(request);

    event.respondWith(
      networkResponsePromise.catch(async () => (
        await caches.match(request)
        || await caches.match(new URL('offline.html', APP_ROOT))
      )),
    );
    event.waitUntil(
      networkResponsePromise.then(async (response) => {
        if (response.ok) {
          try {
            const cache = await caches.open(CACHE_NAME);
            await cache.put(request, response.clone());
          } catch (error) {
            console.error('Page cache update failed:', request.url, error);
          }
        }
      }, () => undefined),
    );
    return;
  }

  if (['video', 'audio'].includes(request.destination)) {
    event.respondWith(fetch(new Request(request, { cache: 'no-cache' })));
    return;
  }

  if (!['image', 'style', 'script', 'font'].includes(request.destination)) {
    return;
  }

  const cachePromise = caches.open(ASSET_CACHE_NAME);
  const cachedResponsePromise = cachePromise.then((cache) => cache.match(request));
  const refreshPromise = cachePromise.then((cache) => (
    fetch(new Request(request, { cache: 'no-cache' }))
      .then(async (response) => {
        try {
          if (response.ok && response.type === 'basic') {
            await cache.put(request, response.clone());
            const keys = await cache.keys();
            if (keys.length > MAX_CACHED_ASSETS) {
              await Promise.all(keys.slice(0, keys.length - MAX_CACHED_ASSETS).map((key) => cache.delete(key)));
            }
          } else if (response.status === 404 || response.status === 410) {
            await cache.delete(request);
          }
        } catch (error) {
          console.error('Asset cache update failed:', request.url, error);
        }
        return response;
      })
  ));

  event.respondWith(
    cachedResponsePromise.then((cachedResponse) => cachedResponse || refreshPromise),
  );
  event.waitUntil(
    cachedResponsePromise.then((cachedResponse) => (
      cachedResponse
        ? refreshPromise.catch((error) => console.error('Cached asset refresh failed:', request.url, error))
        : undefined
    )),
  );
});
