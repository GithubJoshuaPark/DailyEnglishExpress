import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles/daily-express.css';
// Step 4 — 라이브 공통 스크립트가 런타임에 주입하던 스타일을 같은 순서로 import 한다.
import './styles/font-size.css';
import './styles/prj-btn.css';
import './styles/font-select.css';
// PR #11 — 📲 앱 설치 안내 공용 바텀시트(PwaInstallSheet). font-select.css 다음에 import 해 .fs-backdrop 규칙을 덮는다.
import './styles/pwa-install.css';

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('#root element not found in index.html');
}

createRoot(rootElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Step 5 — Service Worker(public/sw.js → dist/sw.js)를 Vite base 경로 기준으로 등록한다.
// 라이브 `js/daily-express-ui-init.js` 가 하던 `serviceWorker.register('./sw.js')` 와 같은 조건
// (https 또는 localhost/127.0.0.1 에서만)이다. 실패는 조용히 무시한다.
if (
  'serviceWorker' in navigator &&
  (location.protocol === 'https:' ||
    location.hostname === 'localhost' ||
    location.hostname === '127.0.0.1')
) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register(`${import.meta.env.BASE_URL}sw.js`)
      .catch(() => {
        /* 등록 실패(사설 브라우징·권한 등)는 앱 동작에 영향을 주지 않는다 */
      });
  });
}
