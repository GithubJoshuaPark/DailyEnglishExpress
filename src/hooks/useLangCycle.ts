import { useCallback, useEffect, useState } from 'react';
import { STORAGE_KEYS } from '../config/decks';
import type { UiLang } from '../types/express';

/**
 * UI 언어 3순환 토글 훅 (`한 → En → 日 → 한`) — 라이브 `setLanguage()` · `#menuLangPills` 호환.
 *
 *   1) 저장 키: `english-expressions-practice:lang` (`"ko"` | `"en"` | `"ja"`)
 *   2) 초기값 우선순위: `?lang=` 쿼리 → 저장값 → `navigator.language` → `ko`
 *   3) `<html lang>` 동기화. 학습 덱(trackId)과는 무관하다.
 */

export const LANG_STORAGE_KEY = STORAGE_KEYS.lang;
export const CYCLE_LANGS: readonly UiLang[] = ['ko', 'en', 'ja'] as const;

export const LANG_META: Record<UiLang, { short: string; name: string }> = {
  ko: { short: '한', name: '한국어' },
  en: { short: 'En', name: 'English' },
  ja: { short: '日', name: '日本語' },
};

function isUiLang(value: unknown): value is UiLang {
  return value === 'ko' || value === 'en' || value === 'ja';
}

export function resolveInitialLang(): UiLang {
  try {
    const q = new URLSearchParams(window.location.search).get('lang');
    if (isUiLang(q)) return q;
  } catch {
    /* URL 접근 불가 */
  }
  try {
    const saved = localStorage.getItem(LANG_STORAGE_KEY);
    if (isUiLang(saved)) return saved;
  } catch {
    /* 저장소 접근 불가 */
  }
  try {
    const nav = (navigator.language || '').toLowerCase();
    if (nav.startsWith('ja')) return 'ja';
    if (nav.startsWith('en')) return 'en';
  } catch {
    /* navigator 접근 불가 */
  }
  return 'ko';
}

export function nextLangOf(lang: UiLang): UiLang {
  const idx = CYCLE_LANGS.indexOf(lang);
  return CYCLE_LANGS[(idx + 1) % CYCLE_LANGS.length];
}

export interface UseLangCycleResult {
  lang: UiLang;
  /** 다음 순환 값 (ko → en → ja → ko) */
  nextLang: UiLang;
  /** 특정 언어로 설정. persist=false 면 저장하지 않는다(라이브 setLanguage(lang, false) 호환). */
  setLang: (next: UiLang, persist?: boolean) => void;
  /** ko → en → ja → ko 순환 */
  cycleLang: () => void;
}

export function useLangCycle(): UseLangCycleResult {
  const [lang, setLangState] = useState<UiLang>(resolveInitialLang);

  const setLang = useCallback((next: UiLang, persist = true) => {
    const normalized: UiLang = isUiLang(next) ? next : 'ko';
    setLangState(normalized);
    document.documentElement.lang = normalized;
    if (persist) {
      try {
        localStorage.setItem(LANG_STORAGE_KEY, normalized);
      } catch {
        /* 저장소 사용 불가 → 현재 세션만 적용 */
      }
    }
  }, []);

  const cycleLang = useCallback(() => {
    setLangState((prev) => {
      const next = nextLangOf(prev);
      document.documentElement.lang = next;
      try {
        localStorage.setItem(LANG_STORAGE_KEY, next);
      } catch {
        /* 저장소 사용 불가 → 현재 세션만 적용 */
      }
      return next;
    });
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  return { lang, nextLang: nextLangOf(lang), setLang, cycleLang };
}
