# Daily Express — Multilingual Everyday Expressions

### 영어 165개 · 일본어 314개 · 중국어 52개, 총 531개 실전 표현 플래시카드 (신경망 MP3 1,062개)

매일 1분, 한·영·일 핵심 표현을 카드 한 장으로 익히는 설치형(PWA) 웹앱입니다. 플래시카드 → 10문항 퀴즈 → 오답 복습 → 찾아보기 → 3D 지식맵 → 학습 회고 순으로 학습하며, 표현마다 원어민 신경망 음성(MP3)을 제공합니다.

- **라이브 URL**: https://githubjoshuapark.github.io/DailyEnglishExpress/
- **저장소**: https://github.com/GithubJoshuaPark/DailyEnglishExpress
- **라이선스**: MIT (`LICENSE`)
- **앱 스택**: React 19 + Vite 6 + TypeScript 5.7 (2026-12-20 Step 5 라이브 전환 완료 · GitHub Actions `deploy-pages.yml` 2-job 배포)

> 수치 기준: 2026-12-27 (PR #55) · `data/expressions.json` 537항목(EN 167 · JA 316 · ZH 54) · MP3 1,074개(EN 334 · JA 632 · ZH 108, Firebase Storage 전용) · Service Worker 캐시 이름은 빌드 시 자동 주입(`daily-express-sw-YYYYMMDD-HHmmss-shortSha` · `public/sw.js` → `dist/sw.js`, 수동 범프 불필요)

---

## 1. 핵심 기능

- **플래시카드**: 앞면(표현·읽기·듣기) ↔ 뒷면(영문/한국어 뜻·뉘앙스·예문 복사·**출처**), 좋아요 `♥`·암송 `✓` 버튼은 카드 하단 좌·우 모서리(앞면 `← 뒤로`·`SEEN` 바로 위 / 뒷면 `← 뒤로`·출처 바로 위, 앞·뒷면 동일 · PR #61)이고 상단 헤더는 `본 것`·`암송` 진행 막대가 전체 폭을 씁니다(PR #61). 카드 바로 아래 독립 `비슷한 표현` 휠 패널(앞·뒷면 공통 · PR #58) · 셔플은 더보기 메뉴 `🔀 셔플`(PR #58). **듣기 속도 선택(ListenVerse 패턴 · 2026-12-21 PR #10)**: 3곳 듣기 버튼(`#btnSpeakFront`·`#btnSpeakExample`·`#dockListenBtn`)을 탭하면 위쪽에 `x0.7 · x1.0 · x1.2` 유리 알약 팝오버가 열리고 선택 즉시 그 배속으로 재생(MP3 `playbackRate` · TTS `rate×배속`), 재생 중 재탭하면 즉시 정지, 배속이 1이 아니면 `x0.7`/`x1.2` 배지가 보입니다. **카드 순서 순환토글**(`최신 → 래거시 → 미열람`, 기본 `최신`, `de_card_order` 저장), 좌우 스와이프/이전·다음.
- **상단 덱 세그먼트(PR #60)**: `[ EN 167 | JP 316 | CH 54 ]` 3단 캡슐 탭(`#brandLabel` · `#deckTab-en`/`#deckTab-ja`/`#deckTab-zh`)이 상단 좌측을 맡고, 클릭 즉시 해당 덱으로 전환합니다(카운트 동적). 우측은 🔍 · `··· 더보기` 2버튼. 하단 독은 **`[‹] [👀 뜻 보기/다음] [🔊] [›]` 4버튼**으로 깔끔하게 정리했습니다.
- **학습 덱 전환**: 상단 `EN · JP · CH` 세그먼트 탭(PR #60) + 더보기 메뉴 `학습 언어` 토글(`EN → JA → ZH → EN` 순환 · PR #19 콘텐츠 수 배지). UI 언어(`한 / En / 日`)와 완전히 분리.
- **언어별 동적 컬러 테마(PR #60)**: `html[data-deck="en|ja|zh"]`에 따라 라이트·다크 모두 포인트 컬러가 자동 전환됩니다 — **EN** 에메랄드 틸(`#0F766E`/`#0D9488` · 다크 `#2DD4BF`/`#14B8A6`) · **JP** 사쿠라 로즈(`#BE123C`/`#E11D48` · 다크 `#FB7185`/`#F43F5E`) · **CH** 앰버/테라코타(`#B45309`/`#C2410C` · 다크 `#FBBF24`/`#F59E0B`). 페이지 배경 틴트 · 카드 도트 · 활성 세그먼트 캡슐 · `본 것`/`암송` 진행 막대 · 비슷한 표현 패널 · 예문 테두리와 **미학습/본 것(seen)/암송(known) 폰트 컬러**(`--status-seen-ink`·`--status-known-ink`, WCAG AA 실측)까지 덱·테마에 맞춰 함께 바뀝니다.
- **찾아보기**: 통합 검색(표현·뜻·읽기·키워드), 전체/좋아요 필터(찾아보기 시트 `#sheetFilterLikedBtn` · 상단 HUD 좋아요 칩은 PR #59 에서 제거), 통합 토큰 조회(`🌐 ALL ↔ 🇺🇸 EN ↔ 🇯🇵 JP`).
- **3D 지식맵**: 미학습=꽃(영어 🌹 / 일본어 🌸 / 중국어 🌺), 본 것=열매(🍎 / 🍊 / 🍑). 검색 시 해당 노드 정면 회전 + `cosSimilarity` Top-5 연결 아크, 노드 팝오버에서 듣기·이동.
- **퀴즈 · 학습 회고**: 10문항 퀴즈(미학습 가중), 월간 비교·연간 요약·연간 회고 카드(1080×1350 PNG) 공유/저장.
- **A4 PDF 내보내기**: 표지·2단 목차·카드 페이지를 브라우저에서 생성(외부 라이브러리 없음).
- **더보기(`···`)**: 학습 언어(Deck), 퀴즈, 지식맵, 학습 회고, 글씨체(`FontSelect`), 테마, 카드 순서 순환(`최신 → 래거시 → 미열람`), 글자 크기(`PickleFontSize`, 라벨 옆 현재 delta ` · +2` 표시), UI 언어, 공유, `📲 앱 설치 안내`(홈 화면 추가 시트), 종이 소리, PDF, 본 기록 초기화, `🧹 로컬캐시 초기화`(학습 기록·설정은 보존하고 캐시·SW만 정리).
- **PWA**: 홈 화면 아이콘 4종, iOS 네이티브 스플래시 12종 + 앱 내 2단 스플래시, 오프라인 Service Worker(`public/sw.js`), 390px 모바일 우선, 더블 탭 확대 방지. **📲 앱 설치 안내(`PwaInstallSheet` · 2026-12-21 PR #11)**: 더보기 `📲 앱 설치 안내` 행(`#menuPwaInstall`) → `🍎 iOS` ↔ `🤖 Android` 2세그먼트 탭 안내 시트(브라우저별 단계 · `🔗 현재 주소 복사` · `beforeinstallprompt` 원클릭 설치 · `standalone` 배지). 세 줄 일기 PR #19 공용 컴포넌트를 그대로 복사했다(`src/hooks/usePwaInstall.ts` · `src/components/PwaInstallSheet.tsx` · `src/styles/pwa-install.css`).
- **Firebase 캐시 고도화(2026-12-19 · PR #57 갱신)**: MP3는 IndexedDB `de_audio_cache_v2`(store `audio` · keyPath `path` · 구 `de_audio_cache_v1` 은 자동 정리)에 영구 캐시하고, 미스 시 **Firebase Storage(`?alt=media&v=2` 캐시 버스팅) → GitHub Pages `./audio` 폴백**으로 받습니다(`src/hooks/useAudioPlayer.ts`). 표현 데이터는 `localStorage` `de_expressions_cache_v1` → **Firestore `expressions`**(meta 1회 비교 · 변경 시 `track_en`/`track_ja`) → Vite 정적 폴백(`data/expressions.json?url`) → 빌드 번들 사본 순으로 읽습니다(`src/hooks/useDeckData.ts`).
- **UI i18n (2026-12-19)**: UI 문구 정본은 `data/daily-english-express_i18n.json`(ko/en/ja 193키 · version 4)이고 `src/hooks/useRtdbI18n.ts`가 ① 기기 `localStorage` 캐시(`daily-english-express_i18n_v1`) 동기 로드 → ② Firebase RTDB `/i18n/daily-english-express` 버전 비교 후 최신 strings → ③ `data/daily-english-express_i18n.json?url` 정적 폴백 → ④ 빌드 번들 사본 순으로 적용합니다. RTDB는 공개 읽기 전용이며 `scripts/sync_rtdb_i18n.py --bump --deploy --verify`로만 올립니다(`scripts/validate_i18n.py`로 검증).
- **Firebase 동기화 스크립트**: `scripts/sync_firebase_data.py`(Firestore `expressions`) · `scripts/sync_firebase_media.py`(Storage `daily-express/audio/**`, MD5 중복 스킵) — 둘 다 `--dry-run` 지원, 인증은 `gcloud auth application-default login` 또는 `--credentials` 서비스 계정 JSON.

---

## 2. 아키텍처

```mermaid
flowchart LR
  subgraph Build["로컬 파이프라인 (Python)"]
    J[data/expressions.json] --> S1[cosSimilarityCalcAndApply.py]
    S1 --> S2[generate_audio.py --deck en/ja]
    S2 --> S3[validate_deck.py]
    S3 --> S4[build.py 데이터 점검]
  end
  subgraph Vite["Vite 6 빌드 (npm run build)"]
    H[index.html + src/**.tsx] --> B[dist/index.html + assets/index-hash.js/css]
    P[public/ sw.js · manifest · icons · splash] --> D[dist/]
    B --> D
    J -->|import · ?url 번들| B
    S2 --> A[audio/**/*.mp3]
    A -->|closeBundle 복사| D
    D -->|deploy-pages.yml| R[브라우저 런타임 · GitHub Pages]
  end
  FB[(Firebase joshua-24f46)] -->|Storage daily-express/audio| R
  FB -->|Firestore expressions| R
  FB -->|RTDB /i18n/daily-english-express| R
  A -.->|sync_firebase_media.py| FB
  J -.->|sync_firebase_data.py| FB
```

- **데이터 정본은 `data/expressions.json` 한 파일**입니다(`version: 2`, `schema: "unified-iso-639-1"`, `items[]`). 각 항목은 `trackId`(`en`/`ja`/`zh`)·`source`·`keywords`·자동 계산 `cosSimilarity`를 가집니다.
- **React 19 + Vite 6 + TypeScript 5.7 구조(2026-12-20 Step 5)**: 유일한 엔트리는 루트 `index.html`(`#root` + `/src/main.tsx`)이고 앱 소스는 `src/`의 컴포넌트·훅·스타일·유틸입니다. `src/main.tsx`가 스타일을 import하고 `createRoot`로 `App`을 렌더한 뒤 `public/sw.js`를 등록합니다. `public/`(sw.js · manifest · 아이콘 · splash)은 Vite가 `dist/` 루트로 그대로 복사하고, 루트 `audio/`(UI 효과음 `flip-book.mp3` 1개) · `data/` · `assets/`는 `vite.config.ts`의 `closeBundle` 플러그인이 `dist/`로 복사합니다(학습 MP3 1,062개는 Firebase Storage 전용 · git에 MP3 중복 커밋 0건). 바닐라 시절의 `css/` · `js/` · `index.vite.html` · 루트 `sw.js`는 삭제됐고, `build.py`는 데이터 정본 점검기로만 남았습니다.
- `public/sw.js`(`CACHE_NAME` 은 빌드 시 `daily-express-sw-YYYYMMDD-HHmmss-shortSha` 자동 주입 → `dist/sw.js`): HTML·JSON은 Network-First, MP3·아이콘·Vite 해시 자산은 Cache-First. `install` 시 `index.html`이 참조하는 해시 JS/CSS도 미리 캐시합니다. `activate` 는 이전 `daily-express-sw-*` 캐시만 정리합니다. `firebasestorage.googleapis.com`·`firestore.googleapis.com`·`www.gstatic.com` 등 외부 요청은 가로채지 않습니다.
- 오디오 재생 순서: IndexedDB `de_audio_cache_v2` 히트 → Firebase Storage(`?alt=media&v=<AUDIO_URL_VERSION>`) → GitHub `./audio` 폴백. MP3 생성·업로드·검증은 `scripts/generate_audio.py`·`scripts/check_audio.py`·`scripts/validate_deck.py --audio-mode local` 이 같은 잘림·디코딩 기준으로 막습니다(PR #57). (자세한 구조·스키마는 `AGENTS.md` §3.1·§6.4b)
- 데이터 스키마·DOM ID·`localStorage` 키·캐싱 전략 전체는 [`AGENTS.md`](AGENTS.md)가 정본입니다.

---

## 3. 디렉터리 구조

```text
DailyEnglishExpress/                  (git 클론: /workspace/daily-english-express-repo · 로컬 작업 사본: english-expressions-practice/)
├── index.html                        # ★ 유일한 Vite 엔트리 (OG/Twitter · manifest · 아이콘 · iOS 스플래시 12종 · 첫 페인트 테마 · #root + /src/main.tsx)
├── package.json · package-lock.json  # React 19 · Vite 6 · TypeScript 5.7
├── tsconfig.json · vite.config.ts    # base '/DailyEnglishExpress/' · closeBundle 이 audio/·data/·assets/ 를 dist/ 로 복사
├── src/
│   ├── main.tsx · App.tsx            # 엔트리(스타일 import · SW 등록) · 앱 상태·내비게이션·핸들러
│   ├── components/                   # Header · TrackBar · FlashCard · ListenSpeedButton · BrowseSheet · KnowledgeMap3D · QuizSheet · MoreSheet · PwaInstallSheet · ReviewSheet · FontSelectModal · FontSizeToggle · ShareToast · PwaSplash · WheelPicker
│   ├── hooks/                        # useDeckData · useRtdbI18n · useAudioPlayer · useProgress · useTheme · useLangCycle · useCardOrder · useFontSelect · useFontSize · usePrjBtnStyle · usePwaInstall
│   ├── config/                       # decks.ts · firebase.ts
│   ├── styles/                       # daily-express.css · font-size.css · prj-btn.css · font-select.css · pwa-install.css
│   └── types/ · utils/               # express.ts · globals.d.ts · clipboard · deckHelpers · exportPdf · review · reviewCard · search · sound
├── public/
│   ├── sw.js                         # Service Worker (CACHE_NAME 은 빌드 시 daily-express-sw-YYYYMMDD-HHmmss-shortSha 자동 주입) → dist/sw.js
│   ├── manifest.webmanifest          # PWA 매니페스트
│   ├── apple-touch-icon.png · icon-192.png · icon-512.png · favicon-32.png
│   └── assets/splash/                # iOS 런치 이미지 12종
├── build.py                          # 데이터 정본 점검기 — data 정본·MP3 개수 검증 (파일 미생성, exit 0/1)
├── generate_audio.py                 # edge-tts 신경망 MP3 생성 (--deck en|ja)
├── data/
│   ├── expressions.json              # ★ 통합 표현 데이터 (445항목)
│   ├── daily-english-express_i18n.json # ★ UI i18n 정본 (projectId daily-english-express · version 4 · ko/en/ja 193키)
│   ├── eng_expressions.json          # (레거시) 영어 원본
│   └── jap_expressions.json          # (레거시) 일본어 원본
├── audio/                            # 영어 286 MP3 + ja/ 일본어 604 MP3 (closeBundle 로 dist/audio 로 복사)
├── assets/
│   ├── og-thumbnail.png              # 1200x630 OG 썸네일 (CSS 배경)
│   ├── splash/                       # iOS 런치 이미지 12종
│   └── *.js                          # (레거시 바닐라 공용 스크립트 — React 는 src/hooks 로 이관)
├── scripts/
│   ├── cosSimilarityCalcAndApply.py  # 교차 언어 코사인 유사도 Top-10(최대 10개)
│   ├── sync_after_add.py             # 자료 추가 후 4단계 일괄 파이프라인 + 선택 Firebase 동기화
│   ├── sync_firebase_data.py         # data/expressions.json → Firestore expressions
│   ├── sync_firebase_media.py        # audio/ 890 MP3 → Firebase Storage
│   ├── validate_deck.py              # 덱·출처·토큰·MP3 검증
│   ├── validate_i18n.py              # i18n 스키마·언어 정합성·placeholder·참조 검증
│   ├── sync_rtdb_i18n.py             # data/*_i18n.json → RTDB /i18n/{projectId} (--bump·--diff·--deploy·--verify)
├── .github/workflows/
│   ├── ci-vite.yml                   # dev 푸시 · main PR → npm ci · typecheck · build · dist 검증
│   └── deploy-pages.yml              # main 푸시 → build 아티팩트 → deploy-pages@v4 (2-job)
├── LICENSE · AGENTS.md · CLAUDE.md · README.md
└── .agents/                          # rules/ · skills/
```

---

## 4. 실행 · 자료 추가 · 배포

```bash
git clone https://github.com/GithubJoshuaPark/DailyEnglishExpress.git
cd DailyEnglishExpress

# 1) 의존성 설치 · 개발 · 타입체크 · 빌드 · 미리보기 (Node 22)
npm ci
npm run dev                # http://localhost:5173/DailyEnglishExpress/
npm run typecheck          # tsc --noEmit (0 errors)
npm run build              # tsc --noEmit && vite build → dist/(index.html · sw.js · audio 890 · data · assets)
npm run preview            # http://localhost:4173/DailyEnglishExpress/

# 2) Python 검증 (Node 없이도 동작)
python3 scripts/validate_deck.py
python3 scripts/validate_i18n.py --project daily-english-express
python3 build.py           # 데이터 정본 점검 (파일 미생성)

# 3) 표현 추가 후 전체 후처리 (유사도 → MP3 → 검증 → 데이터 점검)
pip install edge-tts
python3 scripts/sync_after_add.py

# 4) Firebase 동기화(선택 · google-cloud-storage·google-cloud-firestore + 인증 필요)
pip install google-cloud-storage google-cloud-firestore
python3 scripts/sync_firebase_data.py --dry-run   # 문서 크기 확인 → --dry-run 빼고 실제 적재
python3 scripts/sync_firebase_media.py --dry-run  # 890 MP3 계획 확인 → --dry-run 빼고 업로드(MD5 중복 스킵)
```

- **자료 추가 절차**: `.agents/skills/add-multilingual-expressions/SKILL.md`
- **390×844 실화면 검증**: `.agents/skills/verify-mobile-390/SKILL.md`
- **배포·검증 규칙**: `.agents/rules/01-deploy-and-verify.md` — `dev`에서 작업해 `dev → main` PR을 만들고(머지는 소유자), `main` 머지 시 `.github/workflows/deploy-pages.yml`이 `dist/`를 GitHub Pages로 배포합니다. 배포 후 raw/라이브 HTTP 200·MD5 일치·콘솔 에러 0건을 확인합니다.
- **GitHub Pages**: GitHub Actions(`deploy-pages.yml` 2-job) 배포. 저장소 **Settings → Pages → Source** 가 **GitHub Actions** 여야 합니다(소유자 전용 메뉴 — 에이전트는 열지 않고 요청만 합니다).
