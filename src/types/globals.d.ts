import type {
  DeFirebaseDataApi,
  DeFirebaseMediaApi,
  FontSelectApi,
  PickleFontSizeApi,
  PickleLangToggleApi,
  PickleLangToggleCtrl,
  PrjBtnStyleApi,
  RtdbI18nStaticApi,
} from './express';

/**
 * 라이브 바닐라 앱의 `assets/*.js` · `js/daily-express-ui-init.js` 가 `window` 에 붙이는 전역.
 * Step 5까지 라이브 엔트리(`index.html`)와 병행하므로, 공통 스크립트와 선택적으로 공존할 수 있게 타입만 선언한다.
 *
 *  - `assets/firebase-data-cache.js`  → `window.DeFirebaseData` · `window.FirebaseDataCache`
 *  - `assets/firebase-media-cache.js` → `window.DeFirebaseMedia` · `window.FirebaseMediaCache`
 *  - `assets/rtdb-i18n.js`            → `window.RtdbI18n`
 *  - `assets/lang-cycle-toggle.js`    → `window.PickleLangToggle`
 *  - `assets/font-size-toggle.js`     → `window.PickleFontSize`
 *  - `assets/prj-btn-style.js`        → `window.PrjBtnStyle`
 *  - `assets/font-select.js`          → `window.FontSelect`
 */
declare global {
  interface Window {
    DeFirebaseData?: DeFirebaseDataApi;
    FirebaseDataCache?: DeFirebaseDataApi;
    DeFirebaseMedia?: DeFirebaseMediaApi;
    FirebaseMediaCache?: DeFirebaseMediaApi;
    RtdbI18n?: RtdbI18nStaticApi;
    PickleLangToggle?: PickleLangToggleApi;
    PickleFontSize?: PickleFontSizeApi;
    PrjBtnStyle?: PrjBtnStyleApi;
    FontSelect?: FontSelectApi;
    pklLangCtrl?: PickleLangToggleCtrl | null;
    pklFontSizeCtrl?: unknown;
    __deI18n?: unknown;
    __deBooted?: boolean;
    __pwaSplashAt?: number;
    webkitAudioContext?: typeof AudioContext;
  }
}

export {};
