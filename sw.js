const CACHE_NAME = 'skrew-egypt-v4';
const ASSETS = [
  './',
  './index.html',
  './styles.css',
  './engine-browser.js',
  './app.js',
  './manifest.json',
  './icon.svg',
  './art/table_bg.jpg',
  './art/card_back.jpg',
  './art/char_minus1.jpg',
  './art/char_zero.jpg',
  './art/char_peek_own.jpg',
  './art/char_peek_other.jpg',
  './art/char_swap.jpg',
  './art/char_kaab.jpg',
  './art/char_basra.jpg',
  './art/char_red_skrew.jpg'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        if (res.ok) {
          const clone = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(e.request, clone)).catch(() => {});
        }
        return res;
      })
      .catch(() => caches.match(e.request))
  );
});
