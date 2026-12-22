/**
 * Web Audio 효과음 — 라이브 `js/daily-express-app.js` 의 `playPageTurn()` · `playWheelTick()` 이식.
 * 버튼 탭 소리(`playTap`)는 라이브 `playSolTone` 계열의 짧은 솔(G5) 톤을 간단히 구현한다.
 *
 * PR #21 (2026-12-22) — iOS Safari `interrupted` 복구:
 *  · 상태 판정을 `suspended` → `state !== 'running'` 으로 통일한다(`suspended` · `interrupted` · `closed`).
 *  · 재생은 `resume()` Promise 완료를 기다렸다가 `running` 확인 후 스케줄한다.
 *  · 실패 · 타임아웃 · `closed` 시 컨텍스트를 재생성한다(디코드된 `AudioBuffer` 는 재사용 가능).
 *  · `visibilitychange`(visible 복귀) · `pageshow` · `statechange` 복구는 `recoverAudio()` 와 지속 제스처 리스너가 맡는다.
 * 모든 함수는 오디오 미지원 · 음소거 · 자동재생 차단에서도 throw 없이 조용히 통과한다.
 */

let audioCtx: AudioContext | null = null;
let resumePromise: Promise<AudioContext | null> | null = null;
/** resume() 완료 대기 상한(ms) — 초과 시 컨텍스트를 재생성한다. */
const RESUME_TIMEOUT_MS = 800;

type AudioWindow = Window & { webkitAudioContext?: typeof AudioContext };

function createContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioContextClass = window.AudioContext || (window as AudioWindow).webkitAudioContext;
  if (!AudioContextClass) return null;
  let ctx: AudioContext;
  try {
    ctx = new AudioContextClass();
  } catch {
    return null;
  }
  if (ctx && typeof ctx.addEventListener === 'function') {
    ctx.addEventListener('statechange', () => {
      if (ctx !== audioCtx) return;
      // iOS: 백그라운드 · 전화 · 다른 앱 오디오 뒤 interrupted 로 바뀐다.
      // 화면이 보이는 상태라면 조용히 재개를 시도하고, 실패하면 App 의 지속 제스처 리스너가 다음 탭에서 다시 잡는다.
      if (
        ctx.state !== 'running' &&
        !resumePromise &&
        typeof document !== 'undefined' &&
        document.visibilityState === 'visible'
      ) {
        void ensureAudioRunning();
      }
    });
  }
  return ctx;
}

/** resume() 을 호출하고 `running` 이 될 때까지(또는 타임아웃까지) 기다린다. */
function resumeWithTimeout(ctx: AudioContext, timeoutMs: number): Promise<boolean> {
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

/** 실패 · 타임아웃 · closed 시 컨텍스트를 교체한다(이전 컨텍스트는 닫는다). */
function recreateContext(): AudioContext | null {
  const old = audioCtx;
  audioCtx = createContext();
  if (old && old !== audioCtx) {
    try {
      if (old.state !== 'closed' && typeof old.close === 'function') void old.close().catch(() => {});
    } catch {
      /* 이미 닫힘 · 미지원 → 무시 */
    }
  }
  const next = audioCtx;
  if (next && next.state !== 'running') {
    try {
      void next.resume().catch(() => {});
    } catch {
      /* 무시 */
    }
  }
  return next;
}

/**
 * `state !== 'running'` 이면 resume() 완료를 기다린다.
 * 실패 · 타임아웃 · closed 면 컨텍스트를 재생성해 돌려준다(재생 전에 `state === 'running'` 확인 필수).
 */
export function ensureAudioRunning(timeoutMs: number = RESUME_TIMEOUT_MS): Promise<AudioContext | null> {
  if (typeof window === 'undefined') return Promise.resolve(null);
  if (!audioCtx || audioCtx.state === 'closed') audioCtx = createContext();
  const ctx = audioCtx;
  if (!ctx) return Promise.resolve(null);
  if (ctx.state === 'running') return Promise.resolve(ctx);
  if (resumePromise) return resumePromise;
  const task = resumeWithTimeout(ctx, timeoutMs).then((ok) => {
    if (resumePromise === task) resumePromise = null;
    if (ok && audioCtx === ctx && ctx.state === 'running') return ctx;
    // iOS 18 WebKit bug 281955 등: resume 이 resolve 돼도 interrupted 로 되돌아가는 경우 → 컨텍스트 교체
    return recreateContext();
  });
  resumePromise = task;
  return task;
}

/** 컨텍스트를 반환한다(없거나 closed 면 생성). `state !== 'running'` 이면 재개를 함께 시도한다. */
export function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  if (!audioCtx || audioCtx.state === 'closed') audioCtx = createContext();
  if (audioCtx && audioCtx.state !== 'running') {
    void ensureAudioRunning();
  }
  return audioCtx;
}

/**
 * 제스처(pointerup · touchend · mousedown · click · keydown)마다 호출되는 잠금 해제.
 * `running` 이면 가벼운 early return — 백그라운드 · 전화 복귀 후 다시 잠겨도 다음 탭에서 재개된다.
 */
export function unlockAudio(): void {
  if (typeof window === 'undefined') return;
  if (audioCtx && audioCtx.state === 'running') return;
  if (!audioCtx || audioCtx.state === 'closed') audioCtx = createContext();
  if (audioCtx && audioCtx.state !== 'running') void ensureAudioRunning();
}

/**
 * 앱이 다시 보이거나(visibilitychange visible · pageshow) 돌아왔을 때 호출한다.
 * 아직 컨텍스트가 없으면 만들지 않는다 — 생성 · 재개는 제스처 리스너에서 한다.
 */
export function recoverAudio(): void {
  if (typeof window === 'undefined') return;
  if (!audioCtx) return;
  if (audioCtx.state === 'closed') {
    audioCtx = createContext();
    return;
  }
  if (audioCtx.state !== 'running' && !resumePromise) {
    void ensureAudioRunning();
  }
}

/** `running` 이면 바로, 아니면 resume 완료 후 running 일 때만 재생한다. */
function scheduleWhenRunning(schedule: (ctx: AudioContext) => void): void {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'running') {
    schedule(ctx);
    return;
  }
  void ensureAudioRunning().then((ready) => {
    if (ready && ready.state === 'running') schedule(ready);
  });
}

/** 페이지 넘김 소리 — 밴드패스 노이즈 스와이프 (0.27s). direction > 0 이면 오른쪽(다음). */
export function playPageTurn(direction = 1): void {
  scheduleWhenRunning((ctx) => {
    try {
      const duration = 0.27;
      const bufferSize = Math.floor(ctx.sampleRate * duration);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        output[i] = Math.random() * 2 - 1;
      }

      const whiteNoise = ctx.createBufferSource();
      whiteNoise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = direction > 0 ? 1200 : 950;
      filter.Q.value = 1.2;

      const gainNode = ctx.createGain();
      const now = ctx.currentTime;
      gainNode.gain.setValueAtTime(0.01, now);
      gainNode.gain.linearRampToValueAtTime(0.15, now + 0.08);
      gainNode.gain.exponentialRampToValueAtTime(0.001, now + duration);

      whiteNoise.connect(filter);
      filter.connect(gainNode);
      gainNode.connect(ctx.destination);

      whiteNoise.start(now);
      whiteNoise.stop(now + duration);
    } catch {
      /* 오디오 미지원 → 무시 */
    }
  });
}

/** 유사 표현 휠 피커 스크롤 틱 사운드 (라이브 `playWheelTick` 이식). */
export function playWheelTick(): void {
  scheduleWhenRunning((ctx) => {
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const now = ctx.currentTime;
      osc.frequency.setValueAtTime(1350, now);
      osc.frequency.exponentialRampToValueAtTime(620, now + 0.012);
      gain.gain.setValueAtTime(0.022, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.014);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.016);
    } catch {
      /* 오디오 미지원 → 무시 */
    }
  });
}

/** 버튼 탭 톤 — 짧은 392Hz(G4)→784Hz(G5) 감쇠. */
export function playTap(): void {
  scheduleWhenRunning((ctx) => {
    try {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const now = ctx.currentTime;
      osc.frequency.setValueAtTime(784, now);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.03, now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.08);
    } catch {
      /* 오디오 미지원 → 무시 */
    }
  });
}
