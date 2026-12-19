/*!
 * FirebaseMediaCache — 《Daily Express》 MP3 영구 캐시 (Step 1 · 2026-12-19)
 *
 *  재생 요청 시 조회 순서:
 *    1) IndexedDB `de_audio_cache_v1` > store `audio` (keyPath `path`) 히트 → URL.createObjectURL(blob) 즉시 재생 (네트워크 0건)
 *    2) 미스 → Firebase Storage 공개 URL
 *       https://firebasestorage.googleapis.com/v0/b/joshua-24f46.firebasestorage.app/o/daily-express%2F<path>?alt=media
 *       fetch 성공 시 IndexedDB 저장 후 재생
 *    3) Storage 미스(404·네트워크·CORS 등) → 기존 GitHub Pages 상대경로 `./<path>` 폴백
 *       성공 시 IndexedDB 저장 후 재생
 *
 *  - 저장 레코드: { path: 'audio/01-e.mp3' | 'audio/ja/01-e.mp3', blob: Blob, size, source: 'storage'|'github', updatedAt }
 *  - Firebase 설정은 공개 웹 클라이언트 설정(비밀값 아님). 비밀키·토큰은 저장하지 않는다.
 *  - 🧹 로컬캐시 초기화는 이 IndexedDB를 지우지 않는다.
 */
(function (global) {
  'use strict';

  var FIREBASE_CONFIG = {
    apiKey: 'AIzaSyDdO7K7GsU9Z9BIJSgePHC6cvtFaqonKEs',
    authDomain: 'joshua-24f46.firebaseapp.com',
    projectId: 'joshua-24f46',
    storageBucket: 'joshua-24f46.firebasestorage.app',
    messagingSenderId: '149798099677',
    appId: '1:149798099677:web:46bf3e9cf7bcf01778d934'
  };
  var STORAGE_BUCKET = 'joshua-24f46.firebasestorage.app';
  var STORAGE_PREFIX = 'daily-express/';
  var DB_NAME = 'de_audio_cache_v1';
  var STORE_NAME = 'audio';
  var DB_VERSION = 1;
  var MIN_BLOB_BYTES = 64;

  var dbPromise = null;
  var memUrls = new Map();      /* path -> blob: URL */
  var memBlobs = new Map();     /* path -> Blob (검증·재조회용) */
  var pending = new Map();      /* path -> Promise */
  var stats = {
    requests: 0,
    idbHits: 0,
    storageHits: 0,
    githubFallbackHits: 0,
    failures: 0,
    lastPath: null,
    lastSource: null,
    lastSize: 0,
    storageReachable: null
  };

  function normalizePath(path) {
    return String(path == null ? '' : path).replace(/^\.?\//, '').replace(/^\/+/, '');
  }

  function storageUrl(path) {
    return 'https://firebasestorage.googleapis.com/v0/b/' + STORAGE_BUCKET +
      '/o/' + encodeURIComponent(STORAGE_PREFIX + normalizePath(path)) + '?alt=media';
  }

  function openDB() {
    if (!('indexedDB' in global)) return Promise.resolve(null);
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve) {
      try {
        var req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = function (e) {
          var db = e.target.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'path' });
          }
        };
        req.onsuccess = function (e) { resolve(e.target.result); };
        req.onerror = function () { resolve(null); };
        req.onblocked = function () { resolve(null); };
      } catch (_) {
        resolve(null);
      }
    });
    return dbPromise;
  }

  function idbGet(db, path) {
    return new Promise(function (resolve) {
      try {
        var tx = db.transaction(STORE_NAME, 'readonly');
        var req = tx.objectStore(STORE_NAME).get(path);
        req.onsuccess = function () { resolve(req.result || null); };
        req.onerror = function () { resolve(null); };
      } catch (_) {
        resolve(null);
      }
    });
  }

  function idbPut(db, record) {
    return new Promise(function (resolve) {
      try {
        var tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(record);
        tx.oncomplete = function () { resolve(true); };
        tx.onerror = function () { resolve(false); };
        tx.onabort = function () { resolve(false); };
      } catch (_) {
        resolve(false);
      }
    });
  }

  function fetchBlob(url) {
    if (!url || typeof fetch !== 'function') return Promise.resolve(null);
    return fetch(url, { cache: 'no-store' })
      .then(function (res) {
        if (!res || !res.ok) return null;
        return res.blob();
      })
      .then(function (blob) {
        if (!blob || blob.size < MIN_BLOB_BYTES) return null;
        return blob;
      })
      .catch(function () { return null; });
  }

  function finish(path, blob, source) {
    var url = memUrls.get(path);
    if (!url) {
      url = URL.createObjectURL(blob);
      memUrls.set(path, url);
      memBlobs.set(path, blob);
    }
    stats.lastPath = path;
    stats.lastSource = source;
    stats.lastSize = blob.size || 0;
    return { path: path, url: url, source: source, size: blob.size || 0 };
  }

  /**
   * MP3 경로('audio/01-e.mp3' | 'audio/ja/01-e.mp3')를 재생 가능한 blob URL로 해석한다.
   * @returns {Promise<{path:string,url:string,source:'indexeddb'|'memory'|'storage'|'github',size:number}|null>}
   */
  function resolve(path) {
    var norm = normalizePath(path);
    if (!norm) return Promise.resolve(null);
    stats.requests++;

    if (memUrls.has(norm)) {
      stats.lastPath = norm;
      stats.lastSource = 'memory';
      stats.lastSize = (memBlobs.get(norm) && memBlobs.get(norm).size) || 0;
      return Promise.resolve({ path: norm, url: memUrls.get(norm), source: 'memory', size: stats.lastSize });
    }
    if (pending.has(norm)) return pending.get(norm);

    var task = (async function () {
      /* 1) IndexedDB 히트 → 네트워크 0건 */
      var db = await openDB();
      var rec = db ? await idbGet(db, norm) : null;
      if (rec && rec.blob && rec.blob.size >= MIN_BLOB_BYTES) {
        stats.idbHits++;
        return finish(norm, rec.blob, 'indexeddb');
      }

      /* 2) Firebase Storage → 성공 시 IndexedDB 저장 */
      var blob = await fetchBlob(storageUrl(norm));
      if (blob) {
        stats.storageHits++;
        stats.storageReachable = true;
        if (db) {
          await idbPut(db, {
            path: norm,
            blob: blob,
            size: blob.size,
            source: 'storage',
            updatedAt: Date.now()
          });
        }
        return finish(norm, blob, 'storage');
      }

      /* 3) GitHub Pages 상대경로 폴백 → 성공 시 IndexedDB 저장 */
      blob = await fetchBlob('./' + norm);
      if (blob) {
        stats.githubFallbackHits++;
        if (db) {
          await idbPut(db, {
            path: norm,
            blob: blob,
            size: blob.size,
            source: 'github',
            updatedAt: Date.now()
          });
        }
        return finish(norm, blob, 'github');
      }

      stats.failures++;
      return null;
    })();

    pending.set(norm, task);
    return task.finally(function () { pending.delete(norm); });
  }

  function prefetch(paths) {
    if (!Array.isArray(paths)) return Promise.resolve([]);
    return Promise.all(paths.map(function (p) { return resolve(p).catch(function () { return null; }); }));
  }

  function summary() {
    var out = {};
    Object.keys(stats).forEach(function (k) { out[k] = stats[k]; });
    out.memCached = memUrls.size;
    out.db = DB_NAME;
    out.store = STORE_NAME;
    out.storageBucket = STORAGE_BUCKET;
    return out;
  }

  function resetMemoryCache() {
    memUrls.forEach(function (url) { try { URL.revokeObjectURL(url); } catch (_) {} });
    memUrls.clear();
    memBlobs.clear();
  }

  /* IndexedDB 저장 개수(검증용) */
  function cachedCount() {
    return openDB().then(function (db) {
      if (!db) return 0;
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction(STORE_NAME, 'readonly');
          var req = tx.objectStore(STORE_NAME).count();
          req.onsuccess = function () { resolve(req.result || 0); };
          req.onerror = function () { resolve(0); };
        } catch (_) {
          resolve(0);
        }
      });
    });
  }

  var api = {
    FIREBASE_CONFIG: FIREBASE_CONFIG,
    STORAGE_BUCKET: STORAGE_BUCKET,
    STORAGE_PREFIX: STORAGE_PREFIX,
    DB_NAME: DB_NAME,
    STORE_NAME: STORE_NAME,
    storageUrl: storageUrl,
    resolve: resolve,
    prefetch: prefetch,
    summary: summary,
    cachedCount: cachedCount,
    resetMemoryCache: resetMemoryCache
  };

  global.DeFirebaseMedia = api;
  global.FirebaseMediaCache = api;
})(window);
