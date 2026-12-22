// CACHE_NAME 은 빌드할 때마다 vite.config.ts(sw-cache-version 플러그인)가 dist/sw.js 의 값을
// 'daily-express-sw-YYYYMMDD-HHmmss-shortSha' 로 자동 치환한다 — 수동 버전 범프는 필요 없다.
// (public/sw.js 의 이 값은 개발/미빌드 상태용 기본값 — CI 가 dist/sw.js 의 자동 주입 형식을 정규식으로 검증한다.)
const CACHE_NAME = 'daily-express-sw-dev';
// Step 5(2026-12-20) — React + Vite 라이브 전환으로 public/sw.js 에서 서빙된다(dist/sw.js, 해시 없음).
// Vite 해시 자산(/assets/index-<hash>.js · index-<hash>.css)은 index.html 이 Network-First 로 갱신되고,
// 해시가 붙은 정적 자산은 Cache-First 로 요청 시점에 캐시된다(내용이 바뀌면 파일명 자체가 바뀌므로 충돌 없음).
// 설치 시에는 CORE_ASSETS 와 함께 index.html 이 참조하는 해시 자산까지 미리 캐시해 오프라인 첫 화면을 보장한다.
const CORE_ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './data/expressions.json',
  './data/daily-english-express_i18n.json',
  './assets/og-thumbnail.png',
  './audio/flip-book.mp3',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  './favicon-32.png'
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

/** index.html 안의 Vite 해시 자산(script src · link href)을 찾아 SW 스코프 기준 절대 URL로 돌려준다. */
async function discoverHashedAssets() {
  try {
    const res = await fetch('./index.html', { cache: 'no-store' });
    if (!res.ok) return [];
    const html = await res.text();
    const found = new Set();
    const re = /(?:src|href)=["']([^"']*\/assets\/[^"']+)["']/g;
    let m;
    while ((m = re.exec(html))) {
      const raw = m[1];
      // `index-<hash>.js` · `index-<hash>.css` 같은 Vite 번들 자산만 (splash 이미지 등은 필요할 때 캐시)
      if (/\/assets\/[A-Za-z0-9._-]+-[A-Za-z0-9_-]{6,}\.(?:js|css)(?:\?.*)?$/.test(raw)) {
        try {
          found.add(new URL(raw, self.location.href).href);
        } catch (_e) {}
      }
    }
    return Array.from(found);
  } catch (_e) {
    return [];
  }
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      try {
        const cache = await caches.open(CACHE_NAME);
        const hashed = await discoverHashedAssets();
        const urls = CORE_ASSETS.concat(hashed);
        await Promise.all(
          urls.map((url) => cache.add(url).catch(() => {}))
        );
      } catch (_e) {}
    })()
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((k) => k !== CACHE_NAME && k.startsWith('daily-express-sw-'))
          .map((k) => caches.delete(k))
      )
    ).then(() => self.clients.claim())
  );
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

  // Cache-First for audio MP3s, icons, and static assets (Vite hashed JS/CSS included)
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
