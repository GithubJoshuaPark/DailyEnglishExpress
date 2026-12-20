import { useEffect, useState } from 'react';

/**
 * 앱 내 2단 스플래시(`#pwaSplash`) — 라이브 `index.html` 마크업과
 * `js/daily-express-ui-init.js`(2800ms 폴백) · `js/daily-express-app.js`(부팅 후 680ms 시점 페이드아웃)을
 * 그대로 옮긴 컴포넌트. 부팅 완료 시각은 모듈 로드 시점(`__pwaSplashAt` 과 동일)부터 잰다.
 * 스타일은 `src/styles/daily-express.css` 의 `.pwa-splash*` 규칙과 `public/icon-192.png`.
 */

const PWA_SPLASH_AT = Date.now();
const SPLASH_DISMISS_MS = 680;
const SPLASH_REMOVE_MS = 380;
const SPLASH_FALLBACK_MS = 2800;

export function PwaSplash() {
  const [hidden, setHidden] = useState(false);
  const [removed, setRemoved] = useState(false);

  useEffect(() => {
    window.__pwaSplashAt = PWA_SPLASH_AT;
    let isHidden = false;
    let removeTimer: number | undefined;
    const hide = () => {
      if (isHidden) return;
      isHidden = true;
      setHidden(true);
      removeTimer = window.setTimeout(() => setRemoved(true), SPLASH_REMOVE_MS);
    };
    const elapsed = Date.now() - PWA_SPLASH_AT;
    const waitMs = Math.max(0, SPLASH_DISMISS_MS - elapsed);
    const fallbackMs = Math.max(0, SPLASH_FALLBACK_MS - elapsed);
    const hideTimer = window.setTimeout(hide, waitMs);
    const fallbackTimer = window.setTimeout(hide, fallbackMs);
    return () => {
      window.clearTimeout(hideTimer);
      window.clearTimeout(fallbackTimer);
      if (removeTimer !== undefined) window.clearTimeout(removeTimer);
    };
  }, []);

  if (removed) return null;

  return (
    <div id="pwaSplash" className={`pwa-splash${hidden ? ' is-hidden' : ''}`} aria-hidden="true">
      <div className="pwa-splash-stage">
        <div className="pwa-splash-ring"></div>
        <div className="pwa-splash-ring r2"></div>
        <img
          className="pwa-splash-icon"
          src={`${import.meta.env.BASE_URL}icon-192.png`}
          alt="Daily Express"
          width={96}
          height={96}
        />
      </div>
      <div className="pwa-splash-title">Daily Express</div>
      <div className="pwa-splash-dots">
        <span></span>
        <span></span>
        <span></span>
      </div>
    </div>
  );
}
