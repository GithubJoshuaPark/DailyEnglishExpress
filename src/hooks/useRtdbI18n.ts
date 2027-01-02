import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import bundledI18nJson from '../../data/daily-english-express_i18n.json';
import bundledI18nUrl from '../../data/daily-english-express_i18n.json?url';
import {
  EXPRESS_I18N_RTDB_BASE,
  EXPRESS_PROJECT_ID,
} from '../config/firebase';
import { STORAGE_KEYS } from '../config/decks';
import type {
  I18nPayload,
  I18nSource,
  I18nStrings,
  I18nVars,
  UiLang,
} from '../types/express';

/**
 * UI i18n 로더 훅 — 라이브 `assets/rtdb-i18n.js` · `js/daily-express-app.js` `t()` 와 같은 우선순위·캐시 키.
 *
 *   1) localStorage `daily-english-express_i18n_v1` — 첫 렌더 전 동기 로드(0ms 깜빡임 없음)
 *   2) Firebase RTDB `/i18n/daily-english-express`
 *        `/version.json` 로 version 비교 → 다르면 `.json` 전체를 받아 캐시 갱신 + UI 즉시 반영
 *   3) RTDB 오프라인·오류·미적재 시 정적 `data/daily-english-express_i18n.json` fetch
 *   4) 마지막 폴백: 같은 JSON 을 빌드에 번들한 사본 (라이브의 내장 `I18N_BUILTIN` 자리)
 *
 *  P1-1 — 버전 단조 가드: RTDB·정적 폴백 어느 경로든 현재 페이로드보다 낮은(또는 같은) 버전은
 *  채택하지 않는다. 특히 오프라인·오류로 RTDB 가 막힌 뒤 정적/번들 폴백이 구버전 i18n 으로
 *  최신 캐시를 덮어쓰고 `writeI18nCache` 로 영구 저장하던 회귀를 막는다.
 *
 *  실패는 콘솔 에러 없이 `source`/`status` 로만 기록한다.
 */

export const I18N_CACHE_KEY = STORAGE_KEYS.i18nCache;
export const I18N_STATIC_URL = bundledI18nUrl;
export const I18N_FETCH_TIMEOUT_MS = 3500;

export type I18nStatus = 'idle' | 'loading' | 'ok' | 'unchanged' | 'cache' | 'bundled' | 'error';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isStringsTable(value: unknown): value is I18nStrings {
  return isRecord(value) && Object.values(value).every((v) => typeof v === 'string');
}

function isUiLang(value: unknown): value is UiLang {
  return value === 'ko' || value === 'en' || value === 'ja';
}

/** RTDB·정적 JSON·캐시·번들 어느 쪽이든 같은 정규화 페이로드로 만든다. */
export function normalizeI18nPayload(raw: unknown): I18nPayload | null {
  if (!isRecord(raw) || !isRecord(raw.strings)) return null;
  const strings: Record<string, I18nStrings> = {};
  for (const [code, table] of Object.entries(raw.strings)) {
    if (isStringsTable(table)) strings[code] = table;
  }
  if (Object.keys(strings).length === 0) return null;

  const langsRaw = Array.isArray(raw.langs) ? raw.langs : Object.keys(strings);
  const langs = langsRaw.filter(isUiLang);
  const defaultRaw = raw.defaultLang;
  const defaultLang: UiLang = isUiLang(defaultRaw) ? defaultRaw : isUiLang(langs[0]) ? langs[0] : 'ko';
  const payload: I18nPayload = {
    projectId: typeof raw.projectId === 'string' ? raw.projectId : EXPRESS_PROJECT_ID,
    version: Number(raw.version) || 0,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null,
    defaultLang,
    langs: langs.length > 0 ? langs : [defaultLang],
    strings,
  };
  if (typeof raw._source === 'string') payload._source = raw._source;
  if (typeof raw._syncedAt === 'string') payload._syncedAt = raw._syncedAt;
  return payload;
}

const BUNDLED_PAYLOAD: I18nPayload | null = normalizeI18nPayload(bundledI18nJson as unknown);

function readI18nCache(): I18nPayload | null {
  try {
    const raw = localStorage.getItem(I18N_CACHE_KEY);
    if (!raw) return null;
    return normalizeI18nPayload(JSON.parse(raw) as unknown);
  } catch {
    return null;
  }
}

function writeI18nCache(payload: I18nPayload, source: I18nSource): void {
  try {
    const copy: I18nPayload = { ...payload, _source: source, _syncedAt: new Date().toISOString() };
    localStorage.setItem(I18N_CACHE_KEY, JSON.stringify(copy));
  } catch {
    /* 저장소 사용 불가 → 메모리 상태만 유지 */
  }
}

function readInitialI18nState(): { payload: I18nPayload | null; source: I18nSource } {
  const cached = readI18nCache();
  if (cached) {
    const origin: I18nSource =
      cached._source === 'rtdb' || cached._source === 'static' ? cached._source : 'cache';
    return { payload: cached, source: origin };
  }
  if (BUNDLED_PAYLOAD) return { payload: BUNDLED_PAYLOAD, source: 'bundled' };
  return { payload: null, source: 'none' };
}

function isPrimedSource(source: I18nSource): boolean {
  return source === 'cache' || source === 'rtdb' || source === 'static';
}

function sameStrings(a: I18nPayload | null, b: I18nPayload): boolean {
  if (!a) return false;
  return JSON.stringify(a.strings) === JSON.stringify(b.strings);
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

interface LatestI18nResult {
  payload: I18nPayload;
  source: I18nSource;
  /** 내용은 같은데 캐시만 채워야 하는 경우(내장 사본 → static) */
  cacheOnly: boolean;
}

/**
 * RTDB → 정적 JSON 순서로 최신 페이로드를 찾는다.
 * 현재 페이로드와 같으면 null(또는 cacheOnly)을 돌려준다.
 */
export async function fetchLatestI18n(
  current: I18nPayload | null,
  currentSource: I18nSource,
  signal: AbortSignal,
): Promise<LatestI18nResult | null> {
  let needStaticFallback = false;
  try {
    const remoteVersionRaw = await fetchJsonWithTimeout(
      `${EXPRESS_I18N_RTDB_BASE}/version.json`,
      signal,
      I18N_FETCH_TIMEOUT_MS,
    );
    if (remoteVersionRaw === null || remoteVersionRaw === undefined) {
      needStaticFallback = true; // RTDB 에 아직 i18n 이 없음
    } else {
      const remoteVersion = Number(remoteVersionRaw) || 0;
      if (isPrimedSource(currentSource) && current !== null && Number(current.version) === remoteVersion) {
        return null; // 버전이 같으면 전체를 다시 받지 않는다
      }
      const full = normalizeI18nPayload(
        await fetchJsonWithTimeout(`${EXPRESS_I18N_RTDB_BASE}.json`, signal, I18N_FETCH_TIMEOUT_MS),
      );
      if (full) {
        /* P1-1 — 버전 단조 가드: RTDB 응답이 현재 페이로드보다 낮은 버전이면 덮어쓰지 않는다. */
        if (current !== null && Number(current.version) > Number(full.version)) return null;
        return { payload: full, source: 'rtdb', cacheOnly: sameStrings(current, full) };
      }
      needStaticFallback = true;
    }
  } catch {
    if (signal.aborted) return null;
    needStaticFallback = true; // RTDB 오프라인·오류 → 정적 폴백
  }

  if (needStaticFallback) {
    try {
      const stat = normalizeI18nPayload(
        await fetchJsonWithTimeout(I18N_STATIC_URL, signal, I18N_FETCH_TIMEOUT_MS),
      );
      if (stat) {
        /* P1-1 — 정적 폴백(번들 사본 포함)에도 버전 단조 가드: 현재 캐시·번들 버전이
         * 정적 버전과 같거나 높으면 구버전으로 덮어쓰지 않고 캐시도 갱신하지 않는다. */
        if (current !== null && Number(current.version) >= Number(stat.version)) return null;
        return { payload: stat, source: 'static', cacheOnly: sameStrings(current, stat) };
      }
    } catch {
      /* 정적 JSON 도 실패 → 번들 사본 유지 */
    }
  }
  return null;
}

function interpolate(template: string, vars?: I18nVars): string {
  let out = template;
  if (!vars) return out;
  out = out.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, name: string) => {
    const value = vars[name];
    return value !== undefined && value !== null ? String(value) : match;
  });
  out = out.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = vars[name];
    return value !== undefined && value !== null ? String(value) : match;
  });
  return out;
}

export interface UseRtdbI18nResult {
  /** 훅에 전달한 UI 언어 */
  lang: UiLang;
  /** `t('key', { n: 3 })` — 현재 언어 → defaultLang → key 순 폴백, `{name}`·`{{ name }}` 치환 */
  t: (key: string, vars?: I18nVars) => string;
  payload: I18nPayload | null;
  strings: I18nStrings;
  ready: boolean;
  version: number;
  source: I18nSource;
  status: I18nStatus;
  langs: readonly string[];
  /** RTDB → 정적 JSON 을 다시 확인한다 */
  refresh: () => Promise<void>;
}

export function useRtdbI18n(lang: UiLang): UseRtdbI18nResult {
  const [initial] = useState(readInitialI18nState);
  const [payload, setPayload] = useState<I18nPayload | null>(initial.payload);
  const [source, setSource] = useState<I18nSource>(initial.source);
  const [status, setStatus] = useState<I18nStatus>(
    initial.source === 'cache' || initial.source === 'rtdb' || initial.source === 'static'
      ? 'cache'
      : initial.source === 'bundled'
        ? 'bundled'
        : 'idle',
  );
  const payloadRef = useRef<I18nPayload | null>(initial.payload);
  payloadRef.current = payload;
  const sourceRef = useRef<I18nSource>(initial.source);
  sourceRef.current = source;

  const applyLatest = useCallback(async (signal: AbortSignal): Promise<void> => {
    setStatus('loading');
    const result = await fetchLatestI18n(payloadRef.current, sourceRef.current, signal);
    if (signal.aborted) return;
    if (!result) {
      setStatus((prev) => (prev === 'loading' ? (payloadRef.current ? 'unchanged' : 'error') : prev));
      return;
    }
    if (result.cacheOnly) {
      // 내용은 같지만 내장 사본에서 올라온 경우 캐시를 채워 다음 부팅을 0ms 로 만든다.
      writeI18nCache(result.payload, result.source);
      if (sourceRef.current === 'bundled') setSource(result.source);
      setStatus('unchanged');
      return;
    }
    writeI18nCache(result.payload, result.source);
    setPayload(result.payload);
    setSource(result.source);
    setStatus(result.source === 'static' ? 'cache' : 'ok');
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    applyLatest(controller.signal).catch(() => {
      /* 실패는 조용히 무시 — 초기 캐시·번들 사본 유지 */
    });
    return () => controller.abort();
  }, [applyLatest]);

  const refresh = useCallback(async (): Promise<void> => {
    const controller = new AbortController();
    try {
      await applyLatest(controller.signal);
    } finally {
      controller.abort();
    }
  }, [applyLatest]);

  const strings = useMemo<I18nStrings>(() => {
    if (!payload) return {};
    return payload.strings[lang] ?? payload.strings[payload.defaultLang] ?? {};
  }, [payload, lang]);

  const t = useCallback(
    (key: string, vars?: I18nVars): string => {
      if (!payload) return key;
      const table = payload.strings[lang] ?? {};
      const fallback = payload.strings[payload.defaultLang] ?? {};
      const raw = table[key] ?? fallback[key];
      if (raw === undefined) return key;
      return interpolate(raw, vars);
    },
    [payload, lang],
  );

  return {
    lang,
    t,
    payload,
    strings,
    ready: payload !== null,
    version: payload?.version ?? 0,
    source,
    status,
    langs: payload?.langs ?? [],
    refresh,
  };
}
