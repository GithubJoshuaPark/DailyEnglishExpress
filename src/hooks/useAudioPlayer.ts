import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AUDIO_CACHE_DB_NAME,
  AUDIO_CACHE_LEGACY_DB_NAMES,
  AUDIO_CACHE_MIN_BLOB_BYTES,
  AUDIO_CACHE_STORE_NAME,
  AUDIO_URL_VERSION,
  FIREBASE_STORAGE_BUCKET,
  FIREBASE_STORAGE_PREFIX,
} from '../config/firebase';
import { DECK_META, normalizeTrackId } from '../config/decks';
import type {
  AudioKind,
  AudioPlaySource,
  AudioResolveSource,
  AudioStatus,
  ExpressionItem,
  ListenPlaybackSpeed,
  ResolvedAudio,
  TrackId,
} from '../types/express';

/**
 * MP3 재생 훅 — 라이브 `js/daily-express-app.js` `speakEnglish()` ·
 * `assets/firebase-media-cache.js` `DeFirebaseMedia.resolve()` 와 같은 순서·캐시를 쓴다.
 *
 *   경로: 영어 `audio/{id}-e.mp3` · `audio/{id}-ex.mp3`, 일본어 `audio/ja/{id}-e.mp3` · `audio/ja/{id}-ex.mp3`,
 *          중국어 `audio/zh/{id}-e.mp3` · `audio/zh/{id}-ex.mp3` (PR #48 — DECK_META.audioPrefix · TTS `zh-CN`)
 *
 *   PR #65 — iOS Safari 오디오 재생 수정(제스처 안 공유 Audio 즉시 언락 · HTTPS 폴백 · 먹통 방지):
 *   - 모듈 공유 `HTMLAudioElement` 1개를 `play()` 의 동기 구간(첫 await 이전)에서 잡고,
 *     **온라인**이면 Firebase Storage 원본 HTTPS URL `...?alt=media&v=<AUDIO_URL_VERSION>` 을
 *     `src` 에 바로 할당하고 즉시 `play()` 를 호출해 iOS user-activation 을 잃지 않는다.
 *     IndexedDB 저장(오프라인 대비 캐시)은 `resolveAudio()` 백그라운드 작업으로 디커플링한다.
 *   - **오프라인**(`navigator.onLine === false`)일 때만 메모리·IndexedDB `blob:` 캐시를 먼저 쓴다.
 *   - `blob:` 재생 실패 시 TTS 로 바로 떨어지지 않고 원본 HTTPS URL 로 1회 자동 폴백한다.
 *     (온라인 1차 HTTPS 실패 시에는 캐시 blob → TTS 순으로 폴백한다.)
 *   - TTS 폴백은 `speechSynthesis.speak()` 를 동기 호출하고, `loading` 10초 · TTS 예상 발화 시간+여유(최소 15초) ·
 *     재생 완료 워치독을 두어 `onend`/`onerror` 가 끝내 오지 않아도 `idle` + `playingKey=null` 로 복구한다.
 *   - 캐시 유지: `resolveAudio()` 는 메모리 → IndexedDB `de_audio_cache_v2` > store `audio`(keyPath `path`, 키 `v<AUDIO_URL_VERSION>:<path>`) →
 *     Firebase Storage → GitHub Pages 상대경로 순으로 해석·저장한다(PR #57 — `&v=2` 캐시 버스팅 · 구버전
 *     `de_audio_cache_v1` 백그라운드 삭제 · P1-6 — 구버전 키 레코드는 백그라운드 정리).
 *   - 모든 MP3 후보가 실패하면 SpeechSynthesis(TTS) 폴백 → 그것도 불가하면 status:'error'
 *
 *  상태: idle → loading → playing | tts | error → idle
 */

export const AUDIO_DB_NAME = AUDIO_CACHE_DB_NAME;
export const AUDIO_STORE_NAME = AUDIO_CACHE_STORE_NAME;

interface MemAudio {
  relPath: string;
  url: string;
  source: AudioResolveSource;
  size: number;
}

const memUrls = new Map<string, MemAudio>();
const pendingResolves = new Map<string, Promise<ResolvedAudio | null>>();
let dbPromise: Promise<IDBDatabase | null> | null = null;

function normalizePath(path: string): string {
  return String(path ?? '').replace(/^\.?\//, '').replace(/^\/+/, '');
}

/**
 * P1-6 — IndexedDB 오디오 캐시 키에 `audioVersion` 을 포함한다(키 `v<AUDIO_URL_VERSION>:<path>`).
 * 버전이 오르면 구버전 레코드는 조회되지 않아 온라인·오프라인 모두 새 HTTPS MP3 를 받는다.
 */
export const AUDIO_CACHE_KEY_PREFIX = `v${AUDIO_URL_VERSION}:`;

export function audioCacheKey(path: string): string {
  return `${AUDIO_CACHE_KEY_PREFIX}${normalizePath(path)}`;
}

/**
 * P1-6 — 구버전 오디오 캐시 레코드 키인지 판별한다.
 *   · 현재 버전 키(`v<현재>:…`) — 보존(정리 대상 아님)
 *   · 다른 버전 키(`v<N>:…`) · 버전 없는 레거시 키(`audio/…`) — 정리 대상
 *   · 그 밖의 알 수 없는 키 — 건드리지 않는다(안전)
 */
export function isStaleAudioCacheKey(key: unknown): boolean {
  if (typeof key !== 'string' || !key) return false;
  if (key.startsWith(AUDIO_CACHE_KEY_PREFIX)) return false;
  if (/^v\d+:/.test(key)) return true;
  return key.startsWith('audio/');
}

export function storageUrlFor(path: string): string {
  return (
    'https://firebasestorage.googleapis.com/v0/b/' +
    FIREBASE_STORAGE_BUCKET +
    '/o/' +
    encodeURIComponent(FIREBASE_STORAGE_PREFIX + normalizePath(path)) +
    '?alt=media' +
    /* PR #57 — Storage immutable 캐시·CDN 캐시 키를 버전으로 분리한다 */
    `&v=${AUDIO_URL_VERSION}`
  );
}

let legacyAudioCleanupStarted = false;

/** PR #57 — 구버전 오디오 캐시 DB(`de_audio_cache_v1`)는 더 이상 읽지 않는다. 남은 용량만 조용히 정리(실패 무시). */
function cleanupLegacyAudioDBs(): void {
  if (legacyAudioCleanupStarted) return;
  if (!('indexedDB' in window) || typeof indexedDB.deleteDatabase !== 'function') return;
  legacyAudioCleanupStarted = true;
  for (const name of AUDIO_CACHE_LEGACY_DB_NAMES) {
    if (!name || name === AUDIO_CACHE_DB_NAME) continue;
    try {
      const req = indexedDB.deleteDatabase(name);
      req.onerror = () => {};
      req.onblocked = () => {};
    } catch {
      /* 무시 — 정리 실패가 재생을 막지 않는다 */
    }
  }
}

let staleAudioCleanupStarted = false;

/**
 * P1-6 — 버전이 다른 오디오 캐시 레코드(이전 `v<N>:…` · 버전 없는 `audio/…`)를 백그라운드에서 정리한다.
 * 현재 버전 키와 알 수 없는 키는 보존하며 실패·차단은 조용히 무시한다(재생을 막지 않는다).
 */
function cleanupStaleAudioRecords(db: IDBDatabase): void {
  if (staleAudioCleanupStarted) return;
  staleAudioCleanupStarted = true;
  try {
    const tx = db.transaction(AUDIO_STORE_NAME, 'readwrite');
    const store = tx.objectStore(AUDIO_STORE_NAME);
    const req = store.openCursor();
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) return;
      const rec = cursor.value as { path?: unknown } | null;
      if (isStaleAudioCacheKey(cursor.primaryKey) || isStaleAudioCacheKey(rec?.path)) {
        try {
          cursor.delete();
        } catch {
          /* 무시 */
        }
      }
      try {
        cursor.continue();
      } catch {
        /* 무시 */
      }
    };
    req.onerror = () => {};
    tx.onerror = () => {};
    tx.onabort = () => {};
  } catch {
    /* 무시 */
  }
}

function openAudioDB(): Promise<IDBDatabase | null> {
  if (!('indexedDB' in window)) return Promise.resolve(null);
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    try {
      const req = indexedDB.open(AUDIO_DB_NAME, 1);
      req.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        if (!db.objectStoreNames.contains(AUDIO_STORE_NAME)) {
          db.createObjectStore(AUDIO_STORE_NAME, { keyPath: 'path' });
        }
      };
      req.onsuccess = (event) => {
        cleanupLegacyAudioDBs();
        const db = (event.target as IDBOpenDBRequest).result;
        try {
          cleanupStaleAudioRecords(db);
        } catch {
          /* 무시 */
        }
        resolve(db);
      };
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function idbGet(db: IDBDatabase, key: string): Promise<{ blob?: Blob } | null> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(AUDIO_STORE_NAME, 'readonly');
      const req = tx.objectStore(AUDIO_STORE_NAME).get(key);
      req.onsuccess = () => resolve((req.result as { blob?: Blob } | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

interface AudioCacheRecord {
  /** P1-6 — `v<AUDIO_URL_VERSION>:<relPath>` (keyPath) */
  path: string;
  /** 버전 없는 실제 MP3 상대경로(디버그·정리 판별용) */
  relPath: string;
  blob: Blob;
  size: number;
  source: 'storage' | 'github';
  updatedAt: number;
  audioVersion: number;
}

function idbPut(db: IDBDatabase, record: AudioCacheRecord): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(AUDIO_STORE_NAME, 'readwrite');
      tx.objectStore(AUDIO_STORE_NAME).put(record);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

async function fetchBlob(url: string): Promise<Blob | null> {
  if (!url || typeof fetch !== 'function') return null;
  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res || !res.ok) return null;
    const blob = await res.blob();
    return blob && blob.size >= AUDIO_CACHE_MIN_BLOB_BYTES ? blob : null;
  } catch {
    return null;
  }
}

function finishResolve(cacheKey: string, relPath: string, blob: Blob, source: AudioResolveSource): ResolvedAudio {
  let entry = memUrls.get(cacheKey);
  if (!entry) {
    entry = { relPath, url: URL.createObjectURL(blob), source, size: blob.size || 0 };
    memUrls.set(cacheKey, entry);
  }
  return { path: relPath, url: entry.url, source, size: blob.size || 0 };
}

/**
 * PR #65 — 오프라인·폴백 전용 캐시 조회: 메모리 blob URL → IndexedDB blob 만 본다(네트워크 0건).
 * 온라인 1차 재생은 Storage 원본 HTTPS URL 을 동기로 바로 쓰고, 캐시 저장은 백그라운드에서만 한다.
 * P1-6 — 조회 키는 `v<AUDIO_URL_VERSION>:<path>` 라 버전이 오르면 구버전 캐시는 히트하지 않는다.
 */
export function resolveCachedAudio(path: string): Promise<ResolvedAudio | null> {
  const norm = normalizePath(path);
  if (!norm) return Promise.resolve(null);
  const cacheKey = audioCacheKey(norm);

  const mem = memUrls.get(cacheKey);
  if (mem) return Promise.resolve({ path: norm, url: mem.url, source: 'memory', size: mem.size });

  return (async (): Promise<ResolvedAudio | null> => {
    const db = await openAudioDB();
    const rec = db ? await idbGet(db, cacheKey) : null;
    if (rec && rec.blob && rec.blob.size >= AUDIO_CACHE_MIN_BLOB_BYTES) {
      return finishResolve(cacheKey, norm, rec.blob, 'indexeddb');
    }
    return null;
  })();
}

/** MP3 상대경로를 재생 가능한 blob URL로 해석한다(라이브 DeFirebaseMedia.resolve 와 동일). */
export function resolveAudio(path: string): Promise<ResolvedAudio | null> {
  const norm = normalizePath(path);
  if (!norm) return Promise.resolve(null);
  const cacheKey = audioCacheKey(norm);

  const mem = memUrls.get(cacheKey);
  if (mem) return Promise.resolve({ path: norm, url: mem.url, source: 'memory', size: mem.size });
  const inflight = pendingResolves.get(cacheKey);
  if (inflight) return inflight;

  const task = (async (): Promise<ResolvedAudio | null> => {
    /* 1) 메모리·IndexedDB 히트 → 네트워크 0건 */
    const cached = await resolveCachedAudio(norm);
    if (cached) return cached;

    const db = await openAudioDB();

    /* 2) Firebase Storage → 성공 시 IndexedDB 저장 */
    let blob = await fetchBlob(storageUrlFor(norm));
    if (blob) {
      if (db) {
        await idbPut(db, {
          path: cacheKey,
          relPath: norm,
          blob,
          size: blob.size,
          source: 'storage',
          updatedAt: Date.now(),
          audioVersion: AUDIO_URL_VERSION,
        });
      }
      return finishResolve(cacheKey, norm, blob, 'storage');
    }

    /* 3) GitHub Pages 상대경로 폴백 → 성공 시 IndexedDB 저장 */
    blob = await fetchBlob(`./${norm}`);
    if (blob) {
      if (db) {
        await idbPut(db, {
          path: cacheKey,
          relPath: norm,
          blob,
          size: blob.size,
          source: 'github',
          updatedAt: Date.now(),
          audioVersion: AUDIO_URL_VERSION,
        });
      }
      return finishResolve(cacheKey, norm, blob, 'github');
    }
    return null;
  })();

  pendingResolves.set(cacheKey, task);
  return task.finally(() => {
    pendingResolves.delete(cacheKey);
  });
}

/* ───────────────────────────── PR #65 — 공유 HTMLAudioElement (iOS 제스처 언락) ───────────────────────────── */

/**
 * iOS Safari 는 사용자 제스처(user activation) 안에서 `audio.play()` 를 호출해야 소리를 허용한다.
 * 탭 직후 `await`(IndexedDB·fetch) 뒤에 새 `Audio` 를 만들면 토큰이 이미 사라져 `NotAllowedError` 가 난다.
 * 그래서 모듈에 HTMLAudioElement 1개를 공유해 두고, `play()` 의 동기 구간(첫 await 이전)에서
 * `src` 할당 + `play()` 호출까지 끝낸다.
 */
let sharedAudioEl: HTMLAudioElement | null = null;

function getSharedAudio(): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof window.Audio !== 'function') return null;
  if (sharedAudioEl) return sharedAudioEl;
  try {
    sharedAudioEl = new window.Audio();
    sharedAudioEl.preload = 'auto';
  } catch {
    sharedAudioEl = null;
  }
  return sharedAudioEl;
}

/* ───────────────────────────── PR #65 — 상태 고착(영구 초록색) 방지 안전 타임아웃 ───────────────────────────── */

const AUDIO_LOADING_TIMEOUT_MS = 10_000;
const TTS_MIN_TIMEOUT_MS = 15_000;
const TTS_MAX_TIMEOUT_MS = 90_000;
const PLAYING_WATCHDOG_MARGIN_MS = 8_000;
const PLAYING_WATCHDOG_FALLBACK_MS = 30_000;

/** TTS 예상 발화 시간 + 5초 여유 (최소 15초 · 최대 90초) */
function ttsSafetyTimeoutMs(text: string, track: TrackId, rate: number): number {
  const charsPerSecond = (track === 'en' ? 14 : 7) * Math.max(0.4, rate);
  const estimate = (text.length / charsPerSecond) * 1000 + 5000;
  return Math.min(TTS_MAX_TIMEOUT_MS, Math.max(TTS_MIN_TIMEOUT_MS, Math.ceil(estimate)));
}

/* ───────────────────────────── TTS 폴백 (라이브와 같은 음성 선택) ───────────────────────────── */

function pickBestVoice(lang: TrackId): SpeechSynthesisVoice | null {
  if (!('speechSynthesis' in window) || !window.speechSynthesis.getVoices) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  const prefix = lang === 'ja' ? 'ja' : lang === 'zh' ? 'zh' : 'en';
  const candidates = voices.filter((v) => v.lang && v.lang.toLowerCase().startsWith(prefix));
  if (candidates.length === 0) return null;
  const score = (v: SpeechSynthesisVoice): number => {
    const name = (v.name || '').toLowerCase();
    const code = (v.lang || '').toLowerCase();
    let s = 0;
    if (lang === 'en') {
      if (code.startsWith('en-us')) s += 40;
      if (name.includes('natural') || name.includes('neural') || name.includes('premium')) s += 50;
      if (name.includes('enhanced') || name.includes('siri') || name.includes('google us english')) s += 35;
      if (name.includes('ava') || name.includes('allison') || name.includes('samantha') || name.includes('daniel')) {
        s += 20;
      }
    } else if (lang === 'ja') {
      if (name.includes('natural') || name.includes('neural') || name.includes('premium')) s += 50;
      if (name.includes('kyoko') || name.includes('otoya') || name.includes('siri') || name.includes('haruka')) {
        s += 30;
      }
    } else {
      /* PR #48 — 중국어(zh-CN) 음성 선호 */
      if (code.startsWith('zh-cn')) s += 40;
      if (name.includes('natural') || name.includes('neural') || name.includes('premium')) s += 50;
      if (name.includes('xiaoxiao') || name.includes('yunxi') || name.includes('siri') || name.includes('google')) {
        s += 30;
      }
    }
    if (v.localService === false) s += 10;
    return s;
  };
  candidates.sort((a, b) => score(b) - score(a));
  return candidates[0];
}

function cleanSpeechText(item: ExpressionItem, kind: AudioKind): string {
  let text = String((kind === 'e' ? item.e : item.x) || '').replace(/[“”"]/g, '').trim();
  if (item.trackId === 'en' && text === '86') text = 'eighty-six';
  return text;
}

function audioKeyOf(item: ExpressionItem, kind: AudioKind): string {
  return `${item.trackId}:${item.id}:${kind}`;
}

function audioRelPathOf(item: ExpressionItem, kind: AudioKind): string {
  /* PR #48 — 3트랙 코어 확장: audioPrefix(`audio/` · `audio/ja/` · `audio/zh/`) */
  const prefix = DECK_META[normalizeTrackId(item.trackId)].audioPrefix;
  return `${prefix}${item.id}-${kind}.mp3`;
}

/** PR #48 — TTS 폴백 기본 말하기 속도(배속은 여기에 곱해진다) */
const TTS_BASE_RATE: Record<TrackId, number> = { en: 0.94, ja: 0.95, zh: 0.93 };

/** PR #23 — 정상 재생 완료 콜백 옵션 (기존 `useAudioPlayer()` 호출부와 호환) */
export interface UseAudioPlayerOptions {
  /** `audio.onended` · TTS `utter.onend` 정상 완료 시 호출 — 중간 정지 · 카드 전환 · 에러 제외 */
  onPlayComplete?: (item: ExpressionItem, kind: AudioKind) => void;
}

export interface UseAudioPlayerResult {
  status: AudioStatus;
  /** 현재 로딩·재생 중인 키 `${trackId}:${id}:${kind}` */
  playingKey: string | null;
  /** 마지막으로 재생에 성공한 출처 (memory | indexeddb | storage | github | tts) */
  lastSource: AudioPlaySource | null;
  /** 마지막 시도한 MP3 상대경로 */
  lastPath: string | null;
  /** MP3·TTS 모두 실패했을 때만 값이 있다 */
  error: string | null;
  /** 마지막으로 선택한 듣기 배속 (기본 1 — ListenVerse 패턴 이식, 2026-12-21 PR #10) */
  playbackSpeed: ListenPlaybackSpeed;
  /** PR #62 — 재생 중이면 현재 MP3 playbackRate/defaultPlaybackRate 에 즉시 반영, 다음 재생에도 유지 */
  setPlaybackSpeed: (speed: ListenPlaybackSpeed) => void;
  play: (item: ExpressionItem, kind?: AudioKind, speed?: ListenPlaybackSpeed) => Promise<void>;
  toggle: (item: ExpressionItem, kind?: AudioKind, speed?: ListenPlaybackSpeed) => void;
  stop: () => void;
  isActive: (item: ExpressionItem, kind?: AudioKind) => boolean;
}

export function useAudioPlayer(options: UseAudioPlayerOptions = {}): UseAudioPlayerResult {
  const onPlayCompleteRef = useRef<UseAudioPlayerOptions['onPlayComplete']>(options.onPlayComplete);
  onPlayCompleteRef.current = options.onPlayComplete;
  const [status, setStatus] = useState<AudioStatus>('idle');
  const [playingKey, setPlayingKey] = useState<string | null>(null);
  const [lastSource, setLastSource] = useState<AudioPlaySource | null>(null);
  const [lastPath, setLastPath] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [playbackSpeed, setPlaybackSpeedState] = useState<ListenPlaybackSpeed>(1);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const seqRef = useRef(0);
  const statusRef = useRef<AudioStatus>('idle');
  statusRef.current = status;
  const playingKeyRef = useRef<string | null>(null);
  playingKeyRef.current = playingKey;
  const playbackSpeedRef = useRef<ListenPlaybackSpeed>(1);
  playbackSpeedRef.current = playbackSpeed;
  const safetyTimerRef = useRef<number | null>(null);
  const clearSafetyTimer = useCallback(() => {
    if (safetyTimerRef.current !== null) {
      window.clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    seqRef.current += 1;
    clearSafetyTimer();
    const audio = audioRef.current;
    if (audio) {
      audio.onended = null;
      audio.onerror = null;
      audio.onloadedmetadata = null;
      try {
        audio.pause();
        audio.currentTime = 0;
      } catch {
        /* 재생 중 아님 */
      }
      audioRef.current = null;
    }
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* 무시 */
      }
    }
    setStatus('idle');
    setPlayingKey(null);
  }, [clearSafetyTimer]);

  const play = useCallback(
    async (item: ExpressionItem, kind: AudioKind = 'e', speed?: ListenPlaybackSpeed): Promise<void> => {
    const key = audioKeyOf(item, kind);
    const relPath = audioRelPathOf(item, kind);
    const seq = ++seqRef.current;
    /* 배속을 인자로 받으면 상태에도 반영한다(미지정 시 마지막 선택 배속 유지) */
    const activeSpeed: ListenPlaybackSpeed = speed ?? playbackSpeedRef.current;
    if (speed !== undefined && speed !== playbackSpeedRef.current) {
      playbackSpeedRef.current = speed;
      setPlaybackSpeedState(speed);
    }

    /* ── 동기 구간: 첫 await 이전에 공유 Audio 를 잡고 이전 재생을 멈춘다(iOS 제스처 유지) ── */
    clearSafetyTimer();
    const shared = getSharedAudio();
    const prevAudio = audioRef.current;
    if (prevAudio) {
      prevAudio.onended = null;
      prevAudio.onerror = null;
      prevAudio.onloadedmetadata = null;
      try {
        prevAudio.pause();
        prevAudio.currentTime = 0;
      } catch {
        /* 무시 */
      }
      audioRef.current = null;
    } else if (shared) {
      try {
        shared.pause();
        shared.currentTime = 0;
      } catch {
        /* 무시 */
      }
    }
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        /* 무시 */
      }
    }

    setError(null);
    setStatus('loading');
    setPlayingKey(key);
    setLastPath(relPath);

    const clearTimer = (): void => {
      if (safetyTimerRef.current !== null) {
        window.clearTimeout(safetyTimerRef.current);
        safetyTimerRef.current = null;
      }
    };
    const armTimer = (ms: number, onFire: () => void): void => {
      clearTimer();
      safetyTimerRef.current = window.setTimeout(() => {
        safetyTimerRef.current = null;
        if (seq !== seqRef.current) return;
        onFire();
      }, ms);
    };
    /* PR #65 — 안전 타임아웃: onend/onerror 가 끝내 오지 않아도 idle 로 복구해 버튼이 영구히 초록색으로 굳지 않는다 */
    const recoverToIdle = (cancelTts: boolean): void => {
      if (seq !== seqRef.current) return;
      seqRef.current += 1; /* 늦게 도착하는 ended/onend/onerror 무시 */
      clearTimer();
      if (shared) {
        shared.onended = null;
        shared.onerror = null;
        shared.onloadedmetadata = null;
        try {
          shared.pause();
          shared.currentTime = 0;
        } catch {
          /* 무시 */
        }
      }
      audioRef.current = null;
      if (cancelTts && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          /* 무시 */
        }
      }
      setStatus('idle');
      setPlayingKey(null);
    };

    const startTtsFallback = (): void => {
      if (seq !== seqRef.current) return;
      if (shared) {
        shared.onended = null;
        shared.onerror = null;
        shared.onloadedmetadata = null;
        try {
          shared.pause();
        } catch {
          /* 무시 */
        }
      }
      audioRef.current = null;
      const text = cleanSpeechText(item, kind);
      if (!text) {
        clearTimer();
        setStatus('error');
        setError('empty-text');
        setPlayingKey(null);
        return;
      }
      if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
        clearTimer();
        setStatus('error');
        setError('audio-unavailable');
        setPlayingKey(null);
        return;
      }
      const utter = new SpeechSynthesisUtterance(text);
      const utterTrack: TrackId = normalizeTrackId(item.trackId);
      utter.lang = DECK_META[utterTrack].ttsLang;
      /* TTS 폴백도 선택한 배속을 곱해 말한다 (ListenVerse 패턴) */
      utter.rate = TTS_BASE_RATE[utterTrack] * activeSpeed;
      const bestVoice = pickBestVoice(utterTrack);
      if (bestVoice) utter.voice = bestVoice;
      utter.onend = () => {
        if (seq !== seqRef.current) return;
        clearTimer();
        setStatus('idle');
        setPlayingKey(null);
        /* PR #23 — TTS 폴백도 정상 완료 시에만 듣기 완료 콜백 */
        onPlayCompleteRef.current?.(item, kind);
      };
      utter.onerror = () => {
        if (seq !== seqRef.current) return;
        clearTimer();
        setStatus('error');
        setError('tts-failed');
        setPlayingKey(null);
      };
      setStatus('tts');
      setLastSource('tts');
      /* PR #65 — window.setTimeout(…, 20) 제거: 같은 제스처 안에서 동기 speak() (iOS 가 조용히 무시하던 원인) */
      armTimer(ttsSafetyTimeoutMs(text, utterTrack, utter.rate), () => recoverToIdle(true));
      try {
        window.speechSynthesis.speak(utter);
      } catch {
        clearTimer();
        setStatus('error');
        setError('tts-failed');
        setPlayingKey(null);
      }
    };

    /* PR #65 — loading 안전 타임아웃 10초 */
    armTimer(AUDIO_LOADING_TIMEOUT_MS, () => recoverToIdle(true));

    if (!shared) {
      /* HTMLAudioElement 자체가 없는 환경 → 즉시 TTS(아직 같은 제스처 안) */
      startTtsFallback();
      return;
    }

    /* 온라인: 원본 HTTPS 즉시(동기, 제스처 유지) → 캐시 blob → TTS
     * 오프라인: IndexedDB blob 캐시 → 원본 HTTPS → TTS */
    const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
    const order: Array<'https' | 'blob'> = isOffline ? ['blob', 'https'] : ['https', 'blob'];
    let orderIdx = 0;
    let attemptSeq = 0;

    function startAudioAttempt(url: string, source: AudioResolveSource): void {
      if (seq !== seqRef.current || !shared) return;
      const token = ++attemptSeq;
      let settled = false;
      let playingNotified = false; /* play() 가 resolve 되어 playing 상태가 된 뒤에만 재생 워치독을 건다 */
      const fail = (): void => {
        if (settled || seq !== seqRef.current || token !== attemptSeq || !shared) return;
        settled = true;
        runNextAttempt();
      };
      /* 새 재생 시도 — 이전 소스의 이벤트가 섞이지 않게 핸들러를 새로 건다 */
      shared.onloadedmetadata = () => {
        if (seq !== seqRef.current || token !== attemptSeq) return;
        try {
          shared.defaultPlaybackRate = activeSpeed;
          shared.playbackRate = activeSpeed;
          /* 아직 loading 이면 10초 loading 타임아웃을 그대로 두고, playing 이 된 뒤에만 길이 기반 워치독으로 교체한다 */
          if (playingNotified) {
            const dur = shared.duration;
            if (isFinite(dur) && dur > 0) {
              armTimer((dur / activeSpeed) * 1000 + PLAYING_WATCHDOG_MARGIN_MS, () => recoverToIdle(false));
            }
          }
        } catch {
          /* 무시 */
        }
      };
      shared.onended = () => {
        if (settled || seq !== seqRef.current || token !== attemptSeq) return;
        settled = true;
        clearTimer();
        shared.onended = null;
        shared.onerror = null;
        shared.onloadedmetadata = null;
        audioRef.current = null;
        setStatus('idle');
        setPlayingKey(null);
        /* PR #23 — MP3 정상 종료 시에만 듣기 완료 콜백 (중간 정지·카드 전환·에러 제외) */
        onPlayCompleteRef.current?.(item, kind);
      };
      shared.onerror = fail;
      audioRef.current = shared;
      try {
        shared.src = url;
        /* MP3 도 선택한 배속으로 즉시 재생 — defaultPlaybackRate 는 메타데이터 로드 시에도 유지된다 */
        shared.defaultPlaybackRate = activeSpeed;
        shared.playbackRate = activeSpeed;
        const pitchAudio = shared as HTMLAudioElement & { preservesPitch?: boolean };
        if ('preservesPitch' in pitchAudio) pitchAudio.preservesPitch = true;
      } catch {
        fail();
        return;
      }
      let playPromise: Promise<void> | undefined;
      try {
        /* 동기 호출 — 온라인 1차(HTTPS)는 탭 제스처 안에서 그대로 실행된다 */
        playPromise = shared.play();
      } catch {
        fail();
        return;
      }
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            if (settled || seq !== seqRef.current || token !== attemptSeq) return;
            playingNotified = true;
            clearTimer(); /* loading 타임아웃 해제 */
            setStatus('playing');
            setLastSource(source);
            /* 재생 완료 워치독 — onended 가 끝내 오지 않아도 idle 로 복구 */
            let dur = NaN;
            try {
              dur = shared.duration;
            } catch {
              /* 무시 */
            }
            if (isFinite(dur) && dur > 0) {
              armTimer((dur / activeSpeed) * 1000 + PLAYING_WATCHDOG_MARGIN_MS, () => recoverToIdle(false));
            } else {
              armTimer(PLAYING_WATCHDOG_FALLBACK_MS, () => recoverToIdle(false));
            }
          })
          .catch(() => {
            fail();
          });
      } else {
        playingNotified = true;
        clearTimer();
        setStatus('playing');
        setLastSource(source);
        armTimer(PLAYING_WATCHDOG_FALLBACK_MS, () => recoverToIdle(false));
      }
    }

    const runNextAttempt = (): void => {
      if (seq !== seqRef.current) return;
      while (orderIdx < order.length) {
        const next = order[orderIdx++];
        if (next === 'https') {
          /* 동기 — 첫 제스처 안에서 src 할당 + play() 즉시 실행 */
          startAudioAttempt(storageUrlFor(relPath), 'storage');
          return;
        }
        /* blob 캐시는 IndexedDB 라 비동기 — 없거나 실패하면 다음 후보(HTTPS)로 */
        void resolveCachedAudio(relPath)
          .then((cached) => {
            if (seq !== seqRef.current) return;
            if (cached && cached.url) {
              startAudioAttempt(cached.url, cached.source);
            } else {
              runNextAttempt();
            }
          })
          .catch(() => {
            if (seq === seqRef.current) runNextAttempt();
          });
        return;
      }
      /* 모든 MP3 후보가 실패했을 때만 TTS 폴백 */
      startTtsFallback();
    };

    runNextAttempt();

    /* 온라인 1차 HTTPS 재생과 디커플링된 백그라운드 캐시 저장 —
     * 다음 오프라인 재생을 위해 Storage MP3 를 받아 IndexedDB·메모리에 남겨 둔다(await 0). */
    if (order[0] === 'https') {
      void resolveAudio(relPath).catch(() => {});
    }
  },
    [clearSafetyTimer],
  );

  /* PR #62 — 하단 캡슐 바 인라인 배속 세그먼트: 선택 즉시 현재 재생 MP3 에 반영 */
  const setPlaybackSpeed = useCallback((speed: ListenPlaybackSpeed): void => {
    playbackSpeedRef.current = speed;
    setPlaybackSpeedState(speed);
    const audio = audioRef.current;
    if (audio) {
      try {
        audio.defaultPlaybackRate = speed;
        audio.playbackRate = speed;
      } catch {
        /* 재생 중 아님 — 다음 play() 때 적용된다 */
      }
    }
  }, []);

  const toggle = useCallback(
    (item: ExpressionItem, kind: AudioKind = 'e', speed?: ListenPlaybackSpeed): void => {
      const key = audioKeyOf(item, kind);
      if (playingKeyRef.current === key && (statusRef.current === 'playing' || statusRef.current === 'tts')) {
        stop();
        return;
      }
      void play(item, kind, speed);
    },
    [play, stop],
  );

  const isActive = useCallback(
    (item: ExpressionItem, kind: AudioKind = 'e'): boolean => {
      const key = audioKeyOf(item, kind);
      return playingKey === key && (status === 'loading' || status === 'playing' || status === 'tts');
    },
    [playingKey, status],
  );

  useEffect(() => {
    return () => {
      seqRef.current += 1;
      clearSafetyTimer();
      const audio = audioRef.current;
      if (audio) {
        audio.onended = null;
        audio.onerror = null;
        audio.onloadedmetadata = null;
        try {
          audio.pause();
        } catch {
          /* 무시 */
        }
      }
      audioRef.current = null;
      if ('speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          /* 무시 */
        }
      }
    };
  }, [clearSafetyTimer]);

  return { status, playingKey, lastSource, lastPath, error, playbackSpeed, setPlaybackSpeed, play, toggle, stop, isActive };

}
