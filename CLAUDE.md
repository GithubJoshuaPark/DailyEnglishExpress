# CLAUDE.md

이 저장소의 정본 지침서는 루트 **`AGENTS.md`** 다. 작업 전에 반드시 `AGENTS.md` → `.agents/rules/00-design-ui.md` → `.agents/rules/01-deploy-and-verify.md` 순서로 읽어라.

- 표현·음성·덱 데이터를 추가·수정할 때: `.agents/skills/add-multilingual-expressions/SKILL.md`를 따르고 `python3 scripts/sync_after_add.py`(또는 `validate_deck.py` + `build.py`)로 검증한다.
- 화면·배포를 확인할 때: `.agents/skills/verify-mobile-390/SKILL.md`를 따른다.
- Firebase(Storage MP3·Firestore expressions) 캐시·동기화: `AGENTS.md` §3.1·§6.4b, `assets/firebase-media-cache.js`(IndexedDB `de_audio_cache_v1`)·`assets/firebase-data-cache.js`(Firestore), `scripts/sync_firebase_media.py`·`scripts/sync_firebase_data.py`. 비밀키·토큰은 어떤 파일에도 넣지 않고, 서비스 계정은 `--credentials` 또는 ADC로만 쓴다.
- `index.html`은 `build.py` 산출물이다. 직접 편집하지 말고 `build.py`를 고친 뒤 `python3 build.py`로 재생성한다.
- GitHub 저장소의 `Settings`·`Environments`·`Secrets`·`Pages` 등 소유자 전용 메뉴는 절대 열지 않는다.
