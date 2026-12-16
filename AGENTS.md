# AGENTS.md — Daily Express 작업 지침서 (전역규칙 + 프로젝트 특화 규칙)

이 문서는 로컬 PC에서 `git clone` 후 어떤 LLM 코딩 에이전트(Codex, Claude Code, Cursor 등)를 연결하더라도 **즉시 동일한 규칙과 맥락으로 연속 작업**할 수 있도록 정리한 정본 지침서입니다.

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
  - Service Worker: `sw.js` (`daily-express-sw-v11`)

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

### 2.4 명사형 토큰화 규칙
- 대시보드·덱 키워드(`keywords`) 등 토큰성 필드는 **서술형 종결어미(`~다`, `~요`, `~함`)를 금지**하고, 명사형 구문(`·` 구분), **백틱(`` ` ``) 금지**, 개별 키워드 **35자 이하**를 지킵니다.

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

### 3.3 신규 학습 자료 추가 시 필수 일괄 파이프라인
새로운 영어/일본어 표현을 `data/expressions.json`에 추가한 뒤에는 아래 한 줄로 4단계를 순서대로 실행합니다:
```bash
python3 scripts/sync_after_add.py
```
실행 순서:
1. `scripts/cosSimilarityCalcAndApply.py` — 교차 언어 `cosSimilarity` Top-5 재계산 및 적용
2. `generate_audio.py --deck en` / `--deck ja` — 누락된 신경망 MP3(`{id}-e.mp3`, `{id}-ex.mp3`) 생성
3. `scripts/validate_deck.py` — 필수 필드·출처(`source`)·CJK 읽기(`r`)·토큰 규칙·MP3 누락 0건 검증
4. `build.py` — `index.html` 단일 HTML 빌드 (`DATA`, `KEYWORDS` 등 인라인 포함)

### 3.4 UI 컴포넌트 & 디자인 규격
- **`PrjBtnStyle`**: 모든 주요 버튼·칩·토글은 투명 에메랄드 유리 스타일(`.prj-btn`)을 유지합니다.
- **`SelectStudyLangToggleBtn`**: `더보기`에서는 `fill`, 하단 도크(`다음/뜻보기` 왼쪽)에서는 `compact`로 동작하며 양쪽이 동기화됩니다.
- **초슬림 카드 밴드**: 앞·뒷면 본문 가시성을 최우선으로 하여 상단 밴드 `36px`(버튼 `26px`), 하단 밴드 `30px`(`← 뒤로` `22px`) 높이를 유지합니다.
- **iOS 3D 휠 피커**: 카드 뒷면과 지식맵 팝업의 유사 표현 선택 영역은 높이 `76px` 원통 드럼 + 중앙 `30px` 유리 렌즈 + 3D 기울기·스냅을 유지합니다.
- **3D 반투명 지식맵 (`지식맵`)**:
  - 상단 타이틀 및 `더보기` 메뉴 앞에 앱 아이콘(`icon-192.png`) + `지식맵` 표기
  - 노드 규칙: **미학습은 꽃(영어 🌹 장미 · 일어 🌸 벚꽃)**, **본 카드는 열매(영어 🍎 사과 · 일어 🍊 감)**
  - 검색 시 해당 노드 정면 자동 회전·확대 + `cosSimilarity` Top-5 연결 아크 표시
  - 하단 안내 캡슐은 한 줄(`🌹🌸 미학습 · 🍎🍊 본 것 · 드래그·줌`) 유지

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
