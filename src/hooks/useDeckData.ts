import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import bundledExpressionsJson from '../../data/expressions.json';
import bundledExpressionsUrl from '../../data/expressions.json?url';
import {
  EXPRESSIONS_COLLECTION,
  EXPRESSIONS_META_DOC,
  FIREBASE_CONFIG,
  FIRESTORE_REST_BASE,
} from '../config/firebase';
import { DECK_META, DECK_ORDER, STORAGE_KEYS } from '../config/decks';
import type {
  DeckDataSource,
  DeckMeta,
  ExpressionItem,
  ExpressionsCacheEnvelope,
  ExpressionsPayload,
  FirestoreExpressionsMeta,
  TrackId,
} from '../types/express';

/**
 * 덱 데이터 훅 — 라이브 `js/daily-express-app.js` 의 통합 표현 로더와 100% 호환.
 *
 *   1) localStorage 캐시 `de_expressions_cache_v1` (봉투) → 없으면 레거시 `daily-express:expressions-unified-v2`
 *        · 첫 렌더 전에 동기 로드(캐시가 있으면 즉시 표시)
 *        · 캐시가 없으면 `data/expressions.json` 의 빌드 번들 사본으로 즉시 표시
 *   2) Firestore `expressions/meta` → `metaKey` 비교
 *        · 캐시와 같으면 트랙 문서를 읽지 않는다(`unchanged`)
 *        · 다르면 `meta.tracks[].doc(·docs)` 문서의 `itemsJson` 을 읽어 교체 + 캐시 갱신
 *   3) 실패·미적재 시 `data/expressions.json` 정적 폴백 (Vite 가 내보낸 같은 파일 URL) → 캐시 갱신
 *   4) 그것도 실패하면 번들 사본 유지
 *
 *  트랙 전환(`setDeck`)은 `daily-express:selected-deck` + `?deck=` 를 라이브와 동일하게 맞춘다.
 */

export const EXPRESSIONS_CACHE_KEY = STORAGE_KEYS.expressionsCache;
export const EXPRESSIONS_LEGACY_CACHE_KEY = STORAGE_KEYS.legacyUnifiedCache;
export const SELECTED_DECK_KEY = STORAGE_KEYS.selectedDeck;
/** Vite 가 `data/expressions.json?url` 로 내보낸 정적 폴백 URL (라이브의 `./data/expressions.json` 자리) */
export const EXPRESSIONS_STATIC_URL = bundledExpressionsUrl;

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
    const trackId: TrackId = entry.trackId === 'ja' ? 'ja' : 'en';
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

const BUNDLED_PAYLOAD: ExpressionsPayload = normalizeExpressionsPayload(bundledExpressionsJson as unknown) ?? {
  version: 2,
  schema: 'unified-iso-639-1',
  items: [],
};

/* ───────────────────────────── localStorage 캐시 ───────────────────────────── */

interface CachedExpressions {
  items: ExpressionItem[];
  metaKey: string;
}

function readCachedExpressions(): CachedExpressions | null {
  // 1) Firebase 캐시(de_expressions_cache_v1) — 라이브와 같은 봉투 구조
  try {
    const raw = localStorage.getItem(EXPRESSIONS_CACHE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isRecord(parsed)) {
        const items = normalizeItems(parsed.items);
        if (items.length > 0) {
          return { items, metaKey: typeof parsed.metaKey === 'string' ? parsed.metaKey : '' };
        }
      }
    }
  } catch {
    /* 손상된 캐시 → 레거시 다음 */
  }
  // 2) 레거시 캐시(daily-express:expressions-unified-v2)
  try {
    const raw = localStorage.getItem(EXPRESSIONS_LEGACY_CACHE_KEY);
    if (raw) {
      const parsed: unknown = JSON.parse(raw);
      if (isRecord(parsed)) {
        const items = normalizeItems(parsed.items);
        if (items.length > 0) return { items, metaKey: '' };
      }
    }
  } catch {
    /* 손상된 레거시 캐시 무시 */
  }
  return null;
}

export function saveCachedExpressions(
  payload: { version: number; schema: string; updatedAt: string | null; contentHash: string | null; metaKey: string | null; items: ExpressionItem[] },
  source: 'firestore' | 'static',
): void {
  try {
    const envelope: ExpressionsCacheEnvelope = {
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
    localStorage.setItem(EXPRESSIONS_CACHE_KEY, JSON.stringify(envelope));
    // 레거시 키도 최신 내용으로 유지(이전 버전 앱·롤백 호환)
    localStorage.setItem(
      EXPRESSIONS_LEGACY_CACHE_KEY,
      JSON.stringify({ version: envelope.version, schema: envelope.schema, items: payload.items }),
    );
  } catch {
    /* 저장소 용량 초과·사용 불가 → 메모리 상태만 유지 */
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

/* ───────────────────────────── 초기 덱·트랙 ───────────────────────────── */

export function resolveInitialDeck(): TrackId {
  try {
    const param = (new URLSearchParams(window.location.search).get('deck') || '').toLowerCase();
    if (param === 'ja' || param === 'jp' || param === 'japanese') return 'ja';
    if (param === 'en' || param === 'english') return 'en';
  } catch {
    /* URL 접근 불가 */
  }
  try {
    if (localStorage.getItem(SELECTED_DECK_KEY) === 'ja') return 'ja';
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
  loading: boolean;
  refreshing: boolean;
  /** 현재 화면 데이터의 출처 — cache | firestore | static | bundled */
  source: DeckDataSource;
  /** 마지막 동기화 결과 — ok | unchanged | static | bundled | error */
  syncStatus: string;
  error: string | null;
  updatedAt: string | null;
  setDeck: (next: TrackId) => void;
  cycleDeck: () => void;
  refresh: () => Promise<void>;
}

type DeckSyncStatus = 'idle' | 'loading' | 'ok' | 'unchanged' | 'static' | 'bundled' | 'error';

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
  const cached = readCachedExpressions();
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
    items: BUNDLED_PAYLOAD.items,
    source: 'bundled',
    metaKey: '',
    updatedAt: null,
    refreshing: true,
    syncStatus: 'idle',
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

  const load = useCallback(async (signal: AbortSignal): Promise<void> => {
    setState((prev) => ({ ...prev, refreshing: true, error: null, syncStatus: 'loading' }));
    const { metaKey: cachedMetaKey, items: cachedItems } = stateRef.current;

    // 1) Firestore expressions/meta → (metaKey 가 다르면) 트랙 문서들
    try {
      const metaDoc = await fetchJsonWithTimeout(
        fsDocUrl(EXPRESSIONS_META_DOC),
        signal,
        FIRESTORE_TIMEOUT_MS,
      );
      const meta = parseFirestoreMeta(metaDoc);
      if (!meta) throw new Error('invalid-meta');
      if (cachedMetaKey && cachedMetaKey === meta.metaKey && cachedItems.length > 0) {
        // 메타가 그대로면 트랙 문서를 읽지 않는다(재방문 1회 읽기).
        setState((prev) => ({
          ...prev,
          updatedAt: meta.updatedAt,
          refreshing: false,
          syncStatus: 'unchanged',
          error: null,
        }));
        return;
      }
      const docs = meta.tracks.flatMap((track) => track.docs);
      if (docs.length === 0) throw new Error('empty-meta-tracks');
      const trackDocs = await Promise.all(
        docs.map((docName) => fetchJsonWithTimeout(fsDocUrl(docName), signal, FIRESTORE_TIMEOUT_MS)),
      );
      const items: ExpressionItem[] = [];
      for (const trackDoc of trackDocs) items.push(...parseTrackItems(trackDoc));
      if (items.length === 0) throw new Error('empty-firestore-items');
      if (signal.aborted) return;
      saveCachedExpressions(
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

    // 2) 정적 `data/expressions.json` 폴백
    try {
      const stat = normalizeExpressionsPayload(
        await fetchJsonWithTimeout(EXPRESSIONS_STATIC_URL, signal, STATIC_TIMEOUT_MS),
      );
      if (!stat) throw new Error('invalid-static-json');
      if (signal.aborted) return;
      saveCachedExpressions(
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
      /* 정적 JSON 도 실패 → 번들 사본 유지 */
    }

    // 3) 번들 사본 유지
    setState((prev) => ({
      ...prev,
      refreshing: false,
      syncStatus: 'bundled',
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
    const normalized: TrackId = next === 'ja' ? 'ja' : 'en';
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
    const nextCounts: Record<TrackId, number> = { en: 0, ja: 0 };
    const nextDeckItems: ExpressionItem[] = [];
    for (const item of state.items) {
      const track: TrackId = item.trackId === 'ja' ? 'ja' : 'en';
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
