# CLAUDE.md

이 저장소의 정본 지침서는 루트 **`AGENTS.md`** 다. 작업 전에 반드시 `AGENTS.md` → `.agents/rules/00-design-ui.md` → `.agents/rules/01-deploy-and-verify.md` 순서로 읽어라.

- 앱 스택: **React 19 + Vite 6 + TypeScript 5.7** (2026-12-20 Step 5 라이브 전환 완료). 정본 소스는 `index.html`(유일한 Vite 엔트리) + `src/**`, 정적 자산은 `public/`(빌드 시 `dist/`로 복사), 데이터·MP3·OG 는 루트 `data/`·`audio/`·`assets/`(빌드 시 closeBundle 이 `dist/`로 복사). `css/`·`js/`·`index.vite.html`·루트 `sw.js`는 삭제됐다.
- 클론 직후 실행(Node 22): `npm ci` → `npm run typecheck` → `npm run build` → `npm run preview`(`http://localhost:4173/DailyEnglishExpress/`), 개발은 `npm run dev`.
- 표현·음성·덱 데이터를 추가·수정할 때: `.agents/skills/add-multilingual-expressions/SKILL.md`를 따르고 `python3 scripts/sync_after_add.py`(또는 `validate_deck.py` + `build.py`)로 검증한다. `build.py`는 데이터 정본 점검기이며 파일을 쓰지 않는다.
- 화면·배포를 확인할 때: `.agents/skills/verify-mobile-390/SKILL.md`를 따른다. Service Worker 는 `public/sw.js`(`daily-express-sw-v33`) → `dist/sw.js`, `src/main.tsx` 가 등록한다.
- Firebase(Storage MP3·Firestore expressions·RTDB i18n) 캐시·동기화: `AGENTS.md` §3.1·§6.4b, `src/hooks/useAudioPlayer.ts`(IndexedDB `de_audio_cache_v2` · Storage URL `?alt=media&v=<AUDIO_URL_VERSION>` — PR #57 캐시 버스팅)·`useDeckData.ts`(Firestore)·`useRtdbI18n.ts`(RTDB `/i18n`), `scripts/sync_firebase_media.py`(업로드 전 `check_audio` 가드)·`scripts/sync_firebase_data.py`·`scripts/sync_rtdb_i18n.py`. MP3 생성은 `scripts/generate_audio.py`(check_audio 기준 미달 시 최대 3회 재합성 → 실패 시 exit 1), 검증은 `scripts/check_audio.py`·`scripts/validate_deck.py --audio-mode local`. 비밀키·토큰은 어떤 파일에도 넣지 않고, 서비스 계정은 `--credentials` 또는 ADC로만 쓴다.
- 배포: `.github/workflows/deploy-pages.yml` — `main` 푸시(또는 수동 `workflow_dispatch`) 시 `build` job(`npm ci` → `tsc --noEmit` → `vite build` → `upload-pages-artifact@v3 path: dist`) → `deploy` job(`deploy-pages@v4`). `ci-vite.yml` 은 `dev` 푸시·`main` PR 검증만 한다. `dev`에서 작업하고 `dev → main` PR을 만들며 머지는 소유자가 한다.
- GitHub 저장소의 `Settings`·`Environments`·`Secrets`·`Pages` 등 소유자 전용 메뉴는 절대 열지 않는다.
