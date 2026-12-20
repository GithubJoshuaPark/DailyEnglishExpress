/**
 * Web Audio 효과음 — 라이브 `js/daily-express-app.js` 의 `playPageTurn()` · `playWheelTick()` 이식.
 * 버튼 탭 소리(`playTap`)는 라이브 `playSolTone` 계열의 짧은 솔(G5) 톤을 간단히 구현한다.
 * 모든 함수는 오디오 컨텍스트가 없거나 running 상태가 아니면 조용히 아무 일도 하지 않는다.
 */

let audioCtx: AudioContext | null = null;

export function getAudioContext(): AudioContext | null {
  if (!audioCtx) {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (AudioContextClass) {
      try {
        audioCtx = new AudioContextClass();
      } catch {
        audioCtx = null;
      }
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function unlockAudio(): void {
  const ctx = getAudioContext();
  if (ctx && ctx.state === 'suspended') {
    void ctx.resume().catch(() => {});
  }
}

/** 페이지 넘김 소리 — 밴드패스 노이즈 스와이프 (0.27s). direction > 0 이면 오른쪽(다음). */
export function playPageTurn(direction = 1): void {
  const ctx = getAudioContext();
  if (!ctx || ctx.state !== 'running') return;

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
}

/** 유사 표현 휠 피커 스크롤 틱 사운드 (라이브 `playWheelTick` 이식). */
export function playWheelTick(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx) return;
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
}

/** 버튼 탭 톤 — 짧은 392Hz(G4)→784Hz(G5) 감쇠. */
export function playTap(): void {
  try {
    const ctx = getAudioContext();
    if (!ctx || ctx.state !== 'running') return;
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
}
