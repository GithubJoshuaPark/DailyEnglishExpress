const CACHE_NAME = 'daily-express-sw-v25';
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/font-size-toggle.js',
  './assets/font-select.js',
  './assets/lang-cycle-toggle.js',
  './assets/prj-btn-style.js',
  './assets/firebase-media-cache.js',
  './assets/firebase-data-cache.js',
  './assets/rtdb-i18n.js',
  './css/daily-express.css',
  './js/daily-express-fallback.js',
  './js/daily-express-app.js',
  './js/daily-express-ui-init.js',
  './assets/og-thumbnail.png',
  './data/expressions.json',
  './data/daily-english-express_i18n.json',
  './icon-192.png'
];
// 외부 Firebase/CDN 요청은 SW가 가로채지도 캐싱하지도 않는다 (브라우저에 그대로 맡김)
const EXTERNAL_BYPASS_HOSTS = [
  'firebasestorage.googleapis.com',
  'firestore.googleapis.com',
  'joshua-24f46-default-rtdb.asia-southeast1.firebasedatabase.app',
  'www.gstatic.com',
  'fonts.googleapis.com',
  'fonts.gstatic.com'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_ASSETS)).catch(() => {})
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // 같은 오리진(GitHub Pages 정적 자산)만 다룬다 — firebasestorage/firestore/gstatic 등 외부 요청은 통과
  if (url.origin !== self.location.origin) return;
  if (EXTERNAL_BYPASS_HOSTS.indexOf(url.hostname) !== -1) return;

  const isDynamic =
    req.mode === 'navigate' ||
    url.pathname.endsWith('/') ||
    url.pathname.endsWith('/index.html') ||
    url.pathname.endsWith('.json');

  if (isDynamic) {
    // Network-First: always prefer fresh deployments, fallback to cache offline
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.status === 200) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
    );
    return;
  }

  // Cache-First for audio MP3s, icons, and static assets
  event.respondWith(
    caches.match(req).then((cached) => {
      if (cached) return cached;
      return fetch(req).then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});
