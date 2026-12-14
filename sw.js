/* Offline shell. Same-origin only, stale-while-revalidate. Never touches user data (that lives in IndexedDB). */
const VERSION = 'hindsight-v13';
const SHELL = [
  './',
  'index.html',
  'css/styles.css',
  'css/fonts.css',
  'js/boot.js',
  'js/app.js',
  'js/views.js',
  'js/store.js',
  'js/ui.js',
  'js/sky.js',
  'js/ask.js',
  'js/zodiac.js',
  'fonts/BricolageGrotesque-normal.woff2',
  'fonts/Newsreader-normal.woff2',
  'fonts/Newsreader-italic.woff2',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* Network first, so an update shows on the next load instead of one visit late. The cache is the offline fallback. */
self.addEventListener('fetch', (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin) return;
  e.respondWith(
    caches.open(VERSION).then(async (cache) => {
      try {
        const res = await fetch(req, { cache: 'no-cache' }); // revalidate, never trust a stale HTTP cache entry
        if (res.ok) cache.put(req, res.clone());
        return res;
      } catch {
        const hit = await cache.match(req, { ignoreSearch: true });
        return hit || (req.mode === 'navigate' ? cache.match('index.html') : Response.error());
      }
    })
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const c of list) if ('focus' in c) return c.focus();
      return self.clients.openWindow('./#/home');
    })
  );
});
