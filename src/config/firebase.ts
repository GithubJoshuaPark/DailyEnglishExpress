/**
 * Firebase 공개 웹 클라이언트 설정 (프로젝트 `joshua-24f46` · "Joshua")
 *
 *  `assets/firebase-data-cache.js` · `assets/firebase-media-cache.js` · `assets/rtdb-i18n.js` 와
 *  같은 공개 웹 설정 값이다. 비밀키·서비스 계정·토큰은 여기에 없다(누구나 볼 수 있는 클라이언트 식별자만).
 */

export const FIREBASE_CONFIG: Record<string, string> = {
  apiKey: 'AIzaSyDdO7K7GsU9Z9BIJSgePHC6cvtFaqonKEs',
  authDomain: 'joshua-24f46.firebaseapp.com',
  projectId: 'joshua-24f46',
  storageBucket: 'joshua-24f46.firebasestorage.app',
  messagingSenderId: '149798099677',
  appId: '1:149798099677:web:46bf3e9cf7bcf01778d934',
};

/** Firestore REST v1 — `expressions/meta` · `expressions/track_*` 공개 읽기 */
export const FIRESTORE_REST_BASE = `https://firestore.googleapis.com/v1/projects/${FIREBASE_CONFIG.projectId}/databases/(default)/documents`;

/** Firestore 컬렉션·문서 이름 (assets/firebase-data-cache.js 와 동일) */
export const EXPRESSIONS_COLLECTION = 'expressions';
export const EXPRESSIONS_META_DOC = 'meta';

/** RTDB — `/i18n/{projectId}` 공개 읽기 전용 */
export const RTDB_BASE = `https://${FIREBASE_CONFIG.projectId}-default-rtdb.asia-southeast1.firebasedatabase.app`;
export const RTDB_I18N_BASE = `${RTDB_BASE}/i18n`;

export const EXPRESS_PROJECT_ID = 'daily-english-express';
export const EXPRESS_I18N_RTDB_BASE = `${RTDB_I18N_BASE}/${EXPRESS_PROJECT_ID}`;

/** Firebase Storage — MP3 영구 캐시 (`daily-express/audio/**`) */
export const FIREBASE_STORAGE_BUCKET = FIREBASE_CONFIG.storageBucket;
export const FIREBASE_STORAGE_PREFIX = 'daily-express/';

/** IndexedDB MP3 캐시 (assets/firebase-media-cache.js 와 동일) */
export const AUDIO_CACHE_DB_NAME = 'de_audio_cache_v1';
export const AUDIO_CACHE_STORE_NAME = 'audio';
export const AUDIO_CACHE_MIN_BLOB_BYTES = 64;
