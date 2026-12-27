---
name: add-multilingual-expressions
description: 링크·이미지·문서·성경 구절에서 표현을 뽑아 data/expressions.json에 규격대로 추가하고, 교차 언어 유사도·신경망 MP3·validate_deck·build.py 데이터 정본 점검·public/sw.js 버전 상향·Vite 빌드/390×844 검증·dev→main PR 배포·대시보드 동기화까지 한 번에 끝내는 React 19 + Vite 6 Daily Express 자료 추가 레시피.
---

# add-multilingual-expressions — 다국어 표현 추가 파이프라인

**언제**: 사용자가 표현 자료(Instagram/Facebook 릴스 링크, 캡처 이미지, HTML, PDF, 메모, 성경 구절)를 주며 "추가해 달라"고 할 때, 또는 기존 표현을 고칠 때.
**먼저 읽는다**: [`../../../AGENTS.md`](../../../AGENTS.md) §4(스키마)·§5(키)·§6(스크립트), [`../../rules/00-design-ui.md`](../../rules/00-design-ui.md), [`../../rules/01-deploy-and-verify.md`](../../rules/01-deploy-and-verify.md).

**철칙**
- 데이터 정본은 **`data/expressions.json` 하나뿐**이다. `eng_expressions.json`·`jap_expressions.json`을 직접 고치지 않는다.
- React + Vite(2026-12-20 Step 5) 앱은 이 정본을 빌드에서 직접 번들·`?url` 로 읽는다(`src/hooks/useDeckData.ts`). 바닐라 시절의 `js/daily-express-fallback.js` 내장 폴백은 삭제됐고, `build.py`는 데이터 정본 점검기로만 남았다(파일 미생성). 앱 소스는 `index.html`·`src/**`·`public/sw.js`.
- `cosSimilarity`는 손으로 쓰지 않는다(스크립트가 전체 재계산).
- 검증 스크립트/임시 파일은 저장소 밖에 둔다.

---

## 1. 자료 수집 & 표현 추출

1. **링크(릴스·웹페이지)**: 브라우저로 열어 로그인 모달·쿠키 배너를 닫고 `더 보기`·캡션·자막까지 펼쳐 표현을 빠짐없이 읽는다. 읽은 원문은 출처를 함께 메모한다(계정명·릴스).
2. **이미지 캡처**: 이미지에서 표현·뜻·예문을 읽는다(작은 글씨는 원본 확인).
3. **문서(HTML/PDF/메모)**: 문서의 표현 목록을 그대로 옮긴다.
4. **성경 구절 기반 추가**: 영문·일본어 본문을 참고해 **현대 일상 생활 어휘·구동사·관용표현**을 언어별 최소 2개 이상 도출한다. 예문이 없으면 표현에 어울리는 자연스러운 실생활 문장으로 `x`를 만든다.
5. 어떤 트랙인지 정한다: `trackId` = `"en"` | `"ja"` (향후 신규 언어는 ISO 639-1 소문자 2자리, 예 `"zh"`, CJK는 `r` 필수).

## 2. 중복 검사 (같은 `trackId` 안에서)

```python
import json, re
items = json.load(open('data/expressions.json', encoding='utf-8'))['items']
track = 'en'                                   # 또는 'ja'
cands = ["face the music"]                     # 후보 표현
for c in cands:
    key = re.sub(r'[^a-z0-9\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7a3]+', '', c.lower())
    hits = [it for it in items if it.get('trackId') == track and
            key and key in re.sub(r'[^a-z0-9\u3040-\u30ff\u4e00-\u9fff\uac00-\ud7a3]+', '', str(it.get('e','')).lower())]
    print(c, '→', [(h['id'], h['e']) for h in hits])
```
- 완전 중복은 추가하지 않는다. 부분 겹침이라도 독립 표현으로 가치가 있으면 **판단 근거를 남기고** 추가한다.

## 3. 항목 작성 (필드 한눈에)

`AGENTS.md` §4가 정본. 신규 항목 템플릿(영어):

```json
{
  "id": "142",
  "e": "표현 원문",
  "m": "English meaning / definition.",
  "k": "한국어 뜻 · 보조 뜻",
  "w": "왜 쓰는지·뉘앙스. 성경 구절이면 [Hebrews 9:27] …",
  "x": "“Natural example sentence using it.”",
  "keywords": "핵심어 동의어 한국어뜻",
  "source": "출처 계정 · Reels",
  "trackId": "en"
}
```
일본어는 `"r": "히라가나/로마자 읽기"`를 추가한다(표현·예문 예시 참고).

**규칙**
- `id`: 해당 `trackId`의 **마지막 번호 + 1**. 2자리 제로패딩(`"01"`~`"99"`), 세 자리부터 그대로(`"100"`↑). 2026-12-19 현재 마지막: en `"141"` → 다음 `"142"`, ja `"300"` → 다음 `"301"`.
- `trackId`: 필수. 기존 항목과 같은 위치(배열 끝)에 append한다.
- `e, m, k, w, x`: 비어 있지 않은 문자열, **백틱(`` ` ``) 금지**.
- `k`: ` · `로 구분한 명사형 위주(예 `"결과를 직면하다 · 책임을 지고 맞서다"`).
- `w`: 뉘앙스·유래·상황. 성경 구절이면 `[Romans 6:23] …` 접두.
- `x`: 말하는 문장. 굽은 큰따옴표(`“ ”`)로 감싸는 기존 관례를 따른다.
- `keywords`: 검색 토큰. **영어는 공백 구분 문자열**(기존 en 전부 문자열), 일본어는 문자열/배열 혼재 — 주변 항목과 같은 형식으로. 토큰마다 **35자 이하**, 백틱 금지, 빈 값 금지.
- `source`: **필수**. `"출처 · 세부"` 형식, 백틱 금지. 예 `"Learn with Maxx · Reels"`, `"Oneenglishjiwon · Reels"`, `"Daily Bible Touch 60 · Hebrews 9:27"`, `"Sushiman Japanese · Reels"`, `"Daily Express · Core"`.
- `cosSimilarity`: **쓰지 않는다**(2단계에서 자동 생성).
- `r`: `ja`/`zh` 필수.

**추가 스크립트 예(저장소 밖 `/tmp/add_expr.py`)** — JSON 구조를 보존하며 append:

```python
import json, sys
from pathlib import Path
p = Path('data/expressions.json')                        # 저장소 루트에서 실행
d = json.loads(p.read_text(encoding='utf-8'))
items = d['items']
track = 'en'
next_id = str(max(int(it['id']) for it in items if it.get('trackId') == track) + 1)
new_items = [
    {"id": next_id, "e": "…", "m": "…", "k": "…", "w": "…", "x": "…",
     "keywords": "…", "source": "… · Reels", "trackId": track},
]
# 중복 id 방지
assert not (set(it['id'] for it in items if it.get('trackId') == track) & {n['id'] for n in new_items})
items.extend(new_items)
p.write_text(json.dumps(d, ensure_ascii=False, indent=2) + "\n", encoding='utf-8')
print('added', [n['id'] for n in new_items])
```

> 여러 항목을 한 번에 넣을 때는 `142, 143, …`처럼 연속 번호를 매겨 한 스크립트로 append한다. 트랙이 섞이면 각 트랙의 마지막 번호에서 따로 센다.

## 4. 후처리 4단계 일괄 파이프라인 (단일 정본 재빌드)

```bash
cd <repo-root>
python3 scripts/sync_after_add.py
```

이 스크립트가 순서대로 실행한다(`check=True`, 실패 시 즉시 중단):

| 단계 | 명령 | 하는 일 | 기대 결과 |
|---|---|---|---|
| 1/4 | `scripts/cosSimilarityCalcAndApply.py` | 교차 언어 TF-IDF 코사인 Top-10(최대 10개) 전체 재계산 → `cosSimilarity` 덮어쓰기 | `[cos] … updated` 류 출력 |
| 2/4 | `scripts/generate_audio.py --deck en` | 신규 영어 표현(`-e.mp3`)·예문(`-ex.mp3`) **증분** 생성 + 잘림 가드(PR #57 · 미달 시 최대 3회 재합성 · 실패 시 exit 1) | `[en] … PASS` |
| 2/4 | `scripts/generate_audio.py --deck ja` | 신규 일본어 MP3(`audio/ja/…`) 증분 생성 + 잘림 가드 | `[ja] … PASS` |
| 2/4 | `scripts/generate_audio.py --deck zh` | 신규 중국어 MP3(`audio/zh/…`) 증분 생성 + 잘림 가드 | `[zh] … PASS` |
| 3/4 | `scripts/validate_deck.py --audio-mode local` | §4 7개 규칙 + 길이·디코딩 가드(`scripts/check_audio.py`) | `OK [en] … 0건` / `OK [ja] … 0건` / `OK [zh] … 0건` |
| 4/4 | `build.py` | 데이터 정본 점검(파일 미생성 — Vite 가 `data/` JSON 을 직접 번들) | `OK build.py data check: data/expressions.json … items … · MP3 … — Vite bundles data/ directly (no fallback JS to regenerate)` |

- 사전 조건: `pip install edge-tts` + 인터넷(Edge TTS). 네트워크 실패로 특정 MP3가 안 만들어지면 `validate_deck.py`가 누락을 잡는다 → 해당 항목만 `.mp3`를 지우거나 다시 실행.
- 단계별로 따로 돌려도 된다: `python3 scripts/cosSimilarityCalcAndApply.py` → `python3 scripts/generate_audio.py --deck en` → `--deck ja` → `--deck zh` → `python3 scripts/validate_deck.py --audio-mode local` → `python3 build.py`.
- **빌드 확인(Node 22)**: `npm ci` → `npm run typecheck` → `npm run build` → `dist/` 에 새 `data/expressions.json` 이 복사되고 `assets/expressions-<hash>.json` 해시가 바뀌었는지 확인한다. (MP3 890개 기준이면 추가분만큼 늘어난다.) → PR #33 이후 `dist/audio/` 는 `flip-book.mp3` 1개만(학습 MP3 는 Firebase Storage 전용이라 `dist/` 파일 수는 늘지 않는다).
- **Firebase 동기화(필수 · must — PR #33)**: `sync_after_add.py` 5/5가 `scripts/sync_firebase_data.py`(Firestore `expressions`)와 `scripts/sync_firebase_media.py`(Storage `daily-express/audio/**`, MD5 중복 스킵)를 실행한다. **신규 MP3 는 Firebase Storage 업로드가 필수**이며 실패하면 스크립트가 0이 아닌 종료로 멈춘다 — 인증(`gcloud auth application-default login` 또는 `--credentials`)과 `pip install google-cloud-storage google-cloud-firestore`를 먼저 준비한다. 수동 실행: `python3 scripts/sync_firebase_data.py` · `python3 scripts/sync_firebase_media.py` (둘 다 `--dry-run` 지원). **신규 MP3 를 Git 에 커밋하지 않는다** — `.gitignore`(`audio/*.mp3` · `audio/ja/` · `!audio/flip-book.mp3`)가 막고, 0/5·최종 Git 가드가 학습 MP3 추적·스테이징 0건과 `audio/flip-book.mp3` 1개 추적을 확인한다.
- `keywords` 타입·문법 오류가 나면 `validate_deck.py` 출력의 `[track:id]`를 보고 데이터를 고친 뒤 3/4·4/4만 다시 돌린다.
- **표현 수·MP3 수 확인**(보고·대시보드용):
  ```bash
  python3 - <<'PY'
  import json, glob
  items = json.load(open('data/expressions.json', encoding='utf-8'))['items']
  print('total', len(items), {t: sum(1 for i in items if i['trackId']==t) for t in ('en','ja')})
  print('mp3(local, gitignore)', len(glob.glob('audio/*.mp3')) - 1, '+', len(glob.glob('audio/ja/*.mp3')), '=', len(glob.glob('audio/**/*.mp3', recursive=True)) - 1, '· flip-book 1개 제외')
  PY
  ```

## 5. `public/sw.js` 캐시 버전 (빌드 시 자동 주입 — 수동 범프 불필요)

```bash
grep -n "CACHE_NAME" public/sw.js      # 기본값 daily-express-sw-dev · 빌드 후 dist/sw.js 에서 자동 주입값 확인
```
- `CACHE_NAME` 은 `vite.config.ts` 의 `sw-cache-version` 플러그인이 빌드 시 `dist/sw.js` 에 `daily-express-sw-{YYYYMMDD-HHmmss}-{shortSha}` 로 자동 주입한다 — **수동 버전 범프 불필요**(CI `ci-vite.yml` 이 정규식으로 형식 검증).
- 새 정적 자산(새 JS·OG 등)을 추가했다면 `CORE_ASSETS`에도 추가한다(파일은 `public/` 또는 closeBundle 복사 대상 `audio/`·`data/`·`assets/`에). MP3는 `CORE_ASSETS`에 넣지 않는다(런타임 cache-first 자동 캐시).

## 6. 로컬 검증 → 배포 → 라이브 검증

1. `npm run build` → `npm run preview -- --host 127.0.0.1 --port 4175` → [`../verify-mobile-390/SKILL.md`](../verify-mobile-390/SKILL.md)의 스크립트 실행(`http://127.0.0.1:4175/DailyEnglishExpress/`). 신규 표현 카드의 앞/뒤·출처·MP3·유사 표현·넘침 0px·로컬 404 0·콘솔 에러 0건·SW `CACHE_NAME` 이 `daily-express-sw-YYYYMMDD-HHmmss-shortSha` 자동 주입 형식인지 확인한다.
2. 변경 파일을 `dev` 브랜치에 커밋·푸시한다(셸 push 403 시 GitHub 웹 `/upload/dev`·`/delete/dev`): `data/expressions.json`, `public/sw.js`, `build.py`/`scripts/*`(바뀐 경우), 문서. **신규 `audio/**` MP3 는 커밋하지 않는다**(PR #33 — Firebase Storage `daily-express/audio/**` 업로드 필수 · `.gitignore` 대상 · `git ls-files audio` 는 `audio/flip-book.mp3` 1개만). `dev → main` PR 생성(머지 금지 — 소유자), `CI · Vite + React + TS` success 확인.
3. `raw.githubusercontent.com/GithubJoshuaPark/DailyEnglishExpress/dev/<path>`(PR) / `main/<path>`(머지 후) HTTP 200 + MD5 일치(특히 `index.html`, `data/expressions.json`, `public/sw.js`, 표본 MP3), 라이브 URL HTTP 200 + `sw.js` 첫 줄의 새 `CACHE_NAME` 확인.
4. 소유자 머지 후 `Deploy to GitHub Pages`(deploy-pages.yml) 성공 → 라이브 URL로 verify 스크립트 재실행(신규 카드 보임·콘솔 에러 0).

## 7. 대시보드 동기화

`pickle-prjs-dash-board/data/dashboard.json`에서:
- `projects[id="daily-english-express"].commitsCount` ← GitHub 실제 `main` 커밋 수, `lastUpdated`, `goalProgress.current` ← 총 표현 수(목표 1,000), `commitSeries`.
- `timeline[]` 맨 앞에 `category:"project"`, `projectId:"daily-english-express"` 항목 추가(제목은 명사형, 예: `EN 142 · JA 301(총 443) · MP3 886개 확장`).
- `meta.updatedAt` 갱신 → `python3 scripts/validate_tokens.py` 0건 → 대시보드 배포·확인(그 저장소의 `update-dashboard-and-validate` 스킬).

## 8. 복사용 체크리스트

```text
[데이터]
- [ ] 자료의 표현을 빠짐없이 읽었고, 예문이 없으면 자연스러운 예문을 만들었다
- [ ] 성경 구절 요청이면 언어별 최소 2개 이상 일상 어휘를 도출했다
- [ ] 같은 trackId 안에서 중복 검사했다 (판단 근거 기록)
- [ ] id = 해당 트랙 마지막 번호+1 (2자리 제로패딩 규칙), 배열 끝에 append
- [ ] trackId·e·m·k·w·x 채움, ja/zh는 r 필수, 백틱 0
- [ ] keywords 토큰 ≤35자·빈 토큰 0, 기존 형식(영어 문자열)과 일치
- [ ] source "출처 · 세부" 형식, 백틱 0, 모든 신규 항목에 있음
- [ ] cosSimilarity는 손으로 쓰지 않았다

[파이프라인]
- [ ] python3 scripts/sync_after_add.py → 4단계 전부 성공
- [ ] validate_deck.py → en/ja 모두 OK 0건
- [ ] 신규 MP3 파일 수 = 신규 항목 수 × 2 (트랙별 디렉터리 확인), 파일 크기 > 1KB
- [ ] 표현 수·MP3 수를 실제 파일에서 세어 기록
- [ ] public/sw.js — 새 정적 자산은 CORE_ASSETS에 반영 (`CACHE_NAME` 은 빌드 시 자동 주입 · 수동 범프 불필요)
- [ ] Firebase 반영 필수(must): sync_firebase_data.py · sync_firebase_media.py 완료(신규 MP3 Storage 업로드 · Git 추적 금지)

[검증·배포]
- [ ] 로컬 390×844: 신규 카드 앞/뒤·출처·MP3·넘침 0·콘솔 에러 0
- [ ] dev 커밋·푸시 (신규 MP3 제외 · `git ls-files audio` == `audio/flip-book.mp3` 1개) + 커밋 해시 기록 → dev → main PR → CI success (머지는 소유자)
- [ ] npm ci → typecheck → build → vite preview 390×844 통과
- [ ] raw HTTP 200 + MD5 일치 (index.html·src·public/sw.js·expressions.json·표본 MP3)
- [ ] 라이브 HTTP 200 + Playwright 390×844 + sw.js 새 CACHE_NAME 확인
- [ ] 대시보드 dashboard.json 동기화 → validate_tokens 0건 → 재배포
- [ ] 소유자 메뉴(Settings/Environments/Pages 등)를 한 번도 열지 않았다
```

---

## UI i18n 후속 절차 (2026-12-19~ · 필수)

UI 문구·라벨을 추가·수정하면 같은 작업에서 반드시 함께 처리한다(`00-design-ui.md` §10 · `AGENTS.md` §3.5):

1. `data/daily-english-express_i18n.json`의 `strings.ko/en/ja` **3개 언어 모두** 키를 채운다(빈 값 금지, `{placeholder}` 이름 동일). `src/**/*.tsx` 에서 `useRtdbI18n(lang)` 의 `t('key')` 로 참조한다.
2. `python3 scripts/sync_rtdb_i18n.py --project daily-english-express --bump --deploy --verify` → (변경 시 `version` +1·`updatedAt` 갱신) RTDB `/i18n/daily-english-express` 반영 + 공개 GET 확인.
3. `python3 scripts/validate_i18n.py --project daily-english-express` PASS(exit 0) · `python3 build.py` 데이터 점검(React 는 JSON 을 번들 import 하므로 내장 `I18N_BUILTIN` 없음).
4. `public/sw.js` — 새 정적 자산은 `CORE_ASSETS` 에 반영(`CACHE_NAME` 은 빌드 시 자동 주입) 후 `dev → main` PR 배포. 라이브 390×844에서 `localStorage['daily-english-express_i18n_v1']` 기록·RTDB `version.json` HTTP 200을 확인한다.
5. 인증 키(`joshua-24f46-adminsdk.json`)·토큰은 저장소에 넣지 않는다. 스크립트 정본은 `pickle-prjs-dash-board/scripts/`, 이 저장소 `scripts/` 사본과 동일하게 유지한다.
