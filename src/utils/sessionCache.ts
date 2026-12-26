import type { CardOrderMode, TrackId } from '../types/express';
import { DECK_ORDER, isTrackId } from '../config/decks';
import { isCardOrderMode } from './deckHelpers';

/**
 * 이어보기 세션 저장 (PR #39)
 *
 *   · 전용 IndexedDB `de_session_state_v1` — 카탈로그 `de_catalog_cache_v1` · 오디오 `de_audio_cache_v1` 과
 *     분리된 DB. object store `session` (out-of-line key).
 *   · 레코드 키
 *       `last:en` · `last:ja` · `last:zh` → `{ itemId: string; orderMode: CardOrderMode; flipped: boolean; updatedAt: number }`
 *       `meta`               → `{ lastDeck: TrackId; updatedAt: number }`
 *   · 첫 프레임 무깜빡임용 작은 포인터 미러 `localStorage['de_last_card_ptr_v1']` — 같은 모양을 아주 작게
 *     저장해 두고 동기로 먼저 읽는다(힌트일 뿐 권위 값은 IndexedDB).
 *   · IDB 를 쓸 수 없을 때만(프라이빗 브라우징 · 차단 · 타임아웃) 전체 스냅샷을
 *     `localStorage['de_session_fallback_v1']` 단일 키에 폴백 저장한다.
 *   · 어떤 실패(손상된 값 · 저장소 차단 · 용량 초과)에서도 예외를 던지지 않는다
 *     (읽기 null/빈 스냅샷 · 쓰기 false).
 */

export const SESSION_DB_NAME = 'de_session_state_v1';
export const SESSION_STORE_NAME = 'session';
export const SESSION_KEY_LAST_EN = 'last:en';
export const SESSION_KEY_LAST_JA = 'last:ja';
/** PR #48 — 3트랙 코어 확장: 중국어 덱 이어보기 레코드 */
export const SESSION_KEY_LAST_ZH = 'last:zh';
export const SESSION_KEY_META = 'meta';
export const SESSION_FALLBACK_KEY = 'de_session_fallback_v1';
export const SESSION_POINTER_KEY = 'de_last_card_ptr_v1';

const IDB_OPEN_TIMEOUT_MS = 1500;

const DECK_KEYS: Record<TrackId, string> = {
  en: SESSION_KEY_LAST_EN,
  ja: SESSION_KEY_LAST_JA,
  zh: SESSION_KEY_LAST_ZH,
};

export interface DeckSessionRecord {
  itemId: string;
  orderMode: CardOrderMode;
  flipped: boolean;
  updatedAt: number;
}

export interface SessionMetaRecord {
  lastDeck: TrackId;
  updatedAt: number;
}

export interface SessionSnapshot {
  last: Partial<Record<TrackId, DeckSessionRecord>>;
  lastDeck: TrackId | null;
  updatedAt: number;
}

export function emptySessionSnapshot(): SessionSnapshot {
  return { last: {}, lastDeck: null, updatedAt: 0 };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function sanitizeDeckRecord(raw: unknown): DeckSessionRecord | null {
  if (!isRecord(raw)) return null;
  const rawId = raw.itemId;
  const itemId = typeof rawId === 'string' ? rawId.trim() : typeof rawId === 'number' ? String(rawId) : '';
  if (!itemId) return null;
  const orderMode: CardOrderMode = isCardOrderMode(raw.orderMode) ? raw.orderMode : 'latest';
  const flipped = raw.flipped === true;
  const updatedAt = typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : 0;
  return { itemId, orderMode, flipped, updatedAt };
}

function sanitizeMeta(raw: unknown): SessionMetaRecord | null {
  if (!isRecord(raw) || !isTrackId(raw.lastDeck)) return null;
  const updatedAt = typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : 0;
  return { lastDeck: raw.lastDeck, updatedAt };
}

/** 알 수 없는 값을 안전한 스냅샷으로 정규화한다(손상된 레코드는 조용히 버린다). */
export function sanitizeSessionSnapshot(raw: unknown): SessionSnapshot {
  if (!isRecord(raw)) return emptySessionSnapshot();
  const out = emptySessionSnapshot();
  const last = isRecord(raw.last) ? raw.last : null;
  if (last) {
    for (const deck of DECK_ORDER) {
      const rec = sanitizeDeckRecord(last[deck]);
      if (rec) {
        out.last[deck] = rec;
        if (rec.updatedAt > out.updatedAt) out.updatedAt = rec.updatedAt;
      }
    }
  }
  const lastDeck = isTrackId(raw.lastDeck) ? raw.lastDeck : null;
  out.lastDeck = lastDeck;
  const updatedAt = typeof raw.updatedAt === 'number' && Number.isFinite(raw.updatedAt) ? raw.updatedAt : 0;
  if (updatedAt > out.updatedAt) out.updatedAt = updatedAt;
  return out;
}

export function snapshotsEqual(a: SessionSnapshot, b: SessionSnapshot): boolean {
  if (a.lastDeck !== b.lastDeck) return false;
  for (const deck of DECK_ORDER) {
    const ra = a.last[deck];
    const rb = b.last[deck];
    if (!ra && !rb) continue;
    if (!ra || !rb) return false;
    if (
      ra.itemId !== rb.itemId ||
      ra.orderMode !== rb.orderMode ||
      ra.flipped !== rb.flipped ||
      ra.updatedAt !== rb.updatedAt
    ) {
      return false;
    }
  }
  return true;
}

/** 두 스냅샷을 덱별 최신 `updatedAt` 기준으로 합친다(같으면 `authoritative` 우선). */
export function mergeSessionSnapshots(hint: SessionSnapshot, authoritative: SessionSnapshot): SessionSnapshot {
  const out = emptySessionSnapshot();
  for (const deck of DECK_ORDER) {
    const h = hint.last[deck];
    const a = authoritative.last[deck];
    if (a && h) out.last[deck] = a.updatedAt >= h.updatedAt ? a : h;
    else if (a) out.last[deck] = a;
    else if (h) out.last[deck] = h;
  }
  if (authoritative.lastDeck && hint.lastDeck) {
    out.lastDeck = authoritative.updatedAt >= hint.updatedAt ? authoritative.lastDeck : hint.lastDeck;
  } else {
    out.lastDeck = authoritative.lastDeck ?? hint.lastDeck;
  }
  out.updatedAt = Math.max(hint.updatedAt, authoritative.updatedAt);
  return out;
}

function readJsonKey(key: string): SessionSnapshot | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    return sanitizeSessionSnapshot(JSON.parse(raw) as unknown);
  } catch {
    /* 손상된 JSON · 저장소 사용 불가 → 없음 */
    return null;
  }
}

function writeJsonKey(key: string, state: SessionSnapshot): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(state));
    return true;
  } catch {
    /* 용량 초과 · 저장소 사용 불가 → 메모리 상태만 유지 */
    return false;
  }
}

/** 동기 포인터 미러(첫 프레임 힌트) — 없거나 손상되면 빈 스냅샷. */
export function readSessionPointer(): SessionSnapshot {
  return readJsonKey(SESSION_POINTER_KEY) ?? emptySessionSnapshot();
}

/** 동기 폴백 저장소 — IDB 사용 불가 시에만 의미가 있다. 없으면 null. */
export function readSessionFallback(): SessionSnapshot | null {
  return readJsonKey(SESSION_FALLBACK_KEY);
}

/** 동기 포인터 미러를 쓴다(실패해도 예외 없음). */
export function writeSessionPointer(state: SessionSnapshot): void {
  writeJsonKey(SESSION_POINTER_KEY, state);
}

function writeSessionFallback(state: SessionSnapshot): boolean {
  return writeJsonKey(SESSION_FALLBACK_KEY, state);
}

function hasIndexedDb(): boolean {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  } catch {
    return false;
  }
}

function openSessionDb(): Promise<IDBDatabase | null> {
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
      const req = indexedDB.open(SESSION_DB_NAME, 1);
      req.onupgradeneeded = () => {
        try {
          const database = req.result;
          if (!database.objectStoreNames.contains(SESSION_STORE_NAME)) {
            database.createObjectStore(SESSION_STORE_NAME);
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

/**
 * 권위 저장소(IndexedDB `de_session_state_v1`)에서 이어보기 세션을 읽는다.
 *   · IDB 사용 가능 → IDB 레코드(비어 있으면 빈 스냅샷)를 돌려준다.
 *   · IDB 불가(open 실패·차단·타임아웃) → `de_session_fallback_v1` → 없으면 포인터 미러 순으로 폴백한다.
 *   · 어디에도 없으면 null.
 */
export async function readSessionState(): Promise<SessionSnapshot | null> {
  let db: IDBDatabase | null = null;
  try {
    db = await openSessionDb();
    if (!db) {
      const fb = readSessionFallback();
      if (fb) return fb;
      const ptr = readSessionPointer();
      return DECK_ORDER.some((d) => ptr.last[d]) || ptr.lastDeck ? ptr : null;
    }
    const database = db;
    return await new Promise<SessionSnapshot | null>((resolve) => {
      let done = false;
      const settle = (value: SessionSnapshot | null) => {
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
        const tx = database.transaction(SESSION_STORE_NAME, 'readonly');
        const store = tx.objectStore(SESSION_STORE_NAME);
        const enReq = store.get(SESSION_KEY_LAST_EN);
        const jaReq = store.get(SESSION_KEY_LAST_JA);
        const zhReq = store.get(SESSION_KEY_LAST_ZH);
        const metaReq = store.get(SESSION_KEY_META);
        tx.oncomplete = () => {
          const out = emptySessionSnapshot();
          const enRec = sanitizeDeckRecord(enReq.result);
          const jaRec = sanitizeDeckRecord(jaReq.result);
          const zhRec = sanitizeDeckRecord(zhReq.result);
          const meta = sanitizeMeta(metaReq.result);
          if (enRec) {
            out.last.en = enRec;
            if (enRec.updatedAt > out.updatedAt) out.updatedAt = enRec.updatedAt;
          }
          if (jaRec) {
            out.last.ja = jaRec;
            if (jaRec.updatedAt > out.updatedAt) out.updatedAt = jaRec.updatedAt;
          }
          if (zhRec) {
            out.last.zh = zhRec;
            if (zhRec.updatedAt > out.updatedAt) out.updatedAt = zhRec.updatedAt;
          }
          if (meta) {
            out.lastDeck = meta.lastDeck;
            if (meta.updatedAt > out.updatedAt) out.updatedAt = meta.updatedAt;
          }
          settle(out);
        };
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

/**
 * 이어보기 세션을 권위 저장소(IndexedDB)에 저장한다.
 *   · 성공 true (+ 구 폴백 키 정리)
 *   · IDB 불가/실패 false — 이때만 `de_session_fallback_v1` 단일 키로 폴백 저장한다. 예외 없음.
 */
export async function writeSessionState(state: SessionSnapshot): Promise<boolean> {
  let db: IDBDatabase | null = null;
  try {
    db = await openSessionDb();
    if (!db) {
      writeSessionFallback(state);
      return false;
    }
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
        if (!ok) writeSessionFallback(state);
        resolve(ok);
      };
      try {
        const tx = database.transaction(SESSION_STORE_NAME, 'readwrite');
        const store = tx.objectStore(SESSION_STORE_NAME);
        for (const deck of DECK_ORDER) {
          const rec = state.last[deck];
          if (rec) store.put(rec, DECK_KEYS[deck]);
        }
        if (state.lastDeck) {
          const meta: SessionMetaRecord = { lastDeck: state.lastDeck, updatedAt: state.updatedAt || Date.now() };
          store.put(meta, SESSION_KEY_META);
        }
        tx.oncomplete = () => {
          try {
            localStorage.removeItem(SESSION_FALLBACK_KEY);
          } catch {
            /* 무시 */
          }
          settle(true);
        };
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
    writeSessionFallback(state);
    return false;
  }
}
