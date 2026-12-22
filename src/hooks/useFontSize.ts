import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { UiLang } from '../types/express';

/**
 * PickleFontSize — 공통 HUD 4단계 글자 크기 토글 훅 (라이브 `assets/font-size-toggle.js` 이관, Step 4)
 *
 *  라이브와 같은 것:
 *   - `localStorage` 키 `dee:font-size-step` · 단계 [0, +2, +4, +6]px · 저장 값이 없을 때의 기본 단계는 1(step 1 = +2px, PR #7)
 *   - `html` 의 `--fs-delta` 변수 · `data-fs-step` 속성 · DOM 텍스트 노드를 직접 스케일
 *   - 제외 선택자 `.pkl-fs-btn`, `.pkl-fs-badge`, `[data-fs-lock]` + Daily Express 제외
 *     `.topbar`, `.bottom-dock`, `.btn-listen`, `.btn-example-listen`
 *   - **PR #14 — 더보기 메뉴(`.more-menu`) 글자 크기 연동**: `.more-menu` 는 `.topbar` 안에 있어
 *     그대로면 `.topbar` 제외에 걸린다. `FONT_SIZE_REINCLUDE`(`.more-menu`) 안에서는 스코프 바깥
 *     조상의 앱 제외(`.topbar`)를 무시하고 스케일하되, 잠금 선택자(`.pkl-fs-btn`, `.pkl-fs-badge`,
 *     `[data-fs-lock]`)는 스코프 안에서도 항상 고정한다. `.menu-lang-pills`(`한/En/日`)는
 *     `[data-fs-lock]` 으로 고정. 상단 바 HUD(`brand`·`🔍`·`❤️`·`···`)는 `.topbar` 제외 유지.
 *   - 텍스트가 있는 요소마다 최초 computed font-size 를 `data-pkl-fs-base` 에 기억 → base+delta,
 *     line-height 가 좁으면 1.35 로 보정, 0단계로 돌아오면 되돌림
 *   - step > 0 일 때만 `MutationObserver`(childList · subtree)로 새 노드에 rAF 재적용
 *  버튼(`.pkl-fs-btn`)과 배지(`.pkl-fs-badge`) DOM 은 `FontSizeToggle.tsx` — 배지는 App 이 렌더한다.
 */

export const FONT_SIZE_STEPS = [0, 2, 4, 6] as const;
/** 저장 값이 없을 때(첫 진입)의 기본 step — 1 = +2px (2026-12-21 PR #7) */
export const FONT_SIZE_DEFAULT_STEP = 1;
export const FONT_SIZE_STORAGE_KEY = 'dee:font-size-step';
export const FONT_SIZE_BASE_EXCLUDE = ['.pkl-fs-btn', '.pkl-fs-badge', '[data-fs-lock]'];
export const FONT_SIZE_EXPRESS_EXCLUDE = ['.topbar', '.bottom-dock', '.btn-listen', '.btn-example-listen'];
/** 재포함 스코프 — 이 안의 텍스트는 바깥 조상의 앱 제외(`.topbar` 등)에 걸려도 스케일한다 (PR #14: 더보기 메뉴) */
export const FONT_SIZE_REINCLUDE = ['.more-menu'];
/** 항상 고정하는 잠금 선택자 — 재포함 스코프 안에서도 적용 */
const FONT_SIZE_LOCK_SELECTOR = '.pkl-fs-btn, .pkl-fs-badge, [data-fs-lock]';
const FONT_SIZE_LOCK_EXCLUDE = new Set(FONT_SIZE_BASE_EXCLUDE);

const EXCLUDED_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'SVG',
  'PATH',
  'IMG',
  'CANVAS',
  'VIDEO',
  'AUDIO',
  'BR',
  'HR',
]);

function hasDirectText(el: Element): boolean {
  for (let i = 0; i < el.childNodes.length; i++) {
    const n = el.childNodes[i];
    if (n.nodeType === 3 && n.nodeValue && n.nodeValue.trim().length > 0) return true;
  }
  return false;
}

function isExcluded(el: Element, excludeList: string[]): boolean {
  if (EXCLUDED_TAGS.has(el.tagName)) return true;
  if (el.hasAttribute('data-fs-lock')) return true;
  // 잠금(base)은 재포함 스코프 안에서도 항상 적용한다 (.pkl-fs-btn · .pkl-fs-badge · [data-fs-lock])
  if (el.closest(FONT_SIZE_LOCK_SELECTOR)) return true;
  // 더보기 메뉴(.more-menu)처럼 재포함 스코프 안이면 스코프 바깥 조상에서 온 제외(.topbar)는 무시
  let scope: Element | null = null;
  for (let j = 0; j < FONT_SIZE_REINCLUDE.length; j++) {
    scope = el.closest(FONT_SIZE_REINCLUDE[j]);
    if (scope) break;
  }
  for (let i = 0; i < excludeList.length; i++) {
    const sel = excludeList[i];
    if (FONT_SIZE_LOCK_EXCLUDE.has(sel)) continue; // 위 잠금 검사에서 이미 처리
    const hit = el.closest(sel);
    if (!hit) continue;
    // 제외 매치가 재포함 스코프의 바깥 조상이면(예: .topbar > .topbar-actions > .more-menu) 스코프 안에서는 무시
    if (scope && hit !== scope && hit.contains(scope)) continue;
    return true;
  }
  return false;
}

/** 라이브 applyToSubtree — scope 안의 모든 텍스트 요소에 base+delta 를 적용/복원한다. */
export function applyFontSizeToSubtree(
  rootEl: HTMLElement | null,
  excludeList: string[],
  delta: number,
): void {
  if (!rootEl) return;
  const nodes = rootEl.querySelectorAll('*');

  // 1) 기준값 캡처를 먼저 모두 끝낸다. 부모에 inline font-size 를 쓰기 전에 읽어야
  //    자식(예: `#menuFontCurrent`·`#statSeen` 처럼 부모와 같은 줄에 섞인 strong/span)이
  //    부모의 스케일된 크기를 상속해 기준값이 부풀지 않는다 (PR #14 — 저장된 +6px 새로고침).
  const targets: HTMLElement[] = [];
  for (let i = 0; i < nodes.length; i++) {
    const el = nodes[i] as HTMLElement;
    if (isExcluded(el, excludeList)) continue;
    if (!hasDirectText(el)) continue;
    targets.push(el);

    if (!el.dataset.pklFsBase) {
      const cs = window.getComputedStyle(el);
      const fs = parseFloat(cs.fontSize);
      if (!fs || Number.isNaN(fs)) continue;
      el.dataset.pklFsBase = String(fs);
      const lh = parseFloat(cs.lineHeight);
      if (lh && !Number.isNaN(lh)) el.dataset.pklLhBase = String(lh);
    }
  }

  // 2) 캡처된 기준값으로 base+delta 를 적용하거나 0단계에서 되돌린다.
  for (let i = 0; i < targets.length; i++) {
    const el = targets[i];
    if (!el.dataset.pklFsBase) continue;
    const base = parseFloat(el.dataset.pklFsBase);
    if (delta === 0) {
      el.style.removeProperty('font-size');
      if (el.dataset.pklLhAdjusted) {
        el.style.removeProperty('line-height');
        delete el.dataset.pklLhAdjusted;
      }
    } else {
      const nextFs = base + delta;
      el.style.fontSize = `${nextFs}px`;
      const lhBase = parseFloat(el.dataset.pklLhBase || '0');
      if (lhBase > 0 && lhBase < nextFs * 1.18) {
        el.style.lineHeight = '1.35';
        el.dataset.pklLhAdjusted = '1';
      }
    }
  }
}

/** 버튼 aria-label/title — 라이브 updateUI 문구 */
export function fontSizeLabel(delta: number, lang: string): string {
  if (delta === 0) {
    if (lang === 'en') return 'Font size: Default (+0)';
    if (lang === 'ja') return '文字サイズ: 標準 (+0)';
    return '글자 크기: 기본 (+0)';
  }
  if (lang === 'en') return `Font size: +${delta}px`;
  if (lang === 'ja') return `文字サイズ: +${delta}px`;
  return `글자 크기: +${delta}px`;
}

/** 클릭 시 잠깐 뜨는 배지 문구 — 라이브 flashBadge 문구 */
export function fontSizeBadgeText(delta: number, lang: string): string {
  if (delta === 0) {
    if (lang === 'en') return 'Font size: Default';
    if (lang === 'ja') return '文字サイズ: 標準';
    return '글자 크기: 기본';
  }
  if (lang === 'en') return `Font size: +${delta}px`;
  if (lang === 'ja') return `文字サイズ: +${delta}px`;
  return `글자 크기: +${delta}px`;
}

function readStoredStep(storageKey: string): number {
  try {
    const raw = localStorage.getItem(storageKey);
    // 저장 값이 없을 때만 기본 step(+2px). 사용자가 저장한 "0"~"3"은 그대로 유지한다.
    if (raw === null) return FONT_SIZE_DEFAULT_STEP;
    const saved = parseInt(raw, 10);
    if (saved >= 0 && saved < FONT_SIZE_STEPS.length) return saved;
  } catch {
    /* 저장소 사용 불가 → 기본 단계(+2px) */
  }
  return FONT_SIZE_DEFAULT_STEP;
}

export interface UseFontSizeOptions {
  lang?: UiLang;
  storageKey?: string;
  /** 라이브 `opts.exclude` — 기본 제외 목록 뒤에 붙는다 */
  exclude?: string[];
  scopeSelector?: string;
}

export interface FontSizeBadgeState {
  visible: boolean;
  text: string;
}

export interface UseFontSizeResult {
  step: number;
  delta: number;
  label: string;
  badge: FontSizeBadgeState;
  cycle: () => void;
  setStep: (nextStep: number) => void;
  refresh: () => void;
}

export function useFontSize(options: UseFontSizeOptions = {}): UseFontSizeResult {
  const storageKey = options.storageKey ?? FONT_SIZE_STORAGE_KEY;
  const lang = options.lang ?? 'ko';
  const excludeOption = options.exclude ?? FONT_SIZE_EXPRESS_EXCLUDE;
  const scopeSelector = options.scopeSelector ?? '';

  const excludeList = useMemo(
    () => FONT_SIZE_BASE_EXCLUDE.concat(excludeOption),
    // exclude 배열 리터럴이 매 렌더 새로 만들어져도 목록 내용이 같으면 유지
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [excludeOption.join('|')],
  );

  const [step, setStepState] = useState<number>(() => readStoredStep(storageKey));
  const [badge, setBadge] = useState<FontSizeBadgeState>({ visible: false, text: '' });

  const stepRef = useRef(step);
  stepRef.current = step;
  const langRef = useRef(lang);
  langRef.current = lang;
  const excludeRef = useRef(excludeList);
  excludeRef.current = excludeList;
  const badgeElTimerRef = useRef<number | null>(null);

  const getScopeEl = useCallback((): HTMLElement | null => {
    if (!scopeSelector) return document.body;
    return (document.querySelector(scopeSelector) as HTMLElement | null) ?? document.body;
  }, [scopeSelector]);

  // 라이브 apply() 의 updateUI + applyToSubtree
  useLayoutEffect(() => {
    const delta = FONT_SIZE_STEPS[step];
    document.documentElement.style.setProperty('--fs-delta', `${delta}px`);
    document.documentElement.dataset.fsStep = String(step);
    applyFontSizeToSubtree(getScopeEl(), excludeList, delta);
  }, [step, excludeList, getScopeEl]);

  // 라이브 MutationObserver — step > 0 일 때만 새 노드에 rAF 로 재적용
  useEffect(() => {
    const scopeEl = getScopeEl();
    if (!scopeEl || typeof MutationObserver === 'undefined') return undefined;
    let rafScheduled = false;
    let rafId = 0;
    const observer = new MutationObserver(() => {
      if (FONT_SIZE_STEPS[stepRef.current] === 0) return;
      if (rafScheduled) return;
      rafScheduled = true;
      rafId = requestAnimationFrame(() => {
        rafScheduled = false;
        applyFontSizeToSubtree(scopeEl, excludeRef.current, FONT_SIZE_STEPS[stepRef.current]);
      });
    });
    observer.observe(scopeEl, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [getScopeEl]);

  useEffect(
    () => () => {
      if (badgeElTimerRef.current !== null) window.clearTimeout(badgeElTimerRef.current);
    },
    [],
  );

  const flashBadge = useCallback((delta: number) => {
    setBadge({ visible: true, text: fontSizeBadgeText(delta, langRef.current) });
    if (badgeElTimerRef.current !== null) window.clearTimeout(badgeElTimerRef.current);
    badgeElTimerRef.current = window.setTimeout(() => {
      badgeElTimerRef.current = null;
      setBadge((prev) => ({ ...prev, visible: false }));
    }, 1300);
  }, []);

  const setStep = useCallback(
    (nextStep: number) => {
      if (nextStep >= 0 && nextStep < FONT_SIZE_STEPS.length) {
        stepRef.current = nextStep;
        try {
          localStorage.setItem(storageKey, String(nextStep));
        } catch {
          /* 저장소 사용 불가 → 현재 세션만 적용 */
        }
        setStepState(nextStep);
      }
    },
    [storageKey],
  );

  const cycle = useCallback(() => {
    const next = (stepRef.current + 1) % FONT_SIZE_STEPS.length;
    setStep(next);
    flashBadge(FONT_SIZE_STEPS[next]);
  }, [flashBadge, setStep]);

  const refresh = useCallback(() => {
    applyFontSizeToSubtree(getScopeEl(), excludeRef.current, FONT_SIZE_STEPS[stepRef.current]);
  }, [getScopeEl]);

  const delta = FONT_SIZE_STEPS[step];

  return {
    step,
    delta,
    label: fontSizeLabel(delta, lang),
    badge,
    cycle,
    setStep,
    refresh,
  };
}
