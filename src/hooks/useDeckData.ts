import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  EXPRESSIONS_COLLECTION,
  EXPRESSIONS_META_DOC,
  FIREBASE_CONFIG,
  FIRESTORE_REST_BASE,
} from '../config/firebase';
import { DECK_META, DECK_ORDER, STORAGE_KEYS, isTrackId, normalizeTrackId } from '../config/decks';
import type {
  DeckDataSource,
  DeckMeta,
  ExpressionItem,
  ExpressionsCacheEnvelope,
  ExpressionsCacheSource,
  ExpressionsPayload,
  FirestoreExpressionsMeta,
  TrackId,
} from '../types/express';
import { readCatalogEnvelope, writeCatalogEnvelope } from '../utils/catalogCache';

/**
 * 덱 데이터 훅 — PR #27(P0-1~P0-3) 카탈로그 IDB 이전 · JS 번들 인라인 제거.
 *
 *   1) 첫 렌더 전 동기: 구 `localStorage` 캐시 `de_expressions_cache_v1` (→ 레거시
 *      `daily-express:expressions-unified-v2`)가 있으면 즉시 그 데이터로 렌더한다.
 *      캐시가 없으면 빈 항목 + 로딩 상태(`loading`)로 시작한다(JS 번들에 `expressions.json` 사본 없음).
 *   2) 마운트 후 비동기: IndexedDB `de_catalog_cache_v1`(`src/utils/catalogCache.ts`) 확인 → 있으면 사용.
 *      구 `localStorage` 캐시만 있고 IDB 가 비어 있으면 IDB 로 1회 이전 완료 후 구 키 2종을 정리한다.
 *   3) Firestore `expressions/meta` → `metaKey` 비교
 *        · 캐시와 같으면 트랙 문서를 읽지 않는다(`unchanged`)
 *        · 다르면 `meta.tracks[].docs` 문서의 `itemsJson` 을 읽어 교체 + IDB 저장
 *          (IDB 저장 성공 후 `de_expressions_cache_v1` · `daily-express:expressions-unified-v2` removeItem)
 *   4) 실패·미적재 시 정적 폴백 `./data/expressions.json` fetch → IDB 저장
 *   5) 둘 다 실패하면 캐시가 있으면 유지, 없으면 `error` 상태(UI 가 재시도 버튼 표시)
 *   6) IDB 사용 불가 환경(프라이빗 브라우징·차단 등)에서만 `localStorage['de_expressions_cache_v1']`
 *      단일 키로 안전 폴백한다(레거시 이중 쓰기 없음 — P0-1).
 *
 *  트랙 전환(`setDeck`)은 `daily-express:selected-deck` + `?deck=` 를 라이브와 동일하게 맞춘다.
 */

export const EXPRESSIONS_CACHE_KEY = STORAGE_KEYS.expressionsCache;
export const EXPRESSIONS_LEGACY_CACHE_KEY = STORAGE_KEYS.legacyUnifiedCache;
export const SELECTED_DECK_KEY = STORAGE_KEYS.selectedDeck;
/** 정적 폴백 URL — `closeBundle` 이 복사한 `dist/data/expressions.json` 단일 경로 (P0-3) */
export const EXPRESSIONS_STATIC_URL = './data/expressions.json';

const FIRESTORE_TIMEOUT_MS = 9000;
const STATIC_TIMEOUT_MS = 8000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/* ───────────────────────────── 정규화 ───────────────────────────── */

export function normalizeItems(raw: unknown): ExpressionItem[] {
  if (!Array.isArray(raw)) return [];
  const out: ExpressionItem[] = [];
  for (const entry of raw) {
    if (!isRecord(entry)) continue;
    const rawId = entry.id;
    const id = typeof rawId === 'string' ? rawId.trim() : typeof rawId === 'number' ? String(rawId) : '';
    const e = typeof entry.e === 'string' ? entry.e : '';
    if (!id || !e) continue;
    const trackId: TrackId = normalizeTrackId(entry.trackId);
    const item: ExpressionItem = {
      ...(entry as unknown as ExpressionItem),
      id,
      trackId,
      e,
      m: typeof entry.m === 'string' ? entry.m : '',
      k: typeof entry.k === 'string' ? entry.k : '',
      w: typeof entry.w === 'string' ? entry.w : '',
      x: typeof entry.x === 'string' ? entry.x : '',
      keywords:
        typeof entry.keywords === 'string' || Array.isArray(entry.keywords)
          ? (entry.keywords as string | string[])
          : '',
    };
    if (typeof entry.r === 'string') item.r = entry.r;
    if (typeof entry.source === 'string') item.source = entry.source;
    out.push(item);
  }
  return out;
}

export function normalizeExpressionsPayload(raw: unknown): ExpressionsPayload | null {
  if (!isRecord(raw) || !Array.isArray(raw.items)) return null;
  const items = normalizeItems(raw.items);
  if (items.length === 0) return null;
  return {
    version: typeof raw.version === 'number' ? raw.version : 2,
    schema: typeof raw.schema === 'string' ? raw.schema : 'unified-iso-639-1',
    items,
  };
}

/* ───────────────────────────── 카탈로그 캐시 ───────────────────────────── */

interface CachedExpressions {
  items: ExpressionItem[];
  metaKey: string;
  envelope: ExpressionsCacheEnvelope;
}

function sanitizeEnvelope(raw: unknown, fallbackSource: ExpressionsCacheSource): ExpressionsCacheEnvelope | null {
  if (!isRecord(raw)) return null;
  const items = normalizeItems(raw.items);
  if (items.length === 0) return null;
  const src = raw.source;
  const source: ExpressionsCacheSource =
    src === 'firestore' || src === 'static' || src === 'cache' ? src : fallbackSource;
  return {
    version: typeof raw.version === 'number' ? raw.version : 2,
    schema: typeof raw.schema === 'string' ? raw.schema : 'unified-iso-639-1',
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null,
    contentHash: typeof raw.contentHash === 'string' ? raw.contentHash : null,
    metaKey: typeof raw.metaKey === 'string' ? raw.metaKey : '',
    source,
    syncedAt:
      typeof raw.syncedAt === 'number' && Number.isFinite(raw.syncedAt) ? raw.syncedAt : Date.now(),
    itemCount: items.length,
    items,
  };
}

/** 구 `localStorage` 카탈로그 캐시 2종(`de_expressions_cache_v1` → 레거시 통합 캐시) 동기 읽기. */
function readCachedLocalExpressions(): CachedExpressions | null {
  // 1) Firebase 캐시(de_expressions_cache_v1) — 봉투 구조
  try {
    const raw = localStorage.getItem(EXPRESSIONS_CACHE_KEY);
    if (raw) {
      const envelope = sanitizeEnvelope(JSON.parse(raw) as unknown, 'cache');
      if (envelope) return { items: envelope.items, metaKey: envelope.metaKey ?? '', envelope };
    }
  } catch {
    /* 손상된 캐시 → 레거시 다음 */
  }
  // 2) 레거시 캐시(daily-express:expressions-unified-v2) — 구버전 사용자 1회 마이그레이션용 유지
  try {
    const raw = localStorage.getItem(EXPRESSIONS_LEGACY_CACHE_KEY);
    if (raw) {
      const envelope = sanitizeEnvelope(JSON.parse(raw) as unknown, 'cache');
      if (envelope) return { items: envelope.items, metaKey: '', envelope: { ...envelope, metaKey: '' } };
    }
  } catch {
    /* 손상된 레거시 캐시 무시 */
  }
  return null;
}

/** 구 카탈로그 `localStorage` 키 2종 삭제 — IDB 저장 성공 후에만 호출한다. */
function clearLocalCatalogKeys(): void {
  try {
    localStorage.removeItem(EXPRESSIONS_CACHE_KEY);
  } catch {
    /* 저장소 사용 불가 무시 */
  }
  try {
    localStorage.removeItem(EXPRESSIONS_LEGACY_CACHE_KEY);
  } catch {
    /* 저장소 사용 불가 무시 */
  }
}

/** IDB 사용 불가 시 단일 `localStorage` 키 폴백(P0-1 — 레거시 이중 쓰기 없음). */
function writeLocalCatalogFallback(envelope: ExpressionsCacheEnvelope): boolean {
  try {
    localStorage.setItem(EXPRESSIONS_CACHE_KEY, JSON.stringify(envelope));
    return true;
  } catch {
    /* 저장소 용량 초과·사용 불가 → 메모리 상태만 유지 */
    return false;
  }
}

function buildEnvelope(
  payload: {
    version: number;
    schema: string;
    updatedAt: string | null;
    contentHash: string | null;
    metaKey: string | null;
    items: ExpressionItem[];
  },
  source: 'firestore' | 'static',
): ExpressionsCacheEnvelope {
  return {
    version: payload.version || 2,
    schema: payload.schema || 'unified-iso-639-1',
    updatedAt: payload.updatedAt || null,
    contentHash: payload.contentHash || null,
    metaKey: payload.metaKey || null,
    source,
    syncedAt: Date.now(),
    itemCount: payload.items.length,
    items: payload.items,
  };
}

/**
 * 카탈로그 저장 — IDB(`de_catalog_cache_v1`)에 먼저 저장하고 성공하면 구 `localStorage` 키 2종을 정리한다.
 * IDB 가 불가능할 때만 `localStorage['de_expressions_cache_v1']` 단일 키로 폴백한다.
 */
async function persistCatalogEnvelope(envelope: ExpressionsCacheEnvelope): Promise<void> {
  const ok = await writeCatalogEnvelope(envelope);
  if (ok) {
    clearLocalCatalogKeys();
  } else {
    writeLocalCatalogFallback(envelope);
  }
}

export async function saveCachedExpressions(
  payload: {
    version: number;
    schema: string;
    updatedAt: string | null;
    contentHash: string | null;
    metaKey: string | null;
    items: ExpressionItem[];
  },
  source: 'firestore' | 'static',
): Promise<void> {
  try {
    await persistCatalogEnvelope(buildEnvelope(payload, source));
  } catch {
    /* 저장소 실패 → 메모리 상태만 유지 */
  }
}

/* ───────────────────────────── Firestore REST ───────────────────────────── */

interface FsValue {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  booleanValue?: boolean;
  timestampValue?: string;
  nullValue?: unknown;
  arrayValue?: { values?: FsValue[] };
  mapValue?: { fields?: Record<string, FsValue> };
}

function fsString(value: FsValue | undefined): string | null {
  return value && typeof value.stringValue === 'string' ? value.stringValue : null;
}

function fsInt(value: FsValue | undefined): number {
  if (!value) return 0;
  const n = Number(value.integerValue ?? value.doubleValue ?? 0);
  return Number.isFinite(n) ? n : 0;
}

function fsFields(doc: unknown): Record<string, FsValue> | null {
  if (!isRecord(doc) || !isRecord(doc.fields)) return null;
  return doc.fields as Record<string, FsValue>;
}

function fsDocUrl(docName: string): string {
  return `${FIRESTORE_REST_BASE}/${EXPRESSIONS_COLLECTION}/${docName}?key=${FIREBASE_CONFIG.apiKey}`;
}

async function fetchJsonWithTimeout(url: string, signal: AbortSignal, timeoutMs: number): Promise<unknown> {
  const controller = new AbortController();
  const onAbort = () => controller.abort();
  if (signal.aborted) controller.abort();
  else signal.addEventListener('abort', onAbort, { once: true });
  const timer = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as unknown;
  } finally {
    window.clearTimeout(timer);
    signal.removeEventListener('abort', onAbort);
  }
}

/** `expressions/meta` 문서를 정규화한다. `metaKey` 는 라이브 `metaKeyOf()` 와 같은 `version|updatedAt|contentHash`. */
export function parseFirestoreMeta(doc: unknown): FirestoreExpressionsMeta | null {
  const fields = fsFields(doc);
  if (!fields) return null;
  const version = fsInt(fields.version) || 2;
  const schema = fsString(fields.schema) || 'unified-iso-639-1';
  const updatedAt = fsString(fields.updatedAt) ?? fields.updatedAt?.timestampValue ?? null;
  const contentHash = fsString(fields.contentHash);
  const itemCount = fsInt(fields.itemCount);
  const tracks: FirestoreExpressionsMeta['tracks'] = [];
  const trackValues = fields.tracks?.arrayValue?.values ?? [];
  for (const trackValue of trackValues) {
    const tf = trackValue?.mapValue?.fields;
    if (!tf) continue;
    const trackId = fsString(tf.trackId) ?? '';
    const count = fsInt(tf.count);
    const docs: string[] = [];
    const docsValues = tf.docs?.arrayValue?.values;
    if (Array.isArray(docsValues) && docsValues.length > 0) {
      for (const v of docsValues) {
        const name = fsString(v);
        if (name) docs.push(name);
      }
    } else {
      const single = fsString(tf.doc);
      if (single) docs.push(single);
    }
    if (docs.length > 0) tracks.push({ trackId, count, docs });
  }
  return {
    version,
    schema,
    updatedAt,
    contentHash,
    itemCount,
    tracks,
    metaKey: [version, updatedAt || '', contentHash || ''].join('|'),
  };
}

/** 트랙 문서(`track_en`·`track_ja`, 청크 포함)의 `itemsJson` 을 합쳐 표현 목록으로 만든다. */
function parseTrackItems(doc: unknown): ExpressionItem[] {
  const fields = fsFields(doc);
  if (!fields) return [];
  const json = fsString(fields.itemsJson);
  if (!json) return [];
  try {
    return normalizeItems(JSON.parse(json) as unknown);
  } catch {
    return [];
  }
}

/** P1-2 — Firestore 에서 받은 트랙 문서들을 트랙별로 합치고 `meta.tracks[].count` · `meta.itemCount` 와 대조한다.
 *
 *  트랙 문서 1개가 파싱 실패·빈 응답이어도 개수 검사가 없으면 부분 카탈로그가 정상으로 채택되어
 *  IDB(`de_catalog_cache_v1`)에 영구 저장되고 해당 트랙이 조용히 사라진다. 불일치는 예외를 던져
 *  호출부가 정적 폴백으로 가게 하고 부분 카탈로그를 캐시하지 않게 한다.
 *  (서버 meta 에 count 가 없는 레거시 응답은 count 0 → 검사 생략.) */
export function collectFirestoreItems(
  meta: FirestoreExpressionsMeta,
  trackDocs: Array<{ track: FirestoreExpressionsMeta['tracks'][number]; docs: unknown[] }>,
): ExpressionItem[] {
  const items: ExpressionItem[] = [];
  for (const { track, docs } of trackDocs) {
    const trackItems: ExpressionItem[] = [];
    for (const doc of docs) trackItems.push(...parseTrackItems(doc));
    if (track.count > 0 && trackItems.length !== track.count) {
      throw new Error(`firestore-track-count-mismatch:${track.trackId}:${trackItems.length}/${track.count}`);
    }
    items.push(...trackItems);
  }
  if (items.length === 0) throw new Error('empty-firestore-items');
  if (meta.itemCount > 0 && items.length !== meta.itemCount) {
    throw new Error(`firestore-item-count-mismatch:${items.length}/${meta.itemCount}`);
  }
  return items;
}

/* ───────────────────────────── 초기 덱·트랙 ───────────────────────────── */

export function resolveInitialDeck(): TrackId {
  try {
    const param = (new URLSearchParams(window.location.search).get('deck') || '').toLowerCase();
    if (param === 'ja' || param === 'jp' || param === 'japanese') return 'ja';
    if (param === 'zh' || param === 'zh-cn' || param === 'cn' || param === 'chinese') return 'zh';
    if (param === 'en' || param === 'english') return 'en';
  } catch {
    /* URL 접근 불가 */
  }
  try {
    const saved = localStorage.getItem(SELECTED_DECK_KEY);
    if (isTrackId(saved)) return saved;
  } catch {
    /* 저장소 접근 불가 */
  }
  return 'en';
}

export interface UseDeckDataResult {
  deck: TrackId;
  meta: DeckMeta;
  /** 현재 트랙의 표현만 */
  deckItems: ExpressionItem[];
  /** 통합 표현 전체(모든 트랙) */
  allItems: ExpressionItem[];
  counts: Record<TrackId, number>;
  total: number;
  firstItem: ExpressionItem | null;
  /** 첫 로드(표시할 항목 0 · 동기화 진행 중) — 가벼운 로딩 UI용 */
  loading: boolean;
  refreshing: boolean;
  /** 현재 화면 데이터의 출처 — cache | firestore | static | none | error */
  source: DeckDataSource;
  /** 마지막 동기화 결과 — idle | loading | ok | unchanged | static | error */
  syncStatus: string;
  /** 표시할 항목이 없을 때의 로드 실패 메시지(캐시가 있으면 null) */
  error: string | null;
  updatedAt: string | null;
  setDeck: (next: TrackId) => void;
  cycleDeck: () => void;
  refresh: () => Promise<void>;
}

type DeckSyncStatus = 'idle' | 'loading' | 'ok' | 'unchanged' | 'static' | 'error';

interface DeckState {
  items: ExpressionItem[];
  source: DeckDataSource;
  metaKey: string;
  updatedAt: string | null;
  refreshing: boolean;
  syncStatus: DeckSyncStatus;
  error: string | null;
}

function createInitialDeckState(): DeckState {
  const cached = readCachedLocalExpressions();
  if (cached) {
    return {
      items: cached.items,
      source: 'cache',
      metaKey: cached.metaKey,
      updatedAt: null,
      refreshing: true,
      syncStatus: 'idle',
      error: null,
    };
  }
  return {
    items: [],
    source: 'none',
    metaKey: '',
    updatedAt: null,
    refreshing: true,
    syncStatus: 'loading',
    error: null,
  };
}

export function useDeckData(): UseDeckDataResult {
  const [state, setState] = useState<DeckState>(createInitialDeckState);
  const [deck, setDeckState] = useState<TrackId>(resolveInitialDeck);
  const stateRef = useRef(state);
  stateRef.current = state;
  const abortRef = useRef<AbortController | null>(null);
  const inflightRef = useRef<Promise<void> | null>(null);
  /** IDB 카탈로그 확인(+구 localStorage 1회 마이그레이션)을 마쳤는지 */
  const catalogHydratedRef = useRef(false);

  const load = useCallback(async (signal: AbortSignal): Promise<void> => {
    setState((prev) => ({ ...prev, refreshing: true, error: null, syncStatus: 'loading' }));
    let activeItems = stateRef.current.items;
    let activeMetaKey = stateRef.current.metaKey;

    /* 0) IndexedDB 카탈로그 캐시 확인 · 구 localStorage 캐시 1회 이전 (마운트 후 1회) */
    if (!catalogHydratedRef.current) {
      let hydrated = false;
      try {
        const idbEnvelope = await readCatalogEnvelope();
        if (signal.aborted) return;
        if (idbEnvelope && Array.isArray(idbEnvelope.items) && idbEnvelope.items.length > 0) {
          const items = normalizeItems(idbEnvelope.items);
          if (items.length > 0) {
            activeItems = items;
            activeMetaKey = typeof idbEnvelope.metaKey === 'string' ? idbEnvelope.metaKey : '';
            setState((prev) => ({
              ...prev,
              items,
              source: 'cache',
              metaKey: activeMetaKey,
              refreshing: true,
              syncStatus: 'loading',
              error: null,
            }));
            /* IDB 에 유효한 카탈로그가 있으면 구 localStorage 중복 사본 정리 */
            clearLocalCatalogKeys();
          }
        } else {
          /* IDB 캐시 없음 → 구 localStorage 캐시가 있으면 IDB 로 1회 이전 */
          const local = readCachedLocalExpressions();
          if (local) {
            const migrated = await writeCatalogEnvelope(local.envelope);
            if (signal.aborted) return;
            if (migrated) clearLocalCatalogKeys();
          }
        }
        hydrated = true;
      } catch {
        /* IDB 불가 → 최초 localStorage 값 유지(폴백 쓰기 사용) */
      }
      if (hydrated) catalogHydratedRef.current = true;
    }

    /* 1) Firestore expressions/meta → (metaKey 가 다르면) 트랙 문서들 */
    try {
      const metaDoc = await fetchJsonWithTimeout(
        fsDocUrl(EXPRESSIONS_META_DOC),
        signal,
        FIRESTORE_TIMEOUT_MS,
      );
      const meta = parseFirestoreMeta(metaDoc);
      if (!meta) throw new Error('invalid-meta');
      if (activeMetaKey && activeMetaKey === meta.metaKey && activeItems.length > 0) {
        // 메타가 그대로면 트랙 문서를 읽지 않는다(재방문 1회 읽기).
        setState((prev) => ({
          ...prev,
          items: activeItems,
          source: prev.source === 'firestore' || prev.source === 'static' ? prev.source : 'cache',
          metaKey: activeMetaKey,
          updatedAt: meta.updatedAt,
          refreshing: false,
          syncStatus: 'unchanged',
          error: null,
        }));
        return;
      }
      const docs = meta.tracks.flatMap((track) => track.docs);
      if (docs.length === 0) throw new Error('empty-meta-tracks');
      const fetchedTracks = await Promise.all(
        meta.tracks.map(async (track) => ({
          track,
          docs: await Promise.all(
            track.docs.map((docName) =>
              fetchJsonWithTimeout(fsDocUrl(docName), signal, FIRESTORE_TIMEOUT_MS),
            ),
          ),
        })),
      );
      /* P1-2 — tracks[].count · meta.itemCount 대조. 불일치면 throw → 정적 폴백(부분 카탈로그 미채택·미캐시). */
      const items = collectFirestoreItems(meta, fetchedTracks);
      if (signal.aborted) return;
      await saveCachedExpressions(
        {
          version: meta.version,
          schema: meta.schema,
          updatedAt: meta.updatedAt,
          contentHash: meta.contentHash,
          metaKey: meta.metaKey,
          items,
        },
        'firestore',
      );
      if (signal.aborted) return;
      setState({
        items,
        source: 'firestore',
        metaKey: meta.metaKey,
        updatedAt: meta.updatedAt,
        refreshing: false,
        syncStatus: 'ok',
        error: null,
      });
      return;
    } catch {
      if (signal.aborted) return;
      /* Firestore 실패 → 정적 폴백 */
    }

    /* 2) 정적 `./data/expressions.json` 폴백 */
    try {
      const stat = normalizeExpressionsPayload(
        await fetchJsonWithTimeout(EXPRESSIONS_STATIC_URL, signal, STATIC_TIMEOUT_MS),
      );
      if (!stat) throw new Error('invalid-static-json');
      if (signal.aborted) return;
      await saveCachedExpressions(
        {
          version: stat.version,
          schema: stat.schema,
          updatedAt: null,
          contentHash: null,
          metaKey: null,
          items: stat.items,
        },
        'static',
      );
      if (signal.aborted) return;
      setState({
        items: stat.items,
        source: 'static',
        metaKey: '',
        updatedAt: null,
        refreshing: false,
        syncStatus: 'static',
        error: null,
      });
      return;
    } catch {
      if (signal.aborted) return;
      /* 정적 JSON 도 실패 → 캐시 유지 또는 재시도 안내 */
    }

    /* 3) 둘 다 실패 — 캐시가 있으면 그대로 유지, 없으면 오류 상태(UI 재시도 버튼) */
    setState((prev) => ({
      ...prev,
      refreshing: false,
      syncStatus: 'error',
      source: prev.items.length > 0 ? prev.source : 'error',
      error: prev.items.length > 0 ? null : '표현 데이터를 불러오지 못했습니다.',
    }));
  }, []);

  const refresh = useCallback((): Promise<void> => {
    if (inflightRef.current) return inflightRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    let run: Promise<void> | null = null;
    run = load(controller.signal).finally(() => {
      if (run && inflightRef.current === run) inflightRef.current = null;
      if (abortRef.current === controller) abortRef.current = null;
    });
    inflightRef.current = run;
    return run;
  }, [load]);

  useEffect(() => {
    void refresh();
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
      inflightRef.current = null;
    };
  }, [refresh]);

  const setDeck = useCallback((next: TrackId) => {
    const normalized: TrackId = normalizeTrackId(next);
    setDeckState(normalized);
    try {
      localStorage.setItem(SELECTED_DECK_KEY, normalized);
    } catch {
      /* 저장소 사용 불가 → 현재 세션만 적용 */
    }
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('deck', normalized);
      window.history.replaceState({}, '', url.toString());
    } catch {
      /* history 접근 불가 무시 */
    }
  }, []);

  const cycleDeck = useCallback(() => {
    const idx = DECK_ORDER.indexOf(deck);
    setDeck(DECK_ORDER[(idx + 1) % DECK_ORDER.length]);
  }, [deck, setDeck]);

  const { counts, deckItems } = useMemo(() => {
    const nextCounts: Record<TrackId, number> = { en: 0, ja: 0, zh: 0 };
    const nextDeckItems: ExpressionItem[] = [];
    for (const item of state.items) {
      const track: TrackId = normalizeTrackId(item.trackId);
      nextCounts[track] += 1;
      if (track === deck) nextDeckItems.push(item);
    }
    return { counts: nextCounts, deckItems: nextDeckItems };
  }, [state.items, deck]);

  return {
    deck,
    meta: DECK_META[deck],
    deckItems,
    allItems: state.items,
    counts,
    total: state.items.length,
    firstItem: deckItems.length > 0 ? deckItems[0] : null,
    loading: state.items.length === 0 && state.refreshing,
    refreshing: state.refreshing,
    source: state.source,
    syncStatus: state.syncStatus,
    error: state.error,
    updatedAt: state.updatedAt,
    setDeck,
    cycleDeck,
    refresh,
  };
}
