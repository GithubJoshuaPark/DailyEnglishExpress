import { useCallback, useLayoutEffect, useState } from 'react';

/**
 * FontSelect — 글씨체 선택 훅 (라이브 `assets/font-select.js` 이관, 2026-12-20 Step 4)
 *
 *  라이브와 같은 것:
 *   - `localStorage` 키 `daily-express:font-v1` · 기본 글씨체 `gaegu`(개구쟁이)
 *   - CSS 변수 `--app-font`(font-family) · `--font-scale`(scale)
 *   - 글씨체 7종 목록(이름·설명·family·previewFamily·scale)과 Google Fonts URL
 *   - 시트는 `FontSelectModal` 컴포넌트, 스타일·@font-face 는 `src/styles/font-select.css`
 */

export const FONT_SELECT_STORAGE_KEY = 'daily-express:font-v1';
export const FONT_SELECT_DEFAULT_ID = 'gaegu';
export const FONT_SELECT_CSS_VAR = '--app-font';
export const FONT_SELECT_SCALE_VAR = '--font-scale';
/** PR #20 — 손글씨체 6종 활성 시 `html[data-handwriting="1"]` 로 앱 전체 기본 Bold(700) + 합성 굵게 */
export const FONT_SELECT_HANDWRITING_ATTR = 'data-handwriting';
export const FONT_SELECT_HANDWRITING_IDS = [
  'gaegu',
  'hi-melody',
  'gamja',
  'nanum-pen',
  'ryuryu',
  'kyobo2022',
] as const;
export const FONT_SELECT_GOOGLE_FONTS_URL =
  'https://fonts.googleapis.com/css2?family=Gaegu:wght@400;700&family=Gamja+Flower&family=Hi+Melody&family=Nanum+Pen+Script&display=swap';

export interface FontOption {
  id: string;
  /** 한국어 기본 표시 이름(폴백) */
  name: string;
  /** 한국어 기본 설명(폴백) */
  desc: string;
  /** i18n 표시 이름 키 (PR #17 — UI 언어별 현지화, 폰트 선택·저장 id 는 그대로) */
  nameKey: string;
  /** i18n 표시 설명 키 */
  descKey: string;
  family: string;
  previewFamily: string;
  scale: number;
}

export const FONT_SELECT_FONTS: FontOption[] = [
  {
    id: 'ryuryu',
    name: '온글잎 류류체',
    desc: '연필로 사각사각 적은 따뜻한 손글씨',
    nameKey: 'fontNameRyuryu',
    descKey: 'fontDescRyuryu',
    family: "'OngleipRyuryu', 'Pretendard', -apple-system, var(--cjk-fallback, 'Noto Sans SC', sans-serif)",
    previewFamily: "'OngleipRyuryu', sans-serif",
    scale: 1.08,
  },
  {
    id: 'kyobo2022',
    name: '교보 손글씨 김혜남',
    desc: '또렷한 볼펜 손편지 느낌 (완성형)',
    nameKey: 'fontNameKyobo',
    descKey: 'fontDescKyobo',
    family: "'KyoboHandwriting2022khn', 'Pretendard', -apple-system, var(--cjk-fallback, 'Noto Sans SC', sans-serif)",
    previewFamily: "'KyoboHandwriting2022khn', sans-serif",
    scale: 1.02,
  },
  {
    id: 'nanum-pen',
    name: '나눔손글씨 펜',
    desc: '가는 펜 다이어리의 정석',
    nameKey: 'fontNameNanumPen',
    descKey: 'fontDescNanumPen',
    family: "'Nanum Pen Script', 'Pretendard', -apple-system, var(--cjk-fallback, 'Noto Sans SC', sans-serif)",
    previewFamily: "'Nanum Pen Script', sans-serif",
    scale: 1.16,
  },
  {
    id: 'gaegu',
    name: '개구쟁이',
    desc: '동글동글 친근한 연필 노트',
    nameKey: 'fontNameGaegu',
    descKey: 'fontDescGaegu',
    family: "'Gaegu', 'Pretendard', -apple-system, var(--cjk-fallback, 'Noto Sans SC', sans-serif)",
    previewFamily: "'Gaegu', sans-serif",
    scale: 1.08,
  },
  {
    id: 'hi-melody',
    name: '하이멜로디',
    desc: '여백이 넉넉한 가벼운 손글씨',
    nameKey: 'fontNameHiMelody',
    descKey: 'fontDescHiMelody',
    family: "'Hi Melody', 'Pretendard', -apple-system, var(--cjk-fallback, 'Noto Sans SC', sans-serif)",
    previewFamily: "'Hi Melody', sans-serif",
    scale: 1.12,
  },
  {
    id: 'gamja',
    name: '감자꽃',
    desc: '귀엽고 자연스러운 손글씨',
    nameKey: 'fontNameGamja',
    descKey: 'fontDescGamja',
    family: "'Gamja Flower', 'Pretendard', -apple-system, var(--cjk-fallback, 'Noto Sans SC', sans-serif)",
    previewFamily: "'Gamja Flower', sans-serif",
    scale: 1.08,
  },
  {
    id: 'system',
    name: '기본 정자체',
    desc: '깔끔한 산세리프 고딕',
    nameKey: 'fontNameSystem',
    descKey: 'fontDescSystem',
    family: "'Pretendard', -apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', 'Noto Sans KR', var(--cjk-fallback, 'Noto Sans SC', sans-serif)",
    previewFamily: "'Pretendard', -apple-system, sans-serif",
    scale: 1.0,
  },
];

/** 표시 이름 현지화 — UI 언어 i18n 값이 있으면 그것을, 없으면 한국어 기본 이름을 쓴다 (PR #17) */
export function fontDisplayName(font: FontOption, t: (key: string) => string): string {
  const localized = t(font.nameKey);
  return localized && localized !== font.nameKey ? localized : font.name;
}

/** 표시 설명 현지화 — UI 언어 i18n 값이 있으면 그것을, 없으면 한국어 기본 설명을 쓴다 (PR #17) */
export function fontDisplayDesc(font: FontOption, t: (key: string) => string): string {
  const localized = t(font.descKey);
  return localized && localized !== font.descKey ? localized : font.desc;
}

/** 손글씨체 여부 — `system`(기본 정자체)만 제외한 등록 손글씨 6종 */
export function isHandwritingFont(id: string | null | undefined): boolean {
  return (FONT_SELECT_HANDWRITING_IDS as readonly string[]).includes(id ?? '');
}

/** 라이브 findFont — 없는 id 는 FONTS[0](온글잎 류류체) 로 떨어진다 */
export function findFont(id: string | null | undefined): FontOption {
  for (let i = 0; i < FONT_SELECT_FONTS.length; i++) {
    if (FONT_SELECT_FONTS[i].id === id) return FONT_SELECT_FONTS[i];
  }
  return FONT_SELECT_FONTS[0];
}

let fontAssetsInjected = false;

/** 라이브 FontSelect.injectAssets — Google Fonts 스타일시트 한 번 주입 */
export function injectFontSelectAssets(): void {
  if (fontAssetsInjected || typeof document === 'undefined') return;
  fontAssetsInjected = true;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = FONT_SELECT_GOOGLE_FONTS_URL;
  link.setAttribute('data-font-select', '1');
  document.head.appendChild(link);
}

function readInitialFontId(storageKey: string, defaultFontId: string): string {
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved) return findFont(saved).id;
  } catch {
    /* 저장소 사용 불가 → 기본 글씨체 */
  }
  return findFont(defaultFontId).id;
}

export interface UseFontSelectOptions {
  storageKey?: string;
  defaultFontId?: string;
  cssVar?: string;
  scaleVar?: string;
}

export interface UseFontSelectResult {
  fonts: FontOption[];
  fontId: string;
  currentFont: FontOption;
  open: boolean;
  openPicker: () => void;
  closePicker: () => void;
  applyFont: (id: string) => void;
}

export function useFontSelect(options: UseFontSelectOptions = {}): UseFontSelectResult {
  const storageKey = options.storageKey ?? FONT_SELECT_STORAGE_KEY;
  const defaultFontId = options.defaultFontId ?? FONT_SELECT_DEFAULT_ID;
  const cssVar = options.cssVar ?? FONT_SELECT_CSS_VAR;
  const scaleVar = options.scaleVar ?? FONT_SELECT_SCALE_VAR;

  const [fontId, setFontId] = useState<string>(() => readInitialFontId(storageKey, defaultFontId));
  const [open, setOpen] = useState(false);

  useLayoutEffect(() => {
    injectFontSelectAssets();
  }, []);

  // 라이브 apply(currentId, false) 와 같은 시점(첫 페인트 전)에 CSS 변수를 심는다.
  // PR #20 — 손글씨체 6종이면 `html[data-handwriting="1"]` 로 앱 전체 기본 Bold(700),
  // `system`(기본 정자체)이면 속성을 제거해 본문은 원래 400/600/700/800 위계를 유지한다.
  useLayoutEffect(() => {
    const font = findFont(fontId);
    const root = document.documentElement;
    root.style.setProperty(cssVar, font.family);
    root.style.setProperty(scaleVar, String(font.scale || 1));
    if (isHandwritingFont(font.id)) {
      root.setAttribute(FONT_SELECT_HANDWRITING_ATTR, '1');
    } else {
      root.removeAttribute(FONT_SELECT_HANDWRITING_ATTR);
    }
  }, [fontId, cssVar, scaleVar]);

  const openPicker = useCallback(() => setOpen(true), []);
  const closePicker = useCallback(() => setOpen(false), []);

  const applyFont = useCallback(
    (id: string) => {
      const font = findFont(id);
      setFontId(font.id);
      try {
        localStorage.setItem(storageKey, font.id);
      } catch {
        /* 저장소 사용 불가 → 현재 세션만 적용 */
      }
      setOpen(false);
    },
    [storageKey],
  );

  return {
    fonts: FONT_SELECT_FONTS,
    fontId,
    currentFont: findFont(fontId),
    open,
    openPicker,
    closePicker,
    applyFont,
  };
}
