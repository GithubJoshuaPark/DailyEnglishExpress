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
 *   1) 메모리 blob URL (세션)
 *   2) IndexedDB `de_audio_cache_v2` > store `audio` (keyPath `path`) 히트 → 네트워크 0건
 *   3) Firebase Storage 공개 URL `...?alt=media&v=<AUDIO_URL_VERSION>` → 성공 시 IndexedDB 저장
 *   4) GitHub Pages 상대경로 `./<path>` → 성공 시 IndexedDB 저장
 *   (PR #57 — 잘린 `156-ex.mp3` 교체와 함께 DB 이름 v1→v2 · URL 에 `&v=2` 캐시 버스팅을 붙여
 *    Storage immutable 캐시를 우회하고, 구버전 `de_audio_cache_v1` 은 백그라운드에서 삭제한다.)
 *   5) 모두 실패하거나 재생 오류 → SpeechSynthesis(TTS) 폴백 → 그것도 불가하면 status:'error'
 *
 *  상태: idle → loading → playing | tts | error → idle
 */

export const AUDIO_DB_NAME = AUDIO_CACHE_DB_NAME;
export const AUDIO_STORE_NAME = AUDIO_CACHE_STORE_NAME;

interface MemAudio {
  path: string;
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
        resolve((event.target as IDBOpenDBRequest).result);
      };
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

function idbGet(db: IDBDatabase, path: string): Promise<{ blob?: Blob } | null> {
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(AUDIO_STORE_NAME, 'readonly');
      const req = tx.objectStore(AUDIO_STORE_NAME).get(path);
      req.onsuccess = () => resolve((req.result as { blob?: Blob } | undefined) ?? null);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function idbPut(
  db: IDBDatabase,
  record: { path: string; blob: Blob; size: number; source: 'storage' | 'github'; updatedAt: number },
): Promise<boolean> {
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

function finishResolve(path: string, blob: Blob, source: AudioResolveSource): ResolvedAudio {
  let entry = memUrls.get(path);
  if (!entry) {
    entry = { path, url: URL.createObjectURL(blob), source, size: blob.size || 0 };
    memUrls.set(path, entry);
  }
  return { path, url: entry.url, source, size: blob.size || 0 };
}

/** MP3 상대경로를 재생 가능한 blob URL로 해석한다(라이브 DeFirebaseMedia.resolve 와 동일). */
export function resolveAudio(path: string): Promise<ResolvedAudio | null> {
  const norm = normalizePath(path);
  if (!norm) return Promise.resolve(null);

  const mem = memUrls.get(norm);
  if (mem) return Promise.resolve({ path: norm, url: mem.url, source: 'memory', size: mem.size });
  const inflight = pendingResolves.get(norm);
  if (inflight) return inflight;

  const task = (async (): Promise<ResolvedAudio | null> => {
    /* 1) IndexedDB 히트 → 네트워크 0건 */
    const db = await openAudioDB();
    const rec = db ? await idbGet(db, norm) : null;
    if (rec && rec.blob && rec.blob.size >= AUDIO_CACHE_MIN_BLOB_BYTES) {
      return finishResolve(norm, rec.blob, 'indexeddb');
    }

    /* 2) Firebase Storage → 성공 시 IndexedDB 저장 */
    let blob = await fetchBlob(storageUrlFor(norm));
    if (blob) {
      if (db) {
        await idbPut(db, { path: norm, blob, size: blob.size, source: 'storage', updatedAt: Date.now() });
      }
      return finishResolve(norm, blob, 'storage');
    }

    /* 3) GitHub Pages 상대경로 폴백 → 성공 시 IndexedDB 저장 */
    blob = await fetchBlob(`./${norm}`);
    if (blob) {
      if (db) {
        await idbPut(db, { path: norm, blob, size: blob.size, source: 'github', updatedAt: Date.now() });
      }
      return finishResolve(norm, blob, 'github');
    }
    return null;
  })();

  pendingResolves.set(norm, task);
  return task.finally(() => {
    pendingResolves.delete(norm);
  });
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

  const stop = useCallback(() => {
    seqRef.current += 1;
    const audio = audioRef.current;
    if (audio) {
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
  }, []);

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

    const prevAudio = audioRef.current;
    if (prevAudio) {
      try {
        prevAudio.pause();
        prevAudio.currentTime = 0;
      } catch {
        /* 무시 */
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

    setError(null);
    setStatus('loading');
    setPlayingKey(key);
    setLastPath(relPath);

    const startTtsFallback = (): void => {
      if (seq !== seqRef.current) return;
      audioRef.current = null;
      const text = cleanSpeechText(item, kind);
      if (!text) {
        setStatus('error');
        setError('empty-text');
        setPlayingKey(null);
        return;
      }
      if (!('speechSynthesis' in window) || typeof SpeechSynthesisUtterance === 'undefined') {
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
        setStatus('idle');
        setPlayingKey(null);
        /* PR #23 — TTS 폴백도 정상 완료 시에만 듣기 완료 콜백 */
        onPlayCompleteRef.current?.(item, kind);
      };
      utter.onerror = () => {
        if (seq !== seqRef.current) return;
        setStatus('error');
        setError('tts-failed');
        setPlayingKey(null);
      };
      setStatus('tts');
      setLastSource('tts');
      window.setTimeout(() => {
        if (seq !== seqRef.current) return;
        try {
          window.speechSynthesis.speak(utter);
        } catch {
          setStatus('error');
          setError('tts-failed');
          setPlayingKey(null);
        }
      }, 20);
    };

    let resolved: ResolvedAudio | null = null;
    try {
      resolved = await resolveAudio(relPath);
    } catch {
      resolved = null;
    }
    if (seq !== seqRef.current) return;

    if (!resolved || !resolved.url) {
      startTtsFallback();
      return;
    }

    const audio = new Audio(resolved.url);
    audioRef.current = audio;
    /* MP3 도 선택한 배속으로 즉시 재생 — defaultPlaybackRate 는 메타데이터 로드 시에도 유지된다 */
    audio.defaultPlaybackRate = activeSpeed;
    audio.playbackRate = activeSpeed;
    const pitchAudio = audio as HTMLAudioElement & { preservesPitch?: boolean };
    if ('preservesPitch' in pitchAudio) pitchAudio.preservesPitch = true;
    audio.onloadedmetadata = () => {
      if (seq !== seqRef.current) return;
      audio.defaultPlaybackRate = activeSpeed;
      audio.playbackRate = activeSpeed;
    };
    let fellBack = false;
    const fallbackOnce = (): void => {
      if (fellBack || seq !== seqRef.current) return;
      fellBack = true;
      startTtsFallback();
    };
    audio.onended = () => {
      if (seq !== seqRef.current) return;
      audioRef.current = null;
      setStatus('idle');
      setPlayingKey(null);
      /* PR #23 — MP3 정상 종료 시에만 듣기 완료 콜백 (중간 정지·카드 전환·에러 제외) */
      onPlayCompleteRef.current?.(item, kind);
    };
    audio.onerror = fallbackOnce;
    try {
      await audio.play();
      if (seq !== seqRef.current) return;
      setStatus('playing');
      setLastSource(resolved.source);
    } catch {
      fallbackOnce();
    }
  }, []);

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
      const audio = audioRef.current;
      if (audio) {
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
  }, []);

  return { status, playingKey, lastSource, lastPath, error, playbackSpeed, setPlaybackSpeed, play, toggle, stop, isActive };
}
