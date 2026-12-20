import { useCallback, useEffect, useState } from 'react';
import { STORAGE_KEYS } from '../config/decks';
import type { ThemeMode } from '../types/express';

/**
 * 테마 훅 — 라이브 `js/daily-express-app.js` `initTheme()` · `applyTheme()` 와 100% 호환.
 *
 *   1) 저장값: `english-expressions-practice:theme` (`"light"` | `"dark"`)
 *      · 첫 페인트 스크립트가 읽는 레거시 `de_theme` 는 읽기만 한다(라이브는 쓰지 않음).
 *   2) 저장값이 없으면 `prefers-color-scheme: dark` 를 따른다.
 *   3) `<html data-theme>` 속성 + `meta[name="theme-color"]` 동기화.
 */

export const THEME_STORAGE_KEY = STORAGE_KEYS.theme;
export const THEME_COLOR_LIGHT = '#f6f7f9';
export const THEME_COLOR_DARK = '#0f1218';

function isThemeMode(value: unknown): value is ThemeMode {
  return value === 'light' || value === 'dark';
}

export function readStoredTheme(): ThemeMode | null {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (isThemeMode(saved)) return saved;
    const legacy = localStorage.getItem(STORAGE_KEYS.legacyTheme);
    if (isThemeMode(legacy)) return legacy;
  } catch {
    /* 저장소 접근 불가 → 시스템 테마 */
  }
  return null;
}

function systemTheme(): ThemeMode {
  try {
    if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-color-scheme: dark)').matches) {
      return 'dark';
    }
  } catch {
    /* matchMedia 미지원 → 라이트 */
  }
  return 'light';
}

function initialTheme(): ThemeMode {
  const attr = document.documentElement.getAttribute('data-theme');
  if (isThemeMode(attr)) return attr;
  return readStoredTheme() ?? systemTheme();
}

function applyThemeToDocument(theme: ThemeMode): void {
  document.documentElement.setAttribute('data-theme', theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'dark' ? THEME_COLOR_DARK : THEME_COLOR_LIGHT);
}

export interface UseThemeResult {
  theme: ThemeMode;
  isDark: boolean;
  setTheme: (next: ThemeMode) => void;
  toggleTheme: () => void;
}

export function useTheme(): UseThemeResult {
  const [theme, setThemeState] = useState<ThemeMode>(initialTheme);

  const setTheme = useCallback((next: ThemeMode) => {
    const normalized: ThemeMode = next === 'dark' ? 'dark' : 'light';
    applyThemeToDocument(normalized);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, normalized);
    } catch {
      /* 저장소 사용 불가 → 현재 세션만 적용 */
    }
    setThemeState(normalized);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(theme === 'dark' ? 'light' : 'dark');
  }, [theme, setTheme]);

  // 라이브 `applyTheme()` 처럼 첫 렌더에도 `<html data-theme>` · theme-color meta 를 맞춘다.
  useEffect(() => {
    applyThemeToDocument(theme);
  }, [theme]);

  return { theme, isDark: theme === 'dark', setTheme, toggleTheme };
}
