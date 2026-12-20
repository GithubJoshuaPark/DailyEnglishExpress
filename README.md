# Daily Express — Multilingual Everyday Expressions

### 영어 143개 · 일본어 302개, 총 445개 실전 표현 플래시카드 (신경망 MP3 890개)

매일 1분, 한·영·일 핵심 표현을 카드 한 장으로 익히는 설치형(PWA) 웹앱입니다. 플래시카드 → 10문항 퀴즈 → 오답 복습 → 찾아보기 → 3D 지식맵 → 학습 회고 순으로 학습하며, 표현마다 원어민 신경망 음성(MP3)을 제공합니다.

- **라이브 URL**: https://githubjoshuapark.github.io/DailyEnglishExpress/
- **저장소**: https://github.com/GithubJoshuaPark/DailyEnglishExpress
- **라이선스**: MIT (`LICENSE`)

> 수치 기준: 2026-12-20 · `data/expressions.json` 445항목(EN 143 · JA 302) · MP3 890개(EN 286 · JA 604) · Service Worker `daily-express-sw-v25`

---

## 1. 핵심 기능

- **플래시카드**: 앞면(표현·읽기·듣기·좋아요·알아요·섞기) ↔ 뒷면(영문/한국어 뜻·뉘앙스·예문 복사·유사 표현 3D 휠 피커·**출처**). 미학습 우선 정렬, 좌우 스와이프/이전·다음.
- **학습 덱 전환**: `🇺🇸 EN ↔ 🇯🇵 JP`(순환토글). UI 언어(`한 / En / 日`)와 완전히 분리.
- **찾아보기**: 통합 검색(표현·뜻·읽기·키워드), 전체/좋아요 필터, 통합 토큰 조회(`🌐 ALL ↔ 🇺🇸 EN ↔ 🇯🇵 JP`).
- **3D 지식맵**: 미학습=꽃(🌹/🌸), 본 것=열매(🍎/🍊). 검색 시 해당 노드 정면 회전 + `cosSimilarity` Top-5 연결 아크, 노드 팝오버에서 듣기·이동.
- **퀴즈 · 학습 회고**: 10문항 퀴즈(미학습 가중), 월간 비교·연간 요약·연간 회고 카드(1080×1350 PNG) 공유/저장.
- **A4 PDF 내보내기**: 표지·2단 목차·카드 페이지를 브라우저에서 생성(외부 라이브러리 없음).
- **더보기(`···`)**: 학습 언어(Deck), 퀴즈, 지식맵, 학습 회고, 글씨체(`FontSelect`), 테마, 글자 크기(`PickleFontSize`), UI 언어, 공유, 종이 소리, PDF, 본 기록 초기화, `🧹 로컬캐시 초기화`(학습 기록·설정은 보존하고 캐시·SW만 정리).
- **PWA**: 홈 화면 아이콘 4종, iOS 네이티브 스플래시 12종 + 앱 내 2단 스플래시, 오프라인 Service Worker, 390px 모바일 우선, 더블 탭 확대 방지.
- **Firebase 캐시 고도화(2026-12-19)**: MP3는 IndexedDB `de_audio_cache_v1`(store `audio` · keyPath `path`)에 영구 캐시하고, 미스 시 **Firebase Storage → GitHub Pages `./audio` 폴백**으로 받는다. 표현 데이터는 `localStorage` `de_expressions_cache_v1` → **Firestore `expressions`**(meta 1회 비교 · 변경 시 `track_en`/`track_ja`) → `data/expressions.json` → 내장 `DATA` 순으로 읽는다. 
- **UI i18n (2026-12-19)**: UI 문구 정본은 `data/daily-english-express_i18n.json`(ko/en/ja 151키)이고 `assets/rtdb-i18n.js`가 ① 기기 `localStorage` 캐시(`daily-english-express_i18n_v1`) 동기 로드 → ② Firebase RTDB `/i18n/daily-english-express` 버전 비교 후 최신 strings → ③ `./data/daily-english-express_i18n.json` 정적 폴백 → ④ `js/daily-express-fallback.js` 내장 `I18N_BUILTIN`(`build.py` 생성) 순으로 적용한다. RTDB는 공개 읽기 전용이며 `scripts/sync_rtdb_i18n.py --bump --deploy --verify`로만 올린다(`scripts/validate_i18n.py`로 검증).
- **Firebase 동기화 스크립트**: `scripts/sync_firebase_data.py`(Firestore `expressions`) · `scripts/sync_firebase_media.py`(Storage `daily-express/audio/**`, MD5 중복 스킵) — 둘 다 `--dry-run` 지원, 인증은 `gcloud auth application-default login` 또는 `--credentials` 서비스 계정 JSON.

---

## 2. 아키텍처

```mermaid
flowchart LR
  subgraph Build["로컬 파이프라인 (Python)"]
    J[data/expressions.json] --> S1[cosSimilarityCalcAndApply.py]
    S1 --> S2[generate_audio.py --deck en/ja]
    S2 --> S3[validate_deck.py]
    S3 --> S4[build.py]
    S4 --> F[js/daily-express-fallback.js]
  end
  H[index.html + css/daily-express.css + js/daily-express-app.js + js/daily-express-ui-init.js] --> F
  H -->|localStorage 캐시 → Firestore → fetch no-cache| J
  J -->|localStorage 캐시 de_expressions_cache_v1| R[브라우저 런타임]
  S2 --> A[audio/**/*.mp3]
  A --> R
  FB[(Firebase joshua-24f46)] -->|Storage daily-express/audio| R
  FB -->|Firestore expressions| R
  A -.->|sync_firebase_media.py| FB
  J -.->|sync_firebase_data.py| FB
```

- **데이터 정본은 `data/expressions.json` 한 파일**입니다(`version: 2`, `schema: "unified-iso-639-1"`, `items[]`). 각 항목은 `trackId`(`en`/`ja`)·`source`·`keywords`·자동 계산 `cosSimilarity`를 가집니다.
- **HTML/CSS/JS 분리 구조(2026-12-20)**: `index.html`(순수 마크업) · `css/daily-express.css` · `js/daily-express-app.js` · `js/daily-express-ui-init.js`가 UI·로직 소스입니다. `js/daily-express-fallback.js`(내장 `DATA`·`BROWSE_KEYWORDS`·`I18N_BUILTIN`)만 `build.py`가 `data/` 정본에서 생성하며, `python3 build.py`는 이 파일만 다시 쓰고 `index.html`을 덮어쓰지 않습니다.
- `sw.js`(`daily-express-sw-v25`): HTML·JSON은 Network-First, MP3·아이콘·정적 자산(CSS·JS 포함)은 Cache-First. `firebasestorage.googleapis.com`·`firestore.googleapis.com`·`www.gstatic.com` 등 외부 요청은 가로채지 않는다.
- 오디오 재생 순서: IndexedDB `de_audio_cache_v1` 히트 → Firebase Storage → GitHub `./audio` 폴백. (자세한 구조·스키마는 `AGENTS.md` §3.1·§6.4b)
- 데이터 스키마·DOM ID·`localStorage` 키·캐싱 전략 전체는 [`AGENTS.md`](AGENTS.md)가 정본입니다.

---

## 3. 디렉터리 구조

```text
DailyEnglishExpress/                  (로컬 폴더: english-expressions-practice/)
├── index.html                        # 순수 HTML 마크업 (head FOUC 스크립트 + css link + 하단 script 조립)
├── css/
│   └── daily-express.css             # ★ 스타일시트 (인라인 <style> 전체 분리)
├── js/
│   ├── daily-express-fallback.js     # build.py 생성 — 내장 DATA·BROWSE_KEYWORDS·I18N_BUILTIN (직접 편집 금지)
│   ├── daily-express-app.js          # ★ 메인 앱 스크립트 (상태·카드·퀴즈·지식맵·PDF·로더·initApp)
│   └── daily-express-ui-init.js      # ★ 초기화 (스플래시 타이머·PickleFontSize·PrjBtnStyle·SW 등록·FontSelect)
├── build.py                          # 내장 폴백 생성기 — data 정본 → js/daily-express-fallback.js
├── sw.js                             # Service Worker (daily-express-sw-v25)
├── manifest.webmanifest              # PWA 매니페스트
├── generate_audio.py                 # edge-tts 신경망 MP3 생성 (--deck en|ja)
├── data/
│   ├── expressions.json              # ★ 통합 표현 데이터 (445항목)
│   ├── daily-english-express_i18n.json # ★ UI i18n 정본 (projectId daily-english-express · ko/en/ja 151키)
│   ├── eng_expressions.json          # (레거시) 영어 원본
│   └── jap_expressions.json          # (레거시) 일본어 원본
├── audio/                            # 영어 286 MP3 + ja/ 일본어 604 MP3
├── assets/
│   ├── og-thumbnail.png              # 1200x630 OG 썸네일
│   ├── font-select.js / font-size-toggle.js / lang-cycle-toggle.js / prj-btn-style.js
│   ├── firebase-media-cache.js       # IndexedDB de_audio_cache_v1 + Storage → GitHub 오디오 캐시
│   ├── firebase-data-cache.js        # Firestore expressions(mata·track_en·track_ja) 읽기
│   ├── rtdb-i18n.js                  # localStorage 캐시 + Firebase RTDB /i18n/{projectId} + 정적 JSON 폴백
│   └── splash/                       # iOS 런치 이미지 12종
├── scripts/
│   ├── cosSimilarityCalcAndApply.py  # 교차 언어 코사인 유사도 Top-5
│   ├── sync_after_add.py             # 자료 추가 후 4단계 일괄 파이프라인 + 선택 Firebase 동기화
│   ├── sync_firebase_data.py         # data/expressions.json → Firestore expressions
│   ├── sync_firebase_media.py        # audio/ 890 MP3 → Firebase Storage
│   ├── validate_deck.py              # 덱·출처·토큰·MP3 검증
│   ├── validate_i18n.py              # i18n 스키마·언어 정합성·placeholder·참조·내장 사본 검증
│   ├── sync_rtdb_i18n.py             # data/*_i18n.json → RTDB /i18n/{projectId} (--bump·--diff·--deploy·--verify)
├── apple-touch-icon.png · icon-192.png · icon-512.png · favicon-32.png
├── LICENSE · AGENTS.md · CLAUDE.md · README.md
└── .agents/                          # rules/ · skills/
```

---

## 4. 실행 · 자료 추가 · 배포

```bash
git clone https://github.com/GithubJoshuaPark/DailyEnglishExpress.git
cd DailyEnglishExpress

# 1) 기본 검증
python3 scripts/validate_deck.py

# 2) 데이터·i18n 정본을 고쳤다면 내장 폴백 재생성 (UI/로직은 css/·js/ 소스를 직접 편집)
python3 build.py

# 3) 표현 추가 후 전체 후처리 (유사도 → MP3 → 검증 → 빌드)
pip install edge-tts
python3 scripts/sync_after_add.py

# 4) 로컬 미리보기 → http://localhost:8000/
python3 -m http.server 8000

# 5) Firebase 동기화(선택 · google-cloud-storage·google-cloud-firestore + 인증 필요)
pip install google-cloud-storage google-cloud-firestore
python3 scripts/sync_firebase_data.py --dry-run   # 문서 크기 확인 → --dry-run 빼고 실제 적재
python3 scripts/sync_firebase_media.py --dry-run  # 890 MP3 계획 확인 → --dry-run 빼고 업로드(MD5 중복 스킵)
```

- **자료 추가 절차**: `.agents/skills/add-multilingual-expressions/SKILL.md`
- **390×844 실화면 검증**: `.agents/skills/verify-mobile-390/SKILL.md`
- **배포·검증 규칙**: `.agents/rules/01-deploy-and-verify.md` — 변경 시 `sw.js`의 `CACHE_NAME`을 올리고 `main`에 올린 뒤 raw/라이브 HTTP 200·MD5 일치·콘솔 에러 0건을 확인합니다.
- **GitHub Pages**: `main` 루트(`/`) 정적 배포.
