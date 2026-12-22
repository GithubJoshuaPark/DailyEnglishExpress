/**
 * 카드 넘김 소리 3종 독립 모듈 — `default` · `book` · `broom`
 *
 * 《세 줄 일기》 `src/lib/typingPulse.ts`(PR #25 · #31 · #32)의 카드 넘김 소리 부분만
 * 뽑아낸 파일 하나짜리 모듈이다. 이 파일은 프로젝트 내부 모듈을 import 하지 않으므로
 * 다른 React + Vite 프로젝트에 그대로 복사해 쓸 수 있다.
 *  - 기본 저장 키: `dee_flip_sound_v1` (`configureFlipSound({ storageKey })` 로 변경 가능)
 *  - 기본 오디오 경로: `${import.meta.env.BASE_URL}audio/flip-book.mp3` (`audioUrl` 로 주입 가능)
 *  - 3종: `default`(2단 사각 + 슥- 합성, 또는 `defaultPlayer` 주입 시 그 소리)
 *         `book`(실제 책 넘김 녹음 `flip-book.mp3` — 1회 fetch + decodeAudioData → AudioBuffer 0ms 재생 · 실패 시 합성 폴백)
 *         `broom`(빗자루 브룸 스윕 합성)
 *  - 재생은 모두 Web Audio · AudioContext 미지원 · 음소거 · 자동재생 차단 환경에서도 throw 없이 조용히 통과한다.
 */

/** 3종 카드 넘김 효과음 — default(2단) · book(책 넘김) · broom(빗자루) */
export type FlipSoundKind = 'default' | 'book' | 'broom';

/** default 소리 재생기 — 다른 프로젝트의 기존 페이지 넘김 소리를 그대로 쓰고 싶을 때 주입한다. */
export type DefaultFlipPlayer = (direction?: number) => void;

export interface FlipSoundConfig {
  /** localStorage 저장 키 (기본 `dee_flip_sound_v1`) */
  storageKey?: string;
  /** 책 넘김 녹음 파일 URL (기본 `${import.meta.env.BASE_URL}audio/flip-book.mp3`) */
  audioUrl?: string;
  /** 책 넘김 녹음 파일 볼륨 (기본 0.4) */
  bookVolume?: number;
  /** AudioContext 공급자 — 앱이 쓰는 컨텍스트를 공유하고 싶을 때 주입 */
  getContext?: () => AudioContext | null;
  /** `default` 소리 재생기 — 생략하면 내장 2단 합성음을 쓴다 */
  defaultPlayer?: DefaultFlipPlayer | null;
}

/** 순환 순서 default → book → broom → default */
export const FLIP_SOUND_KINDS: readonly FlipSoundKind[] = ['default', 'book', 'broom'];

/** 기본 저장 키 — 값이 없거나 알 수 없으면 'default' */
export const FLIP_SOUND_DEFAULT_STORAGE_KEY = 'dee_flip_sound_v1';

/** 배지 `N/3` 표시용 인덱스 */
export const FLIP_SOUND_KIND_INDEX: Record<FlipSoundKind, number> = { default: 1, book: 2, broom: 3 };

/** 책 넘김 녹음 파일 기본 경로 (Vite base 자동 호환) */
export const BOOK_FLIP_AUDIO_PATH = 'audio/flip-book.mp3';
export const BOOK_FLIP_AUDIO_URL = `${import.meta.env.BASE_URL}${BOOK_FLIP_AUDIO_PATH}`;

/** 책 넘김 녹음 파일 길이(ms) · 0.96초 */
export const BOOK_FLIP_AUDIO_MS = 960;
/** 책 넘김 녹음 파일 재생 볼륨 */
export const BOOK_FLIP_AUDIO_VOLUME = 0.4;
/** 기본 2단 합성음 길이(ms) */
export const PAGE_FLIP_SOUND_MS = 215;
/** 책 넘김 합성 폴백 길이(ms) */
export const BOOK_FLIP_SOUND_MS = 340;
/** 빗자루 합성음 길이(ms) */
export const BROOM_FLIP_SOUND_MS = 380;

/* ── 설정 (configureFlipSound) ───────────────────────────────────────────── */

let storageKey = FLIP_SOUND_DEFAULT_STORAGE_KEY;
let audioUrl = BOOK_FLIP_AUDIO_URL;
let bookVolume = BOOK_FLIP_AUDIO_VOLUME;
let contextProvider: (() => AudioContext | null) | null = null;
let defaultPlayer: DefaultFlipPlayer | null = null;

/** 프로젝트별 저장 키 · 오디오 URL · 컨텍스트 · 기본 소리를 한 번에 설정한다. */
export function configureFlipSound(config: FlipSoundConfig): void {
  if (config.storageKey) storageKey = config.storageKey;
  if (typeof config.bookVolume === 'number' && config.bookVolume >= 0) bookVolume = config.bookVolume;
  if (config.getContext !== undefined) contextProvider = config.getContext ?? null;
  if (config.defaultPlayer !== undefined) defaultPlayer = config.defaultPlayer ?? null;
  if (config.audioUrl && config.audioUrl !== audioUrl) {
    audioUrl = config.audioUrl;
    // URL 이 바뀌면 이전 파일로 만든 버퍼·로드는 버린다
    bookFlipBuffer = null;
    bookFlipLoadPromise = null;
    bookFlipHtmlAudio = null;
  }
}

/* ── 저장 · 순환 ─────────────────────────────────────────────────────────── */

/** 저장된 카드 넘김 소리 종류 — 없거나 알 수 없는 값이면 'default' */
export function getFlipSound(key: string = storageKey): FlipSoundKind {
  if (typeof window === 'undefined') return 'default';
  try {
    const raw = window.localStorage.getItem(key);
    if (raw === 'book' || raw === 'broom') return raw;
  } catch {
    /* 저장소를 쓸 수 없는 환경 — 기본값 */
  }
  return 'default';
}

/** 카드 넘김 소리 종류를 저장한다 ('default' 도 그대로 저장) */
export function setFlipSound(kind: FlipSoundKind, key: string = storageKey): FlipSoundKind {
  const next: FlipSoundKind = kind === 'book' || kind === 'broom' ? kind : 'default';
  try {
    window.localStorage.setItem(key, next);
  } catch {
    /* 저장 실패해도 이번 세션 재생은 반영한다 */
  }
  return next;
}

/** 기본 → 책 → 빗자루 → 기본 순환 + 저장 */
export function cycleFlipSound(key: string = storageKey): FlipSoundKind {
  const cur = getFlipSound(key);
  const next = FLIP_SOUND_KINDS[(FLIP_SOUND_KINDS.indexOf(cur) + 1) % FLIP_SOUND_KINDS.length];
  return setFlipSound(next, key);
}

/* ── AudioContext ────────────────────────────────────────────────────────── */

type AudioWindow = Window & { webkitAudioContext?: typeof AudioContext };

let ownCtx: AudioContext | null = null;

/** 첫 사용자 제스처에서 AudioContext 를 만들고 잠금 상태면 재개한다. 실패해도 조용히 null. */
export function ensureFlipAudio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (contextProvider) return contextProvider();
    if (!ownCtx) {
      const Ctor = window.AudioContext || (window as AudioWindow).webkitAudioContext;
      if (!Ctor) return null;
      ownCtx = new Ctor();
    }
    if (ownCtx.state === 'suspended') {
      void ownCtx.resume().catch(() => undefined);
    }
    return ownCtx;
  } catch {
    return null;
  }
}

/* ── 노이즈 버퍼 ─────────────────────────────────────────────────────────── */

let pageNoiseBuffer: AudioBuffer | null = null;

/** 흰색 노이즈 버퍼 1개를 지연 생성·캐시한다(약 0.26초 · 모노). */
function getPageNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
  if (pageNoiseBuffer && pageNoiseBuffer.sampleRate === ctx.sampleRate) return pageNoiseBuffer;
  try {
    const sampleRate = ctx.sampleRate || 44100;
    const length = Math.max(1, Math.floor(sampleRate * 0.26));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    pageNoiseBuffer = buffer;
    return buffer;
  } catch {
    return null;
  }
}

let flipNoiseBuffer: AudioBuffer | null = null;

/** 책 넘김 · 빗자루용 흰색 노이즈 버퍼 — 약 0.5초 · 모노 · 지연 생성·캐시 */
function getFlipNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
  if (flipNoiseBuffer && flipNoiseBuffer.sampleRate === ctx.sampleRate) return flipNoiseBuffer;
  try {
    const sampleRate = ctx.sampleRate || 44100;
    const length = Math.max(1, Math.floor(sampleRate * 0.5));
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    flipNoiseBuffer = buffer;
    return buffer;
  } catch {
    return null;
  }
}

/* ── 합성음 3종 ──────────────────────────────────────────────────────────── */

/**
 * default — 종이 책장 넘기는 2단 소리 (약 215ms)
 *  1) 사각 — 밴드패스(2.4kHz) 노이즈의 짧은 브러시 (0 ~ 78ms)
 *  2) 슥- — 밴드패스가 1.0kHz → 3.2kHz → 1.5kHz 로 쓸고 지나가는 스윕 (50 ~ 215ms)
 */
function playDefaultPageFlipSound(ctx: AudioContext): void {
  try {
    const buffer = getPageNoiseBuffer(ctx);
    if (!buffer) return;
    const t0 = ctx.currentTime;

    const src1 = ctx.createBufferSource();
    src1.buffer = buffer;
    const bp1 = ctx.createBiquadFilter();
    bp1.type = 'bandpass';
    bp1.frequency.setValueAtTime(2400, t0);
    bp1.Q.setValueAtTime(0.9, t0);
    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.0001, t0);
    g1.gain.linearRampToValueAtTime(0.07, t0 + 0.008);
    g1.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.078);
    src1.connect(bp1);
    bp1.connect(g1);
    g1.connect(ctx.destination);
    src1.start(t0, 0);
    src1.stop(t0 + 0.09);

    const t1 = t0 + 0.05;
    const src2 = ctx.createBufferSource();
    src2.buffer = buffer;
    const bp2 = ctx.createBiquadFilter();
    bp2.type = 'bandpass';
    bp2.Q.setValueAtTime(0.8, t1);
    bp2.frequency.setValueAtTime(1000, t1);
    bp2.frequency.exponentialRampToValueAtTime(3200, t1 + 0.055);
    bp2.frequency.exponentialRampToValueAtTime(1500, t1 + 0.16);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(5200, t1);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, t1);
    g2.gain.linearRampToValueAtTime(0.085, t1 + 0.032);
    g2.gain.exponentialRampToValueAtTime(0.0001, t1 + 0.165);
    src2.connect(bp2);
    bp2.connect(lp);
    lp.connect(g2);
    g2.connect(ctx.destination);
    src2.start(t1, 0);
    src2.stop(t1 + 0.175);
  } catch {
    /* 음소거·미지원 환경 — 조용히 넘어간다 */
  }
}

/**
 * book 합성 폴백 — 실제 파일을 불러오지 못했을 때만 쓰는 두툼한 책 넘김 (약 0.34초)
 *  1) 손끝 들뜸 하이패스 크리습 (0 ~ 65ms)
 *  2) 종이 구부러짐 스윕 900 → 2600 → 1100Hz (45 ~ 260ms)
 *  3) 페이지 착지 저역 180Hz 톡 (255 ~ 340ms)
 */
function playBookPageFlipSound(ctx: AudioContext): void {
  try {
    const buffer = getFlipNoiseBuffer(ctx);
    if (!buffer) return;
    const t0 = ctx.currentTime;

    const src1 = ctx.createBufferSource();
    src1.buffer = buffer;
    const hp1 = ctx.createBiquadFilter();
    hp1.type = 'highpass';
    hp1.frequency.setValueAtTime(3400, t0);
    hp1.Q.setValueAtTime(0.7, t0);
    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.0001, t0);
    g1.gain.linearRampToValueAtTime(0.075, t0 + 0.006);
    g1.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.065);
    src1.connect(hp1);
    hp1.connect(g1);
    g1.connect(ctx.destination);
    src1.start(t0, 0);
    src1.stop(t0 + 0.075);

    const t1 = t0 + 0.045;
    const src2 = ctx.createBufferSource();
    src2.buffer = buffer;
    const bp2 = ctx.createBiquadFilter();
    bp2.type = 'bandpass';
    bp2.Q.setValueAtTime(0.85, t1);
    bp2.frequency.setValueAtTime(900, t1);
    bp2.frequency.exponentialRampToValueAtTime(2600, t1 + 0.08);
    bp2.frequency.exponentialRampToValueAtTime(1100, t1 + 0.2);
    const lp2 = ctx.createBiquadFilter();
    lp2.type = 'lowpass';
    lp2.frequency.setValueAtTime(6200, t1);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, t1);
    g2.gain.linearRampToValueAtTime(0.11, t1 + 0.036);
    g2.gain.exponentialRampToValueAtTime(0.0001, t1 + 0.215);
    src2.connect(bp2);
    bp2.connect(lp2);
    lp2.connect(g2);
    g2.connect(ctx.destination);
    src2.start(t1, 0);
    src2.stop(t1 + 0.225);

    const t2 = t0 + 0.255;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(180, t2);
    osc.frequency.exponentialRampToValueAtTime(150, t2 + 0.07);
    const g3 = ctx.createGain();
    g3.gain.setValueAtTime(0.0001, t2);
    g3.gain.linearRampToValueAtTime(0.085, t2 + 0.008);
    g3.gain.exponentialRampToValueAtTime(0.0001, t2 + 0.08);
    osc.connect(g3);
    g3.connect(ctx.destination);
    osc.start(t2);
    osc.stop(t2 + 0.085);
  } catch {
    /* 음소거·미지원 환경 — 조용히 넘어간다 */
  }
}

/**
 * broom — 빗자루 쓰는 소리 (약 0.38초)
 *  1) 밴드패스 350 → 1200 → 420Hz 스윕
 *  2) 약한 고역 2.8kHz 솔끝 질감
 */
function playBroomFlipSound(ctx: AudioContext): void {
  try {
    const buffer = getFlipNoiseBuffer(ctx);
    if (!buffer) return;
    const t0 = ctx.currentTime;

    const src1 = ctx.createBufferSource();
    src1.buffer = buffer;
    const bp1 = ctx.createBiquadFilter();
    bp1.type = 'bandpass';
    bp1.Q.setValueAtTime(0.7, t0);
    bp1.frequency.setValueAtTime(350, t0);
    bp1.frequency.exponentialRampToValueAtTime(1200, t0 + 0.14);
    bp1.frequency.exponentialRampToValueAtTime(420, t0 + 0.32);
    const g1 = ctx.createGain();
    g1.gain.setValueAtTime(0.0001, t0);
    g1.gain.linearRampToValueAtTime(0.1, t0 + 0.085);
    g1.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.375);
    src1.connect(bp1);
    bp1.connect(g1);
    g1.connect(ctx.destination);
    src1.start(t0, 0);
    src1.stop(t0 + 0.38);

    const src2 = ctx.createBufferSource();
    src2.buffer = buffer;
    const bp2 = ctx.createBiquadFilter();
    bp2.type = 'bandpass';
    bp2.Q.setValueAtTime(0.6, t0);
    bp2.frequency.setValueAtTime(2800, t0);
    const g2 = ctx.createGain();
    g2.gain.setValueAtTime(0.0001, t0);
    g2.gain.linearRampToValueAtTime(0.022, t0 + 0.1);
    g2.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.36);
    src2.connect(bp2);
    bp2.connect(g2);
    g2.connect(ctx.destination);
    src2.start(t0, 0);
    src2.stop(t0 + 0.37);
  } catch {
    /* 음소거·미지원 환경 — 조용히 넘어간다 */
  }
}

/* ── book — 실제 녹음 파일 AudioBuffer 프리로드 · 0ms 재생 ───────────────── */

let bookFlipBuffer: AudioBuffer | null = null;
let bookFlipLoadPromise: Promise<AudioBuffer | null> | null = null;
let bookFlipHtmlAudio: HTMLAudioElement | null = null;

/** `flip-book.mp3` 를 fetch + decodeAudioData 로 1회만 디코드해 AudioBuffer 로 캐시한다. 실패 시 null(다음 호출에서 재시도). */
function loadBookFlipBuffer(ctx: AudioContext): Promise<AudioBuffer | null> {
  if (bookFlipBuffer) return Promise.resolve(bookFlipBuffer);
  if (bookFlipLoadPromise) return bookFlipLoadPromise;
  bookFlipLoadPromise = (async () => {
    try {
      const res = await fetch(audioUrl, { cache: 'force-cache' });
      if (!res.ok) throw new Error(`flip-book.mp3 HTTP ${res.status}`);
      const bytes = await res.arrayBuffer();
      const buffer = await new Promise<AudioBuffer>((resolve, reject) => {
        let settled = false;
        const ok = (b: AudioBuffer) => {
          if (!settled) {
            settled = true;
            resolve(b);
          }
        };
        const fail = (err: unknown) => {
          if (!settled) {
            settled = true;
            reject(err);
          }
        };
        try {
          // iOS Safari 구버전(callback) · 최신(Promise) 둘 다 지원
          const maybe = ctx.decodeAudioData(bytes.slice(0), ok, fail);
          if (maybe && typeof maybe.then === 'function') {
            maybe.then(ok).catch(fail);
          }
        } catch (err) {
          fail(err);
        }
      });
      bookFlipBuffer = buffer;
      return buffer;
    } catch {
      return null;
    } finally {
      // 디코드 실패 시 다음 재생·프리로드에서 다시 시도할 수 있도록 promise 를 비운다
      if (!bookFlipBuffer) bookFlipLoadPromise = null;
    }
  })();
  return bookFlipLoadPromise;
}

/**
 * 실제 책 넘김 파일(약 12KB)을 미리 받아 디코드해 둔다 — 1회.
 * 더보기 메뉴를 여는 순간 · 첫 사용자 제스처 · `playFlipSound('book')` 첫 호출에서 지연 실행.
 * 실패해도 조용히 지나가고, 재생 시 합성 book 사운드로 폴백한다.
 */
export function preloadBookFlipAudio(): void {
  if (typeof window === 'undefined' || bookFlipBuffer) return;
  const ctx = ensureFlipAudio();
  if (!ctx) return;
  void loadBookFlipBuffer(ctx);
}

/** 프리로드된 AudioBuffer 가 준비됐는지 (검증 · 테스트용) */
export function isBookFlipAudioReady(): boolean {
  return bookFlipBuffer !== null;
}

/** 캐시된 AudioBuffer 를 즉시 재생한다 — 0ms 지연 (실패 시 false). */
function startBookFlipBuffer(ctx: AudioContext, buffer: AudioBuffer): boolean {
  try {
    if (ctx.state === 'suspended') void ctx.resume().catch(() => undefined);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(bookVolume, ctx.currentTime);
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(ctx.currentTime);
    return true;
  } catch {
    return false;
  }
}

/** AudioContext 를 쓸 수 없을 때 HTMLAudioElement 로 같은 파일을 조용히 재생한다. */
function playBookFlipWithElement(): void {
  if (typeof window === 'undefined') return;
  try {
    if (!bookFlipHtmlAudio) {
      bookFlipHtmlAudio = new Audio(audioUrl);
      bookFlipHtmlAudio.preload = 'auto';
      bookFlipHtmlAudio.volume = bookVolume;
    }
    try {
      bookFlipHtmlAudio.currentTime = 0;
    } catch {
      /* 메타데이터 로드 전 currentTime 대입 실패 — 그대로 재생 */
    }
    const played = bookFlipHtmlAudio.play();
    if (played && typeof played.catch === 'function') played.catch(() => undefined);
  } catch {
    /* 음소거·미지원 환경 — 조용히 넘어간다 */
  }
}

/**
 * 실제 책 넘김 소리 재생 (약 0.96s)
 *  1) 캐시된 AudioBuffer 가 있으면 createBufferSource() 로 즉시 0ms 지연 재생
 *  2) 아직 로드 중이면 fetch + decodeAudioData 완료 즉시 재생
 *  3) 어떤 이유로든 실패하면 합성 `playBookPageFlipSound()` 로 조용히 폴백 (throw 금지)
 */
function playBookFlipSound(ctx: AudioContext | null): void {
  if (!ctx) {
    playBookFlipWithElement();
    return;
  }
  if (bookFlipBuffer) {
    if (startBookFlipBuffer(ctx, bookFlipBuffer)) return;
  }
  void loadBookFlipBuffer(ctx).then((buffer) => {
    if (buffer && startBookFlipBuffer(ctx, buffer)) return;
    playBookPageFlipSound(ctx);
  });
}

/* ── 재생 진입점 ─────────────────────────────────────────────────────────── */

export interface PlayFlipSoundOptions {
  /** default 소리에 넘기는 방향(다음 +1 · 이전 -1) */
  direction?: number;
}

/**
 * 카드 넘김 효과음 재생 — kind 를 생략하면 저장된 `getFlipSound()` 값을 따른다.
 *  - 'default': `defaultPlayer` 가 주입돼 있으면 그 소리, 없으면 내장 2단 합성음 (~215ms)
 *  - 'book': 실제 책장 넘기는 녹음 파일 `audio/flip-book.mp3` (~0.96s · 실패 시 합성 폴백)
 *  - 'broom': 빗자루 쓰는 소리 (~380ms)
 */
export function playFlipSound(kind?: FlipSoundKind, options: PlayFlipSoundOptions = {}): void {
  const resolved: FlipSoundKind = kind ?? getFlipSound();
  if (resolved === 'default' && defaultPlayer) {
    try {
      defaultPlayer(options.direction);
    } catch {
      /* 주입된 재생기 오류 — 조용히 넘어간다 */
    }
    return;
  }
  const ctx = ensureFlipAudio();
  if (resolved === 'book') {
    playBookFlipSound(ctx);
    return;
  }
  if (!ctx) return;
  if (resolved === 'broom') {
    playBroomFlipSound(ctx);
  } else {
    playDefaultPageFlipSound(ctx);
  }
}
