# 00 · 디자인·UI 전역규칙 (Daily Express)

> **이 문서의 성격**: 반드시 지켜야 할 **규칙(MUST / MUST NOT)** 체크리스트다.
> 화면 구조·DOM ID·저장소 키·스키마 같은 **사실**은 [`../../AGENTS.md`](../../AGENTS.md), 실행 순서는 `.agents/skills/`를 본다.
> 적용 시점: `build.py`(UI 템플릿)·`assets/*.js`·아이콘·OG·카드·문구를 만들거나 고칠 때 **항상**. (`index.html`은 `build.py` 산출물이므로 직접 고치지 않는다.)

---

## 1. 최상위 디자인 원칙 (2026-12-19 확정 — 전 프로젝트 공통)

- [ ] **극단적 UI를 추구한다.** 첫 화면에는 핵심 콘텐츠(카드 1장)와 주요 행동 하나만. 보조 기능(퀴즈·지식맵·회고·PDF·초기화 등)은 `··· 더보기`(`#moreMenu`)와 시트에 접는다.
- [ ] **중복·반복을 지양한다.** 같은 기능·같은 목적지·같은 설정을 두 곳에 두지 않는다. 상단 바에는 `브랜드 · 🔍 · ❤️ · ···`만 둔다(예전 상단의 글자 크기·언어 버튼은 더보기로 이동됨).
- [ ] **모든 요소에 명확한 존재·기능의 이유와 설명력이 있어야 한다.** 왜 이 요소가 이 화면에 있는지 한 문장으로 못 답하면 넣지 않는다.
- [ ] **심미적 아름다움도 함께 추구한다.** 투명 유리·부드러운 파동·정돈된 여백은 유지하되 정보의 층을 걷어낸다.
- [ ] **단계적 원자적 개발**: 수정 전 원인 분석과 단계 표. "n차 마감"은 그 시점을 버전으로 확정.

---

## 2. 화면 구조 불변식

- [ ] **상단 바(`.topbar`)**: `brandLabel` · `hudSearchBtn` · `hudFilterLiked` · `moreBtn` 4개만. 글씨체·글자 크기·언어·테마·퀴즈 등은 전부 `#moreMenu` 안에 둔다.
- [ ] **플래시카드**: 카드 1장 + 하단 도크(`dockStudyLangSlot`, `primaryBtn`, `dockListenBtn`, `dockCopyBtn`) 구조 유지. **초슬림 밴드**(상단 36px/버튼 26px, 하단 30px/`← 뒤로` 22px)와 **상하 간격 대칭 8px**(`.card-scene` `padding: 8px 0 2px` + `.bottom-dock` `padding-top: 6px`)를 깨지 않는다.
- [ ] **선택지는 순환토글 우선**: 학습 덱(`🇺🇸 EN ↔ 🇯🇵 JP`), 찾아보기 덱 필터(`🌐 ALL ↔ 🇺🇸 EN ↔ 🇯🇵 JP`), 지식맵 범례(전체→미학습→본 것), 지식맵 노드 범위, 테마, 좋아요 필터는 버튼 나열 대신 순환/토글로 동작한다. 상태는 라벨·`aria-pressed`·`.active`/`.is-selected`/`.is-muted`로 즉시 보여야 한다.
- [ ] **선택지를 한 번에 나열해 고르게 하지 않는다** — 버튼 하나를 먼저 두고, 누른 뒤에 갈래를 보여 준다.
- [ ] **카운트는 하드코딩하지 않는다.** 표현 수·MP3 수·seen/known 수는 항상 `DATA.length`·저장 배열에서 계산한다. 아이콘·OG 썸네일에 숫자(135·42·431 등)를 넣지 않는다.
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

- [ ] **화이트가 기본**이다. `html[data-theme="dark"]`일 때만 다크. (알려진 불일치: `<head>` 첫 페인트 스크립트가 레거시 키 `de_theme`를 읽는다 → 손볼 때 `build.py`에서 `KEY_THEME` 키도 함께 읽도록 고치고 재빌드한다.)
- [ ] 강조색은 에메랄드 하나(`#0b8f7a`, `--accent`)로 통일. `theme-color` meta는 라이트 `#f6f7f9` / 다크 `#0f1218`.
- [ ] 새 컴포넌트는 라이트·다크 양쪽 색을 정의한다.

---

## 5. 타이포그래피 · `--app-font` 전면 상속 · CJK

- [ ] 글씨체는 `FontSelect`(`assets/font-select.js`, `storageKey: 'daily-express:font-v1'`, `defaultFontId: 'gaegu'`, `cssVar: '--app-font'`)가 관리한다.
- [ ] **`button`, `input`, `textarea`, `select`, `a`를 포함한 모든 텍스트 요소가 `font-family: inherit` 또는 `var(--app-font, …)`를 상속해야 한다.** iOS Safari에서 버튼·시트 내부가 시스템 서체로 남지 않게 새 요소마다 확인한다.
- [ ] 글자 크기는 `PickleFontSize`(`assets/font-size-toggle.js`, `storageKey: 'dee:font-size-step'`, 0/+2/+4/+6px, `--fs-delta`)가 `#menuFontSizeSlot`에 마운트되고 `exclude: ['.topbar','.bottom-dock','.btn-listen','.btn-example-listen']`로 동작한다. 새 텍스트 영역이 스케일에서 빠지지 않았는지 확인.
- [ ] **다국어(i18n) 분리**: UI 언어(`한/En/日`, `#menuLangPills`, `KEY_LANG`)와 학습 콘텐츠(덱 `trackId`·`selected-deck`)는 **완전히 분리**한다. UI 언어를 바꿔도 학습 덱이 바뀌면 안 된다.
- [ ] **CJK 타이포**: 일본어·중국어 본문에 `word-break: keep-all`을 쓰지 않는다 → `word-break: normal; line-break: strict; overflow-wrap: anywhere;`, 길이별 자동 폰트 스케일링(13자↑/22자↑), `Noto Sans JP`/`Noto Sans SC`. CJK 항목은 읽기 `r`을 카드·목록·검색·지식맵·PDF에 표시한다.

---

## 6. 버튼 & `PrjBtnStyle`

- [ ] 모든 버튼·칩·토글은 `PrjBtnStyle`(`assets/prj-btn-style.js`)의 투명 에메랄드 유리 스타일(눌림 `.prj-pressed`, 0/90/180ms 3중 물 수제비 파동, Web Audio G5 `783.99Hz` 솔 음)을 유지한다. 새 버튼에 별도 글래스 CSS를 만들지 않는다.
- [ ] `PrjBtnStyle.init({ selector: 'button', primarySelector: '.btn-primary', soundEnabled })` 옵션을 유지한다. 주요 행동은 화면당 `.btn-primary` 하나.
- [ ] 사운드는 사용자 제스처 뒤에만. 종이 소리 설정(`#soundToggle`, `english-expressions-practice:page-sound`)을 존중한다.

---

## 7. `🧹 로컬캐시 초기화` 규칙 (사용자 데이터 보존)

- [ ] `#menuClearCache`는 **학습 기록·설정을 남기고 화면 캐시만** 비운다: `caches.keys()` 전부 삭제 → Service Worker 등록 전부 해제 → `?_cb=<timestamp>` 캐시 우회 쿼리로 `location.replace()`.
- [ ] **절대 지우지 않는다**: 모든 `localStorage` 키(§5 — 테마·언어·덱·seen/known/quiz/leitner/likes·`de_expressions_cache_v1`·레거시 `daily-express:expressions-unified-v2`·`de_daily_log_v1`·글씨체·글자 크기·소리)와 IndexedDB `de_audio_cache_v1`(오디오 캐시·레거시 `dee-audio-db-v1` 포함). 캐시 초기화 버튼을 "초기화/리셋"으로 오해해 `localStorage.clear()`를 넣지 않는다.
- [ ] "본 기록 초기화"(`#resetSeen`)는 별개 기능이다 — 현재 덱의 seen 기록만 지우는 기존 동작을 유지한다.

---

- [ ] **외부 Firebase 요청 격리**: `sw.js`는 같은 오리진만 다루고 `firebasestorage.googleapis.com`·`firestore.googleapis.com`·`www.gstatic.com` 등 외부 요청을 가로채지 않는다.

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
- [ ] 4. 390×844 라이트·다크에서 가로 넘침 0px · 잘림 0 · 카드 밴드 36/30px · 상하 간격 8px인가?
- [ ] 5. 새 버튼/입력/시트가 PrjBtnStyle(.prj-btn)과 --app-font 상속(font-family: inherit)을 따르는가?
- [ ] 6. FontSelect(daily-express:font-v1)·PickleFontSize(dee:font-size-step)가 새 영역에 적용되는가?
- [ ] 7. UI 언어(한/En/日)와 학습 덱(trackId)이 섞이지 않는가? 새 문구가 UI_I18N ko/en/ja 3개 언어에 모두 있는가?
- [ ] 8. 일본어 본문에 keep-all이 없고 읽기 r과 Noto Sans JP가 적용되는가?
- [ ] 9. 카드 뒷면에 출처(#backSource)가 보이는가? 숫자를 아이콘·문구에 하드코딩하지 않았는가?
- [ ] 10. 🧹 로컬캐시 초기화가 localStorage·IndexedDB를 지우지 않는가?
- [ ] 11. build.py를 고친 뒤 python3 build.py로 index.html을 재생성했는가?
- [ ] 12. sw.js 캐시 대상 파일이 바뀌었으면 CACHE_NAME 버전을 올렸는가?
- [ ] 13. verify-mobile-390 스킬(콘솔 에러 0 · 넘침 0px · 스크린샷)을 통과했는가?
```
