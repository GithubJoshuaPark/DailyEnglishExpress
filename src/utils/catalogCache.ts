import type { ExpressionsCacheEnvelope } from '../types/express';

/**
 * 표현 카탈로그 IndexedDB 캐시 (PR #27 · P0-2)
 *
 *   · DB `de_catalog_cache_v1` — 오디오 캐시 `de_audio_cache_v1` 과 분리된 전용 DB.
 *   · object store `catalog` (out-of-line key) · 레코드 키 `expressions` 에
 *     `ExpressionsCacheEnvelope` 하나를 저장한다.
 *   · 브라우저 저장소는 5MB `localStorage` 벽이 없다 → 467표현(약 560KB)을 IDB에만 저장하고
 *     구 `localStorage` 카탈로그 키 2종은 정리한다.
 *   · 프라이빗 브라우징 · IDB 차단 · 용량 초과 등 어떤 실패에서도 예외를 던지지 않는다
 *     (읽기 null · 쓰기 false → 호출자 `useDeckData` 가 단일 `localStorage` 키로 폴백).
 */

export const CATALOG_CACHE_DB_NAME = 'de_catalog_cache_v1';
export const CATALOG_CACHE_STORE_NAME = 'catalog';
export const CATALOG_CACHE_RECORD_KEY = 'expressions';

const IDB_OPEN_TIMEOUT_MS = 1500;

function hasIndexedDb(): boolean {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  } catch {
    return false;
  }
}

function openCatalogDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (!hasIndexedDb()) {
      resolve(null);
      return;
    }
    let settled = false;
    let db: IDBDatabase | null = null;
    const finish = (value: IDBDatabase | null) => {
      if (settled) {
        if (value) {
          try {
            value.close();
          } catch {
            /* 이미 닫힘 */
          }
        }
        return;
      }
      settled = true;
      window.clearTimeout(timer);
      resolve(value);
    };
    const timer = window.setTimeout(() => finish(null), IDB_OPEN_TIMEOUT_MS);
    try {
      const req = indexedDB.open(CATALOG_CACHE_DB_NAME, 1);
      req.onupgradeneeded = () => {
        try {
          const database = req.result;
          if (!database.objectStoreNames.contains(CATALOG_CACHE_STORE_NAME)) {
            database.createObjectStore(CATALOG_CACHE_STORE_NAME);
          }
        } catch {
          /* 업그레이드 실패 → open 핸들러에서 null 처리 */
        }
      };
      req.onsuccess = () => {
        db = req.result;
        if (settled) {
          try {
            db.close();
          } catch {
            /* 무시 */
          }
          return;
        }
        try {
          db.onversionchange = () => {
            try {
              db?.close();
            } catch {
              /* 무시 */
            }
          };
        } catch {
          /* 무시 */
        }
        finish(db);
      };
      req.onerror = () => finish(null);
      req.onblocked = () => finish(null);
    } catch {
      finish(null);
    }
  });
}

function isUsableEnvelope(value: unknown): value is ExpressionsCacheEnvelope {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  const rec = value as Record<string, unknown>;
  return Array.isArray(rec.items) && rec.items.length > 0;
}

/** `de_catalog_cache_v1` 에서 저장된 봉투를 읽는다. 없거나 IDB 불가면 null. */
export async function readCatalogEnvelope(): Promise<ExpressionsCacheEnvelope | null> {
  let db: IDBDatabase | null = null;
  try {
    db = await openCatalogDb();
    if (!db) return null;
    const database = db;
    return await new Promise<ExpressionsCacheEnvelope | null>((resolve) => {
      let done = false;
      const settle = (value: ExpressionsCacheEnvelope | null) => {
        if (done) return;
        done = true;
        try {
          database.close();
        } catch {
          /* 무시 */
        }
        resolve(value);
      };
      try {
        const tx = database.transaction(CATALOG_CACHE_STORE_NAME, 'readonly');
        const req = tx.objectStore(CATALOG_CACHE_STORE_NAME).get(CATALOG_CACHE_RECORD_KEY);
        req.onsuccess = () => {
          const value: unknown = req.result;
          settle(isUsableEnvelope(value) ? value : null);
        };
        req.onerror = () => settle(null);
        tx.onerror = () => settle(null);
        tx.onabort = () => settle(null);
      } catch {
        settle(null);
      }
    });
  } catch {
    if (db) {
      try {
        db.close();
      } catch {
        /* 무시 */
      }
    }
    return null;
  }
}

/** `de_catalog_cache_v1` 에 봉투를 저장한다. 성공 true · IDB 불가/실패 false(예외 없음). */
export async function writeCatalogEnvelope(envelope: ExpressionsCacheEnvelope): Promise<boolean> {
  if (!isUsableEnvelope(envelope)) return false;
  let db: IDBDatabase | null = null;
  try {
    db = await openCatalogDb();
    if (!db) return false;
    const database = db;
    return await new Promise<boolean>((resolve) => {
      let done = false;
      const settle = (ok: boolean) => {
        if (done) return;
        done = true;
        try {
          database.close();
        } catch {
          /* 무시 */
        }
        resolve(ok);
      };
      try {
        const tx = database.transaction(CATALOG_CACHE_STORE_NAME, 'readwrite');
        tx.objectStore(CATALOG_CACHE_STORE_NAME).put(envelope, CATALOG_CACHE_RECORD_KEY);
        tx.oncomplete = () => settle(true);
        tx.onerror = () => settle(false);
        tx.onabort = () => settle(false);
      } catch {
        settle(false);
      }
    });
  } catch {
    if (db) {
      try {
        db.close();
      } catch {
        /* 무시 */
      }
    }
    return false;
  }
}
