const CACHE_NAME = 'hormon-pwa-v1.25.1';
/** Cache filled by the page itself with the generated .ics (see openReminderInCalendar in app.js). */
const ICS_CACHE = 'hormon-ics';

const ASSETS = [
  './',
  './index.html',
  './styles.css?v=1.25.1',
  './js/app.js?v=1.25.1',
  './js/domain.js?v=1.25.1',
  './js/platform.js?v=1.25.1',
  './js/xlsx.js?v=1.25.1',
  './js/ics.js?v=1.25.1',
  './js/i18n.js?v=1.25.1',
  './js/storage.js?v=1.25.1',
  './manifest.webmanifest?v=1.25.1',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE_NAME && k !== ICS_CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  // Calendar reminder generated on this device: answered only from the local cache,
  // never from the network (the file contains the child's name).
  if (url.pathname.endsWith('/przypomnienie.ics')) {
    event.respondWith(
      caches
        .open(ICS_CACHE)
        .then((cache) => cache.match(url.origin + url.pathname))
        .then((res) => res || new Response('Not found', { status: 404 })),
    );
    return;
  }

  // Network-first for HTML navigations so updates arrive promptly; cache fallback offline.
  if (event.request.mode === 'navigate') {
    event.respondWith(
      fetch(event.request)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put('./index.html', copy));
          return res;
        })
        .catch(() => caches.match('./index.html')),
    );
    return;
  }

  // Cache-first for static assets.
  event.respondWith(
    caches.match(event.request).then((cached) => {
      if (cached) return cached;
      return fetch(event.request).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
        }
        return res;
      });
    }),
  );
});
