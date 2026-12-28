# 00 · 디자인·UI 전역규칙 (Daily Express)

> **이 문서의 성격**: 반드시 지켜야 할 **규칙(MUST / MUST NOT)** 체크리스트다.
> 화면 구조·DOM ID·저장소 키·스키마 같은 **사실**은 [`../../AGENTS.md`](../../AGENTS.md), 실행 순서는 `.agents/skills/`를 본다.
> 적용 시점: `index.html`·`src/**`(컴포넌트·훅·스타일)·`public/sw.js`·`public/` 자산·아이콘·OG·카드·문구를 만들거나 고칠 때 **항상**. (React 19 + Vite 6 + TypeScript 5.7 · 2026-12-20 Step 5 라이브 전환 완료. `data/expressions.json`·`data/daily-english-express_i18n.json` 이 데이터 정본이며 `build.py`는 점검만 한다.)

---

## 1. 최상위 디자인 원칙 (2026-12-19 확정 — 전 프로젝트 공통)

- [ ] **극단적 UI를 추구한다.** 첫 화면에는 핵심 콘텐츠(카드 1장)와 주요 행동 하나만. 보조 기능(퀴즈·지식맵·회고·PDF·초기화 등)은 `··· 더보기`(`#moreMenu`)와 시트에 접는다.
- [ ] **중복·반복을 지양한다.** 같은 기능·같은 목적지·같은 설정을 두 곳에 두지 않는다. 상단 바에는 좌측 `[ EN | JP | CH ]` 세그먼트(PR #60)와 우측 `🔍 · ···`만 둔다(예전 상단의 글자 크기·언어 버튼은 더보기로 이동, 좋아요 필터 칩은 PR #59 제거 → 찾아보기 안에서 토글, 덱 전환 버튼은 PR #60 하단 독에서 제거 → 상단 세그먼트).
- [ ] **모든 요소에 명확한 존재·기능의 이유와 설명력이 있어야 한다.** 왜 이 요소가 이 화면에 있는지 한 문장으로 못 답하면 넣지 않는다.
- [ ] **심미적 아름다움도 함께 추구한다.** 투명 유리·부드러운 파동·정돈된 여백은 유지하되 정보의 층을 걷어낸다.
- [ ] **단계적 원자적 개발**: 수정 전 원인 분석과 단계 표. "n차 마감"은 그 시점을 버전으로 확정.

---

## 2. 화면 구조 불변식

- [ ] **상단 바(`.topbar`)**: 좌측 3단 세그먼트(`#brandLabel` · `#deckTab-en`/`#deckTab-ja`/`#deckTab-zh` · `[ EN 167 | JP 316 | CH 54 ]`, PR #60) + 우측 `hudSearchBtn` · `moreBtn` 2버튼(PR #59 — `hudFilterLiked` 제거). 390px에서 한 줄·가로 넘침·줄바꿈 0, 카운트는 `counts[deck]` 동적. 활성 탭=`--deck-pill-bg`/`--deck-pill-fg` 필, 비활성=`--deck-tab-idle` 회색 톤. 글씨체·글자 크기·언어·테마·퀴즈 등은 전부 `#moreMenu` 안에 둔다.
- [ ] **플래시카드**: 카드 1장 + 하단 도크 **단일 유리 알약 캡슐** `.dock-capsule`(`[←] 🔊 문장 🔊 예문 [×0.7 | ×1 | ×1.2] [→]` · `#btnPrev`, `#dockSentenceBtn`, `#dockExampleBtn`, `.dock-speed-opt`, `#btnNext` · PR #62 — `.dock-meta`·`primaryBtn`·`dockListenBtn` 제거). **초슬림 밴드**(상단 36px / 하단 30px/`← 뒤로` 22px)와 **상하 간격 대칭 8px**(`.card-scene` `padding: 8px 0 2px` + `.bottom-dock` `padding-top: 6px`)를 깨지 않는다. 좋아요 `♥`·암송 `✓` 26px 버튼은 카드 하단 좌·우 모서리(하단 밴드 바로 위 · 앞·뒷면 동일 · `#cardBottomActionsFront`/`#cardBottomActionsBack` · PR #61)에 두고, 상단 헤더 36px 밴드는 `본 것`/`암송` 진행 막대 2행이 전체 폭을 쓴다(PR #61). 버튼은 `no-flip` + `stopPropagation`(클릭 시 카드 플립 0).
- [ ] **선택지는 순환토글 우선**: 학습 덱은 상단 `EN · JP · CH` 세그먼트 탭(PR #60)과 더보기 `#menuStudyLangToggleBtn` 순환(PR #19 배지), 찾아보기 언어 범위는 **4단 알약 세그먼트** `[ 전체 | English | 日本語 | 中文 ]`(PR #64 — `#sheetBrowseFilterRow` `role="tablist"` · `#browseScopeTab-all|en|ja|zh` `role="tab"` · 활성 칩 = 현재 덱 `--accent` + `--on-accent` · 390px 한 줄), 지식맵 범례(전체→미학습→본 것), 지식맵 노드 범위, 테마, 찾아보기 좋아요 필터(`#sheetFilterLikedBtn`)는 버튼 나열 대신 순환/토글로 동작한다. 상태는 라벨·`aria-pressed`/`aria-selected`·`.active`/`.is-selected`/`.is-muted`로 즉시 보여야 한다.
- [ ] **선택지를 한 번에 나열해 고르게 하지 않는다** — 버튼 하나를 먼저 두고, 누른 뒤에 갈래를 보여 준다.
- [ ] **카운트는 하드코딩하지 않는다.** 표현 수·MP3 수·seen/known 수는 항상 `deckItems.length`·저장 배열에서 계산한다. 아이콘·OG 썸네일에 숫자(135·42·431 등)를 넣지 않는다.
- [ ] **출처는 항상 보이게**: 모든 카드 뒷면 하단 `#backSource`에 `source`를 표시한다(겸손한 출처 표기). 출처가 빠진 카드를 만들지 않는다.
- [ ] 새 기능의 자리는 ① `#moreMenu`의 `.menu-item` ② 카드 뒷면 섹션 ③ 해당 시트 — 상단 바·도크를 늘리지 않는다.

---

## 3. 모바일 390×844 우선 · 터치

- [ ] **390×844 세로 화면에서 먼저** 확인한다. 가로 넘침 0px, 카드·시트 잘림·겹침 0건.
- [ ] `viewport`(`maximum-scale=1.0, user-scalable=no, viewport-fit=cover`), `touch-action: manipulation`, 전역 `user-select: none`(예문 복사·입력 예외) 유지.
- [ ] 터치 타깃 최소 44×44px 수준. 스와이프(`btnPrev/btnNext` 대체)는 오작동 없는 임계값 유지.
- [ ] `env(safe-area-inset-*)`로 홈 인디케이터·노치 회피.

---

## 4. 화이트 기본 · 다크 모드 · 폰트

- [ ] **화이트가 기본**이다. `html[data-theme="dark"]`일 때만 다크. `index.html` `<head>` 인라인 스크립트가 `english-expressions-practice:theme` → 레거시 `de_theme` 순으로 읽어 첫 페인트 전에 `html[data-theme]` 을 설정한다.
- [ ] **강조색은 덱별 동적 포인트 컬러 하나(PR #60)**다: EN 에메랄드 틸(`#0F766E`/`#0D9488` 라이트 · `#2DD4BF`/`#14B8A6` 다크) · JP 사쿠라 로즈(`#BE123C`/`#E11D48` · `#FB7185`/`#F43F5E`) · CH 앰버/테라코타(`#B45309`/`#C2410C` · `#FBBF24`/`#F59E0B`). 모든 색은 `html[data-deck="en|ja|zh"]`의 라이트·다크 CSS 토큰(`--accent`·`--accent-soft`·`--deck-pill-bg/fg`·`--card-dot`·`--back-*`·`--sim-*`·`--status-*-ink` 등)으로만 정의하고 하드코딩하지 않는다. `theme-color` meta는 라이트 `#f6f7f9` / 다크 `#0f1218`. 학습 상태 폰트 컬러(미학습=`--ink` · 본 것=`--status-seen-ink` · 암송=`--status-known-ink`)는 3단계가 한눈에 구분되고 WCAG AA(≥4.5:1)를 만족해야 한다.
- [ ] 새 컴포넌트는 라이트·다크 양쪽 색을 정의한다.

---

## 5. 타이포그래피 · `--app-font` 전면 상속 · CJK

- [ ] 글씨체는 `useFontSelect` + `FontSelectModal`(`src/hooks/useFontSelect.ts` · `src/components/FontSelectModal.tsx`, `storageKey: 'daily-express:font-v1'`, 기본 `gaegu`, `cssVar: '--app-font'`)가 관리한다.
- [ ] **`button`, `input`, `textarea`, `select`, `a`를 포함한 모든 텍스트 요소가 `font-family: inherit` 또는 `var(--app-font, …)`를 상속해야 한다.** iOS Safari에서 버튼·시트 내부가 시스템 서체로 남지 않게 새 요소마다 확인한다.
- [ ] 글자 크기는 `useFontSize` + `FontSizeToggle`/`FontSizeBadge`(`src/hooks/useFontSize.ts` · `src/components/FontSizeToggle.tsx`, `storageKey: 'dee:font-size-step'`, 0/+2/+4/+6px, 저장 값이 없을 때 기본 step 1(+2px), `--fs-delta`)가 `#menuFontSizeSlot`에 마운트되고 `exclude: ['.topbar','.bottom-dock','.btn-listen','.btn-example-listen']`로 동작한다. 더보기 메뉴 `.more-menu`는 `FONT_SIZE_REINCLUDE`로 `.topbar` 제외를 무시하고 스케일하며(`PR #14`), `[data-fs-lock]`·`.pkl-fs-btn`·`.pkl-fs-badge`(Aa 토글·배지, `한/En/日` pills, 덱 `EN/JA` 배지)는 스코프 안에서도 항상 고정한다. 새 텍스트 영역이 스케일에서 빠지지 않았는지 확인.
- [ ] **다국어(i18n) 분리**: UI 언어(`한/En/日`, `#menuLangPills`, `KEY_LANG`)와 학습 콘텐츠(덱 `trackId`·`selected-deck`)는 **완전히 분리**한다. UI 언어를 바꿔도 학습 덱이 바뀌면 안 된다.
- [ ] **CJK 타이포**: 일본어·중국어 본문에 `word-break: keep-all`을 쓰지 않는다 → `word-break: normal; line-break: strict; overflow-wrap: anywhere;`, 길이별 자동 폰트 스케일링(13자↑/22자↑), `Noto Sans JP`/`Noto Sans SC`. CJK 항목은 읽기 `r`을 카드·목록·검색·지식맵·PDF에 표시한다.

---

## 6. 버튼 & `PrjBtnStyle`

- [ ] 모든 버튼·칩·토글은 `usePrjBtnStyle`(`src/hooks/usePrjBtnStyle.ts` · `src/styles/prj-btn.css`)의 투명 에메랄드 유리 스타일(눌림 `.prj-pressed`, 0/90/180ms 3중 물 수제비 파동, Web Audio G5 `783.99Hz` 솔 음)을 유지한다. 새 버튼에 별도 글래스 CSS를 만들지 않는다.
- [ ] `usePrjBtnStyle` 의 `{ selector: 'button', primarySelector: '.btn-primary', soundEnabled }` 옵션을 유지한다. 주요 행동은 `.prj-btn-primary` 하나다(하단 캡슐 PR #62 이후 카드 화면의 주요 행동은 카드 탭·캡슐 `→` 이며 `.btn-primary` 는 퀴즈·카탈로그 재시도 등에 쓴다).
- [ ] `📲 앱 설치 안내` 시트(`PwaInstallSheet` · `.pwa-*`)의 둥근 카드 버튼 `.pwa-close`·`.pwa-tab`·`.pwa-native-btn`·`.pwa-copy-btn` 은 iOS풍 카드로 직접 그리므로 `usePrjBtnStyle` selector 에서 제외한다(PR #11 — 유리 사각형이 덮이지 않게).
- [ ] 사운드는 사용자 제스처 뒤에만. 종이 소리 설정(`#soundToggle`, `english-expressions-practice:page-sound`)을 존중한다.

---

## 7. `🧹 로컬캐시 초기화` 규칙 (사용자 데이터 보존)

- [ ] `#menuClearCache`는 **학습 기록·설정을 남기고 화면 캐시만** 비운다: `caches.keys()` 전부 삭제 → Service Worker 등록 전부 해제 → `?_cb=<timestamp>` 캐시 우회 쿼리로 `location.replace()`.
- [ ] **절대 지우지 않는다**: 모든 `localStorage` 키(§5 — 테마·언어·덱·seen/known/quiz/leitner/likes·`de_expressions_cache_v1`·레거시 `daily-express:expressions-unified-v2`·`de_daily_log_v1`·글씨체·글자 크기·소리)와 IndexedDB `de_audio_cache_v2`(오디오 캐시 · PR #57 에서 v1→v2 · 구 `de_audio_cache_v1` 은 새 DB 첫 open 시 백그라운드 삭제 · 레거시 `dee-audio-db-v1` 포함). 캐시 초기화 버튼을 "초기화/리셋"으로 오해해 `localStorage.clear()`를 넣지 않는다.
- [ ] "본 기록 초기화"(`#resetSeen`)는 별개 기능이다 — 현재 덱의 seen 기록만 지우는 기존 동작을 유지한다.

---

- [ ] **외부 Firebase 요청 격리**: `public/sw.js`(→ `dist/sw.js`)는 같은 오리진만 다루고 `firebasestorage.googleapis.com`·`firestore.googleapis.com`·`www.gstatic.com` 등 외부 요청을 가로채지 않는다.

## 8. 모션 · 접근성

- [ ] 순수 CSS/JS 모션만. `prefers-reduced-motion: reduce`에서는 장식 모션만 줄이고 핵심 피드백(카드 뒤집기·토스트·정답 피드백·축하)은 유지.
- [ ] `@keyframes` 안에서 CSS 변수 `calc()` 조합 금지, 이동은 `translate3d`·WAAPI 우선.
- [ ] 시트/모달은 `role="dialog"`, `aria-modal="true"`, 닫기 버튼, 오버레이 클릭 닫기. 토글은 `aria-pressed`, 토스트는 `role="status" aria-live="polite"`.

---

## 9. UI 변경 커밋 전 체크리스트 (복사해 사용)

```text
- [ ] 1. 첫 화면이 카드 1장 + 주요 행동 하나인가? 새 요소가 상단 바/도크를 늘리지 않았는가?
- [ ] 2. 새 요소의 존재 이유를 한 문장으로 설명할 수 있는가? 기존 요소와 중복되지 않는가?
- [ ] 3. 선택지가 3개 이상이면 순환토글로 접었는가?
- [ ] 4. 390×844 라이트·다크에서 가로 넘침 0px · 잘림 0 · 카드 밴드 36/30px · 상하 간격 8px · 카드 하단 `♥`(좌)·`✓`(우) 배치·진행 막대 전체 폭(PR #61)인가?
- [ ] 5. 새 버튼/입력/시트가 PrjBtnStyle(.prj-btn)과 --app-font 상속(font-family: inherit)을 따르는가?
- [ ] 6. FontSelect(daily-express:font-v1)·PickleFontSize(dee:font-size-step)가 새 영역에 적용되는가?
- [ ] 7. UI 언어(한/En/日)와 학습 덱(trackId)이 섞이지 않는가? 새 문구가 `data/daily-english-express_i18n.json`의 ko/en/ja 3개 언어에 모두 있는가? (validate_i18n.py PASS · `--bump --deploy --verify`로 RTDB 반영)
- [ ] 8. 일본어 본문에 keep-all이 없고 읽기 r과 Noto Sans JP가 적용되는가?
- [ ] 9. 카드 뒷면에 출처(#backSource)가 보이는가? 숫자를 아이콘·문구에 하드코딩하지 않았는가?
- [ ] 10. 🧹 로컬캐시 초기화가 localStorage·IndexedDB를 지우지 않는가?
- [ ] 11. data/ 정본(표현·i18n)을 바꿨다면 `python3 build.py`(데이터 점검)와 `validate_deck.py`·`validate_i18n.py` 가 통과하는가? (앱 소스는 `index.html`·`src/**`·`public/sw.js` 를 직접 편집)
- [ ] 12. public/sw.js — 새 정적 자산을 `CORE_ASSETS` 에 넣었는가? (`CACHE_NAME` 은 빌드 시 `daily-express-sw-YYYYMMDD-HHmmss-shortSha` 자동 주입 — 수동 범프 불필요)
- [ ] 13. verify-mobile-390 스킬(콘솔 에러 0 · 넘침 0px · 스크린샷)을 통과했는가?
- [ ] 14. 듣기 속도 팝오버(`.listen-speed-popover` · `x0.7·x1.0·x1.2`, `x1.0` 기본 강조)를 새로 만들거나 고쳤다면: 버튼 위 8px·`no-flip`+`stopPropagation`·한 번에 하나·바깥 포인터/Esc/플립/이동 닫힘·비-1.0 배지(`.listen-speed-badge`)·라이트/다크·390px 잘림 0을 확인했는가? (`ListenSpeedButton.tsx`)
- [ ] 15. 📲 앱 설치 안내 시트(`PwaInstallSheet` · `#pwaInstallBackdrop`)를 새로 만들거나 고쳤다면: 더보기 `📲 앱 설치 안내`(`#menuPwaInstall` · `data-testid="more-pwa-install"`) 행으로 열림·`🍎 iOS` ↔ `🤖 Android` 탭 전환·`🔗 현재 주소 복사`·`beforeinstallprompt` 원클릭 설치(`#pwa-native-install`)·`standalone` 배지·Escape/배경/닫기·`.pwa-*` 의 `prj-btn` 제외·한/En/日·라이트/다크·390px 잘림 0·콘솔 에러 0을 확인했는가?
```

---

## 10. UI i18n 후속 규칙 (필수 · 2026-12-19)

UI 문구·라벨·토스트·aria 문구를 **추가·수정할 때는 같은 작업에서 i18n 정본과 RTDB까지 반드시 후속 반영**한다.

- [ ] **정본은 `data/daily-english-express_i18n.json`** 한 파일이다. `strings.ko`·`strings.en`·`strings.ja` **3개 언어 모두** 키를 채운다(빈 값 금지). `{placeholder}`(예 `{n}`·`{year}`)는 언어 간 이름을 똑같이 맞춘다.
- [ ] `UI_I18N` 리터럴을 직접 고치지 않는다 — 정본 JSON(`data/daily-english-express_i18n.json`)을 고친다. Vite 빌드가 이 JSON 을 번들 import 하므로 별도 내장 사본(`I18N_BUILTIN`)은 없다. `src/**/*.tsx` 에서 `const { t } = useRtdbI18n(lang)` 후 `t('key')` 로 참조한다.
- [ ] 키를 추가·수정·삭제했으면 **`version`을 올린다**: `python3 scripts/sync_rtdb_i18n.py --project daily-english-express --bump --deploy --verify` (내용이 바뀌었을 때만 `version` +1 · `updatedAt` KST 자동 갱신 → RTDB `/i18n/daily-english-express` PUT → 공개 GET HTTP 200·version·본문 일치 확인).
- [ ] `python3 scripts/validate_i18n.py --project daily-english-express` → `[PASS]`(exit 0): 스키마 · 언어 간 키 누락/추가 · 빈 값 · `{placeholder}` 불일치 · `t('key')` 미등록 참조(`index.html` + `src/**/*.{ts,tsx}` 스캔) · 내장 사본 없음(skip).
- [ ] `public/sw.js` — 새 정적 자산은 `CORE_ASSETS` 에 추가(`CACHE_NAME` 은 빌드 시 자동 주입 · 수동 범프 불필요) 후 배포(`dev → main` PR · 머지는 소유자 · `deploy-pages.yml` 자동 빌드·배포). 기기 캐시(`localStorage['daily-english-express_i18n_v1']`)는 RTDB 버전 비교로 자동 최신화되고, `🧹 로컬캐시 초기화`는 이 키를 지우지 않는다.
- [ ] 인증 키(`joshua-24f46-adminsdk.json`)·토큰은 저장소에 절대 넣지 않는다(`GOOGLE_APPLICATION_CREDENTIALS` → `~/.config/firebase/joshua-24f46-adminsdk.json`). 스크립트는 `Path(__file__)` 기준 상대경로. 정본은 `pickle-prjs-dash-board/scripts/`, 이 저장소 `scripts/` 사본과 동일하게 유지한다.
- [ ] RTDB `/i18n` 규칙은 `.read: true` · `.write: false` · `.validate: "false"`(공개 읽기 전용) — 클라이언트 쓰기는 차단되고 Admin SDK 동기화 스크립트만 쓴다.
