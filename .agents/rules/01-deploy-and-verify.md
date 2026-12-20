# 01 · 배포·검증 전역규칙 (Daily Express)

> **이 문서의 성격**: 어겨서는 안 되는 **규칙**이다. 실제 명령·스크립트·합격 기준은 `.agents/skills/verify-mobile-390/SKILL.md`·`.agents/skills/add-multilingual-expressions/SKILL.md`, 배포 대상 파일·URL·키·서비스 워커 사실은 [`../../AGENTS.md`](../../AGENTS.md)에 있다.
> 적용 시점: `main`에 무엇이든 올리기 전후 **항상**.

---

## A. 절대 금지 (위반하면 작업을 멈추고 사용자에게 보고)

- [ ] **GitHub 원격 저장소의 소유자 전용 메뉴는 절대 열지 않는다.** `Settings`, `Environments`, `Secrets`, `Pages` 설정 화면, `Collaborators`, `Branches` 보호 규칙, Actions 설정 — URL 직접 입력·클릭·스크린샷 확인 모두 금지. Pages 활성화·설정 변경이 필요하면 사용자에게 요청한다.
- [ ] 허용 원격 조작은 **`main` 브랜치 파일 업로드/커밋·푸시**, 공개 URL·`raw.githubusercontent.com`·공개 GitHub API 읽기뿐이다. (`git`/`gh`는 사용자의 GitHub 연결로 이미 로그인돼 있다.)
- [ ] `tmp/`·임시 검증 스크립트·스크린샷·`__pycache__`·로컬 전용 파일(`generate_app.py`, `docs/`, `scripts/verify_*.py`, `assets/app-icon-raw.png` 등)을 커밋하지 않는다. 검증 스크립트는 저장소 밖에 둔다.
- [ ] API 키·토큰·비밀번호·쿠키를 어떤 파일에도 넣지 않는다.
- [ ] 서버의 **절대경로**(홈 디렉터리·작업 폴더 루트를 가리키는 `/Users/…`, `/home/…` 같은 경로)를 남기지 않는다. 모든 스크립트는 `Path(__file__)` 기준 상대 경로.
- [ ] `LICENSE`(MIT, `Copyright (c) 2026 Joshua Park`) 유지. 공개 저장소는 fork/clone 자유·원본 `main` 보호 전제.
- [ ] 저장소 **루트** 기준으로 올린다(하위 폴더에 사본을 만들지 않는다). `index.html`·`css/daily-express.css`·`js/daily-express-*.js`·`data/expressions.json`은 저장소 루트/`css/`·`js/`·`data/`에 정확히 하나.
- [ ] **`js/daily-express-fallback.js`를 직접 편집해 올리지 않는다.** `data/expressions.json`·`data/daily-english-express_i18n.json` 정본 수정 → `python3 build.py` → `js/daily-express-fallback.js` 재생성 후 함께 올린다. UI·로직 소스(`index.html`·`css/daily-express.css`·`js/daily-express-app.js`·`js/daily-express-ui-init.js`)는 직접 편집한다.
- [ ] 다른 저장소(`pickle-prjs-dash-board` 등)는 이 저장소 배포와 같은 커밋에 섞지 않는다. 대시보드 동기화는 별도 단계(D)로 한다.

---

## B. 0단계 — 모든 화면 작업의 기본 필수 사항

- [ ] **공유 미리보기**: `og:title`, `og:description`, `og:image`(`https://githubjoshuapark.github.io/DailyEnglishExpress/assets/og-thumbnail.png?v=2`, 1200×630), `og:url`, `twitter:card=summary_large_image`, `twitter:image` 유지.
- [ ] **홈 화면 아이콘 세트**: `apple-touch-icon.png`(180), `icon-192.png`, `icon-512.png`, `favicon-32.png`, `manifest.webmanifest`, `apple-mobile-web-app-title`, `theme-color`. iOS 네이티브 스플래시 12종(`assets/splash/`, light/dark × 6해상도)과 앱 내 2단 스플래시(`#pwaSplash`) 유지. 아이콘·썸네일에 숫자/고정 수치 금지.
- [ ] **Service Worker 캐시 버전**: `sw.js`의 `CACHE_NAME`을 올린다. 현재 **`daily-express-sw-v25`** → 캐시 대상(`index.html`, `css/*.css`, `js/*.js`, `data/expressions.json`, `assets/*.js`, `manifest`, 아이콘, OG 등) 중 하나라도 바뀌면 **`daily-express-sw-v25`** 이상으로 상향. 새 정적 자산을 추가하면 `CORE_ASSETS`에도 넣는다. (새 MP3는 cache-first로 자동 네트워크 로드되지만, 같은 파일명 내용이 바뀌면 버전 상향 필요.)
- [ ] **극단적 UI·390×844·화이트 기본/다크·`--app-font` 상속·`PrjBtnStyle`·`🧹 로컬캐시 초기화` 사용자 데이터 보존**: `.agents/rules/00-design-ui.md` 체크리스트 통과.
- [ ] **모션/터치**: 더블 탭 확대 방지, `prefers-reduced-motion` 장식 모션 축소, iOS `AudioContext.resume()` 재시도.
- [ ] **다국어/CJK**: UI 언어(`한/En/日`)와 학습 덱(`trackId`) 분리, 일본어 `r`·CJK 타이포·`Noto Sans JP` 유지.
- [ ] **명사형 토큰화·덱 규격**: 새 데이터는 `python3 scripts/validate_deck.py` 0건(필수 필드·출처·키워드 35자·MP3 누락 없음).
- [ ] **Firebase 캐시 정합성(2026-12-19~)**: `assets/firebase-media-cache.js`(IndexedDB `de_audio_cache_v1` → Storage → GitHub 폴백)과 `assets/firebase-data-cache.js`(Firestore `expressions` → 정적 폴백)가 로드되고, `sw.js`가 외부 Firebase 요청을 가로채지 않는지 확인한다. Firestore/Storage에 반영할 변경이면 `python3 scripts/sync_firebase_data.py`·`sync_firebase_media.py`를 실행한다(인증 필요, 비밀키는 저장소에 넣지 않는다).
- [ ] **Firebase 검증 항목**: `AGENTS.md` §3.1의 오디오 3단계 폴백·표현 4단계 폴백은 `.agents/skills/verify-mobile-390/SKILL.md` 확인 매트릭스 17~20번으로 확인한다.
- [ ] **UI i18n 후속 절차(2026-12-19~)**: UI 문구를 바꿨다면 `data/daily-english-express_i18n.json` 갱신(ko/en/ja 3언어) → `python3 scripts/sync_rtdb_i18n.py --project daily-english-express --bump --deploy --verify` → `python3 build.py`(js/daily-express-fallback.js 재생성) → `python3 scripts/validate_i18n.py --project daily-english-express` PASS를 확인한다. 자세한 규칙은 `00-design-ui.md` §10·`AGENTS.md` §3.5.
- [ ] **Firebase 보안 규칙(콘솔에서 직접 게시)**: Storage `daily-express/{allPaths=**} allow read: if true; write: if false` · Firestore `expressions/{doc} allow read: if true; write: if false`. 시드·규칙 게시 후에는 `DeFirebaseData.summary().status === 'ok'`와 MP3 200을 확인한다.

---

## C. 배포 1~4단계 (공개 저장소 표준 절차)

1. **1단계 (사용자)**: 새 공개 저장소 생성·URL 전달. (이 저장소는 이미 존재)
2. **2단계 (에이전트)**: 앱 내 GitHub 연동/로그인 카드 없이 브라우저에서 Google 로그인 화면을 바로 사용자에게 넘긴다(세션 살아 있으면 즉시 진행).
3. **3단계 (사용자)**: Google 로그인 후 `"I done"`.
4. **4단계 (에이전트)**:
   - `README.md` 최신 유지, 변경 파일을 `main`에 올린다 → `git push origin main`, 막히면 GitHub 웹 업로드(`https://github.com/GithubJoshuaPark/DailyEnglishExpress/upload/main`) 또는 같은 기능의 API 경로. 웹 업로드는 **한 번에 100개 파일 제한**(신규 MP3가 많으면 배치를 나눈다). 하위 폴더는 `/upload/main/audio`처럼 경로를 붙인다.
   - 소유자 메뉴는 열지 않는다.
   - 공개 URL HTTP 200, 핵심 기능, **콘솔 에러 0건**, **로컬-원격 MD5 일치** 확인(E).
   - 대시보드 동기화(D).
   - 재배포 후 옛 버전이 보이면 홈 화면 앱·탭을 완전히 닫았다 다시 열도록 안내한다(SW network-first + 캐시 초기화 버튼).

> 업로드 직후 `raw.githubusercontent.com`·Pages가 몇 분간 404/구버전을 줄 수 있다. 1회 404로 실패 판단하지 말고 20~40초 간격으로 2~3회 재확인. Pages 반영은 30~40초 걸릴 때가 있다.

---

## D. 대시보드 동기화 (필수)

- [ ] 배포 후 `pickle-prjs-dash-board/data/dashboard.json`을 갱신한다: `projects[id="daily-english-express"]`의 `commitsCount`(GitHub 실제 `main` 커밋 수) · `commitSeries` · `lastUpdated` · `goalProgress`(표현 수/1,000) · 필요 시 `summary`/`highlights`, `timeline[]` 맨 앞에 새 항목(`category:"project"`, `projectId:"daily-english-express"`), `meta.updatedAt`.
- [ ] 표현 수·MP3 수는 실제 파일에서 센 값(2026-12-20: 총 445 = EN 143 + JA 302, MP3 890 = EN 286 + JA 604)을 쓴다. 추정·기억으로 적지 않는다.
- [ ] 대시보드에서 `python3 scripts/validate_tokens.py` 0건 → 대시보드 배포 → 라이브 확인. (그 저장소의 규칙·스킬을 따른다.)

---

## E. 이중 검증 기준 (로컬 + 라이브)

- [ ] **로컬**: 데이터·i18n을 바꿨다면 `python3 build.py` → `python3 -m http.server 8000` → 390×844 Playwright로 라이트/다크, 카드 앞/뒤, 신규 카드, 지식맵, 더보기, 콘솔 에러 0, 가로 넘침 0px (→ `../skills/verify-mobile-390/SKILL.md`). 로컬에서는 SW가 캐시를 물 수 있으니 새 컨텍스트 또는 캐시 초기화로 확인.
- [ ] **원격 파일**: `raw.githubusercontent.com/GithubJoshuaPark/DailyEnglishExpress/main/<path>` HTTP 200 + 로컬 파일 MD5 일치. 최소 대상: `index.html`, `css/daily-express.css`, `js/daily-express-fallback.js`, `js/daily-express-app.js`, `js/daily-express-ui-init.js`, `sw.js`, `data/expressions.json`, `build.py`, `assets/firebase-media-cache.js`, `assets/firebase-data-cache.js`, `scripts/sync_firebase_data.py`, `scripts/sync_firebase_media.py`, `AGENTS.md`, `CLAUDE.md`, `README.md`, `.agents/rules/*.md`, `.agents/skills/**/SKILL.md`, 변경한 `scripts/*.py`.
- [ ] **라이브**: `https://githubjoshuapark.github.io/DailyEnglishExpress/` HTTP 200 + 응답 HTML MD5 = 로컬 `index.html`(반영 후) + `css/daily-express.css`·`js/daily-express-*.js` MD5 일치, 390×844 Playwright로 핵심 동작 + 콘솔 에러 0. 신규 표현이 라이브에서 보이는지, MP3가 200으로 로드되는지 확인.
- [ ] 결과(HTTP 코드·바이트 수·MD5·스크린샷 경로·실패 원인)를 최종 보고에 남긴다. 확인 못 한 것은 숨기지 않는다.

---

## F. 복사용 배포 체크리스트

```text
[배포 전]
- [ ] data/ 정본을 바꿨다면 python3 build.py로 js/daily-express-fallback.js 재생성됨
- [ ] 데이터 변경 시: 표준 라이브러리 순서대로 sync_after_add.py 완료(유사도→MP3 en/ja→validate_deck→build) + Firebase에 반영할 변경이면 `sync_firebase_data.py`·`sync_firebase_media.py` 실행(인증 없으면 건너뛰고 보고)
- [ ] python3 scripts/validate_deck.py → en/ja 모두 0건
- [ ] sw.js CACHE_NAME 상향(현재 v25 → 다음 번호), CORE_ASSETS에 새 정적 자산 포함
- [ ] git status에 tmp/·검증 스크립트·__pycache__·로컬 전용 파일·비밀 정보 없음
- [ ] AGENTS.md·README.md·.agents/* 가 이번 변경과 일치
- [ ] 0단계: OG/아이콘/스플래시/다국어·CJK/--app-font/PrjBtnStyle/🧹로컬캐시 보존 확인
- [ ] 로컬 390×844 Playwright: 콘솔 에러 0 · 가로 넘침 0px · 라이트/다크 통과
- [ ] i18n: `python3 scripts/validate_i18n.py --project daily-english-express` PASS · `sync_rtdb_i18n.py --project daily-english-express --diff` 동일 · `--verify` HTTP 200

[배포]
- [ ] git add → commit → git push origin main  (또는 /upload/main, 100파일 제한 배치)
- [ ] 커밋 해시 기록

[배포 후]
- [ ] raw.githubusercontent.com/GithubJoshuaPark/DailyEnglishExpress/main/<path> HTTP 200 · MD5 일치 (index.html·css·js·sw.js 포함)
- [ ] https://githubjoshuapark.github.io/DailyEnglishExpress/ HTTP 200 · MD5 일치
- [ ] 라이브 390×844: 신규 카드·MP3·콘솔 에러 0·넘침 0
- [ ] pickle-prjs-dash-board/data/dashboard.json 동기화 → validate_tokens 0건 → 재배포
- [ ] 소유자 메뉴(Settings/Environments/Pages 등)를 한 번도 열지 않았는가?
- [ ] 최종 보고: 변경 파일, 커밋 해시, HTTP/MD5 결과, 미확인 사항
```
