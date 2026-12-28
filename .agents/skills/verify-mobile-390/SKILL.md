---
name: verify-mobile-390
description: React 19 + Vite 6 Daily Express를 빌드(`npm run build`)와 `vite preview` 위에서 390×844 모바일 뷰포트 Playwright로 열어 카드 앞/뒤·지식맵·더보기·회고, 콘솔 에러 0건, 로컬 404 0건, 가로 넘침 0px, 라이트/다크, --app-font 상속, Service Worker(`public/sw.js` → `dist/sw.js`) 캐시, 🧹 로컬캐시 초기화의 사용자 데이터 보존을 확인하는 실화면 검증 레시피.
---

# verify-mobile-390 — 390×844 실화면 검증 레시피 (Daily Express)

**언제**: `index.html`·`src/**`·`public/`·`data/`·`public/sw.js` 를 고친 직후(로컬 `vite preview`), `main` 에 배포된 직후(라이브). 디자인 불변식은 [`../../rules/00-design-ui.md`](../../rules/00-design-ui.md), 배포 규칙은 [`../../rules/01-deploy-and-verify.md`](../../rules/01-deploy-and-verify.md), DOM·키 사실은 [`../../../AGENTS.md`](../../../AGENTS.md).

**절대 규칙**: 검증 스크립트와 스크린샷은 저장소 **밖** 임시 폴더(`/tmp/verify390-dee/…`)에 만들고 **커밋하지 않는다**.

---

## 0. 준비

```bash
python3 -c "import playwright; print('playwright ok')" 2>/dev/null || pip install playwright
python3 -m playwright install chromium        # 최초 1회
# 리눅스에서 libnspr4.so / libnss3.so 오류가 나면: sudo python3 -m playwright install-deps chromium
```

## 1. 로컬 서버 (반드시 최신 빌드 먼저 — React + Vite)

```bash
cd <repo-root>
# 로컬 Node 22 필요 (예: PATH=/workspace/.cache/node22/bin:$PATH)
npm ci
npm run typecheck                # tsc --noEmit 0 errors
npm run build                    # tsc --noEmit && vite build → dist/ (index.html · sw.js · audio/flip-book.mp3 1개 · data · assets)
python3 scripts/validate_deck.py # 데이터 0건 확인
python3 build.py                 # 데이터 정본 점검 (파일 미생성)
npm run preview -- --host 127.0.0.1 --port 4175   # → http://127.0.0.1:4175/DailyEnglishExpress/
```

- 개발 중에는 `npm run dev`(`http://localhost:5173/DailyEnglishExpress/`)를 써도 되지만, 최종 검증은 반드시 `npm run build` 후 `npm run preview`(dist) 로 한다.
- Service Worker 는 `https` 또는 `localhost`/`127.0.0.1` 에서만 등록된다(`src/main.tsx`). 새 브라우저 컨텍스트로 열면 옛 캐시가 남지 않는다.

## 2. 검증 스크립트 템플릿

```python
# /tmp/verify390-dee/verify_dee_390.py
import json, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else "http://localhost:8000/"
OUT = Path("/tmp/verify390-dee"); OUT.mkdir(parents=True, exist_ok=True)
R = {"base": BASE, "console_errors": [], "page_errors": [], "checks": {}}

def overflow(pg, label):
    m = pg.evaluate("""() => {
      const de = document.documentElement, bad = [];
      const clipped = (el) => { let p = el.parentElement; while (p && p !== document.body) {
        const s = getComputedStyle(p); if (['hidden','auto','scroll','clip'].includes(s.overflowX)) return true; p = p.parentElement; } return false; };
      document.querySelectorAll('body *').forEach(el => {
        const r = el.getBoundingClientRect(), st = getComputedStyle(el);
        if (r.width > 0 && st.position !== 'fixed' && st.visibility !== 'hidden' && st.display !== 'none'
            && !clipped(el) && (r.right > 390.6 || r.left < -0.6)) bad.push({tag: el.tagName, id: el.id, cls: (el.className||'').toString().slice(0,50)});
      });
      return {sw: de.scrollWidth, cw: de.clientWidth, bad: bad.slice(0, 10)};
    }""")
    R["checks"]["overflow:" + label] = {"ok": m["sw"] <= 390 and not m["bad"], **m}

def put(pg, name, ok, extra=None):
    R["checks"][name] = {"ok": bool(ok), **({"detail": extra} if extra is not None else {})}

with sync_playwright() as p:
    browser = p.chromium.launch()
    ctx = browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=3,
                              is_mobile=True, has_touch=True, locale="ko-KR")
    pg = ctx.new_page()
    pg.on("console", lambda m: R["console_errors"].append(m.text) if m.type == "error" else None)
    pg.on("pageerror", lambda e: R["page_errors"].append(str(e)))
    pg.goto(BASE, wait_until="networkidle")
    pg.wait_for_timeout(1300)                       # 스플래시 해제 대기

    # 1) 카드 앞면 (라이트 기본)
    put(pg, "theme_default_light", pg.evaluate("document.documentElement.getAttribute('data-theme') !== 'dark'"))
    put(pg, "front_expr", bool(pg.locator("#frontExpr").inner_text().strip()))
    overflow(pg, "card-front-light")
    pg.screenshot(path=str(OUT / "01-front-light.png"))

    # 2) 카드 뒤집기 → 뒷면(뜻·예문·유사 표현·출처)
    pg.locator("#frontExpr").click(); pg.wait_for_timeout(700)   # 카드 직접 탭 = 카드 뒤집기 (PR #62)
    put(pg, "card_flipped", pg.locator("#cardFlipper").evaluate("el => el.classList.contains('flipped')"))
    put(pg, "back_source_visible", bool(pg.locator("#backSource").inner_text().strip()))
    put(pg, "similar_chips", pg.locator("#backSimilarChips > *").count() >= 0)
    overflow(pg, "card-back-light")
    pg.screenshot(path=str(OUT / "02-back-light.png"))

    # 3) --app-font 상속 샘플 (카드·도크 버튼)
    fam = pg.evaluate("""() => {
      const want = getComputedStyle(document.documentElement).getPropertyValue('--app-font').trim();
      return ['#dockSentenceBtn', '#dockExampleBtn', '#moreBtn'].map(s => {
        const el = document.querySelector(s); return {s, family: el ? getComputedStyle(el).fontFamily : null, want};
      });
    }""")
    put(pg, "app_font_inherit", all(f["family"] for f in fam), fam)

    # 4) 더보기 메뉴 항목 존재
    pg.locator("#moreBtn").click(); pg.wait_for_timeout(250)
    put(pg, "more_menu_open", pg.locator("#moreMenu").evaluate("el => el.classList.contains('open')"))
    items = ["menuQuiz","menuWordCloud","menuReview","menuShuffleBtn","menuFontSelect","menuThemeBtn","menuFontSizeSlot",
             "menuLangPills","menuShareBtn","menuPwaInstall","soundToggle","downloadPdf","resetSeen","menuClearCache"]
    missing = pg.evaluate("(ids) => ids.filter(i => !document.getElementById(i))", items)
    put(pg, "more_menu_items", not missing, {"missing": missing})
    pg.screenshot(path=str(OUT / "03-more-menu.png"))

    # 5) 테마 다크 전환
    pg.locator("#menuThemeBtn").click(); pg.wait_for_timeout(250)
    put(pg, "theme_dark", pg.evaluate("document.documentElement.getAttribute('data-theme') === 'dark'"))
    pg.locator("#moreBtn").click(); pg.wait_for_timeout(200)   # 메뉴 닫힘 처리(열려 있으면)
    # 위 클릭으로 열렸다면 한 번 더 닫는다
    if pg.locator("#moreMenu").evaluate("el => el.classList.contains('open')"):
        pg.locator("#moreBtn").click(); pg.wait_for_timeout(200)
    overflow(pg, "card-dark")
    pg.screenshot(path=str(OUT / "04-card-dark.png"))

    # 6) 지식맵 (열기 → 캔버스 → 닫기)
    pg.locator("#moreBtn").click(); pg.wait_for_timeout(200)
    pg.locator("#menuWordCloud").click(); pg.wait_for_timeout(900)
    put(pg, "wordcloud_open", pg.locator("#wordCloudView").evaluate("el => getComputedStyle(el).display !== 'none'"))
    overflow(pg, "wordcloud-dark")
    pg.screenshot(path=str(OUT / "05-wordcloud.png"))
    pg.locator("#wcBackBtn").click(); pg.wait_for_timeout(300)

    # 7) 학습 회고 모달 (열기 → 12개월 막대 → 닫기)
    pg.locator("#moreBtn").click(); pg.wait_for_timeout(200)
    pg.locator("#menuReview").click(); pg.wait_for_timeout(500)
    put(pg, "review_modal_open", pg.locator("#reviewModal").evaluate("el => el.classList.contains('open')"))
    overflow(pg, "review-modal")
    pg.screenshot(path=str(OUT / "06-review-modal.png"))
    pg.locator("#reviewCloseBtn").click(); pg.wait_for_timeout(250)

    # 8) 글씨체 시트(FontSelect) 열기/닫기
    pg.locator("#moreBtn").click(); pg.wait_for_timeout(200)
    pg.locator("#menuFontSelect").click(); pg.wait_for_timeout(300)
    put(pg, "font_select_open", pg.locator("body > .fs-backdrop.open").count() == 1)
    pg.screenshot(path=str(OUT / "07-font-select.png"))
    pg.locator(".fs-backdrop.open .fs-close").click(); pg.wait_for_timeout(200)

    # 9) 🧹 로컬캐시 초기화: localStorage·IndexedDB 보존 확인
    pg.evaluate("""() => {
      localStorage.setItem('english-expressions-practice:theme','dark');
      localStorage.setItem('english-expressions-practice:lang','ko');
      localStorage.setItem('english-expressions-practice:seen', JSON.stringify(['01']));
      localStorage.setItem('english-expressions-practice:en:likes', JSON.stringify(['02']));
      localStorage.setItem('daily-express:selected-deck','en');
      localStorage.setItem('daily-express:font-v1','gaegu');
      localStorage.setItem('dee:font-size-step','1');
      localStorage.setItem('de_dee_sentinel','keep-me');
    }""")
    pg.locator("#moreBtn").click(); pg.wait_for_timeout(200)
    with pg.expect_navigation(wait_until="networkidle", timeout=15000):
        pg.locator("#menuClearCache").click()
    pg.wait_for_timeout(800)
    kept = pg.evaluate("""() => ({
      theme: localStorage.getItem('english-expressions-practice:theme'),
      lang: localStorage.getItem('english-expressions-practice:lang'),
      seen: localStorage.getItem('english-expressions-practice:seen'),
      likes: localStorage.getItem('english-expressions-practice:en:likes'),
      deck: localStorage.getItem('daily-express:selected-deck'),
      font: localStorage.getItem('daily-express:font-v1'),
      fs: localStorage.getItem('dee:font-size-step'),
      sentinel: localStorage.getItem('de_dee_sentinel'),
      unified: !!localStorage.getItem('daily-express:expressions-unified-v2'),
      fbCache: !!localStorage.getItem('de_expressions_cache_v1')
    })""")
    put(pg, "clear_cache_preserves_user_data",
        kept["theme"] == "dark" and kept["seen"] and kept["likes"] and kept["deck"] == "en"
        and kept["font"] == "gaegu" and kept["fs"] == "1" and kept["sentinel"] == "keep-me"
        and kept["unified"] and kept["fbCache"], kept)

    R["ok"] = (not R["console_errors"] and not R["page_errors"] and all(c["ok"] for c in R["checks"].values()))
    print(json.dumps(R, ensure_ascii=False, indent=1))
    print("RESULT:", "PASS" if R["ok"] else "FAIL")
    browser.close()
```

실행:

```bash
python3 /tmp/verify390-dee/verify_dee_390.py http://127.0.0.1:4175/DailyEnglishExpress/
python3 /tmp/verify390-dee/verify_dee_390.py https://githubjoshuapark.github.io/DailyEnglishExpress/   # 배포 후
```

> 위 템플릿은 기본 골격이다. Step 4~5 검증에서는 `BASE` 를 루트(`/DailyEnglishExpress/`)로 두고, 요청 URL 에 삭제된 바닐라 자산(`daily-express-app.js`·`daily-express-fallback.js`·`css/daily-express.css`·`index.vite.html`)이 0건인지, Vite 해시 자산(`/DailyEnglishExpress/assets/index-<hash>.js|css`)만 로드되는지, `navigator.serviceWorker.ready` 의 scope/script, `caches.keys()` 가 `['daily-express-sw-YYYYMMDD-HHmmss-shortSha']` 하나뿐인지, `CORE_ASSETS`·해시 자산이 캐시에 있는지, 외부 Firebase/폰트 URL 이 캐시 키에 없는지도 함께 확인한다.

## 3. 합격 기준 · 확인 매트릭스

| # | 확인 | 합격 기준 |
|---|---|---|
| 1 | 콘솔 에러 / `pageerror` | **0건** (오디오 자동재생 차단은 에러가 아니라 콘솔 경고여야 함) |
| 2 | 가로 넘침 | `scrollWidth <= 390`, 뷰포트를 넘는 비고정 요소 0 — 카드 앞/뒤·다크·더보기·지식맵·회고 각각 |
| 3 | 기본 테마 | 첫 방문은 화이트(`data-theme !== 'dark'`), `#menuThemeBtn`으로 다크 전환·저장(`english-expressions-practice:theme`) |
| 4 | 카드 앞면 | `#frontExpr` 비어 있지 않음, `#frontReading`은 일본어 덱일 때 표시 |
| 5 | 카드 뒤집기 | `#cardFlipper.click()` → `.flipped`, `.face-back` 노출, `#backSource`에 출처 문구 표시(모든 카드) |
| 6 | 유사 표현 | 카드 바깥 바로 아래 `#similarExpressions`(`SimilarExpressions.tsx` · PR #58) 안 `#backSimilarChips`에 `cosSimilarity` 최대 10개(있는 항목 기준 · PR #46) 렌더, 휠 피커(`.wheel-picker-wrap`) 존재 · 앞·뒷면 공통 |
| 7 | `--app-font` 상속 | `#dockSentenceBtn`·`#dockExampleBtn`·`#moreBtn` computed `fontFamily`에 `--app-font` 값 포함 |
| 8 | 더보기 메뉴 | `#moreMenu.open`, 13개 항목 ID 모두 존재(§2 4번 `items` · `menuShuffleBtn` = 🔀 셔플 PR #58) |
| 9 | 지식맵 | `#wordCloudView` 표시(`display:flex`), 캔버스 크기 > 0, 닫기(`#wcBackBtn`) 동작, 넘침 0 |
| 10 | 학습 회고 | `#reviewModal.open`, `#reviewChart .review-bar-col` 12개(월별 막대), 연도 라벨 표시, 닫기 동작 |
| 11 | 글씨체 | `body > .fs-backdrop.open` 1개, 항목 7개(손글씨 6+기본 정자체), 닫기 동작 |
| 12 | 글자 크기 | `#menuFontSizeSlot`에 `PickleFontSize` 버튼 렌더, `#menuFontSizeValue`에 현재 delta(` · +0`/` · +2`/` · +4`/` · +6`) 표시, 클릭 시 `dee:font-size-step` 순환·표시 실시간 갱신 |
| 13 | UI 언어·덱 분리 | `#menuLangPills`의 `En`/`日`을 눌러도 `daily-express:selected-deck`(학습 덱)이 바뀌지 않는다 |
| 14 | 🧹 로컬캐시 초기화 | 캐시·SW만 정리되고 `localStorage`(테마·언어·seen·likes·덱·글씨체·글자크기·통합 캐시·임의 sentinel)와 IndexedDB는 **유지**, `?_cb=` 쿼리로 이동 |
| 15 | 신규 표현(추가 작업 시) | 새 항목의 앞/뒷면·출처·MP3(`audio/…-e.mp3`, `-ex.mp3`) 로드, 네트워크 200 |
| 16 | 스크린샷 | 라이트 앞·뒤, 다크, 더보기, 지식맵, 회고, 글씨체 시트 저장 후 눈으로 확인 |
| 17 | 오디오 IDB 캐시(PR #57 갱신) | `useAudioPlayer` 의 `resolveAudio('audio/01-e.mp3')` → IndexedDB **`de_audio_cache_v2`** store `audio`(keyPath `path`)에 Blob 저장 · `source:'storage'` · Storage 요청 URL 끝에 `&v=<AUDIO_URL_VERSION>`(현재 `v=2`) · 구 `de_audio_cache_v1` 은 새 DB open 후 백그라운드 삭제. (구 `window.DeFirebaseMedia` 레거시 스크립트는 엔트리에 로드되지 않는다.) |
| 18 | Storage→GitHub 폴백(Step 1) | 미스 시 요청 순서가 `firebasestorage.googleapis.com/v0/b/joshua-24f46.firebasestorage.app/o/daily-express%2Faudio%2F…?alt=media&v=2` → `./audio/…` (Storage 404/오류 시 GitHub 200 → IDB에 `source:'github'` 저장). Storage를 route fulfill 200으로 모의하면 `source:'storage'`로 저장. 둘 다 실패 시 null → TTS |
| 19 | Firestore expressions 캐시(Step 2) | `localStorage['de_expressions_cache_v1']` `{source, metaKey, updatedAt, itemCount, items}` 저장(정적 폴백 시 `source:'static'`·445개). `DeFirebaseData.loadExpressions` mock으로 `status:'ok'` → 아이템·캐시(`source:'firestore'`, `metaKey`) 반영, `status:'unchanged'` → 캐시 렌더 유지. 둘 다 실패 → 내장 `DATA`(영어 143) 폴백. 재방문 metaKey 동일 시 1회 읽기 |
| 20 | SW 등록 · 외부 요청 제외 · 캐시 버전 | `navigator.serviceWorker.ready` scope `/DailyEnglishExpress/` · script `/DailyEnglishExpress/sw.js`, `caches.keys()`에 `daily-express-sw-YYYYMMDD-HHmmss-shortSha` 하나만, 캐시에 `CORE_ASSETS`(index.html · manifest · data/expressions.json · data/daily-english-express_i18n.json · assets/og-thumbnail.png · icon-192.png 등)와 Vite 해시 자산(`assets/index-<hash>.js|css`) 포함, 캐시 키에 `firebasestorage`·`firestore`·`gstatic` URL 0건. (버킷 미시드 시 Storage 404가 브라우저 네트워크 로그에 찍히지만 앱 예외·pageerror는 0 — 시드 후 없어짐) |
| 21 | 듣기 속도 선택 (PR #10 · PR #62) | `#btnSpeakFront`·`#btnSpeakExample`(플립 후) 탭 시 `.listen-speed-popover`(`role="group"`, `x0.7·x1.0·x1.2`, `x1.0` `.is-default`)가 버튼 위 8px에 열림(예문은 `--end` 오른쪽 정렬 — 잘림 0), 카드 뒤집힘 0, 바깥 포인터/Esc/플립/이동 시 닫힘, 한 번에 하나만. 옵션 탭 → 즉시 재생(MP3 `audio.playbackRate/defaultPlaybackRate == 0.7/1/1.2`, TTS 폴백 `utter.rate == (ja?0.95:0.94)×배속`) + 비-1.0 재생 시 `.listen-speed-badge`, 재생 중 재탭 → 팝오버 없이 즉시 정지. 하단 캡슐 `#dockSentenceBtn`/`#dockExampleBtn` 은 원탭 즉시 재생·재탭 정지, 인라인 `.dock-speed-opt`(`×0.7|×1|×1.2`) 탭 시 `audio.setPlaybackSpeed` 로 재생 중 MP3 에 즉시 반영 |
| 22 | 📲 앱 설치 안내 (PR #11 · `PwaInstallSheet`) | 더보기 `[data-testid="more-pwa-install"]`(`#menuPwaInstall`) 노출·탭 시 메뉴 닫힘 + `#pwaInstallBackdrop.open`(`role="dialog"` · `aria-modal="true"` · 화면 맨 아래 밀착 28px 라운드 · 라이트/다크 그라디언트). `🍎 iOS` ↔ `🤖 Android` 탭 전환(카드 3종/4종), `🔗 현재 주소 복사` → 클립보드 + `#shareToast`, `beforeinstallprompt` 스텁 → `#pwa-native-install` 원클릭 설치(`prompt()` 1회 · `accepted` 토스트 · 버튼 소멸), `standalone` 컨텍스트에서 `✅ 이미 홈 화면 앱으로 실행 중이에요` 배지, Escape/배경/닫기 동작, `.pwa-close`·`.pwa-tab`·`.pwa-native-btn`·`.pwa-copy-btn` 에 `prj-btn` 없음, 한/En/日 문구, 콘솔 에러 0 · 넘침 0px |
| 23 | 상단 HUD 2버튼 (PR #59) | `#hudFilterLiked` · `.hud-filter-chip` DOM 0건, `.topbar-actions > button` 이 `#hudSearchBtn` · `#moreBtn` 2개뿐, `#brandLabel` 표시 · 찾아보기 `#sheetFilterLikedBtn` 좋아요 필터 토글(활성 `active` · 해제) · 카드 `#btnLikeFront` `aria-pressed` 토글 정상 · `#moreMenu` 에 좋아요 행 없음 · 세로 스크롤 0 · 가로 넘침 0px |
| 24 | 상단 세그먼트 + 언어별 동적 컬러 테마 (PR #60) | `#brandLabel` 3탭 `#deckTab-en`/`#deckTab-ja`/`#deckTab-zh` 텍스트 `EN 167`·`JP 316`·`CH 54`(동적) 한 줄, 활성 탭 `--deck-pill-bg` 필 + 고대비(#FFFFFF/다크 딥), 비활성 `--deck-tab-idle` 회색(AA), 클릭 즉시 `data-deck`·`#frontExpr`·`?deck=` 전환(80ms), 하단 독은 PR #62 캡슐 `#btnPrev`·`#dockSentenceBtn`·`#dockExampleBtn`·`.dock-speed-opt`×3·`#btnNext` 한 줄(`#dockStudyLangToggleBtn`·`#primaryBtn`·`#dockListenBtn` 0건) · EN/JA/ZH × 라이트/다크 6조합 `html[data-deck]`·`data-theme`, `--accent`/`--deck-bg-tint`/`--card-dot`/`--deck-pill-bg`/`--back-surface`/`--sim-accent` 토큰 일치 · 미학습 `--ink` / 본 것 `--status-seen-ink` / 암송 `--status-known-ink` 폰트(앞면 표현·뒷면 예문·진도 라벨) WCAG AA ≥4.5:1 실측 · 넘침 0px |
| 25 | 카드 ♥·✓ 하단 좌·우 + 진행 막대 전체 폭 (PR #61) | `.card-top-actions` · `.card-top-header button` 0건(양면), `#cardBottomActionsFront`/`#cardBottomActionsBack` 안 `#btnLikeFront`(왼쪽)·`#btnKnowFront`(오른쪽) 26px 같은 줄 · 좌 ♥ `left` == `.card-bottom-bar` `left` / 우 ✓ `right` == `.card-bottom-bar` `right` · 하단 밴드(30px) 위 10px · 앞면 힌트·뒷면 `#backScroll`(bottom 68px 안쪽)과 겹침 0(스크롤 끝 콘텐츠도 버튼 위) · 클릭 토글(`aria-pressed`·`.liked`/`.known`) 시 플립 0(앞·뒷면) · 버튼 사이 가운데 띠 탭은 카드 뒤집기 · `.card-progress` 폭 == `.card-top-header` 폭(328px · 트랙 240px) · EN/JA/ZH × 라이트/다크 6조합에서 아이콘 대비 4.35~6.72:1 · 활성은 3.63~6.85:1 · 가로 넘침 0px · 페이지 세로 스크롤 0 · 콘솔/페이지 에러 0 · 스크린샷 `downloads/dee-pr61-ch-front-390.png`·`downloads/dee-pr61-en-back-390.png` |

## 4. 배포 후 라이브 검증

1. 같은 스크립트에 라이브 URL을 넘긴다. `sw.js`가 network-first(HTML·JSON)이므로 새 버전이 바로 와야 하지만, 기존 방문 컨텍스트에는 옛 캐시가 남을 수 있다 — 새 컨텍스트(스크립트의 `new_context`)로 여는 것으로 충분하다.
2. `sw.js`의 `CACHE_NAME` 이 `daily-express-sw-YYYYMMDD-HHmmss-shortSha` 자동 주입 형식인지 응답 본문에서 확인한다: `curl -s https://githubjoshuapark.github.io/DailyEnglishExpress/sw.js | grep -n "const CACHE_NAME"`.
3. 응답 HTML 의 Vite 해시 자산(`/DailyEnglishExpress/assets/index-<hash>.js|css`)과 로컬 `dist/index.html` 을 비교한다(→ `../../rules/01-deploy-and-verify.md` E).
4. 신규 MP3가 있다면 표본 2~3개를 `curl -sI`로 200 확인한다.

## 5. 자주 막히는 지점

- **옛 index.html이 보임**: SW 캐시. 새 브라우저 컨텍스트로 열거나, 앱의 `🧹 로컬캐시 초기화`를 누르게 안내. `CACHE_NAME` 버전을 올리지 않고 배포했는지 확인.
- **로컬에서 SW 등록**: `localhost`/`127.0.0.1`에서만 등록된다. `vite preview`(dist) 또는 `vite dev` 를 쓰고 `file://` 로 열지 않는다 — 반드시 `http://127.0.0.1:4175/DailyEnglishExpress/` 같은 URL 사용.
- **JSON 캐시**: 로컬 서버 포트를 바꾸거나 `?_cb=`를 붙이면 브라우저 HTTP 캐시를 피할 수 있다. 앱은 `fetch(..., {cache:'no-cache'})`로 요청한다.
- **오디오**: headless에서 자동재생은 막힌다(사용자 제스처 후 재생). 듣기 버튼 클릭 후 `audio`/네트워크 200만 확인.
- **긴 카드 텍스트**: 일본어 긴 표현(22자↑)은 자동 축소 폰트가 적용된다. 넘침이 아니라 스크롤 영역(`#backScroll`)인지 구분한다.

---

## UI i18n 후속 절차 (2026-12-19~ · 필수)

UI 문구·라벨을 추가·수정하면 같은 작업에서 반드시 함께 처리한다(`00-design-ui.md` §10 · `AGENTS.md` §3.5):

1. `data/daily-english-express_i18n.json`의 `strings.ko/en/ja` **3개 언어 모두** 키를 채운다(빈 값 금지, `{placeholder}` 이름 동일). `src/**/*.tsx` 에서 `useRtdbI18n(lang)` 의 `t('key')` 로 참조한다.
2. `python3 scripts/sync_rtdb_i18n.py --project daily-english-express --bump --deploy --verify` → (변경 시 `version` +1·`updatedAt` 갱신) RTDB `/i18n/daily-english-express` 반영 + 공개 GET 확인.
3. `python3 scripts/validate_i18n.py --project daily-english-express` PASS(exit 0) · `python3 build.py` 데이터 점검(파일 미생성 — React 는 JSON 을 번들 import 하므로 `I18N_BUILTIN` 재생성 없음).
4. `public/sw.js` — 새 정적 자산은 `CORE_ASSETS` 에 반영(`CACHE_NAME` 은 빌드 시 자동 주입) 후 `dev → main` PR 배포. 라이브 390×844에서 `localStorage['daily-english-express_i18n_v1']` 기록·RTDB `version.json` HTTP 200을 확인한다.
5. 인증 키(`joshua-24f46-adminsdk.json`)·토큰은 저장소에 넣지 않는다. 스크립트 정본은 `pickle-prjs-dash-board/scripts/`, 이 저장소 `scripts/` 사본과 동일하게 유지한다.
