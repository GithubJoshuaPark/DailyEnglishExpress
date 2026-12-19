/*!
 * DeFirebaseData — 《Daily Express》 Firestore `expressions` 읽기 클라이언트 (Step 2 · 2026-12-19)
 *
 *  Firestore 구조 (프로젝트 joshua-24f46):
 *    expressions/meta        { version, schema, updatedAt, contentHash, itemCount, tracks:[{ trackId, count, doc }] }
 *    expressions/track_en    { trackId:'en', count, updatedAt, itemsJson: '[…]' }
 *    expressions/track_ja    { trackId:'ja', count, updatedAt, itemsJson: '[…]' }
 *    (트랙이 900KB를 넘으면 `track_ja_1`, `track_ja_2` 처럼 청크로 나뉘고 meta.tracks[].docs 에 순서대로 들어간다.)
 *
 *  읽기 횟수 절약:
 *    - 재방문(로컬 캐시의 metaKey == Firestore meta) → meta 문서 1회만 읽고 종료(status:'unchanged')
 *    - 첫 로딩/변경 시 → meta 1회 + 트랙 문서 2회 = 총 3회
 *    - 권한 거부·오프라인·미적재(status != 'ok') 시 호출자(build.py 런타임)가 `data/expressions.json` 정적 폴백
 *
 *  Firestore JS SDK 는 필요할 때만 gstatic CDN ESM 을 동적 import() 한다(빌드 도구 없음).
 *  외부 요청(firestore.googleapis.com·www.gstatic.com)은 sw.js 가 가로채지 않는다.
 *  오류는 콘솔 에러 없이 status 로만 기록한다.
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
  var FIREBASE_SDK_VERSION = '11.10.0';
  var FIREBASE_CDN = 'https://www.gstatic.com/firebasejs/' + FIREBASE_SDK_VERSION + '/';
  var COLLECTION = 'expressions';
  var META_DOC = 'meta';
  var FS_TIMEOUT_MS = 9000;

  var ctxPromise = null;
  var status = 'idle';
  var lastReads = 0;

  function classify(err) {
    var code = String((err && err.code) || '');
    if (code.indexOf('permission-denied') >= 0) return 'permission-denied';
    if (code.indexOf('unavailable') >= 0) return 'unavailable';
    if (code.indexOf('failed-precondition') >= 0) return 'failed-precondition';
    if (code === 'timeout') return 'timeout';
    if (typeof navigator !== 'undefined' && navigator.onLine === false) return 'offline';
    return 'error';
  }

  function withTimeout(promise, ms, label) {
    return new Promise(function (resolve, reject) {
      var timer = setTimeout(function () {
        var e = new Error('timeout: ' + (label || 'firestore'));
        e.code = 'timeout';
        reject(e);
      }, ms);
      Promise.resolve(promise).then(function (v) {
        clearTimeout(timer);
        resolve(v);
      }, function (e) {
        clearTimeout(timer);
        reject(e);
      });
    });
  }

  function getCtx() {
    if (ctxPromise) return ctxPromise;
    ctxPromise = (async function () {
      var appMod = await import(FIREBASE_CDN + 'firebase-app.js');
      var fsMod = await import(FIREBASE_CDN + 'firebase-firestore.js');
      var app = appMod.getApps && appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(FIREBASE_CONFIG);
      return { db: fsMod.getFirestore(app), fs: fsMod };
    })().catch(function (e) {
      ctxPromise = null;
      throw e;
    });
    return ctxPromise;
  }

  function metaKeyOf(meta) {
    if (!meta) return '';
    return [meta.version == null ? '' : meta.version, meta.updatedAt || '', meta.contentHash || ''].join('|');
  }

  /**
   * Firestore 에서 expressions 를 읽는다.
   * @param {{cachedMetaKey?: string}} opts
   * @returns {Promise<{status:string, metaKey?:string, version?:number, schema?:string, updatedAt?:string|null, contentHash?:string|null, items?:object[]}>}
   */
  async function loadExpressions(opts) {
    opts = opts || {};
    lastReads = 0;
    try {
      status = 'loading';
      var ctx = await withTimeout(getCtx(), FS_TIMEOUT_MS, 'sdk');
      var fs = ctx.fs;
      var db = ctx.db;

      var metaSnap = await withTimeout(fs.getDoc(fs.doc(db, COLLECTION, META_DOC)), FS_TIMEOUT_MS, 'meta');
      lastReads++;
      if (!metaSnap.exists()) {
        status = 'missing';
        return { status: 'missing', reads: lastReads };
      }
      var meta = metaSnap.data() || {};
      var metaKey = metaKeyOf(meta);

      if (opts.cachedMetaKey && opts.cachedMetaKey === metaKey) {
        status = 'unchanged';
        return {
          status: 'unchanged',
          metaKey: metaKey,
          version: meta.version || 2,
          schema: meta.schema || 'unified-iso-639-1',
          updatedAt: meta.updatedAt || null,
          contentHash: meta.contentHash || null,
          reads: lastReads
        };
      }

      var tracks = Array.isArray(meta.tracks) ? meta.tracks : [];
      var docs = [];
      tracks.forEach(function (t) {
        if (!t) return;
        if (Array.isArray(t.docs)) {
          t.docs.forEach(function (d) { if (d) docs.push(d); });
        } else if (t.doc) {
          docs.push(t.doc);
        }
      });
      if (!docs.length) {
        status = 'empty';
        return { status: 'empty', metaKey: metaKey, reads: lastReads };
      }

      var snaps = await withTimeout(Promise.all(docs.map(function (d) {
        return fs.getDoc(fs.doc(db, COLLECTION, d));
      })), FS_TIMEOUT_MS, 'tracks');
      lastReads += docs.length;

      var items = [];
      for (var i = 0; i < snaps.length; i++) {
        if (!snaps[i] || !snaps[i].exists()) continue;
        var data = snaps[i].data() || {};
        try {
          var arr = JSON.parse(data.itemsJson || '[]');
          if (Array.isArray(arr)) items = items.concat(arr);
        } catch (_) {}
      }
      if (!items.length) {
        status = 'empty';
        return { status: 'empty', metaKey: metaKey, reads: lastReads };
      }
      status = 'ok';
      return {
        status: 'ok',
        metaKey: metaKey,
        version: meta.version || 2,
        schema: meta.schema || 'unified-iso-639-1',
        updatedAt: meta.updatedAt || null,
        contentHash: meta.contentHash || null,
        itemCount: items.length,
        items: items,
        reads: lastReads
      };
    } catch (err) {
      status = classify(err);
      return { status: status, reads: lastReads };
    }
  }

  function summary() {
    return { status: status, reads: lastReads };
  }

  global.DeFirebaseData = {
    FIREBASE_CONFIG: FIREBASE_CONFIG,
    COLLECTION: COLLECTION,
    META_DOC: META_DOC,
    loadExpressions: loadExpressions,
    metaKeyOf: metaKeyOf,
    summary: summary
  };
  global.FirebaseDataCache = global.DeFirebaseData;
})(window);
