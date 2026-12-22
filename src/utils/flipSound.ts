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
    bookFlipLastFailureAt = 0;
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
/** resume() 완료 대기 상한(ms) — 초과 시 컨텍스트를 교체한다. */
const RESUME_TIMEOUT_MS = 800;

function createOwnContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    const Ctor = window.AudioContext || (window as AudioWindow).webkitAudioContext;
    if (!Ctor) return null;
    return new Ctor();
  } catch {
    return null;
  }
}

/** contextProvider 가 있을 때만 호출(주입된 컨텍스트 조회를 안전하게 감싼다). */
function getProvidedContext(): AudioContext | null {
  if (!contextProvider) return null;
  try {
    return contextProvider();
  } catch {
    return null;
  }
}

/** resume() 을 호출하고 `running` 이 될 때까지(또는 타임아웃까지) 기다린다. */
function resumeWithTimeout(ctx: AudioContext, timeoutMs: number = RESUME_TIMEOUT_MS): Promise<boolean> {
  if (ctx.state === 'running') return Promise.resolve(true);
  if (ctx.state === 'closed') return Promise.resolve(false);
  return new Promise<boolean>((resolve) => {
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      resolve(ok);
    };
    const timer = window.setTimeout(() => finish(ctx.state === 'running'), timeoutMs);
    try {
      const maybe = ctx.resume();
      if (maybe && typeof maybe.then === 'function') {
        maybe.then(() => finish(ctx.state === 'running')).catch(() => finish(false));
      } else {
        finish(ctx.state === 'running');
      }
    } catch {
      finish(false);
    }
  });
}

let pendingRunning: { ctx: AudioContext; promise: Promise<AudioContext | null> } | null = null;

/**
 * PR #21 — `state !== 'running'`(suspended · interrupted · closed)이면 resume() 완료를 기다린다.
 *  · 실패 · 타임아웃 · closed → 주입 컨텍스트면 provider 쪽(sound.ts)이 재생성한 것을 다시 조회하고,
 *    자체 컨텍스트면 교체한다(디코드된 `AudioBuffer` 는 컨텍스트와 무관하게 재사용).
 *  · `running` 이 확인된 컨텍스트만 반환한다(아니면 null → 호출부가 조용히 건너뛰거나 폴백).
 */
function ensureRunningContext(ctx: AudioContext | null): Promise<AudioContext | null> {
  if (!ctx) return Promise.resolve(null);
  if (ctx.state === 'running') return Promise.resolve(ctx);
  if (pendingRunning && pendingRunning.ctx === ctx) return pendingRunning.promise;
  const entry = { ctx } as { ctx: AudioContext; promise: Promise<AudioContext | null> };
  entry.promise = resumeWithTimeout(ctx).then((ok) => {
    if (pendingRunning === entry) pendingRunning = null;
    if (ok && ctx.state === 'running') return ctx;
    if (contextProvider) {
      const next = getProvidedContext();
      return next && next !== ctx && next.state === 'running' ? next : null;
    }
    // 실패 · 타임아웃 · closed → 컨텍스트 교체 (버퍼는 재사용)
    try {
      if (ctx.state !== 'closed' && typeof ctx.close === 'function') void ctx.close().catch(() => undefined);
    } catch {
      /* 무시 */
    }
    if (ownCtx === ctx) ownCtx = createOwnContext();
    return ownCtx && ownCtx.state === 'running' ? ownCtx : null;
  });
  pendingRunning = entry;
  return entry.promise;
}

/** 첫 사용자 제스처에서 AudioContext 를 만들고, `state !== 'running'` 이면 재개를 시도한다. 실패해도 조용히 null. */
export function ensureFlipAudio(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (contextProvider) return contextProvider();
    if (!ownCtx || ownCtx.state === 'closed') ownCtx = createOwnContext();
    if (ownCtx && ownCtx.state !== 'running') {
      try {
        void ownCtx.resume().catch(() => undefined);
      } catch {
        /* 무시 */
      }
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
/** 로드 · 디코드 실패 직후 잦은 재시도를 막기 위한 시각(ms) */
let bookFlipLastFailureAt = 0;
const BOOK_FLIP_RETRY_MS = 30000;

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
      bookFlipLastFailureAt = 0;
      return buffer;
    } catch {
      bookFlipLastFailureAt = Date.now();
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
  // 실패 직후에는 지속 제스처마다 재요청하지 않는다(30초 뒤 다시 시도).
  if (bookFlipLastFailureAt > 0 && Date.now() - bookFlipLastFailureAt < BOOK_FLIP_RETRY_MS) return;
  const ctx = ensureFlipAudio();
  if (!ctx) return;
  void loadBookFlipBuffer(ctx);
}

/** 프리로드된 AudioBuffer 가 준비됐는지 (검증 · 테스트용) */
export function isBookFlipAudioReady(): boolean {
  return bookFlipBuffer !== null;
}

/**
 * 캐시된 AudioBuffer 를 즉시 재생한다 — 0ms 지연.
 * PR #21 — `ctx.state === 'running'` 일 때만 `true` 를 반환한다. 멈춘 컨텍스트(`interrupted` 포함)에서는
 * 조용히 성공한 척하지 않고 `false` 를 반환해 폴백 경로가 실제로 동작하게 한다.
 */
export function startBookFlipBuffer(ctx: AudioContext, buffer: AudioBuffer): boolean {
  try {
    if (ctx.state !== 'running') return false;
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
 * 버퍼가 아직 없을 때의 `book` 재생 — 같은 제스처 안에서 HTMLAudioElement(미디어 채널)로 즉시 폴백한다.
 * fetch + decode 는 백그라운드로 진행해 다음 넘김부터 0ms 재생되게만 해 두고, `.then()` 에서 늦게
 * WebAudio 재생을 스케줄하지 않는다(제스처 밖 스케줄 → 무음 · 다음 카드와 겹침 방지).
 */
function playBookFallbackAndWarm(ctx: AudioContext): void {
  const requestedAt = Date.now();
  playBookFlipWithElement();
  void loadBookFlipBuffer(ctx).then((buffer) => {
    if (buffer) return; // 다음 넘김부터 AudioBuffer 0ms 재생
    // 버퍼 로드 · 디코드 실패 — 같은 제스처 직후(≤250ms)이고 컨텍스트가 살아 있을 때만 합성 폴백(지연 · 겹침 방지)
    if (Date.now() - requestedAt <= 250 && ctx.state === 'running') playBookPageFlipSound(ctx);
  });
}

/** `running` 이 확인된 컨텍스트에서 book 재생을 시작한다(버퍼 준비 여부에 따라 폴백). */
function startBookFlipOnRunningContext(ctx: AudioContext): void {
  if (bookFlipBuffer) {
    if (startBookFlipBuffer(ctx, bookFlipBuffer)) return;
    // 버퍼는 있지만 재생 실패 → HTMLAudioElement 폴백
    playBookFlipWithElement();
    return;
  }
  playBookFallbackAndWarm(ctx);
}

/**
 * 실제 책 넘김 소리 재생 (약 0.96s)
 *  1) 컨텍스트가 `running` 이고 캐시된 AudioBuffer 가 있으면 createBufferSource() 로 즉시 0ms 지연 재생
 *  2) 버퍼가 아직 없으면 같은 제스처 안에서 HTMLAudioElement 로 즉시 폴백 + 버퍼만 백그라운드 로드
 *  3) `state !== 'running'` 이면 resume() 완료를 기다렸다가 `running` 일 때 재생, 실패 · 타임아웃 · closed 면 HTMLAudioElement 폴백
 */
function playBookFlipSound(ctx: AudioContext | null): void {
  if (!ctx) {
    playBookFlipWithElement();
    return;
  }
  if (ctx.state === 'running') {
    startBookFlipOnRunningContext(ctx);
    return;
  }
  void ensureRunningContext(ctx).then((ready) => {
    if (ready && ready.state === 'running') {
      startBookFlipOnRunningContext(ready);
      return;
    }
    playBookFlipWithElement();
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
  if (ctx.state === 'running') {
    playSynthFlipSound(resolved, ctx);
    return;
  }
  // suspended · interrupted · closed — resume() 완료를 기다렸다가 running 일 때만 재생한다.
  void ensureRunningContext(ctx).then((ready) => {
    if (ready && ready.state === 'running') playSynthFlipSound(resolved, ready);
  });
}

function playSynthFlipSound(kind: FlipSoundKind, ctx: AudioContext): void {
  if (kind === 'broom') {
    playBroomFlipSound(ctx);
  } else {
    playDefaultPageFlipSound(ctx);
  }
}
