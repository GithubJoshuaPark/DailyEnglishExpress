import { useLayoutEffect } from 'react';

/**
 * PrjBtnStyle — 투명 유리 버튼 + 눌림 + 물 수제비 3중 파동 + G5(783.99Hz) 솔 음
 * (라이브 `assets/prj-btn-style.js` 이관, 2026-12-20 Step 4)
 *
 *  라이브와 같은 것:
 *   - selector `button` · primarySelector `.btn-primary` ·
 *     iconSelector `.card-action-btn, .btn-like, .btn-share, .btn-theme, .btn-dock-sub, .btn-dock-copy, .btn-arrow, .btn-close`
 *   - 모든 버튼에 `.prj-btn`(+ primary/icon) 클래스 부여, `position: static` 이면 inline `relative`
 *   - pointerdown(45ms 스로틀 G5 사인 783.99Hz + 1567.98Hz) · click(포인터 후 350ms 이내면 소리 없음)
 *   - 0 / 90 / 180ms 지연 3중 물 수제비 파동(Web Animations API, 미지원 시 timeout 제거)
 *   - `MutationObserver` 로 나중에 생기는 버튼(모달·시트 등)도 자동 향상
 *   - 스타일은 `src/styles/prj-btn.css` (라이브의 `<style id="prj-btn-style-css">` 와 동일 규칙)
 *
 *  React 이관에 따른 한 가지 차이: React 가 버튼의 `className` 을 통째로 다시 쓰면
 *  (예: 카드 active 전환) `.prj-btn` 계열 클래스가 지워질 수 있어, `class` 속성 변화도
 *  지켜보며 빠진 클래스를 다시 붙인다. 리스너는 버튼당 한 번만(`data-prj-btn-bound="1"`) 연결한다.
 */

export interface PrjBtnStyleOptions {
  selector?: string;
  primarySelector?: string;
  iconSelector?: string;
  soundEnabled?: () => boolean;
}

interface ResolvedPrjBtnOptions {
  selector: string;
  primarySelector: string;
  iconSelector: string;
  soundEnabled: () => boolean;
}

/** 라이브 `js/daily-express-ui-init.js` 가 `PrjBtnStyle.init` 에 넘기던 옵션 */
export const PRJ_BTN_DEFAULT_OPTIONS = {
  selector: 'button',
  primarySelector: '.btn-primary',
  iconSelector:
    '.card-action-btn, .btn-like, .btn-share, .btn-theme, .btn-dock-sub, .btn-dock-copy, .btn-arrow, .btn-close',
};

let audioCtx: AudioContext | null = null;
let lastSoundAt = 0;

function getAudioCtx(): AudioContext | null {
  const w = window as unknown as {
    AudioContext?: typeof AudioContext;
    webkitAudioContext?: typeof AudioContext;
  };
  const AC = w.AudioContext || w.webkitAudioContext;
  if (!AC) return null;
  if (!audioCtx) {
    try {
      audioCtx = new AC();
    } catch {
      return null;
    }
  }
  return audioCtx;
}

function ensureRunning(ctx: AudioContext | null, cb: (c: AudioContext) => void): void {
  if (!ctx) return;
  if (ctx.state === 'running') {
    cb(ctx);
    return;
  }
  if (typeof ctx.resume === 'function') {
    ctx
      .resume()
      .then(() => {
        if (ctx.state === 'running') cb(ctx);
      })
      .catch(() => {});
  }
}

/** 짧은 G5 솔 음(783.99Hz + 1567.98Hz) — 45ms 스로틀 */
export function playSolTone(): void {
  const nowMs = Date.now();
  if (nowMs - lastSoundAt < 45) return;
  lastSoundAt = nowMs;

  const ctx = getAudioCtx();
  ensureRunning(ctx, (c) => {
    try {
      const t0 = c.currentTime;
      const osc1 = c.createOscillator();
      const osc2 = c.createOscillator();
      const gain1 = c.createGain();
      const gain2 = c.createGain();

      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(783.99, t0);
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(1567.98, t0);

      gain1.gain.setValueAtTime(0.0001, t0);
      gain1.gain.exponentialRampToValueAtTime(0.12, t0 + 0.008);
      gain1.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.14);

      gain2.gain.setValueAtTime(0.0001, t0);
      gain2.gain.exponentialRampToValueAtTime(0.036, t0 + 0.006);
      gain2.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.09);

      osc1.connect(gain1);
      gain1.connect(c.destination);
      osc2.connect(gain2);
      gain2.connect(c.destination);

      osc1.start(t0);
      osc1.stop(t0 + 0.15);
      osc2.start(t0);
      osc2.stop(t0 + 0.10);
    } catch {
      /* 오디오 미지원 → 조용히 무시 */
    }
  });
}

function triggerKeyFeel(btn: HTMLElement): void {
  if (!btn || !btn.isConnected) return;
  btn.classList.add('prj-pressed');
  window.setTimeout(() => {
    btn.classList.remove('prj-pressed');
  }, 115);
}

/** 0 / 90 / 180ms 지연 3중 물 수제비 파동 */
export function spawnWaterSkip(btn: HTMLElement | null, clientX?: number, clientY?: number): void {
  if (!btn || !btn.isConnected) return;
  const rect = btn.getBoundingClientRect();
  if (!rect.width || !rect.height) return;

  const x = typeof clientX === 'number' && clientX > 0 ? clientX - rect.left : rect.width / 2;
  const y = typeof clientY === 'number' && clientY > 0 ? clientY - rect.top : rect.height / 2;
  const maxDim = Math.max(rect.width, rect.height, 48);
  const size = Math.round(maxDim * 1.55);

  const skips = [
    { cls: 'prj-water-ring', delay: 0, dur: 580, endScale: 1.15, startOp: 0.96 },
    { cls: 'prj-water-ring prj-water-ring-2', delay: 90, dur: 700, endScale: 1.42, startOp: 0.85 },
    { cls: 'prj-water-ring prj-water-ring-3', delay: 180, dur: 820, endScale: 1.68, startOp: 0.72 },
  ];

  skips.forEach((cfg) => {
    const ring = document.createElement('span');
    ring.className = cfg.cls;
    ring.style.width = `${size}px`;
    ring.style.height = `${size}px`;
    ring.style.left = `${x}px`;
    ring.style.top = `${y}px`;
    ring.style.transform = 'translate3d(-50%, -50%, 0) scale(0.06)';
    ring.style.opacity = String(cfg.startOp);
    btn.appendChild(ring);

    if (typeof ring.animate === 'function') {
      const anim = ring.animate(
        [
          { transform: 'translate3d(-50%, -50%, 0) scale(0.06)', opacity: cfg.startOp },
          {
            transform: `translate3d(-50%, -50%, 0) scale(${cfg.endScale * 0.55})`,
            opacity: cfg.startOp * 0.72,
            offset: 0.42,
          },
          { transform: `translate3d(-50%, -50%, 0) scale(${cfg.endScale})`, opacity: 0 },
        ],
        {
          duration: cfg.dur,
          delay: cfg.delay,
          easing: 'cubic-bezier(0.18, 0.88, 0.32, 1)',
          fill: 'forwards',
        },
      );
      anim.onfinish = () => {
        ring.remove();
      };
    } else {
      window.setTimeout(() => ring.remove(), cfg.dur + cfg.delay + 50);
    }
  });
}

function isDisabled(btn: HTMLElement): boolean {
  return Boolean((btn as unknown as { disabled?: boolean }).disabled);
}

/**
 * 이 버튼에 아직 붙일 클래스·리스너가 남았는지.
 * (React 가 className 을 통째로 다시 쓴 경우에만 다시 붙이기 위한 검사 — 무한 루프 방지)
 */
function needsEnhance(btn: HTMLElement, opts: ResolvedPrjBtnOptions): boolean {
  if (!btn.classList.contains('prj-btn')) return true;
  if (opts.primarySelector && btn.matches(opts.primarySelector) && !btn.classList.contains('prj-btn-primary')) return true;
  if (opts.iconSelector && btn.matches(opts.iconSelector) && !btn.classList.contains('prj-btn-icon')) return true;
  return btn.dataset.prjBtnBound !== '1';
}

function enhanceButton(btn: HTMLElement, opts: ResolvedPrjBtnOptions): void {
  if (!btn) return;
  if (!needsEnhance(btn, opts)) return;

  const computedPos = typeof window.getComputedStyle === 'function' ? window.getComputedStyle(btn).position : '';
  if (computedPos === 'static') {
    btn.style.position = 'relative';
  }
  // 이미 있는 클래스는 다시 쓰지 않는다(같은 값이라도 class 속성 변경을 만들어 observer 를 깨우므로)
  if (!btn.classList.contains('prj-btn')) btn.classList.add('prj-btn');
  if (opts.primarySelector && btn.matches(opts.primarySelector) && !btn.classList.contains('prj-btn-primary')) {
    btn.classList.add('prj-btn-primary');
  }
  if (opts.iconSelector && btn.matches(opts.iconSelector) && !btn.classList.contains('prj-btn-icon')) {
    btn.classList.add('prj-btn-icon');
  }

  if (btn.dataset.prjBtnBound === '1') return;
  btn.dataset.prjBtnBound = '1';

  let lastPtrAt = 0;
  btn.addEventListener(
    'pointerdown',
    (e: PointerEvent) => {
      if (isDisabled(btn)) return;
      lastPtrAt = Date.now();
      triggerKeyFeel(btn);
      spawnWaterSkip(btn, e.clientX, e.clientY);
      if (opts.soundEnabled()) playSolTone();
    },
    { passive: true },
  );

  btn.addEventListener(
    'click',
    () => {
      if (isDisabled(btn)) return;
      if (Date.now() - lastPtrAt < 350) return;
      triggerKeyFeel(btn);
      spawnWaterSkip(btn);
      if (opts.soundEnabled()) playSolTone();
    },
    { passive: true },
  );
}

function applyToRoot(root: ParentNode, opts: ResolvedPrjBtnOptions): void {
  const list = root.querySelectorAll<HTMLElement>(opts.selector);
  for (let i = 0; i < list.length; i++) {
    enhanceButton(list[i], opts);
  }
}

/** 라이브 `PrjBtnStyle.init` — 반환값은 정리(disconnect) 함수 */
export function initPrjBtnStyle(userOpts: PrjBtnStyleOptions = {}): () => void {
  const opts: ResolvedPrjBtnOptions = {
    selector: userOpts.selector ?? PRJ_BTN_DEFAULT_OPTIONS.selector,
    primarySelector: userOpts.primarySelector ?? PRJ_BTN_DEFAULT_OPTIONS.primarySelector,
    iconSelector: userOpts.iconSelector ?? PRJ_BTN_DEFAULT_OPTIONS.iconSelector,
    soundEnabled: userOpts.soundEnabled ?? (() => true),
  };

  applyToRoot(document, opts);

  if (typeof MutationObserver === 'undefined' || !document.body) return () => {};

  const observer = new MutationObserver((mutations) => {
    for (let i = 0; i < mutations.length; i++) {
      const m = mutations[i];
      if (m.type === 'attributes') {
        const target = m.target as HTMLElement;
        if (target && target.nodeType === 1 && target.matches(opts.selector) && needsEnhance(target, opts)) {
          enhanceButton(target, opts);
        }
        continue;
      }
      const added = m.addedNodes;
      for (let j = 0; j < added.length; j++) {
        const node = added[j];
        if (node.nodeType !== 1) continue;
        const el = node as HTMLElement;
        if (el.matches(opts.selector)) {
          enhanceButton(el, opts);
        }
        applyToRoot(el, opts);
      }
    }
  });
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['class'],
  });

  return () => observer.disconnect();
}

export function usePrjBtnStyle(options: PrjBtnStyleOptions = {}): void {
  useLayoutEffect(() => {
    const cleanup = initPrjBtnStyle(options);
    return cleanup;
    // 옵션은 마운트 시 한 번만 읽는다(라이브 PrjBtnStyle.init 과 동일)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
