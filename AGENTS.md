# AGENTS.md — Daily Express 정본 지침서

> 최종 확인: 2026-12-29 (KST · PR #65 iOS 오디오 재생 수정(제스처 안 공유 Audio 즉시 언락 · 원본 HTTPS 즉시 재생 + 폴백 · TTS 동기 speak · 안전 타임아웃) · PR #64 찾아보기(단어 검색) 리디자인·4단 알약 세그먼트·병음 성조 무시 검색 · PR #63 하단 캡슐 문장→앞면 · 예문→뒷면+예문 자동 스크롤 · PR #62 하단 단일 유리 알약 캡슐 바 + 앞면 듣기 완료 자동 Flip 제거 · PR #61 카드 ♥·✓ 하단 좌·우 이동 + 진행 막대 전체 폭 · PR #60 상단 EN·JP·CH 세그먼트 탭 + 언어별 동적 컬러 테마) · 대상 저장소: `GithubJoshuaPark/DailyEnglishExpress` (`main`, GitHub Actions `deploy-pages.yml` 2-job 배포) · **React 19 + Vite 6 + TypeScript 5.7** · git 클론 `/workspace/daily-english-express-repo` · 로컬 작업 사본 `english-expressions-practice/`
> 이 문서는 **사실의 정본(아키텍처 · 데이터 스키마 · DOM · 저장소 키 · 서비스 워커 · 명령)**이다.
> "반드시 지킬 규칙"은 `.agents/rules/`, "단계별 실행 레시피"는 `.agents/skills/`에 있다. 같은 내용을 여기에 복붙하지 않는다.

## 0. 읽는 순서 (처음 이 저장소를 연 에이전트)

1. 이 문서 전체.
2. `.agents/rules/00-design-ui.md` — UI·디자인 불변식(2026-12-19 전역 원칙 포함).
3. `.agents/rules/01-deploy-and-verify.md` — 배포·검증 절대 규칙(소유자 메뉴 금지 포함).
4. 작업별 스킬:
   - 표현·음성·덱 데이터를 추가/수정한다 → `.agents/skills/add-multilingual-expressions/SKILL.md`
   - 화면·배포를 확인한다 → `.agents/skills/verify-mobile-390/SKILL.md`
5. `CLAUDE.md`는 이 문서로 안내하는 연결 문서다.

---

## 1. 프로젝트 개요 & 현재 상태

| 항목 | 값 |
|---|---|
| 이름 | 《Daily Express》 (저장소 이름은 옛 이름 `DailyEnglishExpress` 그대로) |
| 식별자 키 | `[PKL:PRJ:daily-english-express]` |
| 라이브 URL | https://githubjoshuapark.github.io/DailyEnglishExpress/ |
| 저장소 | `GithubJoshuaPark/DailyEnglishExpress` (`main` 배포 · `dev` 작업 브랜치 → `dev → main` PR) |
| 핵심 정체성 | 설치 없이 홈 화면 앱(PWA)으로 쓰는 한·영·일 짜투리 시간 핵심 표현 학습 웹앱 — **"손 안의 짜투리 학습"** |
| 기술 스택 | **React 19 + Vite 6 + TypeScript 5.7**(2026-12-20 Step 5 라이브 전환 완료). 유일한 Vite 엔트리는 루트 `index.html`(`#root` + `/src/main.tsx`), 앱 소스는 `src/**`(컴포넌트·훅·스타일·유틸), 정적 자산은 `public/`(sw.js·manifest·아이콘·splash) → Vite 가 `dist/` 로 복사. 루트 `data/`·`assets/` 와 `audio/flip-book.mp3` **1개**는 `vite.config.ts` `closeBundle` 플러그인이 `dist/` 로 복사한다(학습 MP3 1,206개 = 표현 603 × 2 는 Firebase Storage `daily-express/audio/**` 전용 · Git 추적 금지 · PR #33·#50). 명령: `npm ci` · `npm run dev` · `npm run typecheck` · `npm run build` · `npm run preview`. 런타임 데이터는 IndexedDB 카탈로그 캐시 `de_catalog_cache_v1`(구 localStorage 캐시 1회 이전 · IDB 불가 시에만 단일 `localStorage` 키 폴백) → Firestore `expressions` → 정적 폴백 `./data/expressions.json`(closeBundle 복사본 · PR #27 에서 JS 번들 인라인·`?url` 제거) 순으로 읽는다 |
| Service Worker | `public/sw.js` → `dist/sw.js` — 캐시 이름은 **빌드 시 자동 주입**(`vite.config.ts` `sw-cache-version` 플러그인이 `dist/sw.js` 의 `CACHE_NAME` 을 **`daily-express-sw-YYYYMMDD-HHmmss-shortSha`** 로 치환 · `public/sw.js` 기본값 `daily-express-sw-dev` · 수동 범프 불필요, §3.4). `src/main.tsx` 가 `${import.meta.env.BASE_URL}sw.js` 로 등록(https/localhost/127.0.0.1) |
| Firebase (`joshua-24f46`) | Storage `daily-express/audio/**`(학습 MP3 1,206개 + flip-book 1개 = 원격 객체 1,207개 — `sync_firebase_media.py` 업로드 · zh는 `daily-express/audio/zh/**`) · Firestore `expressions/meta` + `expressions/track_en`·`track_ja`·`track_zh`(읽기 전용 공개, `src/hooks/useDeckData.ts` 가 REST 로 읽음) · 공개 웹 클라이언트 설정만 코드에 있음(`src/config/firebase.ts`, 비밀키·토큰 없음) |
| UI i18n (`joshua-24f46` RTDB) | `data/daily-english-express_i18n.json`(정본 · `version` 21 · `langs [ko,en,ja]` · 257키×3언어 · `menuShuffle` 1키(PR #58) · 하단 캡슐 `dockSentence`/`dockExample` 2키(PR #62) · **PR #64 찾아보기 4키**(`browseTitle`·`browseBackToCard`·`browseSearchPlaceholder`·`browseScopeAria`) · PwaInstallSheet 36키·폰트 이름/설명 17키·토스트 4키·지식맵 TabBar 2키·카탈로그 로딩/재시도 4키·찾아보기 더 보기 1키·6회 반복 응원 1키·PDF 안전 상한 안내 1키·**PR #49 3트랙 8키**(`wcLegendUnseenZh`·`wcLegendSeenZh`·`wcScopeAriaZh`·`wcBadgeUnseenZh`·`wcBadgeSeenZh`·`pdfTitleZh`·`pdfCoverDescZh`·`reviewSeenSubZh`) 포함) → `src/hooks/useRtdbI18n.ts` 가 ① localStorage `daily-english-express_i18n_v1` 동기 로드(0ms) → ② Firebase RTDB `/i18n/daily-english-express` version 비교 후 최신 `strings` → ③ 정적 JSON(`data/daily-english-express_i18n.json?url` → `assets/daily-english-express_i18n-<hash>.json`) → ④ 빌드 번들 사본(`import ... from '../../data/daily-english-express_i18n.json'`) 폴백. RTDB `/i18n`은 공개 읽기 전용(`.read: true`, `.write: false`, `.validate: "false"`), 쓰기는 `scripts/sync_rtdb_i18n.py`(Admin SDK)만 |
| 배포 | `.github/workflows/deploy-pages.yml` — `main` 푸시/`workflow_dispatch` → `build` job(`npm ci` → `typecheck` → `vite build` → `upload-pages-artifact@v3 path: dist`) → `deploy` job(`needs: build` → `deploy-pages@v4`). `ci-vite.yml` 은 `dev` 푸시·`main` PR 에서 타입체크·빌드·dist(`audio/flip-book.mp3` 1개·`sw.js`) 검증만 한다 |
| 현재 데이터 규모 (2027-01-02 실측 · `data/expressions.json` 직접 카운트) | `data/expressions.json`: **총 603개** — 영어(`trackId:"en"`) **189개**(id `01`~`189`), 일본어(`trackId:"ja"`) **338개**(id `01`~`338`), 중국어(`trackId:"zh"`) **76개**(id `01`~`76`) |
| 현재 MP3 | 학습 MP3 **1,206개** = 영어 378개(`audio/{id}-e.mp3`, `audio/{id}-ex.mp3`) + 일본어 676개(`audio/ja/…`) + 중국어 152개(`audio/zh/…`) — **Firebase Storage `daily-express/audio/**` 전용, Git 추적 0**. Git·`dist/` 에는 UI 책 넘김 효과음 `audio/flip-book.mp3` **1개**만 유지 |
| 1차 목표 | 표현 **1,000개** (대시보드 `goalProgress` 게이지용 — `data/dashboard.json` 쪽 값) |
| 데이터 스키마 버전 | `version: 2`, `schema: "unified-iso-639-1"` (2026-12-16 통합 이후 단일 파일) |

### 1.1 기능 요약 (현재 화면)

- **플래시카드(기본 화면)**: 앞면(표현·읽기·🔊 듣기) ↔ 뒷면(표현·읽기·영문 뜻·한국어 뜻·뉘앙스 `w`·예문 `x`·예문 복사·**하단 출처 `source`**·`← 뒤로`). 좋아요 `♥`·알아요 `✓` 2버튼은 카드 하단 좌·우 모서리(앞면 `← 뒤로`·`SEEN` 바로 위 / 뒷면 `← 뒤로`·출처 바로 위 · `#cardBottomActionsFront`·`#cardBottomActionsBack` · PR #61)이고, 상단 헤더(36px 밴드)는 `본 것`·`암송` 진행 막대 2행이 좌우 14px 끝까지 전체 폭을 쓴다(PR #61). 카드 바깥 바로 아래(하단 독 위) 독립 슬롯 `#similarExpressions`(`SimilarExpressions.tsx` · PR #58 — 앞·뒷면 공통 · `cosSimilarity` 최대 10개 3D 휠 피커 · 클릭 시 `onJump` 점프)가 항상 보이고, `🔀` 3그룹 셔플(안 본 것 → 봤지만 안 외운 것 → 외운 것, PR #46)은 더보기 `학습 · 이동` 그룹 `#menuShuffleBtn`(PR #58)에서 실행한다. 좌우 스와이프/캡슐 화살표(`←`/`→`) 이동, 하단 도크는 **단일 유리 알약 캡슐**(PR #62 — `[←] 🔊 문장 🔊 예문 [×0.7 | ×1 | ×1.2] [→]`, `.dock-meta` 카운터·스와이프 힌트 제거 · `#btnPrev`/`#dockSentenceBtn`/`#dockExampleBtn`/`.dock-speed-opt`/`#btnNext`), 학습 덱 전환은 상단 `[ EN 189 | JP 338 | CH 76 ]` 세그먼트 탭(PR #60 · 카운트 동적). **듣기 속도 선택(ListenVerse 패턴 · 2026-12-21 PR #10)**: 앞면·뒷면 듣기 버튼(`#btnSpeakFront` · `#btnSpeakExample`)을 탭하면 버튼 위쪽에 둥근 유리 알약 팝오버(`x0.7 · x1.0 · x1.2`, `x1.0` 기본 강조)가 열리고, 속도를 고르면 즉시 그 배속으로 재생한다(MP3 `audio.playbackRate` · TTS `rate × 배속`). 재생 중 다시 탭하면 팝오버 없이 즉시 정지. 재생 중 배속이 1이 아니면 `x0.7`/`x1.2` 배지(`.listen-speed-badge`)가 보인다. 하단 캡슐의 `×0.7 | ×1 | ×1.2` 세그먼트는 `audio.playbackSpeed` 를 공유하며 선택 즉시 재생 중 MP3 에 반영한다(PR #62). 팝오버는 한 번에 하나만 열리고 바깥 포인터 다운 · `Escape` · 카드 플립·이동·덱/언어 변경 시 자동으로 닫힌다. **카드 순서 순환토글**(`de_card_order`: `latest` 최신 → `legacy` 래거시 → `unseen` 미열람, 기본 `latest`)을 EN·JA 덱에 동일 적용하고 모드가 바뀌면 첫 카드(인덱스 0)로 이동한다.
- **찾아보기(단어 검색 · PR #64)**: 헤더 `단어 검색`(`browseTitle`) + 알약형 `카드로 돌아가기` 닫기(`#browseSheetCloseBtn` · `browseBackToCard`, `requestClose()` 유지) · 단일 1px 보더 검색 입력창(`#sheetBrowseInput` · 플레이스홀더 `영어 · 日本語 · 中文 · 한글 · 병음`/`English · 日本語 · 中文 · Korean · Pinyin`/`英語 · 日本語 · 中文 · 韓国語 · ピンイン` · focus 시 `--accent` 3px 링 · `#sheetBrowseClear` 유지) · 4단 알약 세그먼트 `[ 전체 | English | 日本語 | 中文 ]`(`#sheetBrowseFilterRow` `role="tablist"` · 탭 `#browseScopeTab-all|en|ja|zh` `role="tab"` `aria-selected` · 활성 칩 = 덱 `--accent` + `--on-accent` · 390px 한 줄) · `❤️ 좋아요 (N)` 알약 토글(`#sheetFilterLikedBtn`, `aria-pressed`)은 `전체 N개` 개수 라벨 줄(`#sheetBrowseCountLabel`) 오른쪽(`.browse-count-row` `space-between`) · 통합 검색(표현·뜻·읽기·키워드·예문 `x`/`xr`/`xk`, 언어 범위 4탭 필터, 병음 성조 무시 `stripDiacritics` — `li mian`↔`里面`, `jia you`/`jiayou`↔`加油`, 한글 초성·영어 어간·일본어/중국어 2-gram 유지).
- **상단 HUD 2버튼 정리(PR #59)**: `.topbar` 우측의 `#hudFilterLiked`(`❤️ {likedCount}`) 칩을 제거해 상단 바는 좌측 브랜드(`#brandLabel`) + 우측 `#hudSearchBtn`(🔍) · `#moreBtn`(··· 더보기) **2버튼만** 남긴다(PR #59 — 찾아보기 🔍 `#sheetFilterLikedBtn` 좋아요 필터로 충분). `Header.tsx` 의 `likedCount` · `filterLikedActive` · `onToggleLikedFilter` props 와 `App.tsx` 의 `handleToggleLikedFilter` · 미사용 `.hud-filter-chip` CSS 를 삭제했다. 찾아보기 좋아요 필터 · 카드 안 `♥` 버튼 · 좋아요 데이터(`DECK_META[deck].likesKey`) · `MoreSheet` · i18n `v19` 는 **무변경**.
- **상단 EN · JP · CH 세그먼트 + 언어별 동적 컬러 테마(PR #60)**: `src/components/Header.tsx` · `src/components/FlashCard.tsx` · `src/App.tsx` · `src/styles/daily-express.css` · `src/styles/prj-btn.css` · `index.html`. ① **상단 세그먼트 캡슐 탭** — 좌측 `167 Eng` 텍스트를 `[ EN 167 | JP 316 | CH 54 ]` 3단 세그먼트(`#brandLabel` · `role="tablist"` · `.deck-segment`/`.deck-tab` · 탭 `#deckTab-en`/`#deckTab-ja`/`#deckTab-zh` · `data-deck-tab` · `aria-selected`)로 교체, 우측 `#hudSearchBtn` · `#moreBtn` 과 한 줄 유지(390px 넘침·줄바꿈 0 · 카운트는 `counts[deck]` 동적). 활성 탭 = 덱 포인트 컬러 필(`--deck-pill-bg`) + 고대비 글씨(`--deck-pill-fg`), 비활성 = 회색 톤(`--deck-tab-idle`), 클릭 즉시 해당 덱 전환(`handleSwitchDeck` · 80ms 내 `data-deck`·`#frontExpr`·`?deck=` 갱신). ② **하단 독 4버튼** — `FlashCard` 의 `trackToggle`(TrackBar compact)·`#dockStudyLangSlot` 제거, `.dock-row` 4열 `[‹] [👀 뜻 보기/다음] [🔊] [›]`(42px · 1fr · 50px · 42px · gap 8px). 덱 전환은 상단 세그먼트와 더보기 `#menuStudyLangToggleBtn`(TrackBar fill · 유지)에서. ③ **언어별 동적 컬러 테마** — `App` 이 `html[data-deck]` 을 `useLayoutEffect` 로 동기화하고 `index.html` 첫 페인트 스크립트가 `?deck=` → `daily-express:selected-deck` → `en` 선반영. `:root`(EN) · `html[data-deck="en|ja|zh"]`(라이트) · `html[data-theme="dark"]`/`prefers-color-scheme` + `[data-deck]`(다크) 토큰: EN 에메랄드 틸(라이트 `#0F766E`/`#0D9488` · 다크 `#2DD4BF`/`#14B8A6`) · JP 사쿠라 로즈(라이트 `#BE123C`/`#E11D48` · 다크 `#FB7185`/`#F43F5E`) · CH 앰버/테라코타(라이트 `#B45309`/`#C2410C` · 다크 `#FBBF24`/`#F59E0B`). `--accent`·`--accent-soft`·`--on-accent`·`--accent-deep`·`--accent-rgb`·`--deck-bg-tint`·`--card-dot`·`--deck-pill-bg/fg`·`--header-band`·`--back-surface/band/border/accent/muted`·`--sim-accent/border`·`--glass-border`·`--example-border`·`--dock-meta-ink` 토큰이 페이지 배경 틴트(`.bg-glass-layer::after`) · 카드 도트 · 상단 캡슐 · 카드 헤더/푸터 밴드 · 뒷면 틴트 · 비슷한 표현 패널·휠 렌즈 · 예문/문법/한자 박스 테두리 · 주 버튼(`prj-btn.css`)에 자동 적용(0.28~0.38s 전환). ④ **상태별 폰트 컬러(미학습 `--ink` / 본 것 `--status-seen-ink` / 암송 `--status-known-ink`)** — 덱·테마별 단일 토큰으로 앞면 표현 제목·뒷면 예문(`#backExample`)·헤더 진도 라벨이 함께 동적 연동. 라이트: EN seen `#B93C0B` known `#3730A3` · JP seen `#A94D08` known `#1D4ED8` · CH seen `#BE123C` known `#0F766E`. 다크: EN seen `#FDBA74` known `#A5B4FC` · JP seen `#FDBA74` known `#93C5FD` · CH seen `#FDA4AF` known `#5EEAD4`. 진행 막대 트랙·그라디언트도 `--status-seen/known-track`·`--status-seen/known-fill-a/b` 토큰으로 같은 의미 체계 유지. ⑤ 검증 481/481 PASS(390×844 Playwright · EN/JA/ZH × 라이트/다크 6조합 · 세그먼트 3탭 한 줄·80ms 즉시 전환·하단 독 4버튼 · 넘침 0px·세로 스크롤 0·콘솔/페이지 에러 0 · WCAG AA 실측(미학습/본 것/암송 폰트·진도 라벨·뒷면·예문·세그먼트·주 버튼 포함) · `data/`·MP3·i18n v19 무변경).
- **카드 ♥·✓ 하단 좌·우 이동 + 진행 막대 전체 폭(PR #61)**: `src/components/FlashCard.tsx` · `src/styles/daily-express.css`. ① 카드 우상단 `.card-top-actions`(♥ `#btnLikeFront`/`#btnLikeBack` · ✓ `#btnKnowFront`/`#btnKnowBack`, 26px)를 카드 하단 좌·우 `.card-bottom-actions`(`#cardBottomActionsFront`/`#cardBottomActionsBack` · `position:absolute; left/right 14px; bottom 36px; height 26px; justify-content:space-between; z-index 4; pointer-events:none` — 버튼만 `pointer-events:auto`, 빈 가운데 띠 탭은 카드 뒤집기 유지 · `no-flip`)로 옮겨 앞·뒷면 동일 배치 — 좌 `♥`는 `.card-bottom-bar` 왼쪽 끝(`← 뒤로` 바로 위), 우 `✓`는 오른쪽 끝(앞면 `SEEN` · 뒷면 `#backSource` 바로 위, 실측 좌우 14px 기준선 일치·밴드 위 10px 간격). 버튼은 `no-flip` + `e.stopPropagation()` 유지(클릭 토글 시 플립 0, `aria-pressed`·`.liked`/`.known` 즉시 반영). ② 상단 헤더는 `StudyProgressBars` 만 남아 `본 것`/`암송` 진행 막대가 헤더 좌우 14px 끝까지 전체 폭(`.card-progress` 폭 = `.card-top-header` 폭 328.2px, 트랙 240.2px — 이전엔 우측 버튼 영역 57px 만큼 좁았다). ③ 앞면 콘텐츠 자리: `.face-front` `padding: 40px 22px 68px`(헤더 밴드 36px 아래 ~ 하단 액션 줄 위 정중앙), 뒷면 `.face-back` `padding-bottom: 34px → 68px` 로 `#backScroll` 이 액션 줄 위에서 끝남(스크롤 끝 콘텐츠가 버튼에 가리지 않음). ④ 라이트 `.btn-like.liked` 색을 `#dc2626`(배경 `rgba(220,38,38,0.12)` · 테두리 `rgba(220,38,38,0.5)`)으로 한 단계 진하게 — 밝은 뒷면 틴트 위에서도 아이콘 비텍스트 대비 ≥3:1(실측 3.63~4.01:1), 다크는 기존 `#ef4444`(3.77:1) 유지. ⑤ 검증 198/198 PASS(390×844 Playwright · EN/JA/ZH × 라이트/다크 6조합 · 하단 좌♥/우✓ 정렬·26px·같은 줄·밴드 위 · 앞·뒷면 클릭 토글 플립 0 · 가운데 띠 탭 뒤집기 · 뒷면 스크롤 끝 콘텐츠가 버튼 위 · 진행 막대 전체 폭 · 대비 아이콘 4.35~6.72:1·활성 3.63~6.85:1 · 가로 넘침 0px · 페이지 세로 스크롤 0 · 콘솔/페이지/HTTP 에러 0 · `data/`·MP3·i18n v19 무변경 · 스크린샷 `downloads/dee-pr61-ch-front-390.png`·`downloads/dee-pr61-en-back-390.png`).
- **하단 단일 유리 알약 캡슐 바 + 앞면 듣기 완료 자동 Flip 제거(PR #62)**: `src/components/FlashCard.tsx` · `src/App.tsx` · `src/hooks/useAudioPlayer.ts` · `src/styles/daily-express.css` · `src/styles/prj-btn.css`. ① `.bottom-dock` 의 기존 4버튼(`‹`·`primaryBtn`·`dockListenBtn`·`›`)과 `.dock-meta` 카운터·스와이프 힌트 줄을 **`IMG_8149` 스타일의 한 줄 유리 알약 캡슐** `.dock-capsule`(`height 54px · radius 999px`)로 교체했다: 왼쪽 원형 `←`(`#btnPrev` · `onNavigate(-1)`) · `🔊 문장`(`#dockSentenceBtn` · `audio.play(item,'e',speed)` / 재생 중 재탭 `audio.stop()`) · `🔊 예문`(`#dockExampleBtn` · `'ex'`) · 인라인 배속 세그먼트 `×0.7 | ×1 | ×1.2`(`.dock-speed-opt` · `audio.setPlaybackSpeed` · 재생 중 즉시 `playbackRate` 반영) · 오른쪽 활성 포인트 원형 `→`(`#btnNext` · `onNavigate(1)`). 모든 버튼 `no-flip` + `stopPropagation()` · 활성/선택 요소는 덱 테마 `--accent`/`--on-accent`, 라이트·다크 모두 WCAG AA ≥4.5:1(실측 최소 4.95:1). 카드 직접 탭 뒤집기·스와이프·앞/뒷면 `ListenSpeedButton` 팝오버는 유지. ② `App.tsx` 의 PR #37 `autoFlipTimerRef`/`clearAutoFlip`/`canAutoFlip` 450ms 자동 플립 로직과 미사용 ref·effect 를 제거해 앞면 듣기 완료(`onended`) 후에도 `!flipped` 를 유지한다. `recordListenComplete`(1회 `본 것`·5회 `알아요`)·토스트(`listenSeenToast`/`listenProgressToast`/`listenKnownToast`/6회+ 안내)·5회째 `celebrateGoalComplete` 팡파레·색종이 축포는 앞/뒷면(`'e'`/`'ex'`) 구분 없이 100% 유지. ③ i18n `dockSentence`(`문장`/`Line`/`文`)·`dockExample`(`예문`/`Example`/`例文`) 2키 × ko/en/ja 추가(version 20 · 253키 · RTDB `/i18n/daily-english-express` 동기화 완료). ④ 검증 92/92 PASS(390×844 Playwright · EN/JP/CH × 라이트/다크 6조합 캡슐 1줄·가로 넘침 0px·대비 실측 · `←`/`→` 이동 · 문장/예문 원탭·재탭 정지 · 배속 0.7→1.2 즉시 반영 · 5회 `본 것`→`알아요` 토스트/색상/팡파레 + `!flipped` · 뒷면 예문 5회 팡파레 · 콘솔 에러 0 · 스크린샷 `downloads/dee-pr62-en-light-390.png`·`-ch-light-390.png`·`-dark-390.png`).
- **하단 캡슐 문장→앞면 · 예문→뒷면 + 예문 자동 스크롤(PR #63)**: `src/components/FlashCard.tsx`. ① `#dockSentenceBtn`(`🔊 문장`) — 재생 중(`sentenceActive`)이면 `audio.stop()`만(카드 면 유지), 재생 중이 아니면 `flipped` 일 때 `onFlip()` 으로 **앞면 전환** 후 `audio.play(item,'e',speed)`(이미 앞면이면 그대로 재생). ② `#dockExampleBtn`(`🔊 예문`) — 재생 중(`exampleActive`)이면 `audio.stop()`만(카드 면 유지), 재생 중이 아니면 `!flipped` 일 때 `onFlip()` 으로 **뒷면 전환**(PR #38 `#exampleBox` 자동 스크롤 `useEffect` 가 플립 460ms 뒤 자동 발화) 후 `audio.play(item,'ex',speed)`, 이미 `flipped` 면 `#exampleBox` 가 잘려 있을 때만 PR #38 스크롤 로직을 `scrollExampleIntoView(bs)` 로 추출해 재사용(부드럽게 스크롤) + `audio.play(item,'ex',speed)`. ③ i18n `v20` 무변경 · 앞면 듣기 완료 자동 Flip 없음(PR #62) · 5회 완료 `known`·토스트·`celebrateGoalComplete` 축포(앞/뒷면 구분 없음) · `←`/`→`/배속 `×0.7|×1|×1.2`/카드 직접 탭/스와이프 모두 유지. ④ 검증 35/35 PASS(390×844 Playwright · 앞면 예문 클릭→뒷면·`#exampleBox` 스크롤 74/74·`-ex.mp3` 요청 / 재탭 정지 `paused`·뒷면 유지 / 뒷면 문장 클릭→앞면·`-e.mp3` 요청 / 재탭 정지·앞면 유지 / 이미 뒷면·스크롤 0 → 예문 클릭 시 스크롤 74/74 / 앞면 `ended` 후 `!flipped`·5회 `known`+`#deeGoalConfetti` 축포 / 배속·화살표·카드 탭·스와이프 · 콘솔·페이지·HTTP 에러 0 · 가로 넘침 0px · 스크린샷 `downloads/dee-pr63-sentence-front-390.png`·`downloads/dee-pr63-example-back-390.png`).
- **찾아보기(단어 검색) 리디자인 · 4단 세그먼트 · 병음 검색(PR #64)**: `src/components/BrowseSheet.tsx` · `src/utils/search.ts` · `src/styles/daily-express.css` · `data/daily-english-express_i18n.json`. ① 헤더 `찾아보기` → **`단어 검색`**(`t('browseTitle')` · Word search · 単語検索), 우측 원형 ✕ → 알약형 **`카드로 돌아가기`**(`#browseSheetCloseBtn` · `t('browseBackToCard')` · Back to card · カードに戻る · 기존 `requestClose()` 동작 유지). ② 검색 입력창 이중 테두리 → **단일 1px 보더**(`border-radius 16px` · focus 시 `--accent` 보더 + 3px `rgba(var(--accent-rgb), .16)` 링 · 플레이스홀더 `영어 · 日本語 · 中文 · 한글 · 병음`/`English · 日本語 · 中文 · Korean · Pinyin`/`英語 · 日本語 · 中文 · 韓国語 · ピンイン` · `#sheetBrowseClear` 유지). ③ 순환 버튼(`#sheetDeckCycleBtn`) → **4단 알약 세그먼트** `[ 전체 | English | 日本語 | 中文 ]`(`#sheetBrowseFilterRow` `role="tablist"` · 탭 `#browseScopeTab-all|en|ja|zh` `role="tab"` `aria-selected` · `←/→/Home/End` 키보드 · 활성 칩 `var(--accent)`/`var(--on-accent)` · 트랙 46px·`999px`·390px 한 줄). ④ `❤️ 좋아요 (N)` 토글(`#sheetFilterLikedBtn`)은 `전체 543개` 개수 라벨 줄 오른쪽 아담한 알약 토글로 이동(`.browse-count-row` `display:flex; justify-content:space-between; align-items:center`). ⑤ `stripDiacritics()` 추가(NFD → `[\u0300-\u036f]` 제거 → NFC), `buildIndexForDeck` 에 `xr`·`xk`·성조 제거 병음(공백 유지 `jia you` + 공백 제거 `jiayou`) 토큰 추가, `runBrowseSearch` 쿼리에도 성조 제거 적용(`li mian`/`jia you`/`jiayou` → `里面`/`加油` · 기존 초성·영어 어간·CJK 2-gram·100건 페이지네이션 유지). ⑥ i18n 4키(`browseTitle`·`browseBackToCard`·`browseSearchPlaceholder`·`browseScopeAria`) × ko/en/ja 추가 · **version 21 · 257키** · RTDB `/i18n/daily-english-express` 동기화 완료. ⑦ 검증 40/40 PASS(390×844 Playwright · EN/JA/CH × 라이트/다크 · 4탭 원탭 전환 · 좋아요 토글 · 닫기 · 병음/예문/초성 검색 · 가로 넘침 0px · 콘솔/페이지/HTTP 에러 0 · 활성 칩 대비 최소 5.02:1(EN 라이트 5.47 · JA 라이트 6.29 · CH 라이트 5.02 · 다크 6.87~10.26) · 스크린샷 `downloads/dee-pr64-browse-en-light-390.png`·`-ch-light-390.png`·`-dark-390.png`).
- **iOS 오디오 재생 수정 · 원본 HTTPS 즉시 · 폴백 · 먹통 방지(PR #65)**: `src/hooks/useAudioPlayer.ts`. 실기기 iPhone `IMG_8170`(`EN 171 Once bitten, twice shy`)에서 앞·뒷면 `🔊 듣기`·하단 캡슐 `🔊 문장`/`🔊 예문`을 눌러도 초록색만 켜지고 소리가 안 나던 3중 원인을 고쳤다. ① **제스처 안 공유 Audio 즉시 언락** — 모듈 공유 `HTMLAudioElement` 1개(`getSharedAudio`)를 `play()` 의 동기 구간(첫 await 이전)에서 잡아 이전 재생 정지·배속 설정 후, **온라인**이면 `storageUrlFor(relPath)` 원본 Firebase Storage HTTPS URL(`...?alt=media&v=2`)을 `audio.src` 에 바로 할당하고 즉시 `audio.play()` 호출(iOS user-activation 유지). IndexedDB·메모리 캐시 저장은 `resolveAudio(relPath)` 백그라운드 작업으로 재생과 디커플링(await 0 · `de_audio_cache_v2` 유지). ② **오프라인 한정 blob 캐시** — `navigator.onLine === false` 일 때만 `resolveCachedAudio()`(메모리 → IndexedDB blob)를 먼저 쓰고, 재생 후보 순서는 온라인 `['https','blob']` · 오프라인 `['blob','https']`. ③ **blob 실패 시 원본 HTTPS 1회 자동 폴백** — `onerror`·`play()` reject 모두 `runNextAttempt()` 로 다음 후보(blob→HTTPS)를 시도하고 모두 실패할 때만 TTS 로 전환. ④ **TTS 동기 speak** — `startTtsFallback()` 의 `window.setTimeout(…, 20)` 제거 후 `speechSynthesis.speak(utter)` 를 같은 제스처 안에서 즉시 호출. ⑤ **먹통 방지 안전 타임아웃** — `loading` 10초 · TTS 예상 발화 시간+5초(최소 15초 · 최대 90초 · `ttsSafetyTimeoutMs`) · 재생 완료 워치독(길이/배속+8초 · 메타데이터 없으면 30초)으로 `onend`/`onerror` 가 끝내 오지 않아도 `idle` + `playingKey=null` 복구(`recoverToIdle` · `seqRef` 증가로 늦은 이벤트 무시). ⑥ 회귀 보존 — PR #23 `onPlayComplete`(1회 `본 것` · 5회 `알아요` 팡파레·축포), PR #62 배속(`0.7·1·1.2` 즉시 반영 · `preservesPitch=true`), PR #63 하단 `문장`→앞면 · `예문`→뒷면+자동 스크롤, i18n 키·문구 무변경(v21 257키). ⑦ 검증 **66/66 PASS**(390×844 Playwright · EN `Once bitten, twice shy`(id 52)·JA 320·ZH 58 × 앞면 듣기/뒷면 듣기/하단 문장·예문 — `<audio src>` 원본 HTTPS 즉시 설정 · `play()` 호출 시 `navigator.userActivation.isActive === true` · 공유 Audio 1개 · 실제 `ended` → `idle` · `speaking` 고착 0 · 오프라인 강제 + blob `play()` reject/`onerror` → 원본 HTTPS 1회 폴백 · 로딩 hang 10.09초 · TTS 무응답 15.01초 후 `idle` · 5회 `알아요`+`#deeGoalConfetti` · 배속 0.7→1.2 즉시 · 가로 넘침 0px · 콘솔/페이지/HTTP 에러 0 · 스크린샷 `downloads/dee-pr65-audio-390.png`).
- **3D 지식맵(`#wordCloudView`)**:검색·회전·확대, 미학습=꽃(영어 🌹 / 일본어 🌸), 본 것=열매(🍎 / 🍊), 검색어는 장면 노드 풀도 좁히고(`e`·`k`·`m` 부분 일치) 첫 일치 노드 정면 회전 + `cosSimilarity` Top-5 연결 아크, 헤더 제목 옆 `#wcFilterCount` 알약 배지(현재 범위·범례 필터·검색어 반영 실제 노드 수 — PR #23), 하단 범례 토글(순환 필터: 전체→미학습→본 것), 노드 팝오버(표현·읽기·뜻·연결 링크·듣기·이동).
- **퀴즈(`#quizSheet`)**: 10문항, 미학습 가중, 오답 목록·다시 풀기.
- **학습 회고 · 월간 비교(`#reviewModal`)**: 연도 선택 `‹ YYYY ›`, 이번 달 vs 지난 달 비교 카드, 12개월 막대 그래프(막대 탭으로 비교 월 변경), 연간 요약, **연간 회고 카드(1080×1350 PNG) 미리보기·공유·저장**. 데이터 원천은 `de_daily_log_v1`.
- **더보기 시트(`#moreMenu`)**: **PR #16 iOS 설정 스타일 4그룹 카드** + 1줄 슬림. ① **학습 · 이동** — 학습 언어(Deck) `#menuDeckBox`/`#menuStudyLangSlot` (fill 버튼 안 `⇄` 바로 앞에 현재 덱 콘텐츠 수 배지 `#menuStudyLangCount` · **PR #19**), 🧠 퀴즈(`#menuQuiz`), 지식맵(`#menuWordCloud`), 📊 학습 회고(`#menuReview`), 🔀 셔플(`#menuShuffleBtn` · PR #58 — 카드 우상단에서 이동 · 클릭 시 셔플 실행 + 메뉴 닫기 + `shuffledToast`). ② **화면 · 감각** — 글씨체(`#menuFontSelect`, 현재 글씨체 값 `#menuFontCurrent`), 글자 크기(`PickleFontSize`, 라벨 옆 현재 delta ` · +2` 표시), 테마(`☀️ 라이트 ↔ 🌙 다크`), 카드 순서 순환토글(`최신 → 래거시 → 미열람`, `#menuCardOrderBtn` · `de_card_order`), UI 언어(`한/En/日` pills) — **PR #17 부터 왼쪽 이모지 없음**. ③ **소리 · 효과** — ♪ 종이 소리(`#soundToggle`), 🃏 카드 넘김 소리(`FlipSoundRow` · `♪ 종이 소리` ON일 때만). ④ **공유 · 앱** — 📤 공유하기(`#menuShareBtn`), ↓ PDF 다운받기(`#downloadPdf`), 📲 앱 설치 안내(`#menuPwaInstall` → `PwaInstallSheet`), 본 기록 초기화(`#resetSeen`), 🧹 로컬캐시 초기화(`#menuClearCache`). 하단 요약 `#menuStats`(본 수 / 알아요 수 / 퀴즈). 각 그룹은 얇은 소제목(`.menu-group-title` · `#menuGroupLearn`/`#menuGroupDisplay`/`#menuGroupSound`/`#menuGroupShare`) + 둥근 카드(`.menu-card`, `var(--surface2)`, 13px) + 항목 사이 1px 헤어라인(`.menu-card > * + *`). base 폭 336px(`+4/+6px` 356px), 항목 최소 높이 38px. **PR #20 부터 `#moreMenu` 내부의 모든 텍스트는 선택한 글씨체의 Bold(700)** 로 표시된다.
- **더보기 메뉴 글자 크기 연동(PR #14)**: 더보기 드롭다운(`#moreMenu` · `.more-menu`)은 `.topbar` 안에 있어도 `useFontSize` `FONT_SIZE_REINCLUDE`(`.more-menu`)로 스케일 대상에 들어 메뉴 항목·라벨·통계가 `0/+2/+4/+6px`를 실시간으로 따라간다. `[data-fs-lock]`·`.pkl-fs-btn`·`.pkl-fs-badge`는 스코프 안에서도 고정 — `Aa` 토글, `한/En/日` pills(`#menuLangPills`), 덱 `EN/JA` 배지(`#deckActiveBadge`) 고정, 상단 HUD(`.topbar` 브랜드·🔍····)는 `.topbar` 제외 유지. `+4/+6px`에서는 `.more-menu` 폭 `356px`(기본 336px · 390px 화면 가로 넘침 0) · `.menu-ctl-label` 줄바꿈 · 메뉴는 세로 스크롤. base 캡처는 두 패스(부모 inline 적용 전에 자식 base 캡처)라 저장된 `+6px` 새로고침에서도 중첩 텍스트가 +12px로 부풀지 않는다.
- **🃏 카드 넘김 소리 3종(PR #15)**: 《세 줄 일기》 PR #31·#32의 카드 넘김 소리(`default` · `book` · `broom`)를 독립 모듈 `src/utils/flipSound.ts`(저장 키 `dee_flip_sound_v1`, `configureFlipSound` · `get/set/cycleFlipSound` · `playFlipSound` · `preloadBookFlipAudio`, `book`은 `audio/flip-book.mp3`를 `AudioBuffer` 1회 프리로드로 0ms 재생·실패 시 합성 폴백)와 독립 컴포넌트 `src/components/FlipSoundRow.tsx`(`data-testid="flip-sound-cycle"`, `1/3 · 2/3 · 3/3` 배지, 아이콘·배지는 `[data-fs-lock]`)로 분리해 이식했다. 더보기 메뉴의 `♪ 종이 소리` 바로 아래(`Page sound` ON일 때만) 표시, 탭마다 `기본 → 책 넘김 → 빗자루 → 기본` 순환 + 즉시 미리 듣기 + 토스트, 카드 앞/뒤 뒤집기(`handleFlip`)·이전/다음(`navigate`)에서 선택한 소리 재생(`Page sound` OFF면 무음). `default`는 PR #18 에서 《세 줄 일기》 내장 2단 종이 넘김 합성음으로 통일, `public/sw.js` `CORE_ASSETS`에 `./audio/flip-book.mp3` 추가, i18n `flipSound*` 6키 × ko/en/ja.
- **더보기 메뉴 4그룹 카드 + 1줄 슬림(PR #16)**: `MoreSheet.tsx` 를 iOS 설정 스타일 4그룹 카드(위 소제목 라벨 · 둥근 카드 · 1px 헤어라인)로 재배치하고 `Share`·`Install app guide` 를 맨 아래 `공유 · 앱` 그룹으로 옮겼다. `FlipSoundRow` 는 `.flip-sound-desc{display:none}` 로 설명을 숨겨 제목 1줄 + 우측 `값 N/3` 배지(간격 12px)로 슬림화하고, 회색 이중 박스(`background:var(--surface2)` · 좌우 margin)를 없애 그룹 카드 헤어라인 안에 녹였다(높이 46→38px, +6px 63.6→42px, 제목 줄바꿈 0). 라벨 혼용 정리 — `menuQuiz`(퀴즈/Quiz/クイズ), `menuReview`, `resetSeen`, `menuWordCloud`, `menuFontLabel`, `menuDeckLabel`, `menuSoundOn`/`menuSoundOff`, 그룹 소제목 4키 추가(`en`/`ja`/`ko` 3언어 · version 7 · 208키 · RTDB 동기화 완료). 기존 ID·`data-testid`·`data-fs-lock` 100% 보존, 글자 크기 `+0/+2/+4/+6` 연동·가로 넘침 0px 유지.
- **더보기 메뉴 '화면 · 감각' 왼쪽 이모지 제거(PR #17)**: 《세 줄 일기》 PR #38 과 같은 기준으로 `#menuGroupDisplay` 5행의 왼쪽 이모지만 걷어냈다 — `menuFontSelect` 의 `.menu-item-icon`(`✍️`) span 삭제, i18n `menuFontSizeLabel`(`🔠 `)·`menuThemeLabel`(`🎨 `)·`menuCardOrderLabel`(`🃏 `)·`menuLangLabel`(`🌐 `) 의 앞 이모지 제거(ko/en/ja 3언어 · version 8 · 208키 · RTDB 동기화 완료). 오른쪽 컨트롤(`Aa` 토글·`☀️ 라이트`/`🌙 다크`·`최신 ⇄`·`한/En/日` pills)과 다른 그룹(`학습 · 이동`·`소리 · 효과`·`공유 · 앱`) 이모지, 기존 ID·`data-testid`·`data-fs-lock` 은 그대로 유지. 같은 PR 에서 `#menuFontCurrent`·`FontSelectModal` 의 폰트 이름/설명이 UI 언어(ko/en/ja)에 맞게 현지화되도록 `fontName*`·`fontDesc*` 14키와 `fontSelectTitle`/`fontSelectAria`/`fontSelectClose` 3키를 추가했다(`useFontSelect.ts` `nameKey`/`descKey` + `fontDisplayName`·`fontDisplayDesc` 헬퍼 — `daily-express:font-v1` 저장 id·`--app-font` 로직은 그대로).
- **🃏 카드 넘김 소리 `default` = 《세 줄 일기》 2단 종이 넘김 합성음(PR #18)**: `src/App.tsx` `configureFlipSound` 의 `defaultPlayer: (direction) => playPageTurn(direction ?? 1)` 주입을 제거해 `default` 가 `playPageTurn()`(0.27s · 밴드패스 1.2kHz/950Hz · Q 1.2 · 피크 0.15 — `broom` 과 비슷하게 들리던 소리) 대신 모듈 내장 `playDefaultPageFlipSound()`(~215ms · 1단 사각 밴드패스 2.4kHz 0~78ms 피크 0.07 + 2단 슥- 1.0k→3.2k→1.5k 스윕 50~215ms 피크 0.085 · lowpass 5.2kHz)를 그대로 재생한다. 《세 줄 일기》 `src/lib/flipSound.ts` 와 `default`·`book`(합성 폴백 포함)·`broom` 합성 파라미터를 비교해 전부 일치(볼륨·주파수·길이·Q 동일). `book`(`audio/flip-book.mp3` 12,480B) · `broom`(~380ms · 350→1200→420Hz) · 저장 키 `dee_flip_sound_v1` · `FlipSoundRow` 3종 순환 · `Page sound` OFF 무음은 그대로. `playPageTurn` 은 `src/utils/sound.ts` 에 남아 있지만 더 이상 호출하지 않는다.
- **학습 언어 버튼 안 콘텐츠 수 배지(PR #19)**: 더보기 메뉴 `학습 언어`(fill `#menuStudyLangToggleBtn` · `TrackBar.tsx`) 버튼 안, 우측 `⇄` 아이콘 바로 앞에 **현재 덱의 등록 콘텐츠 수**(`#menuStudyLangCount` · `.slt-count` · `.slt-meta` 래퍼 · `data-fs-lock="1"`)를 알약 배지로 표시한다. 값은 하드코딩 없이 `TrackBar` 의 `counts[deck]`(=`deckItems.length` — 상단 헤더 `#brandLabel` `157 Eng` / `306 Jpn` 과 같은 소스)에서 오며, 학습 언어를 전환하면(EN ↔ JA) 헤더와 버튼 안 숫자가 즉시 함께 바뀐다(2026-12-22 기준 EN 157 · JA 306). `aria-label`/`title` 의 `(seen / total)` 진행률에 개수 정보가 그대로 유지되고, `data-count` 도 같은 값이다. 배지는 `data-fs-lock="1"` 으로 글자 크기 `+0/+2/+4/+6` 에서 11px 고정(라이트 `var(--accent-soft)`/`var(--accent)` · 다크 대응), 390px 24조합(라이트/다크 × ko/en/ja × +0/+2/+4/+6)에서 가로 넘침 0px · 줄바꿈 0 · 겹침 0. i18n 문구 변경 없음(순수 숫자) · 하단 도크 compact 버튼(`#dockStudyLangToggleBtn`)은 변경 없음.
- **더보기 메뉴 + 손글씨체 6종 앱 전체 기본 Bold(700)(PR #20)**: `src/styles/daily-express.css` 에 `#moreMenu { font-synthesis: weight; font-synthesis-weight: auto; }` + `#moreMenu *:not(img) { font-weight: 700; }` 를 추가해, 사용자가 어떤 글씨체를 골라도(`daily-express:font-v1` 7종) 더보기 내부 메뉴(그룹 소제목 · 메뉴 라벨 · 학습 언어 버튼 `영어/일본어` · `#menuFontCurrent` 값 · 상태 칩 · `Aa` 토글 · `한/En/日` pills · `FlipSoundRow` 라벨/배지 · `#menuStats`)가 그 폰트의 Bold(700)로 또렷하게 보인다. `#moreMenu` ID 선택자라 `.study-lang-toggle .slt-count`(0,2,0) 같은 클래스 규칙보다 항상 우선한다. 폰트별 Bold — `Gaegu` 는 Google Fonts `wght@400;700` 로 진짜 700 페이스가 로드되고, 400 단일 웨이트 폰트(`Hi Melody` · `Gamja Flower` · `Nanum Pen Script` · `OngleipRyuryu` · `KyoboHandwriting2022khn`)는 `font-synthesis: weight` 브라우저 합성 굵게가 쓰인다(Google Fonts CSS2 에 `wght@700` 을 넣어도 400 만 반환됨). `system`(기본 정자체)은 Pretendard 웹폰트 미로드 → 시스템/`Noto Sans KR` 700(로드됨). `MoreSheet.tsx` 의 `#deckActiveBadge` 인라인 `fontWeight: 800` 은 제거해 CSS(700)를 따르게 했다. Bold 로 글씨체 이름이 넓어져 `+6px` · ja `Ongleip リュリュ体` · en `Kyobo Handwriting` 이 `.menu-item-value` `max-width: 46%` 에서 말줄임으로 잘리던 문제를 `max-width: 60%` 로 넓혀 해결했다. `#moreMenu` 안쪽 규칙은 `system` 을 포함한 어떤 글씨체에서도 항상 700 을 유지한다. 여기에 더해 **손글씨체 6종**(`gaegu` · `hi-melody` · `gamja` · `nanum-pen` · `ryuryu` · `kyobo2022`)을 고르면 `useFontSelect.ts` 가 `document.documentElement` 에 `data-handwriting="1"` 을 세우고, `html[data-handwriting="1"] *:not(img)` 가 앱 전체 텍스트(앞면 표현 · 뒷면 뜻/예문/설명/출처 · 헤더 · 하단 독 · 모든 시트/모달 · 지식맵)에 `font-synthesis: weight` · `font-synthesis-weight: auto` · `font-weight: 700` 을 적용한다(인라인 `fontWeight` 도 덮는다). **`system`(기본 정자체)** 을 고르면 속성이 제거되어 `#moreMenu` 바깥 화면은 원래 400/600/700/800 위계 그대로다. `#menuFontCurrent`·`FontSelectModal` 등 7폰트 × 24조합(라이트/다크 × ko/en/ja × +0/+2/+4/+6 = 168조합)에서 가로 넘침 0px · 줄바꿈 0 · 겹침 0 · 잘림 0 · 콘솔 에러 0 을 확인했다(2026-12-22).
- **iOS 효과음 복구 + 첫 로드 카드 되돌림 수정(PR #21)**: `src/utils/sound.ts` · `src/utils/flipSound.ts` · `src/App.tsx`. ① 상태 판정을 `suspended` → **`state !== 'running'`**(`suspended` · `interrupted` · `closed`)으로 통일하고, 재생은 `resume()` Promise 완료를 기다려 `running` 확인 후에만 스케줄한다(`ensureAudioRunning` · `ensureRunningContext`, 대기 상한 800ms). 실패 · 타임아웃 · `closed` 시 컨텍스트를 재생성하며(이전 컨텍스트 `close()`) 디코드된 `book` AudioBuffer 는 재사용한다. ② `App.tsx` 의 `once: true` 1회성 unlock 을 `pointerup` · `touchend` · `mousedown` · `click` · `keydown`(`capture: true, passive: true`) **지속 감시**로 교체(`running` 이면 early return — 백그라운드 · 전화 복귀 후 다시 잠겨도 다음 제스처에서 복구). `visibilitychange`(`visible` 복귀) · `pageshow` · `ctx.addEventListener('statechange', ...)` 복구 핸들러(`recoverAudio()`) 추가. ③ `book` 넘김 소리: `startBookFlipBuffer` 가 `ctx.state === 'running'` 일 때만 `true` 를 반환해 폴백이 실제로 동작하고, 버퍼 미준비 시 같은 제스처 안에서 `HTMLAudioElement` 로 즉시 폴백 + 백그라운드 프리로드만 진행한다(늦은 `.then()` WebAudio 재생 금지 → 중복 · 지연 겹침 0). ④ 첫 로드 1초 내 비동기 덱 갱신(같은 덱)이 도착해도 **동일 카드 id 를 유지하면** `flipped` 상태와 재생 중 오디오를 보존한다(덱 변경 · 카드 id 변경 · pendingJump 일 때만 앞면 초기화 + `stopAudio()`). 검증 60/60 PASS(390×844 Playwright · iOS interrupted 모의 · book 미준비/차단 폴백 · 카드 되돌림 회귀 · 157/306 배지 · 손글씨체 700 · 콘솔 0 · 넘침 0px).
- **카드 앞·뒷면 배경색 구분 — 깨끗한 화이트 ↔ 은은한 민트 틴트(PR #22)**: `src/styles/daily-express.css` 1안. 앞면 `.face-front` = 라이트 `#FFFFFF` · 다크 `#171C24`(`var(--surface)`), 테두리 `var(--line)`(라이트 `#E3E6EB` · 다크 `#2A313D`). 뒷면 `.face-back` = 라이트 `#EEF7F5` · 테두리 `rgba(11,143,122,0.24)`, 다크 `#162F2D`(딥 틸) · 테두리 `rgba(62,201,174,0.36)` — 다크에서도 앞↔뒤가 한눈에 구분된다. `prefers-color-scheme: dark`와 `html[data-theme="dark"]` 양쪽에 동일 규칙. 뒷면 전용 `--back-accent`·`--back-muted`(라이트 `#087766`·`#5f6774`, 다크 `#3ec9ae`·`#9aa3b2`)로 민트 배경 위 본문·라벨 대비 AA를 유지하고, 예문 박스 `.example-box`는 라이트 `rgba(255,255,255,0.72)` / 다크 `rgba(255,255,255,0.05)` + 미세 민트 테두리로 카드 안 계층을 또렷하게 했다. 다크 뒷면 가독성 보정: 출처 `#backSource` `#aab4c3`·opacity 1, 예문 듣기 버튼 라벨 `#8ff5df`, 유사 표현 휠 near 0.80 · far 0.68 · 점수 `#6fe2cc` → 뒷면 모든 텍스트 WCAG AA(일반 ≥4.5:1 · 큰 글씨 ≥3:1 · 아이콘 ≥3:1) 통과. 검증 32/32 PASS(390×844 Playwright · 라이트/다크 · `prefers-color-scheme` 경로 · JA 읽기 표기 · 콘솔 0 · 넘침 0px · 스크린샷 `downloads/dee-pr22-{front,back}-{light,dark}-390.png`).
- **듣기 완료 기반 3단계 학습 상태 + 지식맵 헤더 필터 숫자(PR #23)**: ① `useAudioPlayer.ts` — `useAudioPlayer({ onPlayComplete })` 옵션 추가(기본 인자 `{}` 로 기존 `useAudioPlayer()` 호출과 호환). `audio.onended` 와 TTS 폴백 `utter.onend` 의 **정상 완료 시에만** `onPlayComplete(item, kind)` 호출 (`seqRef` 가드로 중간 정지·카드 전환·에러·`stop()` 후 늦은 이벤트는 무시). ② `useProgress.ts` — 덱별 `listenCounts` 저장소(`english-expressions-practice:listen-counts` / `…:ja:listen-counts`, `{ [item.id]: number }`) + `getListenCount(id, trackId?)` + `recordListenComplete(id, trackId?)` → ① 완료 횟수 `+1` 저장 → ② 아직 `seen` 이 아니면 `markSeen(id)` (`본 것` 등록 + 일일 로그 `enSeen`/`jaSeen` +1) → ③ `count >= LISTEN_KNOWN_THRESHOLD(5)` 이고 아직 `known` 이 아니면 `known` 자동 등록 + `leitner` 갱신(`box 1`) + 일일 로그 `known` +1. 기존 `seen`/`known` 데이터·수동 `toggleKnown`·카드 뒤집기 `markSeen`(`handleFlip`)은 **그대로 유지**한다(자동 본 것 해제 없음 — 사용자 지시). `trackId` 가 현재 덱과 다르면(지식맵에서 다른 트랙 재생) 그 트랙의 `localStorage` 에 직접 기록하고 `App.tsx` 가 `seenTick` 을 올려 지식맵이 즉시 다시 그린다. ③ `KnowledgeMap3D.tsx` + `daily-express.css` — `wcFilterPool()` 단일 필터(범위·범례 상태·검색어)를 `buildScene` 과 헤더 숫자 `#wcFilterCount`(`data-fs-lock="1"`, `data-count`, `tabular-nums`, 라이트 `#075a4d`/`rgba(11,143,122,.12)` · 다크 `#b5fbee`/`rgba(45,212,191,.20)` — 대비 6.61:1 · 9.90:1)가 함께 사용. 검색어 입력 시 장면 노드도 좁혀지고 `✕` 지우기(`handleSearchClear`)로 전체 복귀. 검증 38/38 PASS(390×844 Playwright · 뒤집기 seen +1 유지 · 1/4/5회 완료 → seen/known/leitner · 중간 정지·카드 전환 무시 · 필터 15단계+검색 5종 배지==노드 수 · 지식맵 EN/JA 듣기 완료 · 콘솔 0 · 넘침 0px · 스크린샷 `downloads/dee-pr23-map-count-{light,dark}-390.png`). i18n 문구·데이터·`public/sw.js` 변경 없음.
- **유리 알약 토스트 — 《세 줄 일기》 `.tld-toast` 차용 + 듣기 완료 피드백(PR #24)**: `ShareToast.tsx` + `daily-express.css`. ① 기존 `#shareToast` · `role="status" aria-live="polite"` · `.show` · 2.6초 타이머 그대로, `.tld-toast`의 유리 알약(라이트 `rgba(255,255,255,.90)` / 다크 `rgba(30,36,47,.92)` · `backdrop-filter: blur(16px) saturate(170%)` · `border-radius: 999px` · `box-shadow: 0 12px 30px` · `translate(-50%, 10px) → 0` · `max-width: calc(100vw - 44px)` · `prefers-reduced-motion` 전환 최소화)으로 업그레이드하고 `info`(인디고) · `success`(에메랄드) · `warning`(앰버) · `error`(레드) 톤을 `.pk-toast-*` 색 체계(라이트·다크 + `prefers-color-scheme` 경로)로 정의(`data-type`, 기본 `info`). ② `App.showToast(message, opts?)` 가 `type`(문자열 또는 `{ type }`)을 받고 `PwaInstallSheet.onToast(text, type)` 과 연동 — `FlashCard` 좋아요/알아요/복사·`ReviewSheet`·PDF·공유·설치 토스트에 톤 매핑. ③ PR #23 듣기 완료에 연결 — `recordListenComplete` 결과 **처음 seen 이 될 때 `info`** `listenSeenToast`, **5회로 known 이 될 때 `success`** `listenKnownToast`, 2~4회는 토스트 없음(카드 배지만). i18n `listenSeenToast`·`listenKnownToast` 2키 × ko/en/ja(version 9 · 227키 · RTDB 동기화 완료). ④ 위치 `bottom: calc(140px + env(safe-area-inset-bottom))` — 390×844 실측 하단 독 top 742 · `← 뒤로` 칩 top 713 위로 겹침 0(여유 38 / 9px), z-index 10050. 검증 32/32 PASS(390×844 Playwright · 라이트/다크 · 1회 info / 2~4회 미노출 / 5회 success · 수동 알아요·복사·복사 실패 톤 · `backdrop-filter: blur(16px) saturate(1.7)`·`999px`·`max-width 346px`·하단 겹침 0·넘침 0px·콘솔 0·reduced-motion · 스크린샷 `downloads/dee-pr24-toast-{seen-light,known-light,known-dark}-390.png`).
- **토스트 상단 이동 + 2줄 카운트다운 + 5회 암기 완료 팡파레(PR #25)**: `ShareToast.tsx` · `App.tsx` · `daily-express.css` · `src/lib/celebrateFanfare.ts`. ① `#shareToast` 위치를 화면 하단(`bottom: 140px`)에서 **카드 헤더 밴드(36px) 바로 아래 가운데**로 옮겼다 — `ShareToast` 가 `#cardFlipper` 상단을 실측해 `top = 카드 top + 헤더 밴드 36 + 간격 12`(390×844 → `top 98` · 헤더 하단 86 과 12px 간격 · 가로 중앙 오차 0px)를 인라인으로 적용하고 등장은 위→아래 `translate(-50%, -8px) → translate(-50%, 0)`. 뒷면(`.flipped`) 본문 밀림 보정(`html:has(#shareToast.show)` `.back-scroll` `padding-top: 80px`)은 PR #28 에서 제거되어 앞·뒷면 모두 완전 플로팅 오버레이(레이아웃 시프트 0px)다. ② 1~4회 듣기 완료는 **2줄 유리 카드**(`.share-toast-two-line` · `border-radius: 20px` · `padding: 10px 18px` · 둘째 줄 `.share-toast-sub` 12px · opacity 0.9): 1회 `info` `👀 본 것으로 기록했어요` / `암기까지 -4 번 반복 ~ 화이팅 ~`, 2~4회 `info` `🎧 {count}회 듣기 완료` / `암기까지 -{n} 번 반복 ~ 화이팅 ~`(n = 5 − count). 5회(known 신규 자동 등록)는 기존 1줄 `success` 알약(`999px`) `🎉 5회 듣기 완료! 알아요에 담았어요` 그대로. 복사·실패·수동 토글 등 기존 1줄 토스트는 999px 알약 유지. ③ **5회 듣기로 `known` 이 새로 자동 마킹되는 순간 1회만** 《세 줄 일기》 PR #43 `celebrateFanfare.ts` 이식 모듈(`src/lib/celebrateFanfare.ts` · 외부 의존성 0 · 공용 `AudioContext` 재사용 · `page-sound === 'off'` 면 무음 · 도배 방지 쿨다운 1200ms)로 6음 하프 아르페지오(C5→E5→G5→B5→C6→E6 · 배음 2× · ~1.0s) + 풀스크린 `#deeGoalConfetti` 캔버스 색종이 축포(좌우 하단 → 중앙 → 대각선 + 반짝이 비 · 2.6초 뒤 DOM 자동 제거 · `prefers-reduced-motion` 이면 축포 생략)를 발화한다. 수동 `알아요` · 1~4회 · 이미 `known` 재청취는 무발화. ④ i18n `listenProgressToast` · `listenCountdownLine` 2키 × ko/en/ja(version 10 · 229키 · RTDB 동기화 완료). 검증 **62/62 PASS**(390×844 Playwright · 라이트/다크 · 앞/뒷면 · reduced-motion · page-sound off · 2줄 `top 98` · 헤더 간격 12 · 앞면 본문 여유 132.61 · 뒷면 본문 `top 171` vs 토스트 하단 162.59(8.41px) · 중앙 오차 0 · 가로 넘침 0px · 5회 oscillator 12개(6음×2) + 색종이 DOM 자동 제거 · 콘솔 0 · 스크린샷 `downloads/dee-pr25-{toast-top-light,toast-top-dark,fanfare-light}-390.png`).
- **지식맵 TabBar + NN diagram 레이어형 NN(PR #26)**: `src/components/TabBar.tsx`(신규 공용 유리 알약 세그먼트 탭 · `role="tablist"`/`role="tab"`/`aria-selected` · ←/→/Home/End 키보드 이동 · 라이트/다크) · `src/components/KnowledgeMapNN.tsx` · `src/utils/knowledgeMapDraw.ts`(Sphere 와 공용 `drawSphereNodeGlyph`·`getAppFontFamilyForCanvas`·`roundRectPath`) · `KnowledgeMap3D.tsx` · `daily-express.css` · `i18n` `kmapTabSphere`·`kmapTabNn` 2키. ① 검색창(`표현, 뜻 검색`) 바로 아래 `TabBar`(`Sphere` | `NN diagram`) — 탭 전환 시 검색어·범위(`all`/`en`/`ja`)·범례 필터(`unseen`/`seen` 등) 상태 유지. ② 탭 1 **Sphere** 는 기존 Fibonacci Sphere 그대로(NN 탭일 땐 Sphere RAF 정지). ③ 탭 2 **NN diagram**: 왼쪽 EN 밴드(최대 6 레인) · 중앙 허브(교차 연결 가중 연결도 상위, 24개 이상일 때 6~28개) · 오른쪽 JA 밴드, 열 안은 미학습→본 것 그룹 + barycenter 정렬, 노드 글리프는 Sphere 와 동일(🌸🌹🍊🍎), `cosSimilarity` Top-5 를 가는 실선 베지어 리본으로 연결(기본 라이트 `rgba(100,116,139,0.22)` / 다크 `rgba(203,213,225,0.24)`, 필터 시 `unseen:ja #DC2626/#F87171` · `unseen:en #2563EB/#60A5FA` · `seen:ja #CA8A04/#FACC15` · `seen:en #7C3AED/#A78BFA`, 선택 노드 연결 리본 강조 + 나머지 흐리게), 노드 탭 → 기존 `#wcPopover` · 드래그 팬 · 휠/핀치/버튼(+ −)/⟲ 초기화, 상시 RAF 루프 없이 상태·드래그·줌·선택·리사이즈·테마 변경 시에만 rAF 1프레임(on-demand) + 글리프 스프라이트 캐시. ④ 검증 71/71 PASS(390×844 Playwright · 라이트/다크 · 탭 상태 유지 · 기본 회색/밝은 회색 픽셀 · 4종 필터 색 픽셀(라이트/다크) · 노드 탭 팝오버 · 줌/팬/휠/초기화 · 키보드 탭 · 콘솔 0 · 넘침 0px · 스크린샷 `downloads/dee-pr26-nn-{light,dark,filter-ja-unseen,filter-en-seen}-390.png`). i18n `kmapTabSphere`·`kmapTabNn` 2키 × ko/en/ja 를 PR #25 키(`listenProgressToast`·`listenCountdownLine`)와 합쳐 **version 11 · 231키** · RTDB `/i18n/daily-english-express` 동기화 완료.
- **카탈로그 IDB 이전 + JS 번들 경량화(PR #27 · P0-1~P0-4)**: `src/utils/catalogCache.ts`(신규 · IndexedDB **`de_catalog_cache_v1`** > object store `catalog` · 레코드 키 `expressions` 에 `ExpressionsCacheEnvelope` 1건 · 오디오 `de_audio_cache_v1` 과 분리 · 읽기 `readCatalogEnvelope()`/쓰기 `writeCatalogEnvelope()` 모두 try/catch + open 1.5s 타임아웃으로 프라이빗 브라우징·IDB 차단에서도 예외 0) · `src/hooks/useDeckData.ts` · `src/components/CatalogStateCard.tsx`(신규) · `src/App.tsx` · `daily-express.css` · `public/sw.js` · i18n 4키. ① **P0-1** `saveCachedExpressions` 의 레거시 이중 쓰기(`daily-express:expressions-unified-v2`) 삭제 · `readCachedLocalExpressions` 의 레거시 읽기는 구버전 1회 마이그레이션용 유지. ② **P0-2** 카탈로그 캐시를 IDB 로 이전 — 첫 렌더 전 구 localStorage 캐시(2키) 읽기 → 마운트 후 비동기 IDB 확인, IDB 히트 시 즉시 사용+구 localStorage 키 정리, IDB 가 비면 구 localStorage 캐시를 IDB 로 1회 이전 후 2키 `removeItem`. Firestore/정적 fetch 성공 시 IDB 에만 저장하고 성공 후 구 키 2종 정리, **IDB 사용 불가 시에만** `localStorage['de_expressions_cache_v1']` 단일 키 폴백. ③ **P0-3** `import data/expressions.json`(JS 번들 인라인)과 `?url`(assets/expressions-<hash>.json) 삭제 → 정적 폴백은 closeBundle 복사본 `./data/expressions.json` 단일 경로 · `dist/` 표현 사본 3벌→1벌 · 첫 실행(캐시 없음)은 빈 항목 + `loading` 으로 시작해 `CatalogStateCard`(스피너) → Firestore/정적 fetch 결과 즉시 렌더, 둘 다 실패 시 i18n 4키(`catalogLoadingTitle`·`catalogErrorTitle`·`catalogErrorDesc`·`catalogRetry`) 재시도 카드 → `refresh()` 재시도. `App.tsx` 가 `allItems.length===0 && (loading|error)` 일 때 FlashCard 대신 `CatalogStateCard` 로 분기하고, 빈 항목에서 BrowseSheet/KnowledgeMap3D/KnowledgeMapNN 크래시 0 확인. ④ **P0-4** `public/sw.js` `CORE_ASSETS` 에서 `./data/expressions.json`·`./assets/og-thumbnail.png` 제거(오디오 Storage 1순위·외부 호스트 bypass·CACHE_NAME 자동 스탬프 유지). ⑤ 실측: `dist/assets/index-*.js` raw **795,770 → 451,696 B**(-344,074 · -43.2%) · gzip **238,706 → 143,573 B**(-95,133 · -39.8%) · `dist/` expressions 사본 **3 → 1벌** · CORE_ASSETS+해시자산 precache **2,885,263 → 982,423 B**(2.89 → 0.98 MB). ⑥ 검증 **66/66 PASS**(390×844 Playwright · A 첫 방문=IDB 467 저장·localStorage 카탈로그 0 B / B 오프라인 재방문=IDB 467 즉시 렌더 / C1 `de_expressions_cache_v1`·C2 레거시 키 1회 이전 후 두 키 0 B / D Firestore+정적 차단→재시도 카드→복구 후 467 로드 · 라이트/다크 · 회귀 PR #25 토스트 top 98·2줄 카운트다운·팡파레 `#deeGoalConfetti`, PR #26 TabBar·NN 467노드·1496엣지 · 콘솔/페이지 에러 0 · 가로 넘침 0px · 스크린샷 `downloads/dee-pr27-loaded-light-390.png`·`downloads/dee-pr27-error-retry-390.png`). i18n `catalogLoadingTitle`·`catalogErrorTitle`·`catalogErrorDesc`·`catalogRetry` 4키 × ko/en/ja 추가 → **version 12 · 235키** · RTDB `/i18n/daily-english-express` 동기화 완료.
- **토스트 완전 플로팅(PR #28)**: `src/styles/daily-express.css` — PR #25 의 뒷면 본문 밀림 보정(`html:has(#shareToast.show) .card-flipper.flipped .face-back .back-scroll { padding-top: 80px }` · `.face-back .back-scroll` transition · reduced-motion 셀렉터)을 제거했다. `.share-toast` 의 `position: fixed` · `z-index: 10050` · `pointer-events: none` · `backdrop-filter: blur(16px) saturate(170%)` 는 그대로 두어 앞·뒷면 모두 본문 밀림 없는 완전 플로팅 오버레이 — 토스트 표시 전/중 `.back-expr` 이동 **0px**(레이아웃 시프트 0px).
- **찾아보기 지연 인덱스 + 120ms 디바운스 + 초기 렌더 100건 상한 + 더 보기(PR #29 · P0-6)**: `src/components/BrowseSheet.tsx` · `src/styles/daily-express.css` · i18n `browseLoadMore` 1키. ① **지연 인덱스(Lazy Index)** — `hasOpenedRef`/`hasOpened` 로 시트가 한 번도 열리기 전에는 `buildIndexForDeck` 을 호출하지 않고 빈 배열 반환, 처음 열릴 때 1회만 빌드(`allItems` 변경 시에는 이미 열렸을 때만 재빌드). ② **120ms 입력 디바운스** — `query` 는 `<input>` 에 즉시 반영하고 `runBrowseSearch` 에 넘기는 `debouncedQuery` 만 120ms 디바운스(`query === ''` 즉시 비우기). ③ **초기 렌더 상한 `BROWSE_PAGE_SIZE = 100`** — `visibleLimit` state(기본 100)로 카드 DOM 을 100개까지만 렌더, `debouncedQuery`/`scope`/`filter`/`open` 재오픈 시 `useLayoutEffect` 로 100 리셋(전체 건수 배지 `#sheetBrowseCountLabel` 은 전체 수 그대로). ④ 결과가 `visibleLimit` 보다 많으면 리스트 하단에 유리 알약 `#browseLoadMoreBtn` **`더 보기 (+N)`**(`N = min(100, 남은 수)`, 라이트/다크) 표시 → 탭하면 `visibleLimit += 100`, 다 보이면 버튼 숨김. ⑤ 검증 **94/94 PASS**(390×844 Playwright · 라이트/다크 · 첫 오픈 전 인덱스 미빌드 계측/첫 오픈 1회 빌드/재오픈 재빌드 0 · 전체 건수 467 배지 유지 · 초기 DOM 100개 · 더 보기 200→300→400→467 후 숨김 · `the`=152·`time`=19 120ms 디바운스(40ms 시점 이전 결과 유지)·빈 입력 즉시 · visibleLimit 467/200→100 리셋 · 범위 ALL/EN(159)/JA(308) · 좋아요 필터(EN 3·JA 2·ALL 5) · 항목 탭 카드 점프+시트 닫힘 · 콘솔/페이지 에러 0 · 가로 넘침 0px · 스크린샷 `downloads/dee-pr29-browse-cap-{light,dark}-390.png`). i18n `browseLoadMore`(`더 보기 (+{n})` / `Show more (+{n})` / `もっと見る (+{n})`) 1키 × ko/en/ja 추가 → **version 13 · 236키** · RTDB `/i18n/daily-english-express` 동기화 완료(PUT 200 · GET verify 200).
- **6회 이상 듣기 완료 2줄 유리 토스트(PR #30)**: `src/App.tsx` · i18n `listenRepeatBoostLine` 1키. 듣기 완료(`onended`) 핸들러에서 **6회 이상(`count >= 6`)** 정상 완료 시(이미 `known` 인 카드 포함) **2줄 `info` 유리 토스트**(`#shareToast` · `.share-toast-two-line` · 완전 플로팅)만 표시한다 — 1줄 `🎧 {count}회 듣기 완료`(기존 `listenProgressToast`) / 2줄 `반복은 장기기억의 필수 ~ 화이팅`(`listenRepeatBoostLine`). **팡파레·색종이 축포는 절대 발화하지 않는다**(5회 신규 `known` 달성 1회만 유지). 1회(`listenSeenToast` info 2줄 카운트다운)·2~4회(`listenProgressToast` info 2줄 카운트다운)·5회(`listenKnownToast` success 1줄 + 팡파레 12 oscillator + `#deeGoalConfetti`)·이미 `known` 카드의 5회 재청취(무토스트)는 100% 그대로다. i18n `listenRepeatBoostLine`(`반복은 장기기억의 필수 ~ 화이팅` / `Repetition builds long-term memory ~ Keep going` / `繰り返しは長期記憶の鍵 ~ ファイト`) 1키 × ko/en/ja 추가 → **version 14 · 237키** · RTDB `/i18n/daily-english-express` 동기화 완료(PUT 200 · GET verify 200). 검증 **44/44 PASS**(390×844 Playwright · 라이트/다크 · 5회 회귀 success 1줄 + 팡파레 12 osc + 축포 · 6회 info 2줄 `🎧 6회 듣기 완료` / `반복은 장기기억의 필수 ~ 화이팅` · 팡파레/축포 0 · 뒷면 `.back-scroll` `padding-top` 0px · `#backExpr` 이동 0.0px · fixed/10050/backdrop blur(16px) saturate(1.7) · top 98 · 중앙 195 · 7회 info 2줄 `🎧 7회 듣기 완료` · 팡파레/축포 0 · 콘솔/페이지 에러 0 · 가로 넘침 0px · 스크린샷 `downloads/dee-pr30-repeat6-{light,dark}-390.png`).
- **PDF 내보내기 안전 상한 200개 + 3언어 안내 토스트(PR #31 · P0-5)**: `src/utils/exportPdf.ts` · `src/App.tsx` · `src/components/ShareToast.tsx` · `src/styles/daily-express.css` · i18n `pdfCappedToast` 1키. ① `export const MAX_PDF_ITEMS = 200;` — `buildDeckPdfBlob` 이 `items.length > MAX_PDF_ITEMS` 이면 **기존 정렬 앞쪽 200개**(`items.slice(0, MAX_PDF_ITEMS)`)만 생성한다(표지 1 + 목차 6 + 본문 67 = **최대 74p** · iOS OOM 방지). ② `BuildDeckPdfOptions.onMeta?: (meta: PdfBuildMeta) => void` 로 `{truncated, originalCount, includedCount, totalPages}` 를 전달(기존 호출부 호환 — 생략 가능). ③ 표지 제목(`{n}`)·통계 박스(`수록 표현` · `전체 분량` Np)·본문 머리글·목차·본문 페이지가 모두 **실제 포함된 수(200)와 실제 페이지 수(74p)** 로 정직하게 계산된다(기존 A4 레이아웃·폰트·색·표지·2단 목차 디자인 100% 보존). ④ `App.handleDownloadPdf` 는 `onMeta` 로 메타를 받아 파일명도 포함 수(`daily-express-ja-200-ko.pdf`)로 저장하고, `truncated === true` 이면 `pdfCappedToast` **warning 유리 토스트**를 띄운다 — `ko` `안전한 저장을 위해 {n}개 중 {max}개만 PDF로 만들었어요` / `en` `Included {max} of {n} expressions to keep PDF generation safe` / `ja` `安全に作成するため、{n}件中{max}件をPDFに含めました`. ⑤ `ShareToast` 에 `wrap` prop + `.share-toast-wrap`(20px 라운드 · white-space normal · `word-break: keep-all` · `text-wrap: balance` · `max-width: calc(100vw - 32px)`)을 추가해 긴 안내 문구가 말줄임 없이 2줄로 펼쳐 보이도록 했다(기존 1줄 999px 알약 토스트는 그대로). i18n `pdfCappedToast` 1키 × ko/en/ja 추가 → **version 15 · 238키** · RTDB `/i18n/daily-english-express` 동기화 완료(PUT 200 · GET verify 200). 검증 **UI 27/27 + 모듈 메타 4/4 PASS**(390×844 Playwright · EN 159개 `truncated:false` · 표지 159 · **59p**(1+5+53) · PDF `/Count 59` · 파일명 `daily-express-en-159-ko.pdf` · 성공 토스트만 · JA 308개 `truncated:true` · 정확히 앞쪽 200개(201번 제외) · 표지 200 · **74p**(1+6+67) · PDF `/Count 74` · 파일명 `daily-express-ja-200-ko.pdf` · `pdfCappedToast` warning 2줄 펼침 · 콘솔/페이지 에러 0 · 가로 넘침 0px · 스크린샷 `downloads/dee-pr31-pdf-cap-toast-390.png`).
- **dist/ 학습 MP3 제외 · Firebase Storage 전용(PR #32 · P1-1)**: `vite.config.ts` `RUNTIME_DIRS` 를 `['data', 'assets']` 로 줄이고 `copyRuntimeAssetsPlugin()` 이 `audio/flip-book.mp3` **1개만** `dist/audio/flip-book.mp3` 로 복사한다(책 넘김 효과음 · 원본 없으면 빌드 실패). 학습 MP3 934개(+효과음 1개)는 Firebase Storage(`daily-express/audio/**`) 전용이라 `dist/`·Git 에 복사하지 않는다(PR #32 당시 Git 원본은 보존 → PR #33 에서 Git 추적 해제). `.github/workflows/ci-vite.yml` `Verify dist output` 은 `src_mp3 == dist_mp3` 대신 `dist/audio/flip-book.mp3` 존재 + `dist/audio` MP3 정확히 1개(`flip-book.mp3`) 이름까지 검증한다. `public/sw.js` `CORE_ASSETS` 는 `./audio/flip-book.mp3` 만 유지(학습 MP3 미포함). 실측 `dist/` **23,836,625 B(971파일 · MP3 935) → 5,379,425 B(37파일 · MP3 1)** = **-18,457,200 B(-77.43%)** · `dist/audio/` **18,469,680 B(935개) → 12,480 B(1개)**. 검증 **24/24 PASS**(390×844 Playwright · EN `audio/159-e.mp3` · JA `audio/ja/308-e.mp3` Storage HTTP 200 `audio/mpeg` → `blob:` 재생 · `de_audio_cache_v1` `source:'storage'` 저장 · `./audio/*.mp3` 폴백 요청 0 · `audio/flip-book.mp3` 로컬 200·SW 캐시 · 콘솔/페이지 에러 0 · 가로 넘침 0px · 스크린샷 `downloads/dee-pr32-storage-only-390.png`). `npm run typecheck` 0 errors · `npm run build` PASS · `build.py` PASS.
- **Git `audio/` 학습 MP3 934개 추적 해제 · Firebase Storage 전용(PR #33 · P1-1)**: `git rm` 으로 `audio/*.mp3` 중 `flip-book.mp3` 제외 + `audio/ja/*.mp3` 전체 **934개**를 Git 추적·워킹트리에서 제거하고 `audio/flip-book.mp3` **1개만** 유지한다(`git ls-files audio` == `audio/flip-book.mp3`). `.gitignore` 에 `audio/*.mp3` · `audio/ja/` · `!audio/flip-book.mp3` 를 추가해 학습 MP3 재커밋을 막는다. `build.py` 는 로컬 `audio/` 934개 존재를 강제하지 않고 `audio/flip-book.mp3` 1개 존재만 검사하며 학습 MP3 기대 수(표현 수 × 2 = 934)를 Storage 전용으로 보고한다. `scripts/sync_after_add.py` 는 0/5·최종 Git 가드(학습 MP3 추적·스테이징 0건 · `flip-book.mp3` 추적 · gitignore 확인)를 거치고, 5/5 Firebase 동기화(Firestore + Storage MP3 업로드)를 **필수(must)** 로 실행한다 — 업로드 실패 시 0이 아닌 종료. **Firebase Storage `daily-express/audio/` 객체 935개는 건드리지 않는다.** 검증: `git ls-files audio` 1개 · `npm run typecheck` 0 errors · `npm run build` PASS(`dist/audio/flip-book.mp3` 1개) · `python3 build.py` OK · CI `ci-vite.yml` PASS.
- **찾아보기 검색창 ✕ 지우기 버튼(PR #35)**: `src/components/BrowseSheet.tsx` · `src/styles/daily-express.css`. `.search-box-wrap` 안에 지식맵 `#wcSearchClear`(`KnowledgeMap3D.tsx`)와 같은 패턴의 `#sheetBrowseClear`(`.wc-search-clear.browse-search-clear`)를 추가 — `query.length > 0`일 때만 `inline-flex` 표시, 기존 i18n `wcSearchClearAria` 재사용(i18n JSON/RTDB 변경 0건). `.search-box-wrap` `position: relative` · `#sheetBrowseInput` `padding-right: 52px` · 버튼 36×36px(`top: 50%; right: 10px; transform: translateY(-50%)`) · 라이트 4.85:1 · 다크 6.12:1. 탭 시 `setQuery('')` · `setDebouncedQuery('')` · `inputRef.current?.focus()` → 디바운스 대기 없이(실측 22~63ms) 즉시 전체 467건 복원 · 포커스 유지. 검증 **68/68 PASS**(390×844 Playwright 라이트/다크 · 빈 상태 숨김 · `great` 10건 필터 · 긴 검색어 74자 겹침 0px · 가로 넘침 0px · 콘솔/페이지 에러 0 · 스크린샷 `downloads/dee-pr35-browse-clear-{light,dark}-390.png`).
- **3그룹 Shuffle + 비슷한 표현 최대 10개(PR #46)**: `src/utils/deckHelpers.ts` · `src/App.tsx` · `src/components/FlashCard.tsx` · `scripts/cosSimilarityCalcAndApply.py` · `scripts/sync_after_add.py` · `data/expressions.json`. ① **3그룹 Shuffle** — `buildGroupedShuffleOrder(items, order, isSeen, isKnown)` 가 현재 순서를 `group1`(안 본 것 `!seen && !known`) → `group2`(봤지만 안 외운 것 `seen && !known`) → `group3`(외운 것 `known` · `!seen && known` 엣지도 여기)로 나눠 그룹마다 Fisher-Yates(`shuffleArray`) 셔플 후 이어 붙인다(원본 배열 불변). `handleShuffle` 이 `shuffleArray(o)` 대신 이 헬퍼를 호출하고 `shuffledToast` · `playTap` · `flipped=false` · `pos=0` 은 그대로다. ② **`cosSimilarity` 최대 10개** — `cosSimilarityCalcAndApply.py` `top_k` 기본값 5→10(임계값 `min_score 0.01` 유지 · 부족하면 있는 만큼만) 재계산으로 475표현 중 355개가 10개(6개 이상 415개 · 평균 8.81 · 엣지 합계 4,184)가 됐고 `expressions`(meta·track_en·track_ja)를 Firestore에 동기화했다. ③ **UI 10개** — `FlashCard.tsx` `item.cosSimilarity.slice(0, 10)` (WheelPicker 구조 그대로 · `KnowledgeMap3D`·`KnowledgeMapNN` 의 Top-5 아크는 그대로 둔다). 검증 63/63 PASS(390×844 Playwright · 3그룹 경계 123/151 · 휠 10행·스크롤·탭 점프 · EN 19 4행 · 지식맵 475노드 Sphere/NN · 콘솔 0 · 넘침 0px · `downloads/dee-pr46-similar-10-{light,dark}-390.png`).
- **cosSimilarity 역색인 고속화 + N ≥ 2,000 자동 압축 포맷(PR #47)**: `scripts/cosSimilarityCalcAndApply.py` · `scripts/validate_deck.py` · `src/types/express.ts` · `src/utils/similarityHelpers.ts` · `src/components/FlashCard.tsx` · `src/components/KnowledgeMap3D.tsx` · `src/components/KnowledgeMapNN.tsx`. ① **역색인(inverted index)** — `term → [(doc_idx, tfidf)]` 포스팅 리스트를 1회 구축해 자기 문서와 term 을 공유하는 `dot > 0` 후보에만 내적을 누적한다(기존 O(N²) 전수 이중 루프 제거). 475표현이 기존 PR #46 결과와 **475/475 점수·순위 100% 동일**(엣지 합계 4,184 유지) · 합성 2,050건에서 레거시와 2,050/2,050 동일. 실측 475건 0.081s(기존 0.289s · 3.58×) · 2,050건 2.93s(기존 10.16s · 3.46×). ② **자동 압축 임계치 `COMPACT_THRESHOLD = 2000`** — `compute_cosine_similarity(..., compact: bool | None = None)` 기본값은 `len(items) >= 2000` 이면 자동으로 압축 배열 포맷(`["en:02", 0.1913]` · `round(score, 4)`) + `[auto-compact] N={n} >= 2000 → compact tuple format enabled` 로그, `len(items) < 2000` 이면 기존 객체 포맷(`{"key","trackId","id","score"}`) 그대로(475표현 출력 바이트 동일 · `data/expressions.json` 무변경). 테스트용 수동 override `--compact` / `--no-compact`. ③ **프론트 공용 양방향 파서 `normalizeCosSimilarity(raw): NormalizedSimEntry[]`**(`src/utils/similarityHelpers.ts`) — 객체 포맷 · 압축 배열 포맷 · 혼합 입력을 순서 그대로 정규화하고 잘못된/빈 항목은 예외 없이 건너뛴다. `CosSimilarityEntry = CosSimilarityEdge | CosSimilarityTuple` 로 타입을 확장하고 `FlashCard`(최대 10개 휠) · `KnowledgeMap3D`(Top-5 연결 아크·팝오버) · `KnowledgeMapNN`(Top-5 리본·연결 라벨 정렬)가 모두 이 파서만 쓴다. ④ `scripts/validate_deck.py` — `cosSimilarity` 원소가 객체 포맷 · 압축 배열 포맷 둘 다 통과(잘못된 원소는 `cosSimilarity[i] …` 로 보고). 검증: Python 14/14 PASS(475 동등성 · 2,050 자동 압축 로그 · 1,999 객체/2,000 자동 압축 경계 · override) · TS 단위 9/9 PASS(객체·배열·혼합·깨진 입력·475 왕복) · `validate_deck.py --audio-mode skip` PASS · `npm run typecheck` 0 errors · `npm run build` PASS · 390×844 Playwright 34/34 PASS(객체 포맷 + 정적 응답을 압축 배열로 치환한 2모드: 카드 뒤 유사 표현 10행 · 첫 행 `What's eating you? 19%` · 휠 탭 점프 · 지식맵 Sphere/NN 캔버스 · `#wcFilterCount 475` · 콘솔/페이지 에러 0 · 가로 넘침 0px · `downloads/dee-pr47-{object,compact}-{card-back,sphere,nn}-390.png`).
- **🇨🇳 코어 3트랙(en · ja · zh) 구조 확장(PR #48)**: `src/types/express.ts` · `src/config/decks.ts` · `src/hooks/useDeckData.ts` · `src/hooks/useProgress.ts` · `src/hooks/useAudioPlayer.ts` · `src/utils/progressCache.ts` · `src/utils/sessionCache.ts` · `src/utils/search.ts` · `src/utils/similarityHelpers.ts` · `src/components/{TrackBar,MoreSheet,BrowseSheet,FlashCard,KnowledgeMap3D,KnowledgeMapNN}.tsx` · `src/App.tsx` · `src/styles/daily-express.css`. ① `TrackId = 'en' | 'ja' | 'zh'`(UI 언어 `UiLang` 은 ko/en/ja 유지) · `isTrackId()`/`normalizeTrackId()`(미지 값 → `en`) · `DECK_META.zh`(🇨🇳 `Chn` · badge `ZH` · `audioPrefix: 'audio/zh/'` · `idbKeyPrefix: 'zh:'` · `ttsLang: 'zh-CN'` · 빈 상태 문구 ko/en/ja) · `DECK_ORDER = ['en','ja','zh']`. ② 덱 순환 `EN → JA → ZH → EN`(TrackBar compact·fill 토글 · MoreSheet 배지 `DECK_META[deck].badge`) · `?deck=zh` 딥링크 · `selected-deck` 저장. ③ `de_daily_log_v1` 에 **선택 필드 `zhSeen?: number`**(값이 있을 때만 기록 → 기존 `{ enSeen, jaSeen, known, quiz }` 100% 호환) · `TRACK_SEEN_FIELD` 로 트랙별 seen 필드 일반화 · IDB `de_progress_v1` `deck:zh` · `de_session_state_v1` `last:zh` 슬라이스 · `zh:*` localStorage 키 7종. ④ 찾아보기 범위 순환 `🌐 ALL → 🇺🇸 EN → 🇯🇵 JP → 🇨🇳 ZH`(ZH 0건 안내) · 인덱스·좋아요를 DECK_ORDER 기반으로 일반화 · FlashCard CJK 표현 클래스(`.is-ja` 공유)·읽기 `r` 유지·유사 항목 깃발 `DECK_META[tId].flag` · TTS `zh-CN`(voice 우선순위 · base rate 0.93) · `html[data-deck="zh"]` CJK 줄바꿈 규칙. ⑤ PR #49 범위 최소 유지: `KnowledgeMap3D` 는 `normalizeTrackId`+`zhSeen` 만 연결(범위/범례/글리프 3트랙은 #49) · NN diagram 은 2열 레이아웃이라 `zh` 노드를 풀에서 제외(크래시 방지) · PDF/회고 통계는 그대로. **미포함(후속)**: 중국어 시드 표현·MP3/Storage/Firestore·지식맵 3트랙·PDF/회고 3트랙(PR #49·#50). i18n 변경 0(현행 v16 · 240키 유지). 검증 107/107 PASS(390×844 Playwright 로컬 `dist` · 라이트/다크 · ZH 빈 상태 · EN 165/JA 314 회귀 · 콘솔/페이지 에러 0 · 가로 넘침 0px · 스크린샷 `downloads/dee-pr48-{zh-empty-light,zh-empty-dark,deck-en}-390.png`).
- **3트랙 지식맵 · 회고 · PDF + Noto Sans SC(PR #49)**: `src/components/KnowledgeMap3D.tsx` · `src/components/KnowledgeMapNN.tsx` · `src/utils/knowledgeMapDraw.ts` · `src/components/ReviewSheet.tsx` · `src/utils/review.ts` · `src/utils/reviewCard.ts` · `src/utils/exportPdf.ts` · `src/hooks/useFontSelect.ts` · `src/styles/daily-express.css` · `index.html` · `src/App.tsx` · i18n 8키. ① **지식맵 범위 순환** `🌐 ALL → 🇺🇸 EN → 🇯🇵 JP → 🇨🇳 ZH → ALL`, `WcStatus`/`parseWcStatus` 에 `unseen:zh`·`seen:zh` 추가(범례 순환 `전체 → 일어 → 영어 → 중국어 → 전체`), `wcScopeAriaZh`·`wcLegendUnseenZh`·`wcLegendSeenZh`·`wcBadgeUnseenZh`·`wcBadgeSeenZh`·팝오버 깃발 `DECK_META[tid].flag`, `zhSeenSet` 을 `wcFilterPool`·`buildScene` 에 연결. ② **zh 글리프** — 미학습 🌺 히비스커스 / 본 것 🍑 복숭아(`drawSphereNodeGlyph` zh 분기). ③ **NN diagram 3트랙** — KM3D 의 임시 zh 제외 제거(`nnPool = mapPool`), zh 가 있으면 4열(`EN | HUB | JA | ZH` · laneStep 8 · ZH 캡션은 우상단 줌 패드와 겹치지 않게 안쪽 클램프), 없으면 기존 2트랙 그대로, `zhSeen` prop · zh 필터 색 `unseen:zh #0891B2/#22D3EE` · `seen:zh #DB2777/#F472B6`. ④ **회고** — `de_daily_log_v1` `zhSeen`(없으면 0) 합산 → 월간 비교·12개월 차트·연간 요약·연간 PNG 카드(zhSeen > 0 일 때만 ZH 칩·`reviewSeenSubZh`, 0이면 기존 EN·JP 문구 그대로), `getMasteredStats` zh known/leitner 포함. ⑤ **PDF** — `DECK_META[deck]` 기준 3트랙(`pdfTitleZh`·`pdfCoverDescZh`, 표지 설명·머리글, 파일명 `daily-express-zh-{n}-{lang}.pdf`), `FONT_STACK` 에 Noto Sans SC. ⑥ **Noto Sans SC** — `index.html` Google Fonts link(400;500;700) + `--cjk-fallback` CSS 변수(손글씨·시스템 글씨체 뒤 CJK 폴백, `html[data-deck="ja"]` 는 Noto Sans JP 우선). i18n 8키 추가(ko/en/ja · `wcLegendUnseenTitle`·`wcLegendSeenTitle` 순환 문구 갱신) → **version 17 · 248키** · RTDB 동기화 완료(PUT 200 · verify 200). 검증 **155/155 PASS**(390×844 Playwright 로컬 `dist` · 실데이터 479 EN/JA 회귀 0 · 합성 zh fixture 484(Playwright route 가로채기 · `data/expressions.json` 무변경) · NN 노드 겹침/잘림 0 · zh 필터 색 4종 픽셀 · Review 하위 호환·zhSeen 합산 · zh PDF `daily-express-zh-5-ko.pdf` `/Count 4` · 콘솔/페이지 에러 0 · 가로 넘침 0px · 스크린샷 `downloads/dee-pr49-{sphere-zh-light,nn-zh-light,nn-zh-dark,review-zh}-390.png`).
- **🇨🇳 중국어 52표현 · MP3 104개 · Storage/Firestore 동기화(PR #50)**: `data/expressions.json` · `.gitignore` · `build.py` · `scripts/sync_after_add.py` · `AGENTS.md` · `README.md`. ① **중국어(`trackId:"zh"`) 52개**(id `01`~`52` · 모두 아주 쉬운 HSK 1 수준 일상 중국어 · 성조 병음 `r` 필수 · 짧은 1문장 예문 `x`) = **핵심 12**(일상 4 `慢慢来`·`我请客`·`加油`·`早点休息` · 직장 4 `辛苦了`·`我们确认一下`·`马上就好`·`没问题` · 성경/신앙 4 `平安`·`感恩`·`一步一步`·`不要担心`) + **생 기초 30**(id `13`~`42` · 인사·이해·자기소개·주문·가격·길찾기·도움·오늘/내일) + **생 초보 10**(id `43`~`52` · `你好`·`谢谢`·`对不起`·`没关系`·`好的`·`不是`·`再见`·`请`·`多少钱？`·`在哪里？`) — 기초 30과 초보 10 사이 중복 0. ② **총 531표현 = EN 165 · JA 314 · ZH 52**, 기존 EN 165·JA 314 항목 무변경. ③ `cosSimilarity` Top-10 전체 재계산(531 · object 포맷 · cross-track matches 475 · 엣지 4,755 · zh 항목 51개가 교차 링크 · 비-zh 198개가 zh와 링크). ④ `edge-tts` `zh-CN-XiaoxiaoNeural`(표현 `-6%`) / `zh-CN-YunxiNeural`(예문 `-5%`)로 **MP3 104개**(`audio/zh/{id}-e.mp3`·`-ex.mp3` · ffprobe mp3 104/104 · 평균 2.24s · 1,395,504 B) → Firebase Storage `daily-express/audio/zh/**` 업로드(공개 GET 200·MD5 104/104 · 원격 객체 **1,063개** = 학습 1,062 + flip-book 1). ⑤ Firestore `expressions/meta`(itemCount 531) + `track_en` 165 · `track_ja` 314 · `track_zh` 52 동기화(공개 REST 200 · `track_zh` 로컬과 동일). ⑥ `.gitignore`에 `audio/zh/` 추가(학습 MP3 Git 추적 0 · `git ls-files audio` == `audio/flip-book.mp3` 1개) · `build.py` 트랙별 zh 개수 포함 · `sync_after_add.py` Git 가드에 `audio/zh/01-e.mp3` 확인 추가. i18n 변경 0(현행 v17 · 248키 유지). 검증 **153/153 PASS**(390×844 Playwright 로컬 `dist` · 실데이터 531 Firestore 로드 · `52 Chn` 카드 앞(병음)/뒤(뜻·예문·출처) · Storage MP3 `-e`/`-ex` 200 · IDB `de_audio_cache_v1` `source:storage` · 지식맵 Sphere/NN 531 노드(`EN 151 · HUB 28 · JA 306 · ZH 46` + zh 허브 6) · 4열 겹침/잘림 0 · zh 필터 색 4종 픽셀 · 범례 `🌺/🍑` · 범위/범례 순환 · 회고 ZH 합산 · EN 165/JA 314 회귀 0 · 콘솔/페이지 에러 0 · 가로 넘침 0px · 스크린샷 `downloads/dee-pr50-{zh-card-light,zh-card-back,nn-531-light,nn-531-dark}-390.png`).
- **📲 앱 설치 안내(`PwaInstallSheet.tsx` · PR #11)**: 세 줄 일기 PR #19의 공용 바텀시트를 그대로 복사(`usePwaInstall.ts` 훅 + `styles/pwa-install.css`). 더보기 메뉴의 `📲 앱 설치 안내` 행(`#menuPwaInstall` · `data-testid="more-pwa-install"`)을 탭하면 메뉴가 닫히고 `#pwaInstallBackdrop` 바텀시트가 열린다. `🍎 iOS` ↔ `🤖 Android` 2세그먼트 탭(기종 UA 자동 선택), `🔗 현재 주소 복사`(클립보드 + 토스트), 전역 `beforeinstallprompt` 캡처(`canNativeInstall`) 시 `📲 지금 바로 홈 화면에 추가하기` 원클릭 설치 버튼(`promptNativeInstall` → `accepted/dismissed/unavailable`), `display-mode: standalone` 이면 `✅ 이미 홈 화면 앱으로 실행 중이에요` 배지. Escape · 배경 클릭 · 닫기 버튼으로 닫히며 `.pwa-close`·`.pwa-tab`·`.pwa-native-btn`·`.pwa-copy-btn` 은 `usePrjBtnStyle` selector 에서 제외한다.
- **PDF 내보내기**: 브라우저에서 A4 표지·2단 목차·카드 페이지 생성(외부 라이브러리 없음).

---

## 2. 파일 구조

### 2.1 저장소 추적 파일 (`git ls-files` 기준)

```text
DailyEnglishExpress/                    (git 클론: /workspace/daily-english-express-repo · 로컬 작업 사본: english-expressions-practice/)
├── index.html                          # ★ 유일한 Vite 엔트리 — OG/Twitter · manifest · 아이콘 · iOS 스플래시 12종 · 첫 페인트 테마 스크립트 · #root + /src/main.tsx
├── package.json · package-lock.json    # React 19 · Vite 6 · TypeScript 5.7 (npm ci / npm run typecheck / npm run build / npm run preview)
├── tsconfig.json · vite.config.ts      # base '/DailyEnglishExpress/' · closeBundle 이 루트 audio/·data/·assets/ 를 dist/ 로 복사
├── AGENTS.md · CLAUDE.md · README.md · LICENSE
├── src/                                # ★ React + TypeScript 앱 소스 (Vite 번들)
│   ├── main.tsx                        #   엔트리 — 스타일 import · createRoot · Service Worker 등록(`${BASE_URL}sw.js`)
│   ├── App.tsx                         #   상태·내비게이션·핸들러·시트 조합
│   ├── components/                     #   Header · TrackBar · FlashCard · ListenSpeedButton · BrowseSheet · CatalogStateCard(PR #27 로딩/재시도 카드) · KnowledgeMap3D · KnowledgeMapNN(PR #26 NN diagram) · TabBar(PR #26) · QuizSheet · MoreSheet · FlipSoundRow(PR #15) · PwaInstallSheet · ReviewSheet · FontSelectModal · FontSizeToggle · ShareToast · PwaSplash · WheelPicker
│   ├── hooks/                          #   useDeckData · useRtdbI18n · useAudioPlayer · useProgress · useTheme · useLangCycle · useCardOrder · useFontSelect · useFontSize · usePrjBtnStyle · usePwaInstall
│   ├── config/                         #   decks.ts (DECK_META·STORAGE_KEYS) · firebase.ts (joshua-24f46 공개 설정·REST/RTDB 주소)
│   ├── styles/                         #   daily-express.css · font-size.css · prj-btn.css · font-select.css · pwa-install.css
│   ├── lib/                            #   celebrateFanfare.ts (PR #25 — 6음 하프 팡파레 + Canvas 2D 색종이 축포 · 무의존성 독립 모듈)
│   └── types/ · utils/                 #   express.ts · globals.d.ts · clipboard · deckHelpers · exportPdf · flipSound(PR #15 3종 카드 넘김 소리 독립 모듈) · review · reviewCard · search · sound · knowledgeMapDraw(PR #26 공용 노드 글리프·글씨체) · catalogCache(PR #27 카탈로그 IndexedDB `de_catalog_cache_v1`)
├── public/                             # ★ Vite 가 dist/ 루트로 그대로 복사하는 정적 자산
│   ├── sw.js                           #   Service Worker. CACHE_NAME 은 빌드 시 dist/sw.js 에서 'daily-express-sw-YYYYMMDD-HHmmss-shortSha' 로 자동 주입 (기본값 daily-express-sw-dev)
│   ├── manifest.webmanifest            #   name "Daily Express — Everyday English Idioms", theme #0b8f7a
│   ├── apple-touch-icon.png (180×180) / icon-192.png / icon-512.png / favicon-32.png
│   └── assets/splash/                  #   iOS 네이티브 런치 이미지 12종 (light/dark × 6해상도)
├── build.py                            # ★ 데이터 정본 점검기 — data/expressions.json(· audioVersion ≡ src/config/firebase.ts AUDIO_URL_VERSION) · i18n JSON · MP3 개수 검증(파일 미생성, exit 0/1)
├── data/
│   ├── expressions.json                # ★ 단일 정본 데이터 (603항목: EN 189 · JA 338 · ZH 76 · version 2 · schema unified-iso-639-1 · audioVersion 2)
│   ├── daily-english-express_i18n.json # ★ UI i18n 정본 (projectId daily-english-express · version 21 · ko/en/ja 257키 · listenSpeedGroup · PwaInstallSheet 36키 · 지식맵 TabBar 2키 · catalogLoadingTitle/catalogErrorTitle/catalogErrorDesc/catalogRetry 4키 · browseLoadMore 1키 · listenRepeatBoostLine 1키 · pdfCappedToast 1키 포함)
│   ├── eng_expressions.json            # (레거시) 영어 덱 원본. 런타임은 expressions.json을 읽는다
│   └── jap_expressions.json            # (레거시) 일본어 덱 원본
├── audio/
│   └── flip-book.mp3                   # ★ Git 추적·dist 복사 1개뿐 (UI 책 넘김 효과음 · 절대 삭제 금지)
│                                       #   학습 MP3 1,206개(audio/{id}-e|ex.mp3 · audio/ja/… · audio/zh/…)는 Firebase Storage daily-express/audio/** 전용 · .gitignore 대상 (PR #33·#50)
├── assets/                             # closeBundle 이 dist/assets/ 로 복사 (og-thumbnail.png · splash/ · 레거시 공용 JS)
│   ├── og-thumbnail.png                # 1200×630 OG 썸네일 (CSS 배경으로도 사용)
│   ├── font-select.js / font-size-toggle.js / lang-cycle-toggle.js / prj-btn-style.js   # (레거시 바닐라 — React 는 src/hooks 의 훅으로 이관)
│   ├── firebase-media-cache.js / firebase-data-cache.js / rtdb-i18n.js                  # (레거시 바닐라 — React 는 useAudioPlayer · useDeckData · useRtdbI18n)
│   └── splash/                         # iOS 런치 이미지 12종 (public/assets/splash/ 와 같은 파일)
├── scripts/
│   ├── cosSimilarityCalcAndApply.py    # 교차 언어 TF-IDF 코사인 유사도 Top-10 계산·적용 — 역색인 + N≥2,000 자동 압축 배열(PR #47, 표준 라이브러리)
│   ├── generate_audio.py               # 신경망 TTS(edge-tts) MP3 생성 — en/ja/zh · 증분 · 발화 지문(audio/audio_manifest.json)으로 텍스트/음성 변경 감지·재합성(P1-5) · check_audio 기준 미달 시 최대 3회 재합성 · 실패 시 exit 1(PR #57)
│   ├── check_audio.py                  # PR #57 오디오 잘림·손상 가드 — ffprobe 길이·글자수 대비·ffmpeg 디코딩 0오류(local · storage)
│   ├── sync_after_add.py               # 자료 추가 후 4단계 일괄 파이프라인(유사도 → MP3 → 검증 → build.py 데이터 점검) + 필수 Firebase 동기화
│   ├── sync_firebase_media.py          # 로컬 audio/** 학습 MP3 → Firebase Storage daily-express/audio/** (MD5 중복 스킵 · 업로드 전 check_audio 가드 · 고아 MP3 업로드 제외 P1-7 · --dry-run)
│   ├── sync_firebase_data.py           # data/expressions.json → Firestore expressions/meta + track_en·track_ja (--dry-run)
│   ├── validate_deck.py                # 덱·출처·토큰·MP3 검증기 + 고아 cosSimilarity edge 검사(P1-7 · local 모드는 잘림·디코딩 가드 포함 · --deep-audio)
│   ├── audit_orphans.py                # P1-7 고아 cosSimilarity edge·고아 MP3(로컬/Storage)·발화 지문 불일치 dry-run 리포트(읽기 전용 · 자동 삭제 없음)
│   ├── validate_i18n.py                # i18n 검증기(스키마·언어 간 키/placeholder·index.html + src/**/*.tsx 의 t() 참조) — 정본은 pickle-prjs-dash-board/scripts/
│   └── sync_rtdb_i18n.py               # data/*_i18n.json → RTDB /i18n/{projectId} 동기화(--bump·--diff·--deploy·--verify·--validate · --force 단조 가드 해제 P1-10) — 정본은 pickle-prjs-dash-board/scripts/
├── .github/workflows/
│   ├── ci-vite.yml                     # dev 푸시 · main 대상 PR → npm ci · typecheck · build · dist 검증(audio/flip-book.mp3 1개 · sw.js)
│   └── deploy-pages.yml                # main 푸시 · workflow_dispatch → build 아티팩트(upload-pages-artifact@v3) → deploy-pages@v4 (2-job)
└── .agents/
    ├── rules/00-design-ui.md · 01-deploy-and-verify.md
    └── skills/verify-mobile-390/SKILL.md · add-multilingual-expressions/SKILL.md
```

> 2026-12-20 Step 5 에서 바닐라 전용 파일 `css/daily-express.css` · `js/daily-express-app.js` · `js/daily-express-ui-init.js` · `js/daily-express-fallback.js` 와 `index.vite.html` 은 삭제됐다. `dist/` · `node_modules/` · `.vite/` 는 `.gitignore` 대상이라 커밋하지 않는다.

### 2.2 저장소에 **없는** 로컬 전용 파일(실수로 올리지 않는다)

`docs/`(2026-12-11~16 스냅샷 문서, 현재 코드와 어긋남), `scripts/compute_similarity.py`, `scripts/verbs_part1.py`, `scripts/verbs_part2.py`, `scripts/verify_*.py`, `__pycache__/`, `assets/app-icon-raw.png`.

> 2026-12-20 Step 5 부터 `build.py` 는 `data/expressions.json`·`data/daily-english-express_i18n.json`·MP3 개수를 점검만 하는 안전 점검기다(파일을 쓰지 않는다). 예전의 `generate_app.py` 임포트·`js/daily-express-fallback.js` 생성은 폐기됐다 — React 앱이 `data/daily-english-express_i18n.json` 은 Vite 번들·`?url` 로 읽고, `data/expressions.json` 은 PR #27 부터 closeBundle 복사본을 정적 fetch(`./data/expressions.json`)로 읽기 때문이다.

---

## 3. 아키텍처

### 3.1 빌드·런타임 데이터 흐름 (React 19 + Vite 6 + TypeScript 5.7)

```text
data/expressions.json ─┬─ closeBundle 복사 → dist/data/expressions.json ─▶ 정적 폴백 fetch('./data/expressions.json') (PR #27 — JS 번들 인라인·?url 삭제)
                       └─ sync_firebase_data.py ──▶ Firestore expressions/meta · track_en · track_ja ──▶ 런타임
카탈로그 캐시: IndexedDB de_catalog_cache_v1 (catalog/expressions) ◀─▶ src/utils/catalogCache.ts ◀─▶ src/hooks/useDeckData.ts (IDB 불가 시에만 localStorage['de_expressions_cache_v1'] 단일 키 폴백)
data/daily-english-express_i18n.json ─┬─ import (번들 사본) ──▶ src/hooks/useRtdbI18n.ts
                                      ├─ ?url ──▶ 정적 폴백 fetch
                                      └─ sync_rtdb_i18n.py ──▶ RTDB /i18n/daily-english-express ──▶ 런타임
audio/flip-book.mp3 ──▶ (closeBundle 이 dist/audio 로 복사) ──▶ GitHub Pages ./audio ──▶ src/hooks/useAudioPlayer.ts (UI 효과음 1개)
audio/**/*.mp3 (학습 MP3 1,206개 · gitignore) ──▶ generate_audio.py(check_audio 가드) → sync_firebase_media.py(업로드 가드) ──▶ Firebase Storage daily-express/audio/** ──▶ IndexedDB de_audio_cache_v2 (URL `?alt=media&v=2`)
scripts/sync_after_add.py: ⓪ Git 가드(학습 MP3 추적 금지) → ① cosSimilarityCalcAndApply.py → ② scripts/generate_audio.py --deck en/ja/zh(잘림 가드 · 최대 3회 재합성) → ③ validate_deck.py --audio-mode local(길이·디코딩 가드 포함) → ④ build.py(데이터 점검 · audioVersion 일치) → ⑤ Firebase 동기화(필수 · Firestore + Storage MP3 업로드) → 최종 Git 가드
빌드: npm run build = tsc --noEmit && vite build → dist/index.html + dist/assets/index-<hash>.{js,css} + public/ + closeBundle(data·assets·audio/flip-book.mp3)
```

- **부팅 데이터 로더(`src/hooks/useDeckData.ts`, PR #27)**: ① 첫 렌더 전 동기: 구 `localStorage['de_expressions_cache_v1']`(→ 레거시 `daily-express:expressions-unified-v2`)가 있으면 즉시 그 데이터로 카드를 그린다(구버전 1회 마이그레이션용). 캐시가 없으면 빈 항목 + `loading` 상태로 시작 — JS 번들에 `expressions.json` 사본이 없다. → ② 마운트 후 비동기: IndexedDB **`de_catalog_cache_v1`**(`src/utils/catalogCache.ts` · store `catalog` · key `expressions`) 확인 → 있으면 사용하고 구 localStorage 캐시 키 2종 정리, IDB 가 비어 있고 구 localStorage 캐시가 있으면 IDB 로 1회 이전 후 `removeItem`. → ③ **Firestore `expressions`**(`expressions/meta` 1회 비교 → `metaKey` 가 다르면 `track_en`·`track_ja` REST 읽기, `src/config/firebase.ts`) → ④ 실패·미적재 시 **정적 폴백** `./data/expressions.json`(closeBundle 복사본 단일 경로) → ⑤ 둘 다 실패하면 캐시가 있으면 유지, 없으면 `error` 상태(`CatalogStateCard` 재시도 버튼 → `refresh()`). 내용이 다르면 현재 위치를 유지한 채 다시 그린다. IDB 저장 성공 후에만 구 `localStorage` 카탈로그 키 2종을 `removeItem` 하고, IDB 사용 불가 환경에서만 `localStorage['de_expressions_cache_v1']` 단일 키로 폴백한다(레거시 이중 쓰기 없음).
- `de_catalog_cache_v1` 봉투: `{version, schema, updatedAt, contentHash, metaKey, source:'firestore'|'static'|'cache', syncedAt, itemCount, items}`. Firestore meta의 `metaKey`가 캐시와 같으면 `status:'unchanged'`로 트랙 문서를 읽지 않는다(재방문 1회 읽기).
- **UI i18n 흐름(`src/hooks/useRtdbI18n.ts`)**: UI 문구 사전은 `data/daily-english-express_i18n.json`이 정본이다. ① `localStorage['daily-english-express_i18n_v1']`을 **동기**로 읽어 첫 렌더 전에 적용 → ② 백그라운드에서 RTDB `/i18n/daily-english-express/version.json`을 조회해 캐시와 버전이 다르면 `/i18n/daily-english-express.json` 전체를 받아 캐시 갱신 후 UI 즉시 반영 → ③ RTDB 실패·미적재 시 정적 `?url` JSON(`assets/daily-english-express_i18n-<hash>.json`) fetch → ④ 마지막은 번들 사본(`import`). 실패는 콘솔 에러 없이 `status`/`source` 상태로만 기록한다. 컴포넌트에서는 `const { t } = useRtdbI18n(lang)` 후 `t('key')` 로 참조한다.
- `data/eng_expressions.json`·`data/jap_expressions.json`은 레거시 경로다. `scripts/generate_audio.py`는 `expressions.json`이 있으면 그 파일의 `trackId` 필터로 MP3를 만든다.
- **소스 파일(직접 편집)**: `index.html`(Vite 엔트리 마크업) · `src/**/*.{ts,tsx}`(컴포넌트·훅·스타일·유틸) · `public/sw.js` · `vite.config.ts` · `.github/workflows/*.yml`. 데이터 정본은 `data/expressions.json`·`data/daily-english-express_i18n.json` 하나이며 `build.py`는 점검만 한다(생성 산출물 없음).
- **스타일 import 순서(`src/main.tsx`)**: `styles/daily-express.css` → `styles/font-size.css` → `styles/prj-btn.css` → `styles/font-select.css` → `styles/pwa-install.css` (Step 4 이전에 공통 스크립트가 런타임에 주입하던 순서와 동일 + PR #11 PWA 설치 안내 시트가 `.fs-backdrop`/`.fs-sheet` 규칙을 덮도록 마지막). 첫 페인트 테마는 `index.html` `<head>` 인라인 스크립트가 `english-expressions-practice:theme` → 레거시 `de_theme` 순으로 읽어 `html[data-theme]`을 먼저 설정한다.
- **초기화·전역 동작의 React 이관**: `PwaSplash.tsx`(680ms 페이드아웃 · 380ms 제거 · 2800ms 폴백) · `useFontSize.ts` + `FontSizeToggle.tsx`(`dee:font-size-step`, 0/+2/+4/+6px · 저장 값이 없을 때 기본 step 1(+2px)) · `useFontSelect.ts` + `FontSelectModal.tsx`(`daily-express:font-v1`, 기본 `gaegu`, 손글씨체 6종은 `html[data-handwriting="1"]`, `system` 은 제거) · `usePrjBtnStyle.ts`(`.prj-btn` — `button` 전체(`.pwa-*` 4종 제외) + `className` 재작성 후에도 클래스 유지) · `usePwaInstall.ts` + `PwaInstallSheet.tsx`(더보기 `#menuPwaInstall` → `#pwaInstallBackdrop`, 전역 `beforeinstallprompt` 캡처 · 원클릭 설치 · standalone 배지) · `main.tsx` 의 `serviceWorker.register(`${BASE_URL}sw.js`)`(https/localhost/127.0.0.1 에서만). 구 바닐라 `assets/*.js` 는 레거시로 남아 있을 뿐 엔트리에서 로드하지 않는다.
- **오디오 재생 우선순위(`src/hooks/useAudioPlayer.ts`)**: **PR #65(2026-12-29) — iOS Safari 재생 우선순위**: **온라인**이면 ① Firebase Storage 원본 HTTPS URL `...?alt=media&v=2` 을 `play()` 동기 구간에서 공유 `HTMLAudioElement.src` 에 바로 할당 + `play()`(제스처 유지 · 캐시는 `resolveAudio()` 백그라운드 저장) → ② 실패 시 `resolveCachedAudio()` 메모리/IndexedDB blob 폴백 → ③ TTS. **오프라인**(`navigator.onLine === false`)이면 ① 메모리/IndexedDB `de_audio_cache_v2` blob → ② 원본 HTTPS → ③ TTS. `loading` 10초 · TTS 최소 15초 · 재생 워치독 안전 타임아웃 후 `idle` 복구. 아래 ① ~ ④ 는 `resolveAudio()`(백그라운드 캐시 워머)의 캐시 해석 순서다 — ① IndexedDB **`de_audio_cache_v2`** > store `audio`(keyPath `path`, 레코드 `{path, blob, size, source:'storage'|'github', updatedAt}`) 히트 → `URL.createObjectURL(blob)` 즉시 재생(네트워크 0건) → ② Firebase Storage 공개 URL `https://firebasestorage.googleapis.com/v0/b/joshua-24f46.firebasestorage.app/o/daily-express%2F<path>?alt=media&v=2` fetch 성공 시 IndexedDB 저장 후 재생 → ③ Storage 미스(404·네트워크·CORS 등) 시 GitHub Pages 상대경로 `./<path>` 폴백 시도(PR #33 이후 학습 MP3 는 Git/Pages 에 없어 404 → 다음 단계, 코드 경로는 유지) → ④ 모두 실패 시 SpeechSynthesis 폴백. 경로는 `audio/{id}-e.mp3`·`audio/ja/{id}-e.mp3` 형식이며 카드 렌더 시 현재·다음 카드 `-e`/`-ex` 프리페치한다. (레거시 `dee-audio-db-v1`가 남아 있어도 덮어지지 않고 그대로 둔다.) **PR #57(2026-12-27) — 잘린 `156-ex.mp3` 교체 재발 방지**: IndexedDB `de_audio_cache_v1` → **`de_audio_cache_v2`** 로 올리고(새 DB 를 처음 열 때 구 `de_audio_cache_v1` 은 백그라운드 `deleteDatabase` 로 조용히 정리 · 실패 무시), Storage URL 끝에 **`&v=${AUDIO_URL_VERSION}`**(현재 `2` · `src/config/firebase.ts`, `data/expressions.json` 최상위 `audioVersion` 과 같아야 하며 `build.py` 가 일치 검사)을 붙여 `Cache-Control: immutable` CDN·브라우저 캐시를 버전으로 분리한다. **듣기 배속(2026-12-21 PR #10)**: `useAudioPlayer` 가 `playbackSpeed: ListenPlaybackSpeed`(0.7 | 1 | 1.2, 기본 1) 상태와 `play(item, kind = 'e', speed?)` · `toggle(item, kind = 'e', speed?)` 를 제공한다. MP3 는 `audio.defaultPlaybackRate = audio.playbackRate = activeSpeed`(+`preservesPitch = true`), TTS 폴백은 `utter.rate = (item.trackId === 'ja' ? 0.95 : 0.94) × activeSpeed`.

### 3.2 화면·DOM 인벤토리 (ID 전체)

**상단 바 (`.topbar`)**

| ID | 역할 |
|---|---|
| `brandLabel` | PR #60 — 상단 3단 세그먼트 캡슐 컨테이너(`div[role="tablist"]`, 구 좌측 브랜드 라벨). 내부 탭 `#deckTab-en` · `#deckTab-ja` · `#deckTab-zh`(`role="tab"` · `aria-selected` · `data-deck-tab` · `data-count`) — `EN 189 \| JP 338 \| CH 76`(카운트 동적) · 클릭 즉시 덱 전환 |
| `hudSearchBtn` | 🔍 찾아보기/검색 팝업 열기 |
| `moreBtn` / `moreText` | `··· 더보기` 버튼(`aria-expanded`) |
| `moreMenu` | 더보기 드롭다운(`role="menu"`) — 항목 목록은 아래 표 |
| `pwaSplash` | 앱 내 2단 스플래시 오버레이 |

> **PR #59** — `#hudFilterLiked`(`❤️ {likedCount}` 좋아요 필터 칩)는 제거됐다. 상단 바 우측 버튼은 `hudSearchBtn` · `moreBtn` 2개뿐이며, 좋아요 필터는 찾아보기 시트의 `#sheetFilterLikedBtn`(`❤️ 좋아요 ({n})`, `active` 토글 · `BrowseSheet.tsx`)으로만 켠다.
> **PR #60** — 상단 바 좌측은 `#brandLabel` 3단 세그먼트(`#deckTab-en`/`#deckTab-ja`/`#deckTab-zh` · `[ EN 189 | JP 338 | CH 76 ]`)가 맡고, 하단 독의 덱 전환 버튼(`#dockStudyLangToggleBtn`)·`#dockStudyLangSlot` 은 제거됐다(더보기 `#menuStudyLangToggleBtn` fill 은 유지).

**더보기 메뉴(`#moreMenu`) 내부** — PR #16 부터 4개 `.menu-group`(소제목 + `.menu-card`) 구조

| ID | 역할 |
|---|---|
| `menuGroupLearn` / `menuGroupDisplay` / `menuGroupSound` / `menuGroupShare` | 그룹 소제목 라벨(① 학습 · 이동 / ② 화면 · 감각 / ③ 소리 · 효과 / ④ 공유 · 앱) — `role="group"` 의 `aria-labelledby` |
| `menuDeckBox` / `deckSelectLabel` / `deckActiveBadge` / `menuStudyLangSlot` | 학습 언어(Deck) 선택 상자. `menuStudyLangSlot`에 `SelectStudyLangToggleBtn`(fill) 마운트, `deckActiveBadge`에 `EN`/`JP` |
| `menuStudyLangCount` (`TrackBar` fill · `.slt-count`) | 학습 언어 버튼 안 `⇄` 바로 앞 콘텐츠 수 배지(PR #19) — `counts[deck]`(= `deckItems.length` · 헤더 `#brandLabel` 과 동일 소스), `data-fs-lock="1"` · 11px 고정, `aria-label`/`title`/`data-count` 에 같은 숫자 |
| `menuQuiz` | 🧠 퀴즈 열기 → `#quizSheet` (`아이콘 .menu-item-icon[data-fs-lock]` + 라벨) |
| `menuWordCloud` | 지식맵 열기 → `#wordCloudView` |
| `menuReview` / `menuReviewLabel` | 📊 학습 회고 → `#reviewModal` |
| `menuShuffleBtn` / `menuShuffleLabel` | 🔀 셔플(PR #58 — 카드 우상단 `#btnShuffleFront`·`#btnShuffleBack` 에서 이동) — `학습 · 이동` 그룹 카드 마지막 행, 클릭 시 `onShuffle`(3그룹 셔플 + `shuffledToast`) 후 메뉴 닫힘 · 라벨 i18n `menuShuffle`(ko `셔플` / en `Shuffle` / ja `シャッフル`) |
| `menuFontSelect` / `menuFontCurrent` | 글씨체 고르기(PR #17 — 왼쪽 이모지 없음 · 현재 글씨체 값은 UI 언어로 현지화: ko `개구쟁이` / en `Gaegu` / ja `ケグ` 등) → `FontSelect` 시트 |
| `menuThemeBtn` / `menuThemeLabel` / `menuThemeState` | 테마(오른쪽 상태 칩 ☀️ 라이트 ↔ 🌙 다크 유지 · PR #17 왼쪽 이모지 없음) 순환 |
| `menuCardOrderRow` / `menuCardOrderLabel` / `menuCardOrderBtn` / `menuCardOrderState` | 카드 순서 순환토글(PR #17 왼쪽 이모지 없음) — `최신(latest) → 래거시(legacy) → 미열람(unseen) → 최신`, 현재 모드 라벨 표시(`data-order`) · `de_card_order` 저장 |
| `menuFontSizeRow` / `menuFontSizeLabel` / `menuFontSizeValue` / `menuFontSizeSlot` | 글자 크기(PR #17 왼쪽 이모지 없음) 라벨 옆 `#menuFontSizeValue`에 현재 delta(` · +0` / ` · +2` / ` · +4` / ` · +6`, `var(--accent)`) 표시 · `#menuFontSizeSlot`에 `FontSizeToggle`(`dee:font-size-step`, 기본 step 1 = `+2`) |
| `menuLangLabel` / `menuLangPills` | UI 언어 pills(PR #17 왼쪽 이모지 없음) `button.menu-lang-pill[data-lang=ko|en|ja]` (`한`/`En`/`日`) |
| `menuShareBtn` / `menuShareLabel` | 📤 공유하기(초대 문구+링크 복사) |
| `menuPwaInstall` / `menuPwaInstallLabel` | 📲 앱 설치 안내 — `data-testid="more-pwa-install"`, 탭 시 메뉴를 닫고 `#pwaInstallBackdrop`(`PwaInstallSheet`)을 연다 (PR #11) |
| `soundToggle` / `soundLabel` | ♪ 종이 소리 on/off (`.on`, `aria-pressed`) |
| `flip-sound-cycle` (`FlipSoundRow` · `data-testid`) | 🃏 카드 넘김 소리 3종 순환 행 — `소리 · 효과` 그룹 카드 안 `♪ 종이 소리` 바로 아래, `soundEnabled`일 때만 표시. `data-kind`(`default`/`book`/`broom`) · `data-step`(`1`~`3`) · `flip-sound-name`/`flip-sound-state` 배지(`1/3`~`3/3`) · `dee_flip_sound_v1` 저장. PR #16: 설명(`.flip-sound-desc`) 숨김 1줄 슬림 · 배지 우측 12px (PR #15) |
| `downloadPdf` | ↓ 자료 다운받기 (PDF) |
| `resetSeen` / `resetSeenLabel` | 본 기록 초기화 |
| `menuClearCache` / `menuClearCacheLabel` | 🧹 로컬캐시 초기화 |
| `menuStats` / `statSeen` / `statKnow` / `statQuiz` | 학습 통계(본 수 / 알아요 수 / 퀴즈) |

**플래시카드 (`#flashcardView`)**

| ID | 역할 |
|---|---|
| `cardScene` | 카드 무대(`.card-scene`, 상하 여백 대칭 기준) |
| `cardFlipper` | 앞/뒤 뒤집기(`role="button"`, 탭) |
| `cardFront` / `cardBack` | 앞·뒷면(`.face.face-front` / `.face.face-back`) |
| `cardBottomActionsFront` / `cardBottomActionsBack` | **PR #61** — 카드 하단 액션 줄(`.card-bottom-actions` · 좌우 14px · `bottom: 36px` · 26px · 앞·뒷면 동일 · 빈 가운데 띠는 `pointer-events:none` · `no-flip`). 왼쪽 `♥`(좋아요) · 오른쪽 `✓`(암송) — 각각 하단 밴드 `← 뒤로` / `SEEN`·`#backSource` 바로 위 |
| `btnLikeFront` / `btnLikeBack` | 좋아요 ❤️ · **PR #61** 하단 **좌하단**(`← 뒤로` 바로 위) · `aria-pressed` · 클릭 토글(플립 0) · 라이트 활성 `#dc2626` |
| `btnKnowFront` / `btnKnowBack` | 알아요 ✓ · **PR #61** 하단 **우하단**(앞면 `SEEN` · 뒷면 출처 바로 위) · `aria-pressed` · 클릭 토글(플립 0) |
| `tagSeen` | 본 기록 배지 |
| `frontReading` / `frontExpr` | 앞면 읽기(`r`) / 표현(`e`) |
| `btnSpeakFront` / `listenFrontLabel` | 앞면 🔊 듣기 (표현 `-e.mp3`) — `ListenSpeedButton`(front): 탭 → 위쪽 중앙 `x0.7·x1.0·x1.2` 팝오버(`.listen-speed-popover`), 재생 중 재탭 → 정지, 비-1.0 재생 시 라벨 옆 `.listen-speed-badge` |
| `frontHint` | 뒤집기 안내 |
| `btnCardBackFront` / `btnCardBackBack` | `← 뒤로` / 카드 뒤집기 복귀 |
| `backScroll` | 뒷면 스크롤 영역(**PR #61** — `.face-back` `padding-bottom: 68px` 로 하단 ♥·✓ 액션 줄 위에서 끝남) |
| `backExpr` / `backReading` / `backMeanEn` / `backMeanKo` | 뒤면 표현·읽기·영문 뜻(`m`)·한국어 뜻(`k`) |
| `backWhyLabel` / `backWhy` | 뉘앙스 설명 `w` |
| `exampleBox` / `backExampleLabel` / `btnSpeakExample` / `listenExLabel` / `backExample` / `backExampleReading` / `backExampleKo` / `btnCopyExample` | 예문 `x` 상자·예문 듣기(`-ex.mp3`)·예문 복사 — `ListenSpeedButton`(ex): 팝오버는 버튼 오른쪽 끝 정렬(`--end`, `.back-scroll` 오른쪽 잘림 방지) · 배지 라벨 옆 · **PR #51** — `#backExample` 바로 아래에 `#backExampleReading`(`xr` 병음 · `.example-reading`) → `#backExampleKo`(`xk` 한국어 해석 · `.example-ko`) 순서로 **값이 있을 때만** 렌더(없으면 빈 간격 0) · 복사 버튼은 `x` 만 복사 |
| `similarExpressions` / `backSimilarLabel` / `backSimilarChips` | **PR #58** — 비슷한 표현 최대 10개(`SimilarExpressions.tsx`)가 카드 바깥 바로 아래(하단 독 위) `#flashcardView` 직계 `<section class="similar-panel">` 로 렌더(앞·뒷면 공통 · `.face-back` 안 `#backSimilarBox` 제거). `.similar-chips` 컨테이너 + `wheel-picker-wrap`/`wheel-picker-track`/`wheel-picker-lens`/`wheel-picker-item` 3D 휠 피커(높이 76px, 렌즈 30px) · 매칭 행 0이면 미렌더 · 클릭 시 `onJump` 로 해당 표현/트랙 점프 |
| `backSource` | 카드 뒷면 하단 **출처 표기**(`source`) |
| `btnPrev` / `btnNext` | 하단 캡슐 좌·우 원형 이동 버튼(`←`/`→`, `onNavigate(-1/1)` · PR #62) |

**하단 도크 (`.bottom-dock` · `.dock-capsule`)** — PR #62 단일 유리 알약 캡슐 `[←] 🔊 문장 🔊 예문 [×0.7 | ×1 | ×1.2] [→]` (`.dock-meta`·`primaryBtn`·`dockListenBtn` 제거)

| ID | 역할 |
|---|---|
| `btnPrev` / `btnNext` | 왼쪽 원형 `←` / 오른쪽 활성 포인트 원형 `→` 다음 카드(42px · `no-flip` + `stopPropagation`, PR #62) |
| `dockSentenceBtn` / `dockExampleBtn` | `🔊 문장`(`'e'`) / `🔊 예문`(`'ex'`) — 재생 중 재탭은 카드 면 유지 정지, 재생 중이 아니면 문장은 앞면·예문은 뒷면으로 전환 후 재생(PR #63 · 이미 뒷면에서 예문은 `#exampleBox` 가 잘렸을 때만 부드럽게 자동 스크롤) · 아이콘+`t('dockSentence')`/`t('dockExample')` · 덱 `--accent` · PR #62 |
| `.dock-speed-opt` (`data-speed="0.7|1|1.2"`) | 인라인 배속 세그먼트 `×0.7 | ×1 | ×1.2` — `audio.playbackSpeed` 공유 · 탭 시 `audio.setPlaybackSpeed` 로 현재 재생 MP3 `playbackRate` 즉시 반영 · 활성 알약 `--accent`/`--on-accent`(PR #62) |

**찾아보기 시트 (`BrowseSheet.tsx`)**

`browseSheetOverlay`(`browseSheetTitle` — `t('browseTitle')` · `browseSheetCloseBtn` — 알약형 `t('browseBackToCard')` · `sheetBrowseInput` — 단일 1px 보더 `search-input-roomy` · `sheetBrowseFilterRow` — PR #64 4단 세그먼트 `role="tablist"`(탭 `browseScopeTab-all|en|ja|zh` · `data-scope` · `role="tab"` `aria-selected` · 활성 `.is-active` = `--accent`/`--on-accent`) · `sheetFilterLikedBtn` — 개수 라벨 줄 오른쪽 알약 토글 `.browse-liked-toggle` · `sheetBrowseCountLabel` · `sheetBrowseResults`, `browseLoadMoreBtn`(PR #29 · 결과가 100건 상한을 넘을 때만 리스트 하단 `더 보기 (+N)` · 탭하면 +100건)). PR #64 — 검색 인덱스(`src/utils/search.ts` `buildIndexForDeck`)에 `xr`(예문 병음)·`xk`(예문 한국어 해석)·성조 제거 병음(공백 유지 `jia you` + 공백 제거 `jiayou`) 토큰을 추가하고 `runBrowseSearch` 쿼리에도 `stripDiacritics` 를 적용한다. Step 3 에서 별도 `#browseView` 페이지를 바텀시트 하나로 합쳤다. PR #29 (P0-6) — 지연 인덱스(시트 첫 오픈 전 `buildIndexForDeck` 미호출) · 검색 입력 120ms 디바운스(빈 입력 즉시) · 초기 렌더 `BROWSE_PAGE_SIZE=100` 상한(검색어·범위·필터·재오픈 시 100으로 리셋, 전체 건수 배지 `sheetBrowseCountLabel` 은 전체 수 그대로).

**지식맵 (`#wordCloudView`, `role="dialog"`)**

`wcBackBtn` · `wcTitle` · `wcFilterCount`(제목 옆 필터된 실제 노드 수 알약 배지 · `data-fs-lock="1"` · `data-count` · PR #23) · `wcScopeBtn`(통합 토큰 범위 순환 `🌐 ALL ↔ 🇺🇸 EN ↔ 🇯🇵 JP ↔ 🇨🇳 ZH` · PR #49) · `wcRefreshBtn` · `wcSearchInput` · `wcSearchClear` · `kmap-tabbar`(`role="tablist"`, 탭 `wcView-tab-sphere`/`wcView-tab-nn` · `data-tab-id` · PR #26) · `wcStage`(`role="tabpanel"`) · `wordCloudCanvas`(Sphere) / `nnDiagramCanvas`(NN diagram · PR #26) · `wcZoomInBtn` / `wcZoomOutBtn` · `wcPopover`(`wcPopExpr`, `wcPopCloseBtn`, `wcPopReading`, `wcPopKo`, `wcPopEn`, `wcPopLinks`, `wcPopListenBtn`, `wcPopGoBtn`) · `wcHintPill`(`wcLegendUnseenBtn`, `wcLegendSeenBtn`, `wcHintDrag`) — 범례 버튼 `.wc-legend-btn`은 전체→미학습→본 것 순환, 선택 시 `.is-selected`, 반대쪽 `.is-muted`.

**시트·모달**

| 컨테이너 | 내부 ID |
|---|---|
| `browseSheetOverlay` | 위 찾아보기 인라인 시트 |
| `quizSheet` | `quizTitle`, `quizCloseBtn`, `quizBody`, `quizFeedback`, `quizNextBtn`, `btnPlayAgain`, `btnBackCards` |
| `reviewModal` | `reviewTitle`, `reviewCloseBtn`, `reviewBody`, `reviewYearPrev`, `reviewYearLabel`, `reviewYearNext`, `reviewEmpty`(`reviewEmptyTitle`, `reviewEmptyHint`), `reviewCompareTitle`, `reviewCompareSub`, `reviewCompareGrid`, `reviewChartTitle`, `reviewChartSub`, `reviewChart`, `reviewChartHint`, `reviewSummaryTitle`, `reviewSummarySub`, `reviewSummaryGrid`, `reviewShareTitle`, `reviewCardCreate`, `reviewCardPreviewWrap`, `reviewCardPreview`, `reviewCardShare`, `reviewCardSave` |
| `pwaInstallBackdrop` (`role="dialog"`, `.fs-backdrop.pwa-backdrop`, `data-testid="pwa-install-sheet"`) | `PwaInstallSheet` — `.pwa-sheet` 안: `pwa-close` · `pwa-standalone-badge` · `pwa-native-install` · `pwa-tab-ios` / `pwa-tab-android`(2세그먼트 탭) · `pwa-panel-ios` / `pwa-panel-android` · 안내 카드 `pwa-guide-ios-{safari,chrome,inapp}` / `pwa-guide-android-{chrome,samsung,other,inapp}` · `pwa-copy-url` (PR #11) |
| — | `shareToast` (`role="status" aria-live="polite"` · `.share-toast[data-type=info|success|warning|error]` 유리 알약 · PR #24 · 2줄 `.share-toast-two-line` + `.share-toast-line`/`.share-toast-sub` · 카드 헤더 바로 아래 `top: 98px` · PR #25) |

**초기화(React 이관, Step 4~5)**: `app.useFontSize`(0/+2/+4/+6px · 기본 step 1(+2px) · `dee:font-size-step` · `FontSizeToggle`/`FontSizeBadge`) · `app.usePrjBtnStyle`(`button` 전체 `.prj-btn` + `.prj-btn-primary`/`.prj-btn-icon`, 물 수제비 3중 파동, G5 솔 음 · PR #11 부터 `.pwa-close`·`.pwa-tab`·`.pwa-native-btn`·`.pwa-copy-btn` 제외) · `app.usePwaInstall`(`isPwaInstallOpen` · `canNativeInstall` · `deferredPrompt` · `promptNativeInstall`, 전역 `beforeinstallprompt`/`appinstalled` 리스너) · `app.useFontSelect`(`daily-express:font-v1`, 기본 `gaegu`, `--app-font`, 손글씨체 6종 `html[data-handwriting="1"]` · `system` 제거) · `main.tsx` 의 `serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`)`(https/localhost/127.0.0.1 에서만).

### 3.3 카드·UI 수치 불변식

- 초슬림 카드 밴드: 상단 밴드 `36px`(PR #61 — 버튼 없이 `본 것`/`암송` 진행 막대 2행이 좌우 14px 끝까지 전체 폭), 하단 밴드 `30px`(`← 뒤로` `22px` · `SEEN`/출처). `♥`·`✓` 26px 버튼은 하단 밴드 바로 위(`bottom: 36px` · 좌우 `14px`) 좌·우 모서리에 앞·뒷면 동일 배치(PR #61).
- 카드 상하 간격 대칭(390×844): 상단 HUD ↔ 카드 `gapTop` = 카드 ↔ 하단 도크 `gapBottom` = `8px` (`.card-scene` `padding: 8px 0 2px` + `.bottom-dock` `padding-top: 6px`).
- 3D 휠 피커: 높이 76px 드럼 + 중앙 30px 유리 렌즈, 스냅.
- 지식맵 노드: 미학습 꽃(🌹/🌸/🌺), 본 것 열매(🍎/🍊/🍑); `cosSimilarity` Top-5 아크. (PR #49 — 중국어 🌺 히비스커스 / 🍑 복숭아)
- NN diagram(PR #26 · 3트랙 PR #49): 노드 풀은 Sphere 와 같은 `wcFilterPool` → `#wcFilterCount` == NN 노드 수(`all`·`en`·`ja`·`zh` 모두). zh 가 있으면 4열 `EN | HUB | JA | ZH`(390px `W*0.115/0.385/0.645/0.885` · laneStep 8), zh 가 없으면 기존 2트랙 배치 그대로(실데이터 603에는 zh 76개가 있어 4열). 리본 색 = 기본 회색(라이트 `rgba(100,116,139,0.22)` / 다크 `rgba(203,213,225,0.24)`), 필터 시 `unseen:ja #DC2626/#F87171` · `unseen:en #2563EB/#60A5FA` · `unseen:zh #0891B2/#22D3EE` · `seen:ja #CA8A04/#FACC15` · `seen:en #7C3AED/#A78BFA` · `seen:zh #DB2777/#F472B6`. 상시 60fps 루프 없음(on-demand rAF 1프레임).
- 듣기 완료 3단계 상태(PR #23): 정상 완료 1회 → `seen`(본 것) 자동 등록 · 5회(`LISTEN_KNOWN_THRESHOLD`) 이상 → `known` 자동 등록 + `leitner` box 1 + 일일 로그 `known` +1. 카드 뒤집기 `seen` 등록·수동 `toggleKnown` 유지. `#wcFilterCount` 는 `wcFilterPool()`(범위·범례 필터+검색어) 노드 수와 항상 일치.
- 토스트(PR #24·#25): `#shareToast` 는 《세 줄 일기》 `.tld-toast` 유리 알약(`backdrop-filter: blur(16px) saturate(170%)` · `border-radius: 999px` · `max-width: calc(100vw - 44px)` · `z-index: 10050`)이고 톤은 `data-type`(기본 `info`). 위치는 **카드 헤더 밴드(36px) 바로 아래 가운데** — `ShareToast` 가 `#cardFlipper` 상단을 실측해 `top = 카드 top + 헤더 밴드 36 + 간격 12`(390×844 → 98px)로 인라인 적용, 등장 `translate(-50%, -8px) → 0` · 가로 중앙 오차 0. 1~4회 듣기 완료는 **2줄 유리 카드**(`border-radius: 20px` · `.share-toast-line` + 12px `.share-toast-sub`): 1회 `info` `👀 본 것으로 기록했어요` / `암기까지 -4 번 반복 ~ 화이팅 ~`, 2~4회 `info` `🎧 {count}회 듣기 완료` / `암기까지 -{n} 번 반복 ~ 화이팅 ~`(n = 5 − count). 5회(known 신규) → 1줄 `success` 알약 `🎉 5회 듣기 완료! 알아요에 담았어요`. 복사·실패·수동 토글은 1줄 999px 알약 그대로. PR #28 — 앞·뒷면 모두 본문 밀림 없는 완전 플로팅 오버레이(뒷면 `.back-scroll` `padding-top: 80px` 보정 제거 · 표시 전후 레이아웃 시프트 0px). PR #30 — 6회 이상(`count >= 6`, 이미 `known` 인 카드 포함) 듣기 완료는 팡파레·색종이 축포 없이 **info 2줄 유리 카드** `🎧 {count}회 듣기 완료` / `반복은 장기기억의 필수 ~ 화이팅`(`listenRepeatBoostLine`)만 표시하고, 이미 `known` 카드의 5회 재청취는 무토스트.
- 카드 하단 출처(`#backSource`)는 **모든 카드에 표시**한다.
- 더보기 메뉴(`#moreMenu`) 내부 텍스트는 선택한 글씨체와 무관하게 **Bold(700) 통일**(PR #20): `#moreMenu *:not(img)` `font-weight: 700` + `#moreMenu` `font-synthesis: weight`/`font-synthesis-weight: auto`. `.menu-item-value` `max-width: 60%`(구 46% — +6px 에서 글씨체 이름 말줄임 방지).
- 손글씨체 6종이 선택되면(`html[data-handwriting="1"]` · `useFontSelect.ts`) **앱 전체 텍스트가 Bold(700) + 합성 굵게**(PR #20): `html[data-handwriting="1"] *:not(img)` `font-weight: 700` · `font-synthesis: weight`/`font-synthesis-weight: auto`. `system`(기본 정자체) 선택 시 속성이 제거되어 `#moreMenu` 바깥은 기존 400/600/700/800 위계를 유지한다(`#moreMenu` 안쪽은 항상 700).
- 오디오 상태 게이트(PR #21): Web Audio 는 `state === 'running'` 일 때만 노드를 스케줄하고 `resume()` 완료를 기다린다. 복구 경로 = 지속 제스처 리스너(`pointerup` · `touchend` · `mousedown` · `click` · `keydown`, capture/passive) + `visibilitychange`(visible) · `pageshow` · `statechange`(`recoverAudio()`). `book` 버퍼는 미준비 시 `HTMLAudioElement` 즉시 폴백, 늦은 `.then()` WebAudio 재생 금지. 같은 덱 · 동일 카드 id 갱신은 `flipped`/재생 오디오 유지.
- 카드 앞·뒷면 배경 구분(PR #22): `.face-front` 라이트 `#FFFFFF` · 다크 `#171C24`, `.face-back` 라이트 `#EEF7F5`(테두리 `rgba(11,143,122,0.24)`) · 다크 `#162F2D`(테두리 `rgba(62,201,174,0.36)`). `prefers-color-scheme: dark` + `html[data-theme="dark"]` 동일 적용. 뒷면 예문 박스 라이트 `rgba(255,255,255,0.72)` / 다크 `rgba(255,255,255,0.05)`. 다크 뒷면 전 텍스트 WCAG AA(출처 `#aab4c3` · 듣기 라벨 `#8ff5df` · 휠 near 0.80/far 0.68 · 점수 `#6fe2cc`).
- 카드 앞·뒷면 공통 물방울(폴카도트) 패턴(PR #51): `.face-front, .face-back` 에 `background-image: radial-gradient(circle, var(--card-dot) 1.6px, transparent 1.9px)` · `background-size: 22px 22px` · `background-repeat: repeat`. 점 색 `--card-dot` — 라이트 `rgba(11,143,122,0.14)` · 다크 `rgba(62,201,174,0.11)`. 기준 표면색은 `background-color` 로만 유지(다크 `.face` 도 `background-color` — shorthand `background` 로 쓰면 패턴이 지워짐). `backface-visibility: hidden` · 3D 플립 · 스크롤 그대로.

### 3.4 `public/sw.js` 캐싱 전략 (`CACHE_NAME` 자동 버전 — `daily-express-sw-YYYYMMDD-HHmmss-shortSha`)

> `public/sw.js` 의 `const CACHE_NAME = 'daily-express-sw-dev';` 는 개발/미빌드용 기본값이다. `vite.config.ts` 의 `sw-cache-version` 플러그인이 빌드(`closeBundle`) 때 `dist/sw.js` 한 줄을 **`daily-express-sw-{YYYYMMDD-HHmmss}-{shortSha}`**(UTC 빌드 시각 + `git rev-parse --short HEAD`, 실패 시 `local`)로 자동 치환하므로 매 빌드·배포마다 캐시 이름이 새로워진다 — **수동 버전 범프는 필요 없다**(CI `ci-vite.yml` 이 정규식으로 검증).

> Step 5(2026-12-20)에서 루트 `sw.js` 가 `public/sw.js` 로 이동해 `dist/sw.js` 로 빌드된다(해시 없음). `src/main.tsx` 가 페이지 `load` 후 `${import.meta.env.BASE_URL}sw.js` = `/DailyEnglishExpress/sw.js` 로 등록한다.

- **CORE_ASSETS**(설치 시 `cache.add`, 실패 항목은 무시): `./`, `./index.html`, `./manifest.webmanifest`, `./data/daily-english-express_i18n.json`, `./audio/flip-book.mp3`, `./icon-192.png`, `./icon-512.png`, `./apple-touch-icon.png`, `./favicon-32.png` (PR #27 — `./data/expressions.json`·`./assets/og-thumbnail.png` 제거로 precache 2.89 → 0.98 MB).
- **Vite 해시 자산 사전 캐시**: `install` 때 `./index.html` 을 받아 `src`/`href` 에서 `/assets/index-<hash>.js` · `index-<hash>.css` 를 찾아 함께 캐시한다(해시 파일명은 내용이 바뀌면 이름이 바뀌므로 충돌 없음). `daily-english-express_i18n-<hash>.json` · `icon-192-<hash>.png` · `og-thumbnail-<hash>.png` · splash 는 요청 시점에 Cache-First 로 캐시된다. (`expressions-<hash>.json` 은 PR #27 에서 사라졌다.)
- **외부 요청 제외**: `url.origin !== self.location.origin`이면 즉시 return. `firebasestorage.googleapis.com`·`firestore.googleapis.com`·`joshua-24f46-default-rtdb.asia-southeast1.firebasedatabase.app`(i18n RTDB)·`www.gstatic.com`(SDK)·웹폰트는 가로채지도 캐싱하지도 않는다(`EXTERNAL_BYPASS_HOSTS` 명시).
- `install`: 코어+해시 자산 캐시 + `self.skipWaiting()`. `activate`: 현재 `CACHE_NAME` 이 아니면서 `daily-express-sw-` 로 시작하는 이전 캐시를 모두 삭제(같은 `github.io` 오리진의 다른 앱 캐시는 건드리지 않는다) + `self.clients.claim()`.
- `fetch`(GET·same-origin만):
  - **Network-First**: `request.mode === 'navigate'` 또는 경로가 `/` · `/index.html` · `.json`으로 끝나면 네트워크 우선(200이면 캐시 갱신), 실패 시 캐시 → 없으면 `./index.html`.
  - **Cache-First**: 그 밖의 정적 자산(해시 JS/CSS 포함)·MP3·아이콘. 캐시에 없으면 네트워크 후 200이면 캐시 저장.
- **버전 규칙(자동)**: `CACHE_NAME` 은 빌드마다 `daily-express-sw-YYYYMMDD-HHmmss-shortSha` 로 자동 주입되므로 `public/sw.js` 의 값을 손으로 올리지 않는다. 새 정적 자산을 추가하면 `public/sw.js` `CORE_ASSETS` 에 넣는다(파일은 `public/` 또는 closeBundle 복사 대상 `data/`·`assets/`·`audio/flip-book.mp3`). 학습 MP3 는 Firebase Storage(외부 호스트, `EXTERNAL_BYPASS_HOSTS`)라 SW 캐시 대상이 아니다. 새 배포마다 캐시 이름이 새로워져 옛 캐시는 `activate` 의 `daily-express-sw-` 필터가 정리한다.
- 파일 상단 `CORE_ASSETS`에 새 정적 자산을 추가하면 그 파일도 `dist/`(public/ 또는 closeBundle 복사)에 있어야 한다.

---

### 3.5 UI i18n 후속 절차 (필수 — UI 문구 추가·수정 시)

UI 문구·라벨·토스트·aria 문구를 **추가하거나 고칠 때는 같은 작업에서 i18n 정본을 반드시 함께 갱신**한다. 빠뜨리면 `validate_i18n.py`가 미등록 키/언어 누락으로 실패시킨다.

1. `data/daily-english-express_i18n.json`에 키를 추가·수정한다 — `strings.ko`·`strings.en`·`strings.ja` **3개 언어 모두** 채우고, `{placeholder}` 이름은 언어 간 동일하게 맞춘다(런타임 치환은 `{n}` 형식).
2. `src/**/*.tsx`·`src/**/*.ts` 에서 `const { t } = useRtdbI18n(lang)` 후 `t('key')` 로 참조한다(`UI_I18N` 직접 편집 금지 — 정본은 JSON).
3. 아래 순서로 검증·반영한다 (스크립트 정본은 `pickle-prjs-dash-board/scripts/`, 이 저장소 `scripts/`에 같은 사본):

```bash
# 1) 내용 변경 시 version +1 · updatedAt(KST) 자동 갱신 → RTDB 반영 → 공개 GET 검증
python3 scripts/sync_rtdb_i18n.py --project daily-english-express --bump --deploy --verify
# 2) 전체 검증 — 스키마 · 언어 간 키/빈 값/{placeholder} · t('key') 미등록 참조(index.html · src/**/*.{ts,tsx})
python3 scripts/validate_i18n.py --project daily-english-express
# 3) (데이터 점검) build.py 는 파일을 쓰지 않는다 — Vite 빌드가 data/ JSON 을 번들 import 하므로 내장 사본(I18N_BUILTIN)은 없다
python3 build.py
```

4. 새 정적 자산은 `public/sw.js` `CORE_ASSETS` 에 넣은 뒤 `main`에 배포한다(`CACHE_NAME` 은 빌드 시 자동 주입 · 수동 범프 불필요 · `deploy-pages.yml` 이 자동 빌드·배포).
5. 검증 스크립트(클론 단독 실행 가능, `Path(__file__)` 기준 상대경로):
   - `python3 scripts/validate_i18n.py --project daily-english-express` — 스키마/정합성/참조 스캔(`index.html` · `src/**/*.{ts,tsx}`)/내장 사본 검사(없음 → skip) (exit 0/1).
   - `python3 scripts/sync_rtdb_i18n.py --project daily-english-express --diff` — 로컬 정본 vs RTDB 차이.
   - `python3 scripts/sync_rtdb_i18n.py --project daily-english-express --verify` — 공개 REST HTTP 200·version·본문 확인(인증 불필요).
   - 인증 키(`joshua-24f46-adminsdk.json`)·토큰은 저장소에 절대 넣지 않는다 — `GOOGLE_APPLICATION_CREDENTIALS` 또는 `~/.config/firebase/joshua-24f46-adminsdk.json`.
   - RTDB 규칙: `/i18n` 은 `.read: true` · `.write: false` · `.validate: "false"`(클라이언트 쓰기 차단). 규칙 변경은 대시보드의 `scripts/firebase_rtdb_rules.py --deploy --yes` 로만 한다.

---

## 4. 데이터 스키마 — `data/expressions.json`

```json
{
  "version": 2,
  "schema": "unified-iso-639-1",
  "audioVersion": 2,
  "items": [
    {
      "id": "141",
      "e": "Face the music",
      "m": "To accept the unpleasant consequences or judgment for one's actions.",
      "k": "결과를 직면하다 · 책임을 지고 맞서다",
      "w": "[Hebrews 9:27] Instead of running from mistakes, facing the music honestly brings real peace and growth.",
      "x": "“I missed the deadline, so I have to go in and face the music.”",
      "keywords": "face the music consequence responsibility judgment 직면 책임 결과 심판",
      "source": "Daily Bible Touch 60 · Hebrews 9:27",
      "trackId": "en",
      "cosSimilarity": [
        { "key": "ja:290", "trackId": "ja", "id": "290", "score": 0.3608 },
        { "key": "en:138", "trackId": "en", "id": "138", "score": 0.1841 }
      ]
    }
  ]
}
```

**최상위**

| 필드 | 타입 | 허용 값 / 설명 |
|---|---|---|
| `version` | number | 현재 `2` (구조 변경 시만 올린다) |
| `schema` | string | `"unified-iso-639-1"` 고정 |
| `audioVersion` | number | **PR #57** — MP3 URL 캐시 버스팅 버전(`src/config/firebase.ts` `AUDIO_URL_VERSION` 과 같아야 함 · `build.py` 가 일치 검사). 오디오 파일을 하나라도 교체하면 앱 `AUDIO_URL_VERSION`·이 값을 함께 올린다(현재 `2`). IndexedDB 오디오 캐시 키가 `v<AUDIO_URL_VERSION>:<path>` 로 버전을 포함하므로 버전을 올리면 구버전 캐시는 자동으로 재사용되지 않고 백그라운드에서 정리된다(P1-6 · DB 이름 변경 불필요) |
| `items` | object[] | 전체 표현. 트랙별 id 순서로 쌓는다 |

**`items[]` 필드**

| 필드 | 필수 | 타입 | 설명 / 허용 리터럴 |
|---|---|---|---|
| `id` | O | string | **트랙 안에서 유일한 일련번호**. 2자리 제로패딩(예 `"01"`…`"99"`), 100 이상은 그대로(`"100"`…`"189"`). 신규는 해당 `trackId`의 마지막 번호+1 (2027-01-02 실측 다음 번호 — en `"190"`, ja `"339"`, zh `"77"`) |
| `trackId` | O | string | ISO 639-1 소문자 2자리. 코어 3트랙 `"en"` \| `"ja"` \| `"zh"`(2027-01-02 실측: en 189 · ja 338 · zh 76). **누락 시 레거시 `en`이 아니라 검증기에서 경고**되므로 반드시 명시 |
| `e` | O | string | 원어 표현 (표현·검색 대상) |
| `r` | CJK 필수 | string | 읽기 표기 — 일본어(`ja`)·중국어(`zh`)는 **필수**(히라가나 포함 또는 로마자). 영어는 없음 |
| `m` | O | string | 원어/영문 뜻풀이 |
| `k` | O | string | 한국어 뜻. 명사형·` · ` 구분 권장 |
| `w` | O | string | 왜 쓰는지/뉘앙스. 성경 구절 기반이면 `[Hebrews 9:27] …` 접두 예 |
| `x` | O | string | 실제 예문 (말하는 문장) |
| `xr` | 선택 | string | **예문의 읽기 표기 — 중국어 예문 성조 병음 (PR #51)** — 카드 뒷면 `#backExampleReading` 로 `#backExample` 바로 아래에 표시. **zh 76/76** 채움 · EN/JA 는 없음(미렌더) |
| `xk` | 선택 | string | **예문의 한국어 해석 (PR #51)** — 카드 뒷면 `#backExampleKo` 로 `#backExample` 바로 아래에 표시. 현재 **전 트랙 채움**(en 189/189 · ja 338/338 · zh 76/76 · 값이 없으면 렌더 안 함) |
| `keywords` | O | string \| string[] | 검색 토큰. **영어는 공백 구분 문자열**(전 항목 문자열), 일본어는 문자열 또는 배열 혼재(검증기는 둘 다 분리해 검사). 금지: 빈 토큰·백틱·토큰 길이 35자 초과 |
| `source` | O(신규 필수) | string | 카드 하단 출처. `"출처 · 세부"` 형식, 백틱 금지. 예: `"Daily Express · Core"`, `"Oneenglishjiwon · Reels"`, `"Daily Bible Touch 60 · Romans 3:23"`, `"Sushiman Japanese · Reels"` |
| `cosSimilarity` | O(자동) | object[] \| tuple[] | **손으로 쓰지 않는다.** `scripts/cosSimilarityCalcAndApply.py`가 계산한 교차 언어 Top-10(최대 10개 · `min_score` 0.01 초과분만 · 부족하면 있는 만큼, PR #46). 기본은 객체 포맷 `{"key":"{trackId}:{id}","trackId":"en|ja","id":"…","score":0..1}` 이고, **표현 수 `N >= 2,000` 이면 자동으로 압축 배열 포맷 `["{trackId}:{id}", score]`**(`["en:02", 0.1913]` · PR #47). 앱은 `normalizeCosSimilarity()` 로 두 포맷을 모두 읽는다. 현재 603표현은 객체 포맷 그대로 |

**검증기(`scripts/validate_deck.py`)가 보는 규칙**

1. `id` 비어 있지 않고 트랙 안에서 중복 없음.
2. `id, e, m, k, w, x` 비어 있지 않은 문자열, 백틱 없음.
3. `ja`/`zh`는 `r` 필수.
4. `keywords` 토큰 비어 있지 않고, 백틱 없고, 각 35자 이하.
5. `cosSimilarity`는 있으면 배열이고, 각 원소는 객체 포맷(`{key,trackId,id,score}`) 또는 압축 배열 포맷(`["track:id", score]`) 중 하나(PR #47 — 혼합 허용, 잘못된 원소는 `cosSimilarity[i] …` 로 보고).
6. **신규 자료 출처**: `int(id) > base_limit`이면 `source` 필수, 백틱 금지. `base_limit`은 **en 95, ja 29**(레거시 기본 덱 경계 — 현재 모든 신규 항목은 이보다 크므로 사실상 신규 전부 `source` 필수).
7. MP3 존재 — `--audio-mode {storage,local,skip}`(기본 `storage`): `storage`는 Firebase Storage `daily-express/audio/**` 객체 목록을 1회 일괄 조회해 `-e.mp3`·`-ex.mp3` 누락·0바이트를 검사(네트워크/조회 실패 시 ERROR + 종료 코드 2), `local`은 로컬 `audio/` 존재 검사(신규 추가·업로드 전용), `skip`은 오디오 검사 생략(오프라인/CI). 신규 MP3 는 Firebase Storage 전용이며 Git 에는 `audio/flip-book.mp3` 1개만 추적한다(PR #33).

**검증 명령**
```bash
python3 scripts/validate_deck.py                    # 저장소 루트에서 · 기본 storage 모드(Firebase Storage 원격 목록 1회 조회)
python3 scripts/validate_deck.py --audio-mode local # 업로드 전 로컬 audio/ 존재 검사
python3 scripts/validate_deck.py --audio-mode skip  # 오프라인/CI용 — JSON 스키마만 검사
```
현재 기대 출력: `OK [en] … 189개 항목 …` / `OK [ja] … 338개 항목 …` / `OK [zh] … 76개 항목 …` (603표현 · 학습 MP3 1,206개).

---

## 5. `localStorage` · IndexedDB 키 전체 목록

| 키 | 저장 값 | 용도 / 비고 |
|---|---|---|
| `english-expressions-practice:theme` | `"light"` \| `"dark"` | 테마(`KEY_THEME`). `<head>` 인라인 스크립트는 레거시 키 `de_theme`를 먼저 읽는다(아래 주의) |
| `english-expressions-practice:lang` | `"ko"` \| `"en"` \| `"ja"` | UI 언어(`KEY_LANG`). 학습 덱(trackId)과 무관 |
| `english-expressions-practice:page-sound` | `"on"` \| `"off"` | 종이 넘김 소리 |
| `daily-express:selected-deck` | `"en"` \| `"ja"` \| `"zh"` | 선택된 학습 덱(`KEY_SELECTED_DECK` · PR #48 3트랙) |
| `de_expressions_cache_v1` | `{version, schema, updatedAt, contentHash, metaKey, source, syncedAt, itemCount, items}` JSON | **IDB 사용 불가 시에만 쓰는 카탈로그 폴백**(PR #27). 보통은 아래 IndexedDB `de_catalog_cache_v1` 를 쓰고 이 키는 `removeItem` 으로 정리된다 |
| `daily-express:expressions-unified-v2` | `{version, schema, items}` JSON | 레거시 통합 표현 데이터 캐시 — PR #27 부터 **쓰기 없음**(구버전 사용자 1회 마이그레이션 읽기 전용 · IDB 이전 후 `removeItem`) |
| `daily-english-express_i18n_v1` | `{projectId, version, updatedAt, defaultLang, langs, strings, _source, _syncedAt}` JSON | **UI i18n 기기 캐시**(`src/hooks/useRtdbI18n.ts`). 부팅 시 동기 로드(0ms), RTDB `/i18n/daily-english-express` version 과 다르면 자동 갱신. 🧹 로컬캐시 초기화는 지우지 않는다 |
| `de_daily_log_v1` | `{ "YYYY-MM-DD": { "enSeen":n, "jaSeen":n, "known":n, "quiz":n, "zhSeen"?:n } }` | 학습 회고·월간 비교·연간 카드의 일별 활동 로그 (`zhSeen` 은 PR #48 선택 필드 — 값이 있을 때만 기록 · PR #49 회고 합산은 없으면 0 으로 읽어 하위 호환) |
| `daily-express:font-v1` | 글씨체 id (`gaegu` 기본, `ryuryu` `kyobo2022` `nanum-pen` `hi-melody` `gamja` `system`) | `FontSelect` → `--app-font` |
| `dee:font-size-step` | `"0"`~`"3"` | `PickleFontSize` 0/+2/+4/+6px (값이 없을 때 첫 진입 기본은 `1` = +2px, 2026-12-21 PR #7) |
| `dee_flip_sound_v1` | `"default"` \| `"book"` \| `"broom"` | 카드 넘김 소리 3종 선택(기본 `default`, 없거나 알 수 없는 값은 `default`). `FlipSoundRow`/`flipSound.ts` (PR #15) |
| `de_card_order` | `"latest"` \| `"legacy"` \| `"unseen"` | 카드 노출 순서 모드(기본 `latest`, 손상·미지 값은 `latest` 로 방어). `latest`=숫자 ID 내림차순(143→1 · JA 302→1), `legacy`=오름차순(1→143 · JA 1→302), `unseen`=`priorityOrder()` 기반 미열람 우선 |
| `english-expressions-practice:expressions-cache-v1` | (레거시) 영어 덱 캐시 | `DECK_CONFIG.en.cacheKey` |
| `english-expressions-practice:seen` | JSON 배열(item id) | 영어 본 기록 |
| `english-expressions-practice:known` | JSON 배열(item id) | 영어 알아요 |
| `english-expressions-practice:quiz-history` | JSON 배열(퀴즈 시도 기록) | 영어 퀴즈 기록 |
| `english-expressions-practice:en:leitner` | JSON 객체 | 영어 Leitner 복습 상태 |
| `english-expressions-practice:en:likes` | JSON 배열(item id) | 영어 좋아요 |
| `english-expressions-practice:ja:expressions-cache-v1` | (레거시) 일본어 덱 캐시 | `DECK_CONFIG.ja.cacheKey` |
| `english-expressions-practice:ja:seen` | JSON 배열 | 일본어 본 기록 |
| `english-expressions-practice:ja:known` | JSON 배열 | 일본어 알아요 |
| `english-expressions-practice:ja:quiz-history` | JSON 배열 | 일본어 퀴즈 기록 |
| `english-expressions-practice:ja:leitner` | JSON 객체 | 일본어 Leitner |
| `english-expressions-practice:ja:likes` | JSON 배열 | 일본어 좋아요 |
| `english-expressions-practice:listen-counts` | JSON 객체 `{ [item.id]: number }` | 영어 듣기 정상 완료 누적 횟수(PR #23 — 5회 이상이면 `known` 자동 등록) |
| `english-expressions-practice:ja:listen-counts` | JSON 객체 `{ [item.id]: number }` | 일본어 듣기 정상 완료 누적 횟수(PR #23) |
| `english-expressions-practice:zh:{expressions-cache-v1,seen,known,quiz-history,leitner,likes,listen-counts}` | JSON | PR #48 중국어 덱 저장 키 7종(PR #50 중국어 52표현 시드 후 실제 학습 기록 저장 · IDB `de_progress_v1` `deck:zh` · `de_session_state_v1` `last:zh` 슬라이스) |
| `de_theme` | 레거시 테마 키 | 현재 코드는 `KEY_THEME`에 쓰고, 첫 페인트 스크립트만 이 키를 읽는다(알려진 불일치). 확인 시 참고 |
| `de_progress_mirror_ts_v1` | JSON 객체 `{ "deck:en": ms, "dailyLog": ms }` | **P1-9** — localStorage 진도 미러가 IDB 보다 새것인지 판단하는 슬라이스별 `updatedAt` 지문(`progressCache.ts`). 쓰기 큐에 넣는 순간 동기 기록되며, 다음 로드 하이드레이션에서 지문 > IDB `updatedAt` 이면 IDB 구레코드를 채택하지 않고 합집합·최댓값으로 병합한다 |

- **IndexedDB `de_audio_cache_v2`**(PR #57 · 이전 `de_audio_cache_v1` 은 새 DB 첫 open 시 백그라운드 삭제) > object store `audio`(keyPath `path` · **P1-6 레코드 키 `v<AUDIO_URL_VERSION>:<path>`** · 레코드 `{path, relPath, blob, size, source, updatedAt, audioVersion}`): MP3 Blob 영구 캐시. `AUDIO_URL_VERSION` 이 오르면 구버전 키(`v<N>:…` · 버전 없던 레거시 `audio/…`)는 조회되지 않고 첫 open 뒤 백그라운드 커서로 정리된다(현재 버전·알 수 없는 키는 보존 · DB 이름 변경 불필요). 조회 순서는 §3.1(IndexedDB → Storage → GitHub 상대경로 → TTS). 레코드의 `source`가 `storage`/`github` 중 어디서 받았는지 기록한다. (레거시 `dee-audio-db-v1` > `audioBlobs`는 더 이상 읽거나 쓰지 않지만 지우지 않는다.)
- **IndexedDB `de_catalog_cache_v1`**(PR #27 · `src/utils/catalogCache.ts`) > object store `catalog`(out-of-line key) · 레코드 키 `expressions`: 표현 카탈로그 `ExpressionsCacheEnvelope` 1건(603항목 약 1.28MB). `localStorage` 5MB 벽 대신 IDB 에만 저장하며, `readCatalogEnvelope()`/`writeCatalogEnvelope()` 는 IDB 차단·프라이빗 브라우징에서도 예외 없이 null/false 를 돌려준다.
- **IndexedDB `de_progress_v1`**(PR #40 · `src/utils/progressCache.ts`) > object store `progress`(out-of-line key · `deck:en`·`deck:ja`·`deck:zh`·`dailyLog`): 학습 진도 권위 저장소. **P1-9** — 모든 IDB 읽기·쓰기를 단일 프로미스 큐로 직렬화하고 `readProgressSnapshot()` 은 대기 중 쓰기를 먼저 flush 한 뒤 읽는다. 쓰기 큐 적재 시 localStorage 미러 지문(`de_progress_mirror_ts_v1`)을 동기 기록해 강제 종료로 flush 되지 못한 변경을 다음 로드가 병합으로 살린다.
- **학습 회고(Review · P1-8)**: `ReviewSheet` 는 `localStorage` 를 직접 읽지 않고 `useProgress`(단일 스토어)가 공급하는 `dailyLog` prop 과 `knownByDeck`/`leitnerByDeck` 으로 계산한 `masteredStats` prop 만 쓴다. `getMasteredStats(knownByDeck, leitnerByDeck, validKeys)` 는 정본 `expressions.json` 에 없는 id 를 집계에서 제외한다(P1-7).
- **🧹 로컬캐시 초기화(`#menuClearCache`) 동작**: 더보기 메뉴를 닫고 토스트(`캐시를 비우고 새로고침합니다`) → `caches.keys()` 전부 삭제 → `navigator.serviceWorker.getRegistrations()` 전부 `unregister()` → `location.href`에 `_cb=<Date.now()>` 쿼리를 붙여 `location.replace()`(700ms 뒤). **`localStorage`(학습 기록·좋아요·설정·`de_expressions_cache_v1` 포함)와 IndexedDB(`de_audio_cache_v2` 오디오 캐시 · `de_catalog_cache_v1` 카탈로그 캐시 포함)는 지우지 않는다.** 페이지가 다시 로드되면 `sw.js`가 재등록된다.

---

## 6. 스크립트 · 명령

### 6.1 `build.py` (데이터 정본 점검기)

```bash
python3 build.py          # 파일을 새로 쓰지 않는다 — 데이터 정본 점검만 (Path(__file__).resolve().parent 기준)
```
- Python 표준 라이브러리만 사용. React + Vite 전환(Step 5)으로 앱이 `data/daily-english-express_i18n.json` 을 Vite 번들·`?url` 로 읽고(PR #27 부터 `data/expressions.json` 은 closeBundle 복사본 정적 fetch), 바닐라 시절의 `js/daily-express-fallback.js` 내장 폴백 생성기는 폐기됐다.
- 검사 내용: `data/expressions.json` 이 읽히고 `items` 가 비어 있지 않은지(트랙별 en/ja/zh 개수) · `audio/flip-book.mp3` 1개 존재(없으면 FAIL) · 학습 MP3 기대 수(표현 수 × 2)는 Firebase Storage 전용으로 보고(로컬 `audio/` 에 학습 MP3 가 없어도 통과 · PR #33) · `data/daily-english-express_i18n.json` 최소 스키마(`projectId == 'daily-english-express'`, `version`, `langs`, `strings` 각 언어).
- 성공 출력: `OK build.py data check: data/expressions.json 603 items (en 189 · ja 338 · zh 76) · audioVersion 2 · audio/flip-book.mp3 OK (UI 효과음 1개 유지) · 학습 MP3 1206개 기대(en 378 · ja 676 · zh 152) = Firebase Storage daily-express/audio/** 전용 (로컬 학습 MP3 0개 · Git 추적 금지) · data/daily-english-express_i18n.json v21 (ko/en/ja 257 keys) — Vite bundles data/ directly (no fallback JS to regenerate)` (exit 0 · 로컬 학습 MP3 개수는 실행 기기에 따라 달라진다). 비정상이면 `FAIL build.py data check:` + 사유 출력 후 exit 1.
- `scripts/sync_after_add.py` 4/4 단계와 07:00 아침 말씀 자동화가 그대로 호출할 수 있게 안전 점검기로 유지한다.

### 6.2 `scripts/generate_audio.py` (신경망 MP3, `edge-tts`) + `scripts/check_audio.py` (잘림·손상 가드 · PR #57)

```bash
pip install edge-tts              # 최초 1회
python3 scripts/generate_audio.py --deck en
python3 scripts/generate_audio.py --deck ja
python3 scripts/generate_audio.py --deck zh
python3 scripts/generate_audio.py --deck en --only 156 --kinds ex --force   # 특정 파일 재합성(156-ex.mp3 교체 사례)
python3 scripts/check_audio.py                                             # 로컬 audio/ 전체 잘림·손상 검사
python3 scripts/check_audio.py --source storage --only en:156              # Storage 특정 항목 검사
```

| 덱 | 출력 경로 | 표현 음성 (`-e.mp3`) | 예문 음성 (`-ex.mp3`) | rate |
|---|---|---|---|---|
| en | `audio/{id}-e.mp3`, `audio/{id}-ex.mp3` | `en-US-AriaNeural` | `en-US-AndrewMultilingualNeural` | 표현 `-6%` / 예문 `-5%` |
| ja | `audio/ja/{id}-e.mp3`, `audio/ja/{id}-ex.mp3` | `ja-JP-NanamiNeural` | `ja-JP-KeitaNeural` | 표현 `-6%` / 예문 `-5%` |
| zh | `audio/zh/{id}-e.mp3`, `audio/zh/{id}-ex.mp3` | `zh-CN-XiaoxiaoNeural` | `zh-CN-YunxiNeural` | 표현 `-6%` / 예문 `-5%` |

- 데이터 원천: `data/expressions.json`의 `items`를 `trackId`로 필터(없으면 레거시 `eng_expressions.json`/`jap_expressions.json`).
- `clean_text`: 큰따옴표(`“ ” "`) 제거·trim. 영어 표현 `"86"`은 `"eighty-six"`으로 치환.
- **증분 생성 + 텍스트 변경 감지(P1-5)**: 파일이 있고 1,000바이트를 넘어도 `audio/audio_manifest.json`(gitignore · 로컬 산출물)의 발화 지문 `hash = sha256(발화 텍스트 + voice + rate)[:16]` 이 기대 지문과 같을 때만 건너뛴다. 표현 `e`/예문 `x` 수정 · voice/rate 변경 · 지문 미기록이면 기존 파일이 있어도 자동 재합성하고 지문을 갱신한다. 교체가 있었으면 `audioVersion`·`AUDIO_URL_VERSION` 도 함께 +1 하라고 안내한다(자동 수정하지 않음). `--force` 는 지문과 무관하게 전부 재합성한다.
- **잘림 가드(PR #57)**: 생성 직후 `scripts/check_audio.py` 기준 — ① ffprobe 길이 >= 0.8s ② `duration / len(spoken_text)` >= 트랙·종류별 하한(EN `-e/-ex` 0.035 · JA 0.08 · ZH 0.12) ③ `ffmpeg -v error -f null -` 디코딩 오류 0건 ④ 파일 > 1,000B. **미달이면 최대 3회 자동 재합성**, 그래도 미달이면 해당 파일을 남기지 않고 **exit 1**(업로드 차단). 성공한 파일만 최종 경로로 옮겨 생성 중 실패가 기존 정상 파일을 덮어쓰지 않는다.
- 동시성 `asyncio.Semaphore(6)`(기본 6), 네트워크 오류 시 1회 추가 재시도, API 키 불필요(Edge 온라인 TTS) — 네트워크 필요.

### 6.3 `scripts/cosSimilarityCalcAndApply.py`

```bash
python3 scripts/cosSimilarityCalcAndApply.py      # data/expressions.json 전체 재계산·기록
```
- 표준 라이브러리만. 필드 가중치 `k 2.5 · keywords 2.0 · m 2.0 · e 1.0`, 한국어 조사 스테밍 + 문자 bigram, TF-IDF 코사인. **언어 구분 없이 교차 트랙 Top-10**(자기 자신 제외 · `min_score` 0.01 초과분만, 기본 `--top-k 10`)을 계산해 각 항목 `cosSimilarity`에 덮어쓴다. 자료 추가·수정 시마다 전체 재계산 필수.
- **역색인(PR #47)**: `term → [(doc_idx, tfidf)]` 포스팅 리스트로 `dot > 0` 후보에만 내적을 누적한다(기존 O(N²) 전수 이중 루프 제거 · 점수·순위 동일).
- **자동 압축(PR #47)**: `COMPACT_THRESHOLD = 2000` — `len(items) >= 2000` 이면 사람 손 없이 자동으로 압축 배열 포맷 `["track:id", round(score, 4)]` + `[auto-compact] N={n} >= 2000 → compact tuple format enabled` 로그, `< 2000` 이면 기존 객체 포맷 그대로. 수동 override `--compact` / `--no-compact`(테스트용) · 입력/출력 `--input` · `--output` · `--dry-run`.
- 프론트는 `src/utils/similarityHelpers.ts` 의 `normalizeCosSimilarity(raw)` 로 두 포맷을 모두 `{key, trackId, id, score}` 로 정규화해 읽는다(SimilarExpressions(PR #58) · KnowledgeMap3D · KnowledgeMapNN).

### 6.4 `scripts/sync_after_add.py` (자료 추가 후 4단계 일괄 + 필수 Firebase 동기화)

```bash
python3 scripts/sync_after_add.py
```
0/5 Git 가드(학습 MP3 Git 추적·스테이징 0건 · `audio/flip-book.mp3` 추적 · `audio/*.mp3`·`audio/ja/`·`audio/zh/` gitignore 확인) → 1/4 `cosSimilarityCalcAndApply.py` → 2/4 `scripts/generate_audio.py --deck en` → `--deck ja` → `--deck zh`(각각 잘림 가드 · 미달 시 최대 3회 재합성 · 실패 시 exit 1) → 3/4 `validate_deck.py --audio-mode local`(잘림·디코딩 가드 포함) → 4/4 `build.py`(Vite 데이터 정본 점검 · audioVersion 일치) → 5/5 **필수(must)** `sync_firebase_data.py` + `sync_firebase_media.py`(업로드 전 check_audio 가드 · Firestore + Storage `daily-express/audio/**` MP3 업로드 — 실패하면 0이 아닌 종료) → 업로드 후 `validate_deck.py`(기본 storage 모드) → 최종 Git 가드. 중간 실패 시 `check=True`로 즉시 중단. **신규 MP3 는 Firebase Storage 업로드 필수 · Git 커밋 금지**(PR #33). `ROOT = Path(__file__).resolve().parent.parent` 기준.

### 6.4b Firebase 동기화 스크립트 (수동 실행)

```bash
# 최초 1회: pip install google-cloud-storage google-cloud-firestore / gcloud auth application-default login(또는 --credentials 서비스계정.json)
python3 scripts/sync_firebase_data.py --dry-run     # 문서 크기·구조 확인(인증 불필요)
python3 scripts/sync_firebase_data.py               # data/expressions.json → Firestore expressions/meta·track_en·track_ja
python3 scripts/sync_firebase_media.py --dry-run    # 로컬 학습 MP3 계획 확인
python3 scripts/sync_firebase_media.py              # audio/** → Storage daily-express/audio/** (MD5 같으면 건너뜀 · 업로드 전 check_audio 가드 — 미달 파일은 업로드 차단 exit 1)
```
- **PR #57 업로드 가드**: 실제 업로드 대상(`to_upload`)만 `scripts/check_audio.py` 기준으로 먼저 검사한다(업로드 0건이면 검사 0). 잘린/손상 MP3 는 Storage 에 올리지 않는다. 오디오 교체 후에는 앱 `AUDIO_URL_VERSION`과 `data/expressions.json` `audioVersion`을 함께 +1 해 캐시를 분리한다.
- **P1-7 고아 MP3 가드**: `data/expressions.json` 기대 목록(표현 수 × 2)에 없는 로컬 MP3(고아)는 업로드에서 제외하고 목록만 보고한다(삭제하지 않음 · `flip-book.mp3` 는 허용).
- Firestore 구조: `expressions/meta` `{version, schema, updatedAt, contentHash, itemCount, tracks:[{trackId, count, doc}]}` + `expressions/track_en`·`track_ja` `{trackId, count, contentHash, updatedAt, itemsJson}`. 트랙 JSON이 900 KB를 넘으면 `track_{id}_1`… 청크로 나뉜다.
- 브라우저 읽기: 재방문(metaKey 동일) 1회, 변경 시 meta + 트랙 2개 = 최대 3회.
- 필요한 보안 규칙: Storage `daily-express/{allPaths=**} allow read: if true; write: if false` · Firestore `expressions/{doc} allow read: if true; write: if false` (다른 컬렉션 규칙은 유지).

### 6.5 `scripts/validate_deck.py`

```bash
python3 scripts/validate_deck.py [--audio-mode {storage,local,skip}] [--deep-audio] [--credentials <service-account.json>]
```
위 §4의 7개 규칙을 검사(P1-7 — 각 `cosSimilarity` edge 의 대상 key 가 정본 전체 `track:id` 에 없으면 `고아 edge — 대상 없음` 으로 보고). `--audio-mode` 기본값 `storage`(Firebase Storage `daily-express/audio/**` 객체 목록 1회 일괄 조회 — Admin SDK 우선, 자격 증명이 없으면 공개 list API로 이름만 확인하고 0바이트 검사 생략 경고), `local`은 로컬 `audio/` 존재 검사 + **PR #57 잘림·손상 가드(`scripts/check_audio.py`) 항상 실행**, `skip`은 JSON 스키마만 검사(오프라인/CI — 가드 미실행). `--deep-audio`(storage 모드 전용 · 느림)는 Storage 객체를 내려받아 같은 길이·디코딩 가드를 실행한다. 실패 시 트랙별 최대 20건 출력 + 종료 코드 1, Storage 목록 조회·ffmpeg 도구 실패 시 ERROR + 종료 코드 2.

### 6.6 i18n 검증 · RTDB 동기화 (`scripts/validate_i18n.py` · `scripts/sync_rtdb_i18n.py`)

```bash
python3 scripts/validate_i18n.py --project daily-english-express      # 스키마·언어 정합성·참조(index.html + src/**/*.{ts,tsx}) 검증 (exit 0/1)
python3 scripts/sync_rtdb_i18n.py --project daily-english-express --bump --deploy --verify
python3 scripts/sync_rtdb_i18n.py --project daily-english-express --diff      # 로컬 vs RTDB (같으면 exit 0)
python3 scripts/sync_rtdb_i18n.py --project daily-english-express --verify    # 공개 REST GET HTTP 200·version·본문
python3 scripts/sync_rtdb_i18n.py --project daily-english-express --deploy --force   # P1-10 단조 가드 해제(강제 PUT)
python3 scripts/audit_orphans.py [--source {local,storage,none}] [--json-out out.json] # P1-7 고아 edge·고아 MP3 dry-run 리포트(읽기 전용 · 삭제 없음)
```

- **P1-10 버전 단조 가드**: PUT 전에 공개 GET 으로 원격 `/i18n/{projectId}` 를 읽어 **원격 version ≥ 로컬 version 이면 `--force` 없이 거부**한다(정상 경로는 `--bump`). `--dry-run` 도 같은 가드를 적용하고, 원격 확인 자체가 실패(HTTP 오류)하면 빈 RTDB 로 간주하지 않고 배포를 중단한다.

- RTDB 경로: `https://joshua-24f46-default-rtdb.asia-southeast1.firebasedatabase.app/i18n/daily-english-express` (공개 읽기 전용)
- 인증: `GOOGLE_APPLICATION_CREDENTIALS` → `~/.config/firebase/joshua-24f46-adminsdk.json` (필요 패키지 `google-auth`, `requests`). 키·토큰 커밋 금지.
- 정본 스크립트는 `pickle-prjs-dash-board/scripts/` — 이 저장소 `scripts/` 사본과 동일하게 유지한다.

---

## 7. 추가 → 검증 → 배포 워크플로우 (요약)

| 단계 | 무엇을 | 정본 |
|---|---|---|
| 1 | 자료 수집·표현 추출·중복 검사·항목 작성 | `add-multilingual-expressions` 스킬 1~3단계 |
| 2 | `python3 scripts/sync_after_add.py` (Git 가드→유사도→MP3→검증→`build.py` 데이터 점검→Firebase Storage 업로드 필수) | 같은 스킬 4단계 |
| 3 | `public/sw.js` — 새 정적 자산은 `CORE_ASSETS` 에 추가(`CACHE_NAME` 은 빌드 시 자동 주입 · 수동 범프 불필요) | 같은 스킬 5단계 |
| 4 | 390×844 로컬 검증 | `verify-mobile-390` 스킬 |
| 5 | `dev` 커밋·푸시 → `dev → main` PR → 소유자 머지 → `deploy-pages.yml` 자동 빌드·배포 → raw MD5·라이브 HTTP 200·Playwright 라이브 | `01-deploy-and-verify.md`, `verify-mobile-390` 스킬 |
| 6 | `pickle-prjs-dash-board/data/dashboard.json` 동기화 | `add-multilingual-expressions` 스킬 7단계 |
| 7 | UI 문구를 바꿨다면 i18n 후속 절차(JSON 갱신 → `--bump --deploy --verify` → `validate_i18n.py` PASS · `build.py` 데이터 점검) | §3.5, `00-design-ui.md` §10 |

---

## 8. 로컬 실행 명령 (git clone 직후)

```bash
git clone https://github.com/GithubJoshuaPark/DailyEnglishExpress.git
cd DailyEnglishExpress

# 1) 의존성 설치 (Node 22 · package-lock.json 고정)
npm ci

# 2) 개발 서버 → http://localhost:5173/DailyEnglishExpress/
npm run dev

# 3) 타입체크 · 프로덕션 빌드 · 미리보기 (http://localhost:4173/DailyEnglishExpress/)
npm run typecheck          # tsc --noEmit (0 errors)
npm run build              # tsc --noEmit && vite build → dist/(index.html · sw.js · audio/flip-book.mp3 1개 · data · assets)
npm run preview

# 4) Python 검증 (Node 없이도 동작)
python3 scripts/validate_deck.py    # 기본 storage 모드 — 데이터 0건(오프라인은 --audio-mode skip)
python3 scripts/validate_i18n.py --project daily-english-express   # i18n PASS
python3 build.py                    # 데이터 정본 점검 (exit 0)

# 5) 표현 추가 후 전체 후처리 (유사도 + MP3 + 검증 + 데이터 점검) — 네트워크 + edge-tts 필요
pip install edge-tts
python3 scripts/sync_after_add.py
```

> **주의**: `data/expressions.json`·`data/daily-english-express_i18n.json` 이 데이터 정본이다(직접 편집). `build.py` 는 점검만 하고 파일을 쓰지 않는다. `public/sw.js` `CACHE_NAME` 은 빌드 시 자동 주입되므로(`daily-express-sw-YYYYMMDD-HHmmss-shortSha`) 수동 범프 없이, 커밋 후 `dev` 푸시 → `dev → main` PR(머지는 소유자) → `deploy-pages.yml` 이 `dist/` 를 배포한다.

---

## 9. 알려진 제약 · 주의

- **테마 첫 페인트**: `index.html` `<head>` 인라인 스크립트가 `english-expressions-practice:theme` → 레거시 `de_theme` 순서로 읽어 `html[data-theme]`을 먼저 설정한다(Step 4 Vite 엔트리에서 통합). `useTheme` 은 `english-expressions-practice:theme` 에 저장한다.
- **레거시 `data/eng_expressions.json`·`jap_expressions.json`**은 참고용 원본이다. 새 데이터는 반드시 `expressions.json`에만 넣는다(이중 수정 금지).
- **`docs/ARCHITECTURE_AND_UPGRADE.md`·`docs/COMMIT_HISTORY.md`**는 2026-12-11~16의 48개 시절 스냅샷이라 현재와 어긋난다. 사실은 이 `AGENTS.md`와 실제 파일이 정본이다(저장소 미추적).
- **레거시 `assets/*.js`**(`font-select.js`·`font-size-toggle.js`·`lang-cycle-toggle.js`·`prj-btn-style.js`·`firebase-*.js`·`rtdb-i18n.js`)는 Step 4~5에서 `src/hooks` 로 이관됐고 엔트리 `index.html`·`src/main.tsx` 가 로드하지 않는다. `assets/og-thumbnail.png`·`assets/splash/` 는 CSS·스플래시가 쓰며 `closeBundle` 이 `dist/assets/` 로 복사한다.
- **Firebase 미적재/권한 상태**: Firestore `expressions` 읽기 규칙이 게시되지 않았거나 시드 전이면 `DeFirebaseData.summary().status`가 `permission-denied`/`missing`이 되고, 런타임은 `data/expressions.json` 정적 폴백(→ 내장 DATA)으로 자동 전환한다. Storage 버킷이 비어 있으면 각 MP3의 Storage 요청이 404를 받고(Git/Pages 에 학습 MP3 가 없으므로 PR #33 이후에는) TTS 폴백으로 넘어간다(브라우저 네트워크 로그에 404가 찍히며, 시드 후에는 사라진다).
- **번들 사본 폴백**: PR #27(P0-3)에서 `data/expressions.json` 의 JS 번들 인라인 사본이 **제거**됐다 — 표현 데이터 마지막 폴백은 `./data/expressions.json` 정적 fetch 이고 실패 시 `CatalogStateCard` 재시도 안내다. `data/daily-english-express_i18n.json` 은 지금도 `useRtdbI18n.ts` 가 번들에 import 한 사본을 마지막 폴백으로 갖는다. 예전 `js/daily-express-fallback.js`(내장 `DATA`·`I18N_BUILTIN`)는 Step 5에서 삭제됐다.
- **인증 없는 GitHub API 호출**은 대시보드 쪽에만 있다(여기와 무관). `edge-tts`는 온라인 서비스이므로 실패 시 3회 재시도 후 예외로 멈춘다.
- **PDF·지식맵·회고**는 외부 라이브러리 없이 인라인 구현이다. 새 라이브러리를 CDN으로 붙이지 않는다.
