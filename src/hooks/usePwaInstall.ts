import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * usePwaInstall — 📲 앱 설치(홈 화면 추가) 안내 시트 + 전역 `beforeinstallprompt` 캡처 (Daily Express PR #11)
 *
 *  - 세 줄 일기 PR #19의 공용 `PwaInstallSheet` 를 더보기 메뉴(`#moreMenu` → `#menuPwaInstall`, `data-testid="more-pwa-install"`)에서 연다.
 *  - Chromium 계열 브라우저가 원클릭 설치를 제안하면(`beforeinstallprompt`) `preventDefault()`로 기본 배너를 막고
 *    이벤트를 저장해 두었다가, 시트의 `📲 지금 바로 홈 화면에 추가하기` 버튼(`#pwa-native-install`)에서 `prompt()` 를 실행한다.
 *  - `beforeinstallprompt` 는 한 번만 `prompt()` 할 수 있어 사용한 뒤 비우고, `appinstalled` 이벤트가 오면 저장한 프롬프트도 비운다.
 *  - `isPwaInstallOpen` 상태는 `MoreSheet` 에서 시트를 닫고(`setMoreOpen(false)`) 여는 흐름과 함께 App 이 소유한다.
 */

/** `beforeinstallprompt` 이벤트 — 표준 TS DOM 타입에 없어 직접 정의한다 (세 줄 일기 PR #19 와 동일). */
export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice?: Promise<{ outcome: 'accepted' | 'dismissed'; platform?: string }>;
}

/** 원클릭 설치(`promptNativeInstall`) 결과. */
export type PwaInstallOutcome = 'accepted' | 'dismissed' | 'unavailable';

export interface UsePwaInstallResult {
  /** 📲 앱 설치 안내 시트 열림 여부 */
  isPwaInstallOpen: boolean;
  openPwaInstall: () => void;
  closePwaInstall: () => void;
  /** beforeinstallprompt 캡처됨 — 브라우저 원클릭 설치가 가능한 상태 */
  canNativeInstall: boolean;
  deferredPrompt: BeforeInstallPromptEvent | null;
  /** 캡처한 beforeinstallprompt 를 실행 — 'accepted' | 'dismissed' | 'unavailable' */
  promptNativeInstall: () => Promise<PwaInstallOutcome>;
}

export function usePwaInstall(): UsePwaInstallResult {
  const [isPwaInstallOpen, setIsPwaInstallOpen] = useState(false);
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [canNativeInstall, setCanNativeInstall] = useState(false);
  const deferredPromptRef = useRef<BeforeInstallPromptEvent | null>(null);

  const openPwaInstall = useCallback(() => setIsPwaInstallOpen(true), []);
  const closePwaInstall = useCallback(() => setIsPwaInstallOpen(false), []);

  // 전역 beforeinstallprompt 캡처 — Chromium 계열이 원클릭 설치를 제안하면 저장해 둔다 (PR #11)
  useEffect(() => {
    const onBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      const bip = event as BeforeInstallPromptEvent;
      deferredPromptRef.current = bip;
      setDeferredPrompt(bip);
      setCanNativeInstall(true);
    };
    const onAppInstalled = () => {
      deferredPromptRef.current = null;
      setDeferredPrompt(null);
      setCanNativeInstall(false);
    };
    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  const promptNativeInstall = useCallback(async (): Promise<PwaInstallOutcome> => {
    const ev = deferredPromptRef.current;
    if (!ev || typeof ev.prompt !== 'function') return 'unavailable';
    try {
      await ev.prompt();
      const choice = ev.userChoice ? await ev.userChoice : null;
      // beforeinstallprompt 이벤트는 한 번만 prompt() 할 수 있다 — 사용한 뒤 비운다.
      deferredPromptRef.current = null;
      setDeferredPrompt(null);
      setCanNativeInstall(false);
      return choice && choice.outcome === 'accepted' ? 'accepted' : 'dismissed';
    } catch {
      return 'unavailable';
    }
  }, []);

  return {
    isPwaInstallOpen,
    openPwaInstall,
    closePwaInstall,
    canNativeInstall,
    deferredPrompt,
    promptNativeInstall,
  };
}
