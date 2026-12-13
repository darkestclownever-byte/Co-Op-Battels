/* Co-Op Battels — offline app shell.
   Cache-first for the hub's own static files so it opens without network
   after the first visit. Game files are cached on demand. */
const CACHE = 'opb-hub-v1';
const SHELL = [
  './',
  './index.html',
  './styles.css',
  './games.js',
  './app.js',
  './lib/opb-car.js',
  './lib/opb-runner.js',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './assets/thumb-chess.jpg',
  './assets/thumb-car.jpg',
  './assets/thumb-runner.jpg',
  './assets/thumb-football.jpg'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  e.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res.ok && res.type === 'basic') {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => caches.match('./index.html'));
    })
  );
});
