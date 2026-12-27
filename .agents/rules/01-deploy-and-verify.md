# 01 · 배포·검증 전역규칙 (Daily Express)

> **이 문서의 성격**: 어겨서는 안 되는 **규칙**이다. 실제 명령·스크립트·합격 기준은 `.agents/skills/verify-mobile-390/SKILL.md`·`.agents/skills/add-multilingual-expressions/SKILL.md`, 배포 대상 파일·URL·키·서비스 워커 사실은 [`../../AGENTS.md`](../../AGENTS.md)에 있다.
> 적용 시점: 저장소에 무엇이든 올리기 전후 **항상**. 앱 스택은 **React 19 + Vite 6 + TypeScript 5.7**(2026-12-20 Step 5 라이브 전환 완료)이고 배포는 `.github/workflows/deploy-pages.yml` 2-job(`build` → `deploy`)이 맡는다.

---

## A. 절대 금지 (위반하면 작업을 멈추고 사용자에게 보고)

- [ ] **GitHub 원격 저장소의 소유자 전용 메뉴는 절대 열지 않는다.** `Settings`, `Environments`, `Secrets`, `Pages` 설정 화면, `Collaborators`, `Branches` 보호 규칙, Actions 설정 — URL 직접 입력·클릭·스크린샷 확인 모두 금지. Pages 설정(`Source: GitHub Actions` 포함)·머지·배포는 소유자에게 맡긴다.
- [ ] 허용 원격 조작은 **`dev` 브랜치 파일 업로드/커밋·푸시**, `dev → main` PR 생성, 공개 URL·`raw.githubusercontent.com`·공개 GitHub API 읽기뿐이다. **`main` 직접 커밋·머지와 PR 머지 금지**(머지는 소유자). (`git`/`gh`는 사용자의 GitHub 연결로 이미 로그인돼 있다.)
- [ ] `tmp/`·임시 검증 스크립트·스크린샷·`__pycache__`·로컬 전용 파일(`docs/`, `scripts/verify_*.py`, `assets/app-icon-raw.png` 등)·`dist/`·`node_modules/`를 커밋하지 않는다. 검증 스크립트는 저장소 밖에 둔다.
- [ ] API 키·토큰·비밀번호·쿠키를 어떤 파일에도 넣지 않는다.
- [ ] 서버의 **절대경로**(홈 디렉터리·작업 폴더 루트를 가리키는 `/Users/…`, `/home/…` 같은 경로)를 남기지 않는다. 모든 스크립트는 `Path(__file__)` 기준 상대 경로.
- [ ] `LICENSE`(MIT, `Copyright (c) 2026 Joshua Park`) 유지. 공개 저장소는 fork/clone 자유·원본 `main` 보호 전제.
- [ ] 저장소 **루트** 기준으로 올린다(하위 폴더에 사본을 만들지 않는다). `index.html`·`package.json`·`package-lock.json`·`vite.config.ts`·`src/**`·`public/sw.js`·`data/expressions.json`은 저장소 루트/`src/`·`public/`·`data/`에 정확히 하나.
- [ ] 다른 저장소(`pickle-prjs-dash-board` 등)는 이 저장소 배포와 같은 커밋에 섞지 않는다. 대시보드 동기화는 별도 단계(D)로 한다.

---

## B. 0단계 — 모든 화면 작업의 기본 필수 사항

- [ ] **공유 미리보기**: `index.html`의 `og:title`, `og:description`, `og:image`(`https://githubjoshuapark.github.io/DailyEnglishExpress/assets/og-thumbnail.png?v=2`, 1200×630), `og:url`, `twitter:card=summary_large_image`, `twitter:image` 유지.
- [ ] **홈 화면 아이콘 세트**: `public/`의 `apple-touch-icon.png`(180), `icon-192.png`, `icon-512.png`, `favicon-32.png`, `manifest.webmanifest`, `apple-mobile-web-app-title`, `theme-color`. iOS 네이티브 스플래시 12종(`public/assets/splash/`, light/dark × 6해상도 → `dist/assets/splash/`)과 앱 내 2단 스플래시(`#pwaSplash`, `PwaSplash.tsx`) 유지. 아이콘·썸네일에 숫자/고정 수치 금지.
- [ ] **Service Worker 캐시 버전(자동)**: `CACHE_NAME` 은 `vite.config.ts` 의 `sw-cache-version` 플러그인이 빌드 시 `dist/sw.js` 에 **`daily-express-sw-YYYYMMDD-HHmmss-shortSha`**(UTC + git short SHA)로 자동 주입한다 — **수동 범프 불필요**(`public/sw.js` 기본값 `daily-express-sw-dev`). 새 정적 자산을 추가하면 `public/sw.js` `CORE_ASSETS`에도 넣는다(파일은 `public/` 또는 closeBundle 복사 대상 `audio/`·`data/`·`assets/`에 있어야 `dist/`에 포함된다). `activate` 는 현재 `CACHE_NAME` 외 이전 `daily-express-sw-*` 캐시만 삭제한다.
- [ ] **극단적 UI·390×844·화이트 기본/다크·`--app-font` 상속·`PrjBtnStyle`·`🧹 로컬캐시 초기화` 사용자 데이터 보존**: `.agents/rules/00-design-ui.md` 체크리스트 통과.
- [ ] **모션/터치**: 더블 탭 확대 방지, `prefers-reduced-motion` 장식 모션 축소, iOS `AudioContext.resume()` 재시도.
- [ ] **다국어/CJK**: UI 언어(`한/En/日`)와 학습 덱(`trackId`) 분리, 일본어 `r`·CJK 타이포·`Noto Sans JP` 유지.
- [ ] **명사형 토큰화·덱 규격**: 새 데이터는 `python3 scripts/validate_deck.py` 0건(필수 필드·출처·키워드 35자·MP3 누락 없음).
- [ ] **Firebase 캐시 정합성(2026-12-19~ · PR #57 갱신)**: `src/hooks/useAudioPlayer.ts`(IndexedDB `de_audio_cache_v2` → Storage `?alt=media&v=<AUDIO_URL_VERSION>` → GitHub `./audio` 폴백)과 `src/hooks/useDeckData.ts`(Firestore `expressions` → 정적 `data/expressions.json` → 번들 사본)가 동작하고, `public/sw.js`가 외부 Firebase 요청을 가로채지 않는지 확인한다. Firestore/Storage에 반영할 변경이면 `python3 scripts/sync_firebase_data.py`·`sync_firebase_media.py`를 실행한다(신규 MP3는 Storage 업로드 필수 · Git 추적 금지 — PR #33 · 업로드 전 `check_audio` 가드). MP3 생성·교체 시 `scripts/generate_audio.py`(최대 3회 재합성 · 실패 시 exit 1)와 `scripts/validate_deck.py --audio-mode local`(잘림·디코딩 가드)을 통과해야 하며, 오디오를 교체하면 `data/expressions.json` `audioVersion`·`src/config/firebase.ts` `AUDIO_URL_VERSION`·`AUDIO_CACHE_DB_NAME` 을 함께 올린다. 인증 필요, 비밀키는 저장소에 넣지 않는다).
- [ ] **UI i18n 후속 절차(2026-12-19~)**: UI 문구를 바꿨다면 `data/daily-english-express_i18n.json` 갱신(ko/en/ja 3언어) → `python3 scripts/sync_rtdb_i18n.py --project daily-english-express --bump --deploy --verify` → `python3 scripts/validate_i18n.py --project daily-english-express` PASS · `python3 build.py`(데이터 점검)를 확인한다. Vite 빌드가 JSON 을 번들 import 하므로 내장 `I18N_BUILTIN` 재생성 단계는 없다. 자세한 규칙은 `00-design-ui.md` §10·`AGENTS.md` §3.5.
- [ ] **Firebase 보안 규칙(콘솔에서 직접 게시)**: Storage `daily-express/{allPaths=**} allow read: if true; write: if false` · Firestore `expressions/{doc} allow read: if true; write: if false`. 시드·규칙 게시 후에는 정적 폴백 대신 Firestore 응답으로 카드가 그려지는지, MP3가 200으로 로드되는지 확인한다.

---

## C. 배포 절차 (React + Vite · GitHub Actions `deploy-pages.yml`)

1. **작업 브랜치**: 항상 `dev`에서 작업한다(`main` 직접 커밋 금지). 로컬 Node 22 로 `npm ci` → `npm run typecheck` → `npm run build` 를 통과시킨다.
2. **검증**: 아래 E 의 로컬 검증(390×844 Playwright · `vite preview`)과 Python 검증을 마친다.
3. **커밋·푸시**: `dev`에 커밋·푸시한다. 셸 `git push` 가 403 이면 GitHub 웹 UI(`/upload/dev`·파일 삭제 `/delete/dev/<path>`)로 같은 변경을 올린다. 웹 업로드는 **한 번에 100개 파일 제한**.
4. **PR**: `dev → main` PR(`compare/main...dev` 또는 `gh pr create`)을 만들고 **머지는 하지 않는다**. `CI · Vite + React + TS`(ci-vite.yml)가 **`completed / success`** 인지 확인한다.
5. **머지·배포(소유자)**: 소유자가 PR 을 머지하면 `main` 푸시로 `Deploy to GitHub Pages`(deploy-pages.yml: `build` → `deploy`)가 실행된다. 저장소 **Settings → Pages → Source** 가 **GitHub Actions** 여야 하며, 이 설정은 에이전트가 열지 않고 소유자에게 요청한다.
6. **배포 후**: 공개 URL HTTP 200, 핵심 기능, **콘솔 에러 0건**, **로컬-원격 MD5 일치** 확인(E). 대시보드 동기화(D). 재배포 후 옛 버전이 보이면 홈 화면 앱·탭을 완전히 닫았다 다시 열도록 안내한다(SW network-first + 캐시 초기화 버튼).

> 업로드 직후 `raw.githubusercontent.com`·Pages가 몇 분간 404/구버전을 줄 수 있다. 1회 404로 실패 판단하지 말고 20~40초 간격으로 2~3회 재확인. Pages 반영은 30~40초 걸릴 때가 있다. Actions 빌드는 `dist/`(해시 JS/CSS + `sw.js` + `audio/flip-book.mp3` 1개 + `data/` + `assets/`)를 올리므로, GitHub Pages 산출물의 진실은 배포된 `dist/index.html` 이 가리키는 해시 파일명이다.

---

## D. 대시보드 동기화 (필수)

- [ ] 배포 후 `pickle-prjs-dash-board/data/dashboard.json`을 갱신한다: `projects[id="daily-english-express"]`의 `commitsCount`(GitHub 실제 `main` 커밋 수) · `commitSeries` · `lastUpdated` · `goalProgress`(표현 수/1,000) · 필요 시 `summary`/`highlights`, `timeline[]` 맨 앞에 새 항목(`category:"project"`, `projectId:"daily-english-express"`), `meta.updatedAt`.
- [ ] 표현 수·MP3 수는 실제 파일에서 센 값(2026-12-20: 총 445 = EN 143 + JA 302, MP3 890 = EN 286 + JA 604)을 쓴다. 추정·기억으로 적지 않는다.
- [ ] 대시보드에서 `python3 scripts/validate_tokens.py` 0건 → 대시보드 배포 → 라이브 확인. (그 저장소의 규칙·스킬을 따른다.)

---

## E. 이중 검증 기준 (로컬 + 라이브)

- [ ] **로컬 빌드·검증**: `npm ci`(또는 `npm install`) → `npm run typecheck`(0 errors) → `npm run build` → `npm run preview`(`http://localhost:4173/DailyEnglishExpress/`) → 390×844 Playwright로 라이트/다크, 카드 앞/뒤, 신규 카드, 지식맵, 더보기, 콘솔 에러 0, 로컬 404 0, 가로 넘침 0px, SW 등록·캐시 버전(→ `../skills/verify-mobile-390/SKILL.md`). 데이터를 바꿨다면 `python3 scripts/validate_deck.py` 와 `python3 build.py`(데이터 점검)도 통과해야 한다.
- [ ] **원격 파일**: `raw.githubusercontent.com/GithubJoshuaPark/DailyEnglishExpress/dev/<path>`(PR 단계) / `main/<path>`(머지 후) HTTP 200 + 로컬 파일 MD5 일치. 최소 대상: `index.html`, `package.json`, `package-lock.json`, `vite.config.ts`, `tsconfig.json`, `src/**`(변경분), `public/sw.js`, `data/expressions.json`, `data/daily-english-express_i18n.json`, `build.py`, `scripts/*.py`, `.github/workflows/ci-vite.yml`, `.github/workflows/deploy-pages.yml`, `AGENTS.md`, `CLAUDE.md`, `README.md`, `.agents/rules/*.md`, `.agents/skills/**/SKILL.md`.
- [ ] **라이브**: `https://githubjoshuapark.github.io/DailyEnglishExpress/` HTTP 200 + `dist/index.html` 과 응답 HTML 의 해시 자산(`/DailyEnglishExpress/assets/index-<hash>.js|css`) 존재 + `sw.js` 의 `CACHE_NAME`(자동 주입 `daily-express-sw-YYYYMMDD-HHmmss-shortSha`) 일치, 390×844 Playwright로 핵심 동작 + 콘솔 에러 0. 신규 표현이 라이브에서 보이는지, MP3가 200으로 로드되는지 확인.
- [ ] 결과(HTTP 코드·바이트 수·MD5·스크린샷 경로·실패 원인)를 최종 보고에 남긴다. 확인 못 한 것은 숨기지 않는다.

---

## F. 복사용 배포 체크리스트

```text
[배포 전]
- [ ] npm ci → npm run typecheck(0 errors) → npm run build 성공 · dist/index.html · dist/sw.js · dist/audio/flip-book.mp3 1개(MP3 정확히 1개) · dist/data · dist/assets
- [ ] 데이터 변경 시: sync_after_add.py 완료(유사도→MP3 en/ja→validate_deck→build.py 데이터 점검) + Firebase에 반영할 변경이면 `sync_firebase_data.py`·`sync_firebase_media.py` 실행(인증 없으면 건너뛰고 보고)
- [ ] python3 scripts/validate_deck.py → en/ja 모두 0건 · python3 build.py exit 0
- [ ] public/sw.js — 새 정적 자산은 CORE_ASSETS에 포함 (`CACHE_NAME` 은 빌드 시 자동 주입 · 수동 범프 불필요)
- [ ] git status에 dist/·node_modules/·tmp/·검증 스크립트·__pycache__·로컬 전용 파일·비밀 정보 없음
- [ ] AGENTS.md·README.md·CLAUDE.md·.agents/* 가 이번 변경과 일치
- [ ] 0단계: OG/아이콘/스플래시/다국어·CJK/--app-font/PrjBtnStyle/🧹로컬캐시 보존 확인
- [ ] 로컬 390×844 Playwright(vite preview): 로컬 404 0 · 콘솔/페이지 에러 0 · 가로 넘침 0px · 라이트/다크 · SW 캐시 버전 통과
- [ ] 더보기 📲 앱 설치 안내(PwaInstallSheet · PR #11): `#menuPwaInstall` → `#pwaInstallBackdrop.open` · iOS↔Android 탭 · `🔗 현재 주소 복사` · `beforeinstallprompt` 원클릭 설치 · `standalone` 배지 · 한/En/日 확인
- [ ] i18n: `python3 scripts/validate_i18n.py --project daily-english-express` PASS · `sync_rtdb_i18n.py --project daily-english-express --diff` 동일 · `--verify` HTTP 200

[배포 (dev → main PR)]
- [ ] dev 커밋·푸시 (또는 /upload/dev · /delete/dev, 100파일 제한 배치) + 커밋 해시 기록
- [ ] dev → main PR 생성(머지 금지!) → CI `CI · Vite + React + TS` completed/success 확인
- [ ] 소유자 머지 후 `Deploy to GitHub Pages` 성공 확인 (Pages Source: GitHub Actions — 소유자 설정)

[배포 후]
- [ ] raw.githubusercontent.com/GithubJoshuaPark/DailyEnglishExpress/main/<path> HTTP 200 · MD5 일치 (index.html·src·public/sw.js·data·build.py 포함)
- [ ] https://githubjoshuapark.github.io/DailyEnglishExpress/ HTTP 200 · 라이브 HTML 해시 자산 · sw.js 새 CACHE_NAME
- [ ] 라이브 390×844: 신규 카드·MP3·콘솔 에러 0·넘침 0
- [ ] pickle-prjs-dash-board/data/dashboard.json 동기화 → validate_tokens 0건 → 재배포
- [ ] 소유자 메뉴(Settings/Environments/Pages 등)를 한 번도 열지 않았는가?
- [ ] 최종 보고: 변경 파일, 커밋 해시, HTTP/MD5 결과, 미확인 사항
```
