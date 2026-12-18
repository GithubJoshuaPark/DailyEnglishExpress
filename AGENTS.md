# AGENTS.md — Daily Express 작업 지침서 (전역규칙 + 프로젝트 특화 규칙)

이 문서는 로컬 PC에서 `git clone` 후 어떤 LLM 코딩 에이전트(Codex, Claude Code, Cursor 등)를 연결하더라도 **즉시 동일한 규칙과 맥락으로 연속 작업**할 수 있도록 정리한 정본 지침서입니다.

---

## 0. 전역규칙 최우선 항목 (절대 준수)

1. **GitHub 원격 저장소 소유자 전용 메뉴 절대 접근 금지**: GitHub 원격 저장소의 `Settings`, `Environments`, `Secrets`, `Pages` 설정, `Collaborators`, `Branches` 보호 규칙 등 **소유자(Owner) 사용 메뉴는 절대 접근하지 않는다.** 배포·업로드는 `main` 브랜치 파일 업로드(`/upload/main`)와 공개 URL·raw 파일 확인만 수행하며, 저장소 설정 변경이 필요할 때는 직접 접근하지 않고 사용자에게 요청한다.

---

## 1. 프로젝트 개요 & 현재 상태

- **프로젝트명**: 《Daily Express》 (`[PKL:PRJ:daily-english-express]`)
- **라이브 URL**: https://githubjoshuapark.github.io/DailyEnglishExpress/
- **GitHub 저장소**: `GithubJoshuaPark/DailyEnglishExpress` (`main` 브랜치 · GitHub Pages 루트 배포)
- **연동 대시보드**: `GithubJoshuaPark/pickle-prjs-dash-board` (`data/dashboard.json`)
- **핵심 정체성**: 설치 없이 홈 화면 앱(PWA)으로 쓰는 한·영·일 짜투리 시간 핵심 표현 학습 웹앱 (**"손 안의 짜투리 학습"**)
- **현재 규모 (2026-12-16 기준)**:
  - 통합 데이터 `data/expressions.json`: 총 **177개** (`en` 135개 · `ja` 42개)
  - 신경망 MP3 `audio/`: 총 **354개** (`en` 270개 + `ja` 84개)
  - Service Worker: `sw.js` (`daily-express-sw-v16`)

---

## 2. 전역규칙 (Global Rules)

### 2.1 개발·수정 작업 원칙 (단계적 원자적 검토)
1. 기능 추가·버그 수정 전 **원인 분석과 단계별 원자적 수정 계획(표 형식)**을 먼저 정리해 사용자 확인을 받은 뒤 진행합니다.
2. **한 단계에 하나의 변경**만 적용하고, 매 단계마다 검증(스크립트/실화면)을 통과한 뒤 다음 단계로 넘어갑니다.
3. 사용자가 `"n차 마감"`을 선언하면 그 시점 상태를 버전으로 확정하고, 이후 작업은 별도 차수로 분리합니다.

### 2.2 UI·UX 및 모바일(390×844) 우선 원칙
1. **극단적 UI 단순화**: 한 화면에는 핵심 콘텐츠와 주요 행동 하나만 남기고, 보조 기능(지식맵·퀴즈·PDF·초기화 등)은 `··· 더보기` 메뉴로 접어 둡니다.
2. **단일 강조색 & 여백**: 에메랄드 투명 유리(`#0b8f7a`, `PrjBtnStyle`)로 톤을 통일하고, 항상 **390×844 모바일 뷰포트** 기준으로 넘침·잘림·겹침 0px를 먼저 검증합니다.
3. **모바일 터치 & 더블 탭 확대 방지**: `viewport`(`maximum-scale=1.0, user-scalable=no`), `touch-action: manipulation;`, `user-select: none`을 유지합니다.
4. **iOS Safari & PWA 필수 항목**:
   - OG 메타태그(`og:title`, `og:description`, `og:image`, `og:url`) 및 Twitter Card 유지
   - 홈 화면 아이콘(`apple-touch-icon.png` 180, `icon-192.png`, `icon-512.png`, `favicon-32.png`, `manifest.webmanifest`) 및 2단 PWA 스플래시(iOS 정적 런치 이미지 12종 + 웹 스플래시 오버레이) 유지
   - `AudioContext`가 `suspended`/`interrupted` 상태일 때 첫 사용자 제스처에서 `resume()` 재시도
   - `prefers-reduced-motion` 환경에서도 장식 모션만 줄이고 핵심 피드백·축하 연출은 유지
   - 썸네일/아이콘/매니페스트에 **숫자 표기 자제** (135, 42 같은 고정 수치는 아이콘/썸네일에 박지 않음)

### 2.3 다국어(i18n) 및 CJK 타이포그래피 규칙
1. **UI 언어(`한/En/日` 토글)와 학습 콘텐츠(덱 `trackId`)는 완전히 분리**해 서로 오염시키지 않습니다.
2. 일본어·중국어 본문에는 `word-break: keep-all`을 쓰지 않고 `word-break: normal; line-break: strict; overflow-wrap: anywhere;`를 사용합니다.
3. 일본어/중국어 항목에는 읽기 필드(`r`: 히라가나·로마자 또는 병음)를 반드시 포함해 카드·검색 색인에 반영합니다.

### 2.4 명사형 토큰화 규칙 (언제 · 왜 · 어떻게)
- **언제 하는가**:
  1. 《Daily Express》 `data/expressions.json`에 신규 표현을 추가·수정할 때 (`k`, `keywords`)
  2. 《Pickle Projects Dashboard》 `data/dashboard.json`의 프로젝트 요약(`summary`), 학습(`learning[].title`), Task(`tasks[].title`), 타임라인(`timeline[].title`)을 추가·갱신할 때
- **왜 하는가**:
  1. **모바일 390px 가독성**: 1줄 요약·카드·아코디언 헤더에서 서술형 문장이 잘리거나 줄바꿈이 어수선해지는 현상을 막기 위함
  2. **검색 & 유사도 품질 향상**: 통합 검색(`표현·뜻·초성`)과 `cosSimilarityCalcAndApply.py`의 TF-IDF 코사인 유사도 계산 시 조사·어미 노이즈를 줄이고 핵심 의미 단위로 정확히 매칭하기 위함
- **어떻게 하는가**:
  1. **명사형·구(Phrase) 종결**: `~했습니다`, `~완료함`, `~다`, `~요` 같은 서술형 종결어미 금지 (예: `신규 표현 21개 추가 및 3D 지식맵 배포`)
  2. **구분자 `·` 통일**: 여러 핵심 요소는 쉼표·긴 접속사 대신 가운뎃점(` · `)으로 연결 (예: `기대·목표에 미치지 못하다·부족하다`)
  3. **백틱(`` ` ``) 및 원시 마크다운 금지**: JSON 문자열 안에 백틱을 넣지 않고 평문으로 작성
  4. **길이 제한**: 학습 덱 `keywords` 배열의 각 토큰은 **35자 이하** 핵심 명사·어근(상황·동의어·한국어·영문 핵심어)으로 구성하고, 대시보드 `summary`는 **45자 이내(최대 55자)**, `title`은 **48자 이내(최대 60자)**로 유지
  5. **자동 검증**: 학습 덱은 `python3 scripts/validate_deck.py`(또는 `sync_after_add.py` 3단계), 대시보드는 `python3 scripts/validate_tokens.py data/dashboard.json`으로 위반 **0건** 통과 필수

### 2.5 배포 & 실화면 검증 규칙
1. 수정 후 반드시 `python3 scripts/build.py` (또는 `scripts/sync_after_add.py`)를 실행해 루트 `index.html`을 갱신합니다.
2. GitHub Pages(`main` 브랜치) 푸시 후 **라이브 URL HTTP 200 및 로컬-원격 MD5 일치**를 확인합니다.
3. Playwright(390×844, 모바일·터치)로 실제 라이브 URL을 열어 핵심 화면 정상 동작과 **콘솔/페이지 에러 0건**을 확인합니다.
4. 배포 완료 후 필요 시 `pickle-prjs-dash-board/data/dashboard.json`의 커밋 수·타임라인도 함께 동기화합니다.

---

## 3. 《Daily Express》 특화 규칙 (Project Rules)

### 3.1 통합 데이터 스키마 (`data/expressions.json`)
단일 파일(`version: 2`, `schema: "unified-iso-639-1"`)에 모든 언어 트랙을 보관합니다. 각 항목은 아래 필드를 갖습니다.

| 필드 | 필수 | 설명 |
|---|---|---|
| `id` | O | 트랙 내 고유 번호 문자열 (`"01"`, `"135"` 등). 복합 키는 `{trackId}:{id}` |
| `trackId` | O | ISO 639-1 소문자 2자리 코드 (`"en"`, `"ja"`, 향후 `"zh"` 등) |
| `e` | O | 원어 표현 |
| `r` | CJK 필수 | 읽기 표기 (일본어 히라가나/로마자 등) |
| `m` | O | 원어/영문 뜻풀이 |
| `k` | O | 한국어 뜻 (`·` 구분, 명사형 우선) |
| `w` | O | 왜 쓰는지 / 뉘앙스 설명 |
| `x` | O | 실제 예문 |
| `keywords` | 권장 | 명사형 검색 토큰 배열 (백틱 금지, 각 35자 이하) |
| `source` | **O (신규 필수)** | 카드 뒷면 하단 출처 표기 (`"Daily Express · Core"`, `"Oneenglishjiwon · Reels"`, `"Daily Bible Touch 60 · Romans 3:23"` 등) |
| `cosSimilarity` | **O (자동 생성)** | `scripts/cosSimilarityCalcAndApply.py`가 계산해 넣는 교차 언어 Top-5 (`[{"key", "trackId", "id", "score"}, ...]`) |

### 3.2 유사도 계산 (`scripts/cosSimilarityCalcAndApply.py`)
- 외부 라이브러리 없이 순수 Python 표준 라이브러리로 동작합니다.
- **언어 구분 없이(교차 트랙)** 한국어 뜻(`k`)·`keywords`·영문 뜻(`m`)·표현(`e`) 기반 TF-IDF 코사인 유사도 Top-5를 계산해 `data/expressions.json`에 반영합니다.
- **자료가 추가·수정될 때마다 반드시 전체 재계산**해야 합니다:
  ```bash
  python3 scripts/cosSimilarityCalcAndApply.py
  ```

### 3.3 신규 Content 추가 전체 워크플로우 (자료 → 배포·검증)
개발자가 채팅창에 **링크(Facebook Reels·YouTube 등), PDF, HTML, 이미지, 메모** 같은 비정형 자료를 붙여 넣으면 에이전트는 아래 순서 그대로 처리합니다.

1. **원본 자료 수집 & 표현 추출**
   - 웹/릴스 링크는 브라우저로 열어 로그인 모달을 닫고 `더 보기`·본문·자막까지 펼쳐 전체 표현을 빠짐없이 추출합니다.
   - 자료에 예문(`x`)이 없으면 표현에 어울리는 자연스러운 실생활 예문을 직접 작성해 보완합니다.
   - 성경 구절 기반 추가 요청 시에는 영문·일본어 본문을 참고해 **현대 일상 생활 어휘·구동사·관용표현**을 언어별 최소 2개 이상 도출합니다.
2. **기존 덱 중복 검사**
   - `data/expressions.json`에서 해당 `trackId`(`en`, `ja` 등) 기존 항목들과 표현·뜻 중복 여부를 먼저 대조합니다. (부분 겹침이 있어도 독립 표현으로 가치가 있으면 판단 근거를 남기고 추가합니다.)
3. **규격 변환 & `data/expressions.json` 반영**
   - 해당 `trackId`의 마지막 `id` 다음 순번(`"136"`, `"43"` 등)을 부여합니다.
   - `id`, `trackId`, `e`, `r`(CJK 필수), `m`, `k`(명사형 `·` 구분), `w`, `x`, `keywords`(명사형 검색 토큰 · 백틱 금지 · 35자 이하), **`source`**(출처 필수: 예 `"Oneenglishjiwon · Reels"`, `"Daily Bible Touch 60 · Romans 3:23"`)를 모두 채워 넣습니다.
4. **후처리 4단계 일괄 파이프라인 실행**
   ```bash
   python3 scripts/sync_after_add.py
   ```
   내부적으로 아래 4단계가 순서대로 실행됩니다.
   1. `scripts/cosSimilarityCalcAndApply.py` — 언어 구분 없이 전체 대상 교차 `cosSimilarity` Top-5 재계산 및 적용
   2. `generate_audio.py --deck en` / `--deck ja` — 신규 표현(`{id}-e.mp3`) + 예문(`{id}-ex.mp3`) 신경망 MP3 생성
   3. `scripts/validate_deck.py` — 필수 필드·출처(`source`)·CJK 읽기(`r`)·토큰 규칙·MP3 누락 **0건** 검증
   4. `build.py` — `index.html` 단일 HTML 재빌드 (`DATA`, `KEYWORDS` 반영)
5. **배포 · 390×844 실화면 검증 · 대시보드 동기화**
   - 변경된 `data/expressions.json`, 신규 `audio/` MP3, `index.html`을 GitHub `main` 브랜치에 업로드·푸시합니다.
   - 라이브 URL의 HTTP 200 및 로컬-원격 MD5 일치를 확인합니다.
   - Playwright **390×844** 모바일 환경에서 신규 카드 앞·뒷면(출처 표기·유사 표현 3D 휠 피커·음성 재생·넘침 0px·콘솔 에러 0건)을 검증합니다.
   - 마지막으로 `pickle-prjs-dash-board/data/dashboard.json`의 표현·MP3·커밋 수와 타임라인(`validate_tokens.py` 0건)을 최신화해 반영합니다.

### 3.4 신경망 MP3 음성 생성 규칙 (`generate_audio.py`)
신규 표현·예문 오디오는 API 키가 필요 없는 **Microsoft Edge 신경망 TTS(`edge-tts`)**를 사용해 `generate_audio.py`로 생성합니다(`pip install edge-tts`).

1. **음성 모델(Voice) & 속도(Rate) 조정**: 표현과 예문에 서로 다른 화자(여성·남성)를 배정하고, 학습 청취에 맞게 발화 속도를 살짝 늦춰 고정합니다.
   - **영어 (`--deck en`)** → 저장 경로: `audio/{id}-e.mp3`, `audio/{id}-ex.mp3`
     - 표현(`-e.mp3`): **`en-US-AriaNeural`** · `rate="-6%"`
     - 예문(`-ex.mp3`): **`en-US-AndrewMultilingualNeural`** · `rate="-5%"`
   - **일본어 (`--deck ja`)** → 저장 경로: `audio/ja/{id}-e.mp3`, `audio/ja/{id}-ex.mp3`
     - 표현(`-e.mp3`): **`ja-JP-NanamiNeural`** · `rate="-6%"`
     - 예문(`-ex.mp3`): **`ja-JP-KeitaNeural`** · `rate="-5%"`
2. **입력 텍스트(프롬프트) 전처리 (`clean_text`)**:
   - 별도 SSML 태그나 지시 프롬프트를 붙이지 않고, `data/expressions.json`의 표현(`e`)·예문(`x`) **원문 텍스트를 그대로** `edge_tts.Communicate(text, voice, rate=rate)`에 전달합니다.
   - 전처리: 큰따옴표(`“`, `”`, `"`) 제거 및 양끝 공백 트림.
   - 예외 발음 치환: 영어 표현 `"86"`은 숫자 읽기 오류를 막기 위해 `"eighty-six"`으로 치환합니다.
3. **증분 생성 & 안정성 (`synth_one`)**:
   - 이미 존재하며 파일 크기가 **1,000바이트를 넘는 MP3는 건너뛰어** 신규·누락 항목만 생성합니다. (특정 문장을 다시 녹음하려면 해당 `.mp3` 파일을 삭제한 뒤 실행하세요.)
   - `asyncio.Semaphore(6)` 동시 실행, 실패 시 최대 3회 재시도(1초·2초 대기), 1KB 이하 빈 파일 자동 검출.

### 3.5 UI 컴포넌트 & 디자인 규격
- **`PrjBtnStyle`**: 모든 주요 버튼·칩·토글은 투명 에메랄드 유리 스타일(`.prj-btn`)을 유지합니다.
- **`SelectStudyLangToggleBtn`**: `더보기`에서는 `fill`, 하단 도크(`다음/뜻보기` 왼쪽)에서는 `compact`로 동작하며 양쪽이 동기화됩니다.
- **초슬림 카드 밴드**: 앞·뒷면 본문 가시성을 최우선으로 하여 상단 밴드 `36px`(버튼 `26px`), 하단 밴드 `30px`(`← 뒤로` `22px`) 높이를 유지합니다.
- **카드 상하 간격 대칭 (390×844)**: 상단 HUD ↔ 카드 간격과 카드 ↔ 하단 `< … >` 도크 행 간격을 동일하게 유지합니다 (`gapTop = cardRect.top - topbarRect.bottom`, `gapBottom = dockRowRect.top - cardRect.bottom`, 둘 다 `8px`: `.card-scene` `padding: 8px 0 2px` + `.bottom-dock` `padding-top: 6px`).
- **iOS 3D 휠 피커**: 카드 뒷면과 지식맵 팝업의 유사 표현 선택 영역은 높이 `76px` 원통 드럼 + 중앙 `30px` 유리 렌즈 + 3D 기울기·스냅을 유지합니다.
- **3D 반투명 지식맵 (`지식맵`)**:
  - 상단 타이틀 및 `더보기` 메뉴 앞에 앱 아이콘(`icon-192.png`) + `지식맵` 표기
  - 노드 규칙: **미학습은 꽃(영어 🌹 장미 · 일어 🌸 벚꽃)**, **본 카드는 열매(영어 🍎 사과 · 일어 🍊 감)**
  - 검색 시 해당 노드 정면 자동 회전·확대 + `cosSimilarity` Top-5 연결 아크 표시
  - 하단 안내 캡슐은 한 줄 유지하되 `🌹🌸 미학습` · `🍎🍊 본 것` 두 개의 `PrjBtnStyle` 토글 버튼(순환 필터, `전체` 포함)과 `드래그·줌` 안내 텍스트로 구성하고, 선택 시 `.is-selected` 에메랄드 강조·반대쪽은 `.is-muted` 흐림(🥀/🍏 아이콘 교체), 우상단 `전체/미학습/본 것` 버튼과 양방향 동기화

### 3.6 YouTube 40초 홍보 영상 제작 규격 (`1920×1080 Full HD`)
앱 UI 글자·한/영/일 폰트가 일그러지지 않도록 생성형 AI 비디오 대신 **실제 앱 3× 캡처 + HTML5/CSS 3D 결정론적 프레임 렌더링(30fps, 1,200프레임) + `ffmpeg` 합성** 방식을 사용합니다.

1. **배경음악(BGM) 생성 프롬프트 & 페이드 믹싱**:
   - **생성 프롬프트 (보컬 없는 인스트루멘탈)**:
     `"Warm, dreamy, uplifting lo-fi acoustic and soft electric piano instrumental for a sleek mobile language-learning app promo. Gentle marimba chimes, warm Rhodes chords, light crisp groove, no vocals, instrumental only."`
   - **오디오 후처리 (`ffmpeg`)**: 생성 트랙 앞 무음(`~2.25초`) 제거 후 부드러운 사인 곡선 페이드 인/아웃 적용
     `afade=t=in:st=0:d=1.8:curve=qsin, afade=t=out:st=37.0:d=3.0:curve=qsin` (`volume=-1.2dB`, AAC 48kHz 스테레오, 정확히 `40.000초`)
2. **실화면 3× 캡처 & 3D 아이폰 회전 연출**:
   - Playwright(`390×844`, `device_scale_factor=3` → `1170×2532`)로 라이브 URL에서 5개 장면 캡처: ① 라이트 앞면 → ② 뒷면(3D 휠 피커·출처) → ③ 지식맵 전체 → ④ 지식맵 `Fall short` 검색(연결 아크·팝업) → ⑤ 다크 모드 카드
   - 1920×1080 캔버스(`perspective: 1800px`, `preserve-3d`) 위에서 `rotateY`(-16°~+16°)·미세 `rotateX`(±4°)·부유(`±15px`)·대각선 유리 반사광을 `window.renderAt(t)`로 30fps 결정론적 렌더링 후 `ffmpeg` H.264(`-pix_fmt yuv420p -crf 18 -preset slow -movflags +faststart`) 인코딩
3. **장면별 몽글한 글라스 캡션 & 엔딩 타임라인 (총 40초)**:
   - `0~8초`: `매일 1분, 한·영·일 핵심 표현을 한 장에` (배지: `Daily Express`)
   - `8~18초`: `원어민 발음과 예문, 비슷한 표현까지 한눈에` (배지: `3D 휠 피커 · 신경망 음성`)
   - `18~29초`: `배울수록 열매로 채워지는 나만의 3D 지식맵` (배지: `장미·벚꽃에서 사과·감으로`)
   - `29~34초`: `라이트·다크 모드, 홈 화면 앱으로 바로 실행` (배지: `한 손에 쏙 들어오는 학습`)
   - **`34~40초 엔딩`**: 아이폰 퇴장 → 화면 **정중앙**에 `icon-512.png` 앱 아이콘 + **`"손 안의 짜투리 학습"`** + `Daily Express` 등장 후 BGM 페이드 아웃과 동시 종료

---

## 4. 디렉터리 구조

```text
DailyEnglishExpress/
├── AGENTS.md                         # 이 문서 (전역 + 프로젝트 특화 규칙 정본)
├── CLAUDE.md                         # Claude Code 등 에이전트용 AGENTS.md 연결 안내
├── README.md                         # 프로젝트 소개·아키텍처·실행 가이드
├── build.py                          # index.html 단일 파일 생성 스크립트 (핵심 수정 대상)
├── index.html                        # 빌드 산출물 (직접 편집 금지 → build.py 수정 후 재생성)
├── sw.js                             # Service Worker (캐시 변경 시 버전 숫자 상향)
├── manifest.webmanifest              # PWA 매니페스트
├── generate_audio.py                 # Edge TTS / 신경망 MP3 생성 스크립트
├── icon-192.png / icon-512.png ...   # 홈 화면 아이콘 및 assets/splash/ 12종
├── data/
│   └── expressions.json              # 통합 표현 데이터 (en/ja + cosSimilarity)
├── audio/
│   ├── {id}-e.mp3, {id}-ex.mp3       # 영어 신경망 MP3
│   └── ja/{id}-e.mp3, {id}-ex.mp3    # 일본어 신경망 MP3
└── scripts/
    ├── cosSimilarityCalcAndApply.py  # 독립 실행형 교차 언어 코사인 유사도 Top-5 계산·적용
    ├── sync_after_add.py             # 자료 추가 후 4단계 일괄 파이프라인
    └── validate_deck.py              # 데이터·출처·토큰·MP3 검증기
```

---

## 5. 로컬 PC 연속 작업 빠른 시작

```bash
git clone https://github.com/GithubJoshuaPark/DailyEnglishExpress.git
cd DailyEnglishExpress

# 1) 표현 추가 후 전체 후처리 (유사도 + MP3 + 검증 + 빌드)
python3 scripts/sync_after_add.py

# 2) UI(build.py)만 수정한 뒤 재빌드 및 검증
python3 build.py
python3 scripts/validate_deck.py

# 3) 로컬 미리보기
python3 -m http.server 8080
```

> **주의**: `index.html`은 `build.py`의 산출물입니다. UI·로직을 고칠 때는 반드시 `build.py`를 수정한 뒤 `python3 build.py`로 재생성하세요.
