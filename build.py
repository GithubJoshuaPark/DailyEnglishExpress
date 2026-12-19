# -*- coding: utf-8 -*-
import json
from pathlib import Path

# 데이터 정본(data/expressions.json)의 영어 트랙을 index.html에 내장 DATA로 심는다.
# 런타임은 localStorage 캐시 → Firestore → data/expressions.json 순으로 대체하므로,
# 이 내장 DATA는 그 모두가 실패했을 때의 마지막 정적 폴백(영어 덱)이다.
_data_path = Path(__file__).resolve().parent / 'data' / 'expressions.json'
try:
    _all_items = json.loads(_data_path.read_text(encoding='utf-8')).get('items', [])
except Exception:
    _all_items = []

if _all_items:
    DATA = [it for it in _all_items if str(it.get('trackId', 'en')) == 'en']
    BROWSE_KEYWORDS = [it.get('keywords', []) for it in DATA]
else:
    try:
        # 로컬 전용(저장소 미추적) 레거시 소스. expressions.json이 없을 때만 사용한다.
        from generate_app import DATA, BROWSE_KEYWORDS
    except ImportError:
        DATA, BROWSE_KEYWORDS = [], []

data_json = json.dumps(DATA, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
keywords_json = json.dumps(BROWSE_KEYWORDS, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')

html_template = f'''<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no, viewport-fit=cover" />
  <title>Daily Express — Everyday English Idioms</title>
  <meta name="description" content="가볍게 넘기며 귀로 듣는 일상 영어 표현 카드! 한국어 설명과 퀴즈로 부담 없이 즐겨요. Flip, listen, and enjoy everyday English idioms with Korean notes." />

  <!-- OpenGraph & Twitter Card -->
  <meta property="og:type" content="website" />
  <meta property="og:title" content="Daily Express — Everyday English Idioms" />
  <meta property="og:description" content="가볍게 넘기며 귀로 듣는 일상 영어 표현 카드! 한국어 설명과 퀴즈로 부담 없이 즐겨요. Flip, listen, and enjoy everyday English idioms with Korean notes." />
  <meta property="og:image" content="https://githubjoshuapark.github.io/DailyEnglishExpress/assets/og-thumbnail.png?v=2" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="Daily Express — 가볍게 즐기는 일상 영어 표현 카드" />
  <meta property="og:url" content="https://githubjoshuapark.github.io/DailyEnglishExpress/" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="Daily Express — Everyday English Idioms" />
  <meta name="twitter:description" content="가볍게 넘기며 귀로 듣는 일상 영어 표현 카드! 한국어 설명과 퀴즈로 부담 없이 즐겨요. Flip, listen, and enjoy everyday English idioms with Korean notes." />
  <meta name="twitter:image" content="https://githubjoshuapark.github.io/DailyEnglishExpress/assets/og-thumbnail.png?v=2" />

  <!-- PWA & Apple Mobile Web App -->
  <link rel="manifest" href="manifest.webmanifest" />
  <link rel="apple-touch-icon" sizes="180x180" href="apple-touch-icon.png" />
  <link rel="icon" type="image/png" sizes="32x32" href="favicon-32.png" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="default" />
  <meta name="apple-mobile-web-app-title" content="Daily Express" />
  <meta name="theme-color" content="#0b8f7a" />
  <!-- iOS Native Launch Screens (Light & Dark) -->
  <link rel="apple-touch-startup-image" href="assets/splash/splash-light-1125x2436.png" media="(prefers-color-scheme: light) and (device-width: 375px) and (device-height: 812px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" />
  <link rel="apple-touch-startup-image" href="assets/splash/splash-dark-1125x2436.png" media="(prefers-color-scheme: dark) and (device-width: 375px) and (device-height: 812px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" />
  <link rel="apple-touch-startup-image" href="assets/splash/splash-light-1170x2532.png" media="(prefers-color-scheme: light) and (device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" />
  <link rel="apple-touch-startup-image" href="assets/splash/splash-dark-1170x2532.png" media="(prefers-color-scheme: dark) and (device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" />
  <link rel="apple-touch-startup-image" href="assets/splash/splash-light-1179x2556.png" media="(prefers-color-scheme: light) and (device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" />
  <link rel="apple-touch-startup-image" href="assets/splash/splash-dark-1179x2556.png" media="(prefers-color-scheme: dark) and (device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" />
  <link rel="apple-touch-startup-image" href="assets/splash/splash-light-1206x2622.png" media="(prefers-color-scheme: light) and (device-width: 402px) and (device-height: 874px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" />
  <link rel="apple-touch-startup-image" href="assets/splash/splash-dark-1206x2622.png" media="(prefers-color-scheme: dark) and (device-width: 402px) and (device-height: 874px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" />
  <link rel="apple-touch-startup-image" href="assets/splash/splash-light-1290x2796.png" media="(prefers-color-scheme: light) and (device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" />
  <link rel="apple-touch-startup-image" href="assets/splash/splash-dark-1290x2796.png" media="(prefers-color-scheme: dark) and (device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" />
  <link rel="apple-touch-startup-image" href="assets/splash/splash-light-1320x2868.png" media="(prefers-color-scheme: light) and (device-width: 440px) and (device-height: 956px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" />
  <link rel="apple-touch-startup-image" href="assets/splash/splash-dark-1320x2868.png" media="(prefers-color-scheme: dark) and (device-width: 440px) and (device-height: 956px) and (-webkit-device-pixel-ratio: 3) and (orientation: portrait)" />
  <script>
    try {{
      var t = localStorage.getItem('de_theme');
      if (t === 'dark' || t === 'light') document.documentElement.setAttribute('data-theme', t);
    }} catch (_e) {{}}
  </script>

  <!-- Fonts -->
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Noto+Sans+KR:wght@400;500;700&family=Noto+Sans+JP:wght@400;500;700&display=swap" rel="stylesheet" />

  <style>
    :root {{
      --bg: #f6f7f9;
      --surface: #ffffff;
      --surface2: #f1f3f6;
      --ink: #161a22;
      --muted: #6a7280;
      --line: #e3e6eb;
      --accent: #0b8f7a;
      --accent-soft: #e7f4f1;
      --on-accent: #ffffff;
      --bad: #c0392b;
      --bad-soft: #fdecec;
      --shadow: 0 16px 40px rgba(22, 26, 34, .09);
    }}

    @media (prefers-color-scheme: dark) {{
      :root:not([data-theme="light"]) {{
        --bg: #0f1218;
        --surface: #171c24;
        --surface2: #1e242f;
        --ink: #eef1f6;
        --muted: #9aa3b2;
        --line: #2a313d;
        --accent: #3ec9ae;
        --accent-soft: #17352f;
        --on-accent: #0b201b;
        --bad: #ff8a7a;
        --bad-soft: #3d2226;
        --shadow: 0 16px 40px rgba(0, 0, 0, .4);
      }}
    }}
    html[data-theme="dark"] {{
      --bg: #0f1218;
      --surface: #171c24;
      --surface2: #1e242f;
      --ink: #eef1f6;
      --muted: #9aa3b2;
      --line: #2a313d;
      --accent: #3ec9ae;
      --accent-soft: #17352f;
      --on-accent: #0b201b;
      --bad: #ff8a7a;
      --bad-soft: #3d2226;
      --shadow: 0 16px 40px rgba(0, 0, 0, .4);
    }}
    .btn-theme {{
      appearance: none;
      width: 34px;
      height: 34px;
      border-radius: 999px;
      border: 1px solid var(--line);
      background: var(--surface);
      color: var(--ink);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 15px;
      line-height: 1;
      cursor: pointer;
      flex-shrink: 0;
      touch-action: manipulation;
      user-select: none;
      transition: transform 0.14s ease, background 0.16s ease, border-color 0.16s ease;
    }}
    .btn-theme:active {{ transform: scale(0.92); }}

    * {{
      box-sizing: border-box;
      -webkit-tap-highlight-color: transparent;
      touch-action: manipulation;
    }}

    button, input, select, textarea {{
      font-family: inherit;
    }}

    html {{
      background: var(--bg);
    }}
    html, body {{
      margin: 0;
      padding: 0;
      color: var(--ink);
      font-family: var(--app-font, "Plus Jakarta Sans", "Noto Sans KR", system-ui, -apple-system, sans-serif);
      -webkit-font-smoothing: antialiased;
      -webkit-text-size-adjust: 100%;
      touch-action: manipulation;
      overflow-x: hidden;
      min-height: 100dvh;
    }}
    body {{
      background: transparent;
      position: relative;
    }}
    .bg-thumb-layer {{
      position: fixed;
      inset: 0;
      z-index: -2;
      pointer-events: none;
      background: url('assets/og-thumbnail.png?v=2') center center / cover no-repeat;
    }}
    .bg-glass-layer {{
      position: fixed;
      inset: 0;
      z-index: -1;
      pointer-events: none;
      -webkit-backdrop-filter: blur(18px) saturate(145%);
      backdrop-filter: blur(18px) saturate(145%);
      background: rgba(246, 247, 249, 0.72);
      transition: background 0.22s ease;
    }}
    html[data-theme="dark"] .bg-glass-layer {{
      background: rgba(15, 18, 24, 0.80);
    }}
    @media (prefers-color-scheme: dark) {{
      :root:not([data-theme="light"]) .bg-glass-layer {{
        background: rgba(15, 18, 24, 0.80);
      }}
    }}

    button, a, .nav-btn, .primary-btn, .card, .card-scene, .lang-btn, .btn-more, .btn-share {{
      touch-action: manipulation;
      -webkit-user-select: none;
      user-select: none;
    }}

    .kr {{
      font-family: var(--app-font, "Noto Sans KR", "Plus Jakarta Sans", sans-serif);
    }}

    .wrap {{
      max-width: 640px;
      margin: 0 auto;
      padding: 18px 18px calc(20px + env(safe-area-inset-bottom, 0px));
      min-height: 100dvh;
      display: flex;
      flex-direction: column;
      position: relative;
    }}

    @media (max-width: 480px) {{
      .wrap {{
        padding: 8px 16px calc(18px + env(safe-area-inset-bottom, 0px));
      }}
    }}

    /* Stagger entry animation */
    .stagger-in {{
      animation: fadeInSlide 0.38s ease backwards;
    }}
    .stagger-in:nth-child(1) {{ animation-delay: 0.04s; }}
    .stagger-in:nth-child(2) {{ animation-delay: 0.10s; }}
    .stagger-in:nth-child(3) {{ animation-delay: 0.16s; }}

    @keyframes fadeInSlide {{
      from {{
        opacity: 0;
        transform: translateY(8px);
      }}
      to {{
        opacity: 1;
        transform: translateY(0);
      }}
    }}

    /* Top bar */
    .topbar {{
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      position: relative;
      z-index: 40;
      flex-wrap: nowrap;
    }}

    .brand {{
      font-size: 15px;
      font-weight: 800;
      letter-spacing: -0.02em;
      color: var(--ink);
      display: flex;
      align-items: center;
      gap: 6px;
      white-space: nowrap;
      flex-shrink: 0;
    }}

    .topbar-actions {{
      display: flex;
      align-items: center;
      gap: 6px;
      flex-wrap: nowrap;
      flex-shrink: 0;
    }}

    /* Language switcher (한/En) */
    .lang-pill {{
      display: inline-flex;
      align-items: center;
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: 999px;
      padding: 2px;
      gap: 2px;
    }}

    .lang-btn {{
      border: 0;
      background: transparent;
      color: var(--muted);
      font-family: inherit;
      font-size: 12px;
      font-weight: 700;
      padding: 4px 8px;
      border-radius: 999px;
      cursor: pointer;
      transition: background 0.15s ease, color 0.15s ease;
    }}

    .lang-btn.active {{
      background: var(--accent);
      color: var(--on-accent);
    }}

    /* Share button */
    .btn-share {{
      background: var(--accent-soft);
      border: 1px solid rgba(11, 143, 122, 0.22);
      color: var(--accent);
      width: 34px;
      height: 34px;
      border-radius: 999px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      transition: transform 0.12s ease, background 0.15s ease;
    }}

    .btn-share:active {{
      transform: scale(0.93);
    }}

    .btn-share svg {{
      width: 16px;
      height: 16px;
      display: block;
    }}

    .share-toast {{
      position: fixed;
      left: 50%;
      bottom: calc(82px + env(safe-area-inset-bottom, 0px));
      transform: translate3d(-50%, 14px, 0);
      background: rgba(20, 32, 29, 0.94);
      color: #ffffff;
      font-size: 13px;
      font-weight: 700;
      padding: 11px 16px;
      border-radius: 999px;
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.22);
      opacity: 0;
      pointer-events: none;
      z-index: 120;
      white-space: nowrap;
      max-width: calc(100vw - 32px);
      overflow: hidden;
      text-overflow: ellipsis;
      transition: opacity 0.2s ease, transform 0.22s cubic-bezier(0.22, 1, 0.36, 1);
    }}

    .share-toast.show {{
      opacity: 1;
      transform: translate3d(-50%, 0, 0);
    }}

    /* More menu button */
    .btn-more {{
      background: var(--surface);
      border: 1px solid var(--line);
      color: var(--ink);
      font-family: inherit;
      font-size: 13.5px;
      font-weight: 700;
      padding: 6px 12px;
      border-radius: 999px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      white-space: nowrap;
      transition: transform 0.1s ease, background 0.15s ease;
    }}

    .btn-more:active {{
      transform: scale(0.96);
    }}

    /* More menu dropdown */
    .more-menu {{
      position: absolute;
      top: calc(100% + 8px);
      right: 0;
      width: 272px;
      max-width: calc(100vw - 28px);
      max-height: calc(100dvh - 88px);
      overflow-y: auto;
      overflow-x: hidden;
      overscroll-behavior: contain;
      -webkit-overflow-scrolling: touch;
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: 18px;
      box-shadow: var(--shadow);
      padding: 8px 0;
      z-index: 50;
      display: none;
    }}

    .more-menu.open {{
      display: block;
      animation: menuPop 0.18s cubic-bezier(0.16, 1, 0.3, 1);
    }}

    @keyframes menuPop {{
      from {{ opacity: 0; transform: scale(0.95) translateY(-6px); }}
      to {{ opacity: 1; transform: scale(1) translateY(0); }}
    }}

    .menu-item {{
      width: 100%;
      text-align: left;
      background: transparent;
      border: 0;
      padding: 10px 16px;
      font-family: inherit;
      font-size: 14px;
      font-weight: 600;
      color: var(--ink);
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: space-between;
      transition: background 0.12s ease;
    }}

    .menu-item:hover, .menu-item:focus {{
      background: var(--surface2);
    }}

    .menu-item.on {{
      color: var(--accent);
    }}

    .menu-divider {{
      height: 1px;
      background: var(--line);
      margin: 6px 0;
    }}

    .menu-stat {{
      padding: 8px 16px;
      font-size: 12px;
      color: var(--muted);
      line-height: 1.5;
    }}
    .menu-ctl-chip {{
      font-size: 11.5px;
      font-weight: 800;
      padding: 3px 8px;
      border-radius: 999px;
      background: var(--accent-soft);
      color: var(--accent);
      white-space: nowrap;
      flex-shrink: 0;
    }}
    .menu-ctl-row {{
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding: 8px 16px;
      min-height: 44px;
    }}
    .menu-ctl-label {{
      font-size: 14px;
      font-weight: 600;
      color: var(--ink);
      white-space: nowrap;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }}
    .menu-ctl-slot {{
      display: inline-flex;
      align-items: center;
      flex-shrink: 0;
    }}
    .menu-lang-pills {{
      display: inline-flex;
      align-items: center;
      gap: 4px;
      flex-shrink: 0;
    }}
    .menu-lang-pill {{
      min-width: 34px;
      height: 30px;
      padding: 0 8px;
      border-radius: 999px;
      border: 1px solid var(--line);
      background: var(--surface2);
      color: var(--ink);
      font-family: inherit;
      font-size: 12px;
      font-weight: 800;
      line-height: 1;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }}

    .menu-deck-box {{
      padding: 10px 12px 12px;
      margin: 4px 10px 8px;
      background: var(--surface2);
      border-radius: 14px;
      border: 1px solid var(--line);
    }}
    .menu-deck-title {{
      font-size: 11px;
      font-weight: 700;
      color: var(--muted);
      letter-spacing: 0.3px;
      margin-bottom: 7px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }}
    /* SelectStudyLangToggleBtn (fill | compact) */
    .study-lang-toggle {{
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      font-family: inherit;
      font-weight: 800;
      cursor: pointer;
      white-space: nowrap;
      user-select: none;
      -webkit-user-select: none;
      touch-action: manipulation;
    }}
    .study-lang-toggle.is-fill {{
      width: 100%;
      height: 38px;
      padding: 0 12px;
      border-radius: 11px;
      font-size: 13px;
      justify-content: space-between;
    }}
    .study-lang-toggle .slt-main {{
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }}
    .study-lang-toggle .slt-cycle {{
      font-size: 12px;
      opacity: 0.72;
      font-weight: 700;
    }}
    .study-lang-toggle.is-compact {{
      height: 50px;
      min-width: 50px;
      padding: 0 8px;
      border-radius: 16px;
      flex-shrink: 0;
      font-size: 12.5px;
      gap: 3px;
      letter-spacing: -0.2px;
    }}
    @media (max-width: 420px) {{
      .dock-row {{
        gap: 6px;
      }}
      .study-lang-toggle.is-compact {{
        min-width: 48px;
        padding: 0 7px;
      }}
    }}

    .expr-reading {{
      display: none;
      font-size: 16px;
      font-weight: 600;
      color: var(--accent);
      margin-bottom: 10px;
      padding: 3px 12px;
      background: var(--accent-soft);
      border-radius: 12px;
      letter-spacing: 0.3px;
      max-width: 90%;
      text-align: center;
      word-break: keep-all;
    }}
    .expr-reading.visible {{
      display: inline-block;
    }}
    .expr-reading-back {{
      display: none;
      font-size: 14px;
      font-weight: 600;
      color: var(--accent);
      margin-top: 2px;
      margin-bottom: 6px;
    }}
    .expr-reading-back.visible {{
      display: block;
    }}

    /* Flashcard View & Card scene */
    #flashcardView {{
      flex: 1;
      display: flex;
      flex-direction: column;
      min-height: 0;
    }}

    .card-scene {{
      perspective: 1400px;
      flex: 1;
      display: flex;
      align-items: stretch;
      justify-content: center;
      min-height: 360px;
      max-height: 760px;
      /* Vertical symmetry: HUD↔card gap (8px) === card↔bottom controls gap (2px + dock padding-top 6px = 8px) */
      padding: 8px 0 2px;
      touch-action: pan-y;
      user-select: none;
    }}

    .card-flipper {{
      width: 100%;
      align-self: stretch;
      min-height: 410px;
      position: relative;
      transform-style: preserve-3d;
      transition: transform 0.42s cubic-bezier(0.2, 0.8, 0.2, 1);
      cursor: pointer;
    }}

    .card-flipper.flipped {{
      transform: rotateY(180deg);
    }}
    .card-flipper:not(.flipped) .face-back,
    .card-flipper.flipped .face-front {{
      pointer-events: none;
    }}

    .card-flipper.btn-pressed {{
      transform: scale(0.985);
    }}
    .card-flipper.flipped.btn-pressed {{
      transform: rotateY(180deg) scale(0.985);
    }}

    .face {{
      position: absolute;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background: rgba(255, 255, 255, 0.86);
      -webkit-backdrop-filter: blur(16px) saturate(140%);
      backdrop-filter: blur(16px) saturate(140%);
      border-radius: 28px;
      padding: 24px 22px;
      box-shadow: var(--shadow);
      border: 1px solid var(--line);
      backface-visibility: hidden;
      -webkit-backface-visibility: hidden;
      display: flex;
      flex-direction: column;
      overflow-y: auto;
      -webkit-overflow-scrolling: touch;
      justify-content: space-between;
      overflow-y: auto;
    }}

    @media (max-width: 480px) {{
      .face {{
        padding: 24px 22px;
      }}
    }}

    /* Front face */
    .face-front {{
      align-items: center;
      justify-content: center;
      text-align: center;
    }}

    .face-front .tag-seen {{
      position: absolute;
      top: 8px;
      right: 14px;
      font-size: 9.5px;
      font-weight: 700;
      color: var(--accent);
      background: var(--accent-soft);
      padding: 2px 6px;
      border-radius: 999px;
      display: none;
    }}

    .face-front .tag-seen.visible {{
      display: inline-block;
    }}

    /* Card Top Header Band & Action Bar (Like, Know, Shuffle - Front & Back) */
    .face::before {{
      content: "";
      position: absolute;
      top: 0;
      left: 0;
      right: 0;
      height: 36px;
      background: rgba(15, 118, 110, 0.05);
      border-bottom: 1px solid var(--line);
      pointer-events: none;
      z-index: 1;
    }}
    .face::after {{
      content: "";
      position: absolute;
      bottom: 0;
      left: 0;
      right: 0;
      height: 30px;
      background: rgba(15, 118, 110, 0.05);
      border-top: 1px solid var(--line);
      pointer-events: none;
      z-index: 1;
    }}
    .card-bottom-bar {{
      position: absolute;
      bottom: 4px;
      left: 14px;
      right: 14px;
      height: 22px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      z-index: 4;
    }}
    .btn-card-back {{
      display: inline-flex;
      align-items: center;
      gap: 3px;
      height: 22px !important;
      min-height: 22px !important;
      padding: 0 8px !important;
      border-radius: 999px;
      font-size: 10.5px !important;
      font-weight: 700;
      color: var(--ink);
      cursor: pointer;
      flex-shrink: 0;
    }}
    .btn-card-back.is-disabled {{
      opacity: 0.38;
      pointer-events: none;
    }}
    .card-top-actions {{
      position: absolute;
      top: 5px;
      display: flex;
      align-items: center;
      gap: 5px;
      z-index: 4;
    }}
    .card-top-actions-front {{ left: 14px; }}
    .card-top-actions-back {{ right: 14px; }}
    .card-action-btn, .btn-like {{
      width: 26px !important;
      height: 26px !important;
      min-width: 26px !important;
      min-height: 26px !important;
      padding: 0 !important;
      border-radius: 999px;
      border: 1px solid var(--line);
      background: var(--surface);
      color: var(--muted);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      line-height: 1;
      cursor: pointer;
      user-select: none;
      -webkit-tap-highlight-color: transparent;
      touch-action: manipulation;
      transition: transform 0.16s cubic-bezier(0.2, 0.9, 0.3, 1.3), background 0.18s ease, border-color 0.18s ease, color 0.18s ease;
    }}
    .card-action-btn svg, .btn-like svg {{
      width: 14px !important;
      height: 14px !important;
      min-width: 14px !important;
      min-height: 14px !important;
      display: block;
      transition: transform 0.18s ease, fill 0.18s ease, stroke 0.18s ease;
    }}
    .card-action-btn:active, .btn-like:active {{ transform: scale(0.88); }}
    .btn-like.liked {{
      background: rgba(239, 68, 68, 0.14);
      border-color: rgba(239, 68, 68, 0.45);
      color: #ef4444;
    }}
    .btn-like.liked svg path {{
      fill: #ef4444;
      stroke: #ef4444;
    }}
    .btn-know.known {{
      background: rgba(11, 143, 122, 0.16);
      border-color: rgba(11, 143, 122, 0.46);
      color: var(--accent);
    }}
    .btn-know.known svg circle {{
      fill: rgba(11, 143, 122, 0.18);
    }}
    .btn-shuffle {{
      color: var(--accent);
    }}
    html[data-theme="dark"] .face {{
      background: rgba(23, 28, 36, 0.84);
    }}
    html[data-theme="dark"] .face::before,
    html[data-theme="dark"] .face::after {{
      background: rgba(255, 255, 255, 0.035);
    }}
    html[data-theme="dark"] .card-action-btn,
    html[data-theme="dark"] .btn-like {{
      background: rgba(255, 255, 255, 0.08);
      border-color: rgba(255, 255, 255, 0.14);
    }}
    html[data-theme="dark"] .btn-like.liked {{
      background: rgba(239, 68, 68, 0.18);
      border-color: rgba(239, 68, 68, 0.45);
    }}
    html[data-theme="dark"] .btn-know.known {{
      background: rgba(20, 184, 166, 0.18);
      border-color: rgba(20, 184, 166, 0.45);
    }}

    .face-front .expr-main {{
      font-size: clamp(34px, 8vw, 54px);
      font-weight: 800;
      line-height: 1.18;
      letter-spacing: -0.03em;
      color: var(--ink);
      /* 긴 단어(예: Supercalifragilisticexpialidocious)도 카드 폭 안에서 줄바꿈 */
      word-break: normal;
      max-width: 100%;
      overflow-wrap: anywhere;
    }}

    /* 일본어 전용 줄바꿈 & 문장 길이별 가독성 스케일링 (띄어쓰기 없음 대응) */
    .face-front .expr-main.is-ja {{
      word-break: normal;
      line-break: strict;
      overflow-wrap: anywhere;
      line-height: 1.38;
      letter-spacing: -0.01em;
    }}
    .face-front .expr-main.is-ja.len-md {{
      font-size: clamp(24px, 6.2vw, 38px);
    }}
    .face-front .expr-main.is-ja.len-lg {{
      font-size: clamp(20px, 5.2vw, 30px);
    }}
    html[data-deck="ja"] .face-back .expr-sub,
    html[data-deck="ja"] .ex-box p,
    html[data-deck="ja"] .list-item .li-expr,
    html[data-deck="ja"] .browse-item .bi-expr {{
      word-break: normal;
      line-break: strict;
      overflow-wrap: anywhere;
    }}

    .face-front .hint {{
      margin-top: 24px;
      font-size: 13.5px;
      font-weight: 600;
      color: var(--muted);
      letter-spacing: -0.01em;
    }}

    /* Back face */
    .face-back {{
      transform: rotateY(180deg);
      text-align: left;
      justify-content: flex-start;
      padding-top: 12px;
      padding-bottom: 34px;
    }}

    .face-back .expr-title {{
      font-size: 24px;
      font-weight: 800;
      line-height: 1.25;
      color: var(--ink);
      /* 상단 36px 액션 밴드(좋아요·알아요·섞기) 아래로 제목을 내려 겹침 방지 */
      margin-top: 28px;
      margin-bottom: 6px;
      padding-right: 0;
      word-break: normal;
      overflow-wrap: anywhere;
    }}

    .face-back .mean-en {{
      font-size: 18px;
      font-weight: 600;
      color: var(--ink);
      margin-bottom: 4px;
    }}

    .face-back .mean-ko {{
      font-size: 17px;
      font-weight: 700;
      color: var(--accent);
      margin-bottom: 18px;
    }}

    .face-back .sub-heading {{
      font-size: 11px;
      font-weight: 800;
      letter-spacing: 0.09em;
      text-transform: uppercase;
      color: var(--muted);
      margin-bottom: 4px;
    }}

    .face-back .body-text {{
      font-size: 15px;
      line-height: 1.6;
      color: var(--ink);
      margin-bottom: 16px;
    }}

    .card-source-footer {{
      display: none;
      margin-top: 0;
      padding-top: 0;
      font-size: 11px;
      line-height: 1.3;
      color: var(--muted);
      opacity: 0.72;
      text-align: right;
      letter-spacing: -0.01em;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      flex: 1 1 auto;
      min-width: 0;
    }}
    .card-source-footer.visible {{
      display: block;
    }}

    /* Back scroll area: keeps similar chips + source footer pinned inside the card */
    .face-back .back-scroll {{
      flex: 1 1 auto;
      min-height: 0;
      overflow-y: auto;
      -webkit-overflow-scrolling: touch;
      overscroll-behavior: contain;
      padding-right: 2px;
      padding-bottom: 4px;
    }}
    .face-back .back-scroll.is-scrollable {{
      -webkit-mask-image: linear-gradient(to bottom, #000 0, #000 calc(100% - 16px), rgba(0,0,0,0.06) 100%);
      mask-image: linear-gradient(to bottom, #000 0, #000 calc(100% - 16px), rgba(0,0,0,0.06) 100%);
    }}

    /* Adaptive fit: tighten spacing / type only on cards whose back content overflows */
    .face-back.fit-1 .expr-title {{ margin-top: 28px; margin-bottom: 4px; }}
    .face-back.fit-1 .mean-ko {{ margin-bottom: 10px; }}
    .face-back.fit-1 .sub-heading {{ margin-bottom: 3px; }}
    .face-back.fit-1 .body-text {{ margin-bottom: 8px; }}
    .face-back.fit-1 .example-box {{ padding: 9px 11px; }}
    .face-back.fit-1 .similar-box {{ margin-top: 6px; padding-top: 6px; }}
    .face-back.fit-2 .expr-title {{ font-size: 22px; margin-top: 28px; }}
    .face-back.fit-2 .mean-en {{ font-size: 17px; }}
    .face-back.fit-2 .mean-ko {{ font-size: 16px; margin-bottom: 8px; }}
    .face-back.fit-2 .body-text {{ font-size: 14px; line-height: 1.5; margin-bottom: 8px; }}
    .face-back.fit-2 .example-box {{ padding: 8px 11px; }}
    .face-back.fit-3 .expr-title {{ font-size: 21px; margin-top: 28px; }}
    .face-back.fit-3 .mean-en {{ font-size: 16px; }}
    .face-back.fit-3 .mean-ko {{ font-size: 15px; }}
    .face-back.fit-3 .body-text {{ font-size: 13px; line-height: 1.45; margin-bottom: 8px; }}
    .face-back.fit-3 .similar-chip {{ padding: 4px 8px; font-size: 11px; }}

    /* Similar Expressions Top-3 (Step 3) */
    .similar-box {{
      display: none;
      margin-top: 8px;
      padding-top: 7px;
      border-top: 1px dashed var(--line);
    }}
    .similar-box.visible {{
      display: block;
    }}
    .similar-chips {{
      display: block;
      margin-top: 5px;
    }}
    /* iOS Wheel Picker (PrjBtnStyle Glassmorphism) */
    .wheel-picker-wrap {{
      position: relative;
      height: 76px;
      border-radius: 14px;
      overflow: hidden;
      background: linear-gradient(180deg, rgba(241,245,249,0.72) 0%, rgba(255,255,255,0.48) 50%, rgba(241,245,249,0.72) 100%);
      border: 1px solid rgba(15,23,42,0.08);
      box-shadow: inset 0 6px 12px rgba(15,23,42,0.05), inset 0 -6px 12px rgba(15,23,42,0.05);
      user-select: none;
      -webkit-user-select: none;
    }}
    html[data-theme="dark"] .wheel-picker-wrap {{
      background: linear-gradient(180deg, rgba(15,23,42,0.68) 0%, rgba(30,41,59,0.44) 50%, rgba(15,23,42,0.68) 100%);
      border-color: rgba(255,255,255,0.10);
      box-shadow: inset 0 6px 12px rgba(0,0,0,0.28), inset 0 -6px 12px rgba(0,0,0,0.28);
    }}
    .wheel-picker-lens {{
      position: absolute;
      left: 6px;
      right: 6px;
      top: 50%;
      height: 30px;
      transform: translateY(-50%);
      border-radius: 10px;
      pointer-events: none;
      z-index: 1;
      backdrop-filter: blur(12px) saturate(160%);
      -webkit-backdrop-filter: blur(12px) saturate(160%);
      background: linear-gradient(135deg, rgba(255,255,255,0.72) 0%, rgba(15,118,110,0.10) 100%);
      border: 1px solid rgba(15,118,110,0.26);
      box-shadow: 0 2px 8px rgba(15,118,110,0.10), inset 0 1px 0 rgba(255,255,255,0.85);
    }}
    html[data-theme="dark"] .wheel-picker-lens {{
      background: linear-gradient(135deg, rgba(255,255,255,0.12) 0%, rgba(45,212,191,0.14) 100%);
      border-color: rgba(45,212,191,0.28);
      box-shadow: 0 2px 10px rgba(0,0,0,0.28), inset 0 1px 0 rgba(255,255,255,0.18);
    }}
    .wheel-picker-track {{
      position: relative;
      z-index: 2;
      height: 100%;
      overflow-y: auto;
      scroll-snap-type: y mandatory;
      -webkit-overflow-scrolling: touch;
      overscroll-behavior: contain;
      touch-action: pan-y;
      scrollbar-width: none;
      padding: 23px 10px;
      -webkit-mask-image: linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.52) 20%, #000 38%, #000 62%, rgba(0,0,0,0.52) 80%, transparent 100%);
      mask-image: linear-gradient(to bottom, transparent 0%, rgba(0,0,0,0.52) 20%, #000 38%, #000 62%, rgba(0,0,0,0.52) 80%, transparent 100%);
    }}
    .wheel-picker-track::-webkit-scrollbar {{
      display: none;
    }}
    .wheel-picker-item {{
      width: 100%;
      height: 30px;
      scroll-snap-align: center;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 7px;
      padding: 0 10px;
      border: 0;
      background: transparent;
      cursor: pointer;
      font-family: inherit;
      font-size: 12px;
      color: var(--ink);
      transition: transform 120ms ease-out, opacity 120ms ease-out;
      transform-origin: center center;
    }}
    .wheel-picker-item .sim-flag {{
      flex-shrink: 0;
      font-size: 13px;
      line-height: 1;
    }}
    .wheel-picker-item .sim-expr {{
      flex: 1;
      text-align: left;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }}
    .wheel-picker-item .sim-score {{
      flex-shrink: 0;
      font-size: 10.5px;
      font-weight: 700;
      color: var(--accent);
      opacity: 0.92;
    }}
    .wheel-picker-item.is-center {{
      font-weight: 700;
      opacity: 1;
      transform: perspective(360px) rotateX(0deg) scale(1);
    }}
    .wheel-picker-item.is-near-up {{
      font-weight: 500;
      opacity: 0.56;
      transform: perspective(360px) rotateX(24deg) scale(0.92);
    }}
    .wheel-picker-item.is-near-down {{
      font-weight: 500;
      opacity: 0.56;
      transform: perspective(360px) rotateX(-24deg) scale(0.92);
    }}
    .wheel-picker-item.is-far-up {{
      font-weight: 400;
      opacity: 0.24;
      transform: perspective(360px) rotateX(42deg) scale(0.84);
    }}
    .wheel-picker-item.is-far-down {{
      font-weight: 400;
      opacity: 0.24;
      transform: perspective(360px) rotateX(-42deg) scale(0.84);
    }}
    .similar-chip {{
      display: inline-flex;
      align-items: center;
      gap: 4px;
      max-width: 100%;
      padding: 5px 9px;
      border-radius: 999px;
      font-size: 11.5px;
      font-weight: 600;
      line-height: 1.25;
      color: var(--ink);
      cursor: pointer;
      text-align: left;
    }}
    .similar-chip .sim-expr {{
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      max-width: 132px;
    }}
    .similar-chip .sim-score {{
      font-size: 10px;
      font-weight: 700;
      color: var(--accent);
      opacity: 0.9;
      flex-shrink: 0;
    }}

    /* WordCloud Tree Forest Overlay (Step 4) */
    #wordCloudView {{
      display: none;
      position: fixed;
      inset: 0;
      z-index: 115;
      flex-direction: column;
      background: linear-gradient(165deg, rgba(238, 250, 245, 0.96) 0%, rgba(226, 244, 238, 0.94) 55%, rgba(242, 247, 252, 0.96) 100%);
      backdrop-filter: blur(18px);
      -webkit-backdrop-filter: blur(18px);
      overflow: hidden;
    }}
    html[data-theme="dark"] #wordCloudView {{
      background: linear-gradient(165deg, rgba(13, 24, 22, 0.96) 0%, rgba(15, 22, 30, 0.96) 60%, rgba(18, 24, 34, 0.97) 100%);
    }}
    .wc-topbar {{
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: calc(12px + env(safe-area-inset-top)) 14px 10px;
      z-index: 3;
      flex-shrink: 0;
    }}
    .wc-title {{
      flex: 1 1 auto;
      min-width: 0;
      justify-content: center;
      font-size: 15px;
      font-weight: 800;
      color: var(--ink);
      letter-spacing: -0.02em;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }}
    .wc-title span {{
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }}
    .wc-actions {{
      display: flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }}
    /* Knowledge Map topbar icon-only circular glass buttons (← · 🌐 · ⟲) */
    .wc-top-icon-btn {{
      width: 38px;
      height: 38px;
      min-width: 38px;
      padding: 0 !important;
      border: 1px solid rgba(255, 255, 255, 0.78);
      border-radius: 999px !important;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      font-family: inherit;
      font-size: 18px;
      font-weight: 700;
      line-height: 1;
      white-space: nowrap;
      color: var(--ink);
      cursor: pointer;
    }}
    html[data-theme="dark"] .wc-top-icon-btn {{
      border-color: rgba(255, 255, 255, 0.22);
      color: var(--ink);
    }}
    #wcBackBtn {{
      font-size: 19px;
    }}
    #wcScopeBtn {{
      font-size: 17px;
    }}
    #wcRefreshBtn {{
      font-size: 18px;
    }}
    .wc-filterbar {{
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 0 14px 8px;
      z-index: 3;
      flex-shrink: 0;
    }}
    .wc-search-box {{
      flex: 1 1 100%;
      width: 100%;
      min-width: 0;
      display: flex;
      align-items: center;
      gap: 6px;
      height: 32px;
      padding: 0 10px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.78);
      border: 1px solid rgba(15, 23, 42, 0.10);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
    }}
    html[data-theme="dark"] .wc-search-box {{
      background: rgba(24, 32, 42, 0.78);
      border-color: rgba(255, 255, 255, 0.14);
    }}
    .wc-search-input {{
      flex: 1;
      min-width: 0;
      border: 0;
      background: transparent;
      outline: none;
      font-family: inherit;
      font-size: 12px;
      color: var(--ink);
    }}
    .wc-search-clear {{
      display: none;
      border: 0;
      background: transparent;
      color: var(--muted);
      font-size: 12px;
      cursor: pointer;
      padding: 0 2px;
    }}
    .wc-zoom-pad {{
      position: absolute;
      top: 10px;
      right: 14px;
      display: flex;
      flex-direction: column;
      gap: 5px;
      z-index: 4;
    }}
    .wc-zoom-btn {{
      width: 30px;
      height: 30px;
      padding: 0 !important;
      border-radius: 999px !important;
      font-size: 14px !important;
      font-weight: 800;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }}
    .wc-stage {{
      position: relative;
      flex: 1;
      width: 100%;
      overflow: hidden;
      touch-action: none;
    }}
    #wordCloudCanvas {{
      display: block;
      width: 100%;
      height: 100%;
      cursor: pointer;
    }}
    .wc-hint-bar {{
      position: absolute;
      left: 14px;
      right: 14px;
      bottom: calc(12px + env(safe-area-inset-bottom));
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      pointer-events: none;
      z-index: 2;
    }}
    .wc-hint-pill {{
      display: inline-flex;
      align-items: center;
      gap: 4px;
      max-width: 100%;
      padding: 4px 8px 4px 5px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 600;
      white-space: nowrap;
      color: var(--muted);
      background: rgba(255, 255, 255, 0.72);
      backdrop-filter: blur(12px);
      -webkit-backdrop-filter: blur(12px);
      border: 1px solid rgba(255, 255, 255, 0.75);
      box-shadow: 0 4px 14px rgba(15, 23, 42, 0.08);
      pointer-events: none;
    }}
    html[data-theme="dark"] .wc-hint-pill {{
      background: rgba(24, 32, 42, 0.78);
      border-color: rgba(255, 255, 255, 0.14);
    }}
    .wc-legend-btn {{
      pointer-events: auto;
      flex-shrink: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 4px 10px;
      border: 1px solid rgba(255, 255, 255, 0.78);
      border-radius: 999px;
      font-family: inherit;
      font-size: 11px;
      font-weight: 700;
      line-height: 1.2;
      letter-spacing: -0.01em;
      white-space: nowrap;
      color: var(--ink);
      cursor: pointer;
      transition: opacity 0.18s ease, filter 0.18s ease, background 0.18s ease, border-color 0.18s ease, color 0.18s ease, transform 0.12s ease;
    }}
    html[data-theme="dark"] .wc-legend-btn {{
      border-color: rgba(255, 255, 255, 0.22);
      color: var(--ink);
    }}
    .wc-legend-btn.is-selected {{
      background: linear-gradient(135deg, rgba(16, 168, 144, 0.40) 0%, rgba(11, 143, 122, 0.24) 100%) !important;
      border-color: rgba(11, 143, 122, 0.55) !important;
      color: #064e43 !important;
      box-shadow:
        inset 0 1.5px 1px rgba(255, 255, 255, 0.72),
        0 4px 14px rgba(11, 143, 122, 0.22) !important;
    }}
    html[data-theme="dark"] .wc-legend-btn.is-selected {{
      background: linear-gradient(135deg, rgba(62, 201, 174, 0.32) 0%, rgba(44, 176, 150, 0.18) 100%) !important;
      border-color: rgba(62, 201, 174, 0.55) !important;
      color: #8ff5df !important;
    }}
    .wc-legend-btn.is-muted {{
      opacity: 0.42;
      filter: grayscale(0.85) saturate(0.5);
      background: rgba(255, 255, 255, 0.34) !important;
      border-color: rgba(255, 255, 255, 0.5) !important;
      color: var(--muted) !important;
      box-shadow: none !important;
    }}
    html[data-theme="dark"] .wc-legend-btn.is-muted {{
      background: rgba(255, 255, 255, 0.05) !important;
      border-color: rgba(255, 255, 255, 0.12) !important;
      color: var(--muted) !important;
    }}
    .wc-hint-drag {{
      font-size: 10px;
      font-weight: 600;
      color: var(--muted);
      white-space: nowrap;
      letter-spacing: -0.01em;
      padding: 0 3px;
    }}
    .wc-popover {{
      display: none;
      position: absolute;
      left: 14px;
      right: 14px;
      bottom: calc(52px + env(safe-area-inset-bottom));
      max-width: 390px;
      margin: 0 auto;
      padding: 14px 16px;
      border-radius: 22px;
      background: rgba(255, 255, 255, 0.88);
      backdrop-filter: blur(20px) saturate(180%);
      -webkit-backdrop-filter: blur(20px) saturate(180%);
      border: 1.5px solid rgba(255, 255, 255, 0.88);
      box-shadow: 0 18px 40px rgba(11, 143, 122, 0.16), 0 4px 14px rgba(15, 23, 42, 0.10);
      z-index: 4;
      animation: wcPopIn 0.24s cubic-bezier(0.22, 1.35, 0.36, 1) both;
    }}
    .wc-popover.open {{
      display: block;
    }}
    html[data-theme="dark"] .wc-popover {{
      background: rgba(23, 30, 40, 0.90);
      border-color: rgba(255, 255, 255, 0.16);
      box-shadow: 0 18px 42px rgba(0, 0, 0, 0.45);
    }}
    @keyframes wcPopIn {{
      from {{ opacity: 0; transform: translateY(12px) scale(0.94); }}
      to {{ opacity: 1; transform: translateY(0) scale(1); }}
    }}
    .wc-pop-head {{
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 4px;
    }}
    .wc-pop-expr {{
      font-size: 16px;
      font-weight: 800;
      color: var(--ink);
      line-height: 1.25;
      word-break: break-word;
    }}
    .wc-pop-reading {{
      font-size: 11.5px;
      font-weight: 700;
      color: var(--accent);
      margin-bottom: 3px;
    }}
    .wc-pop-ko {{
      font-size: 13.5px;
      font-weight: 700;
      color: var(--accent);
      margin-bottom: 2px;
    }}
    .wc-pop-en {{
      font-size: 12.5px;
      color: var(--muted);
      margin-bottom: 8px;
    }}
    .wc-pop-links {{
      display: block;
      margin-bottom: 10px;
    }}
    .wc-pop-actions {{
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 8px;
    }}

    /* Common Listen Button & Example Box (Touch-Flip Isolated) */
    .btn-listen {{
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 12px;
      border-radius: 999px;
      border: 1px solid rgba(11, 143, 122, 0.28);
      background: var(--surface);
      color: var(--accent);
      font-family: inherit;
      font-size: 12.5px;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
      touch-action: manipulation;
      -webkit-user-select: none;
      user-select: none;
      transition: transform 0.12s ease, background 0.15s ease, box-shadow 0.15s ease;
    }}

    .btn-listen:active {{
      transform: scale(0.94);
    }}

    .btn-listen svg {{
      width: 15px;
      height: 15px;
      flex-shrink: 0;
    }}

    .btn-listen.speaking {{
      background: var(--accent);
      color: var(--on-accent);
      border-color: var(--accent);
      box-shadow: 0 4px 14px rgba(11, 143, 122, 0.28);
    }}

    .btn-listen.speaking .wave-1,
    .btn-listen.speaking .wave-2 {{
      animation: speakPulse 0.9s ease-in-out infinite;
    }}

    .btn-listen.speaking .wave-2 {{
      animation-delay: 0.2s;
    }}

    @keyframes speakPulse {{
      0%, 100% {{ opacity: 1; }}
      50% {{ opacity: 0.35; }}
    }}

    .front-listen-wrap {{
      margin-top: 18px;
    }}

    .example-box {{
      background: var(--accent-soft);
      border: 1px solid rgba(11, 143, 122, 0.22);
      border-left: 3.5px solid var(--accent);
      border-radius: 14px;
      padding: 12px 14px;
      margin-top: 2px;
    }}

    html[data-theme="dark"] .example-box {{
      border-color: rgba(62, 201, 174, 0.28);
      border-left-color: var(--accent);
    }}
    html[data-theme="dark"] .btn-listen {{
      border-color: rgba(62, 201, 174, 0.32);
    }}

    .btn-listen.prj-btn:not(.speaking) {{
      background: linear-gradient(135deg, rgba(255, 255, 255, 0.62) 0%, rgba(255, 255, 255, 0.26) 50%, rgba(255, 255, 255, 0.44) 100%);
      border-color: rgba(255, 255, 255, 0.82);
      box-shadow:
        inset 0 1.5px 1px rgba(255, 255, 255, 0.88),
        inset 0 -1px 1px rgba(15, 23, 42, 0.06),
        0 4px 12px rgba(15, 23, 42, 0.08);
    }}
    html[data-theme="dark"] .btn-listen.prj-btn:not(.speaking) {{
      background: linear-gradient(135deg, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0.05) 50%, rgba(255, 255, 255, 0.10) 100%);
      border-color: rgba(255, 255, 255, 0.24);
      box-shadow:
        inset 0 1.5px 1px rgba(255, 255, 255, 0.24),
        inset 0 -1px 1px rgba(0, 0, 0, 0.32),
        0 4px 14px rgba(0, 0, 0, 0.32);
    }}
    @media (prefers-color-scheme: dark) {{
      :root:not([data-theme="light"]) .btn-listen.prj-btn:not(.speaking) {{
        background: linear-gradient(135deg, rgba(255, 255, 255, 0.16) 0%, rgba(255, 255, 255, 0.05) 50%, rgba(255, 255, 255, 0.10) 100%);
        border-color: rgba(255, 255, 255, 0.24);
        box-shadow:
          inset 0 1.5px 1px rgba(255, 255, 255, 0.24),
          inset 0 -1px 1px rgba(0, 0, 0, 0.32),
          0 4px 14px rgba(0, 0, 0, 0.32);
      }}
    }}
    .btn-listen.prj-btn.speaking {{
      background: linear-gradient(135deg, rgba(16, 168, 144, 0.34) 0%, rgba(11, 143, 122, 0.18) 100%);
      border-color: rgba(11, 143, 122, 0.45);
      color: #064e43;
      box-shadow:
        inset 0 1.5px 1px rgba(255, 255, 255, 0.72),
        inset 0 -2px 4px rgba(11, 143, 122, 0.12),
        0 6px 18px rgba(11, 143, 122, 0.18);
    }}
    html[data-theme="dark"] .btn-listen.prj-btn.speaking {{
      background: linear-gradient(135deg, rgba(62, 201, 174, 0.26) 0%, rgba(44, 176, 150, 0.13) 100%);
      border-color: rgba(62, 201, 174, 0.48);
      color: #8ff5df;
      box-shadow:
        inset 0 1.5px 1px rgba(255, 255, 255, 0.32),
        inset 0 -2px 4px rgba(0, 38, 32, 0.24),
        0 6px 20px rgba(62, 201, 174, 0.20);
    }}
    @media (prefers-color-scheme: dark) {{
      :root:not([data-theme="light"]) .btn-listen.prj-btn.speaking {{
        background: linear-gradient(135deg, rgba(62, 201, 174, 0.26) 0%, rgba(44, 176, 150, 0.13) 100%);
        border-color: rgba(62, 201, 174, 0.48);
        color: #8ff5df;
        box-shadow:
          inset 0 1.5px 1px rgba(255, 255, 255, 0.32),
          inset 0 -2px 4px rgba(0, 38, 32, 0.24),
          0 6px 20px rgba(62, 201, 174, 0.20);
      }}
    }}
    .btn-listen.prj-btn:active,
    .btn-listen.prj-btn.prj-pressed {{
      transform: translateY(1.5px) scale(0.92);
    }}

    .example-header {{
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      margin-bottom: 6px;
    }}

    .example-box .sub-heading {{
      margin-bottom: 0;
      color: var(--accent);
    }}

    .example-box .body-text {{
      margin-bottom: 0;
      font-weight: 500;
    }}

    .example-footer {{
      display: flex;
      justify-content: flex-end;
      margin-top: 6px;
    }}

    .btn-copy-ex {{
      width: 30px;
      height: 30px;
      border-radius: 999px;
      border: 1px solid rgba(11, 143, 122, 0.24);
      background: rgba(255, 255, 255, 0.85);
      color: var(--accent);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 14px;
      line-height: 1;
      cursor: pointer;
      padding: 0;
      touch-action: manipulation;
      user-select: none;
      -webkit-user-select: none;
      transition: transform 0.14s ease, background 0.16s ease, border-color 0.16s ease;
    }}

    .btn-copy-ex:active {{
      transform: scale(0.9);
    }}

    .btn-copy-ex.copied {{
      background: var(--accent);
      color: #ffffff;
      border-color: var(--accent);
      transform: scale(1.06);
    }}

    html[data-theme="dark"] .btn-copy-ex {{
      background: rgba(20, 26, 36, 0.72);
      border-color: rgba(62, 201, 174, 0.34);
    }}

    /* Common Bottom Dock Layout */
    .bottom-dock {{
      margin-top: auto;
      padding-top: 6px;
      padding-bottom: max(4px, env(safe-area-inset-bottom, 0px));
      display: flex;
      flex-direction: column;
      gap: 8px;
    }}

    .dock-row {{
      display: flex;
      align-items: center;
      gap: 7px;
    }}

    .btn-arrow {{
      width: 42px;
      height: 50px;
      flex-shrink: 0;
      border-radius: 16px;
      background: var(--surface);
      border: 1px solid var(--line);
      color: var(--ink);
      font-size: 22px;
      font-weight: 700;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      transition: transform 0.1s ease, background 0.15s ease;
    }}

    .btn-arrow:active {{
      transform: scale(0.92);
      background: var(--surface2);
    }}

    .btn-primary {{
      width: 100%;
      min-width: 0;
      flex: 1;
      height: 50px;
      padding: 0 10px;
      border-radius: 16px;
      border: 0;
      background: var(--accent);
      color: var(--on-accent);
      font-family: inherit;
      font-size: 14.5px;
      font-weight: 800;
      white-space: nowrap;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      box-shadow: 0 4px 14px rgba(11, 143, 122, 0.28);
      transition: transform 0.1s ease, filter 0.15s ease;
    }}

    .btn-primary:active {{
      transform: scale(0.98);
      filter: brightness(0.94);
    }}

    /* Keep a long label (En, or Aa +6px) inside the primary button without clipping */
    .pb-fit {{
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 3px;
      flex-shrink: 0;
      white-space: nowrap;
      transform-origin: center center;
      will-change: transform;
    }}

    .btn-dock-sub {{
      width: 50px;
      height: 50px;
      padding: 0;
      flex-shrink: 0;
      border-radius: 16px;
      border: 1px solid var(--line);
      background: var(--surface);
      color: var(--ink);
      font-family: inherit;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      touch-action: manipulation;
      user-select: none;
      -webkit-user-select: none;
      transition: transform 0.1s ease, background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
    }}

    .btn-dock-sub:active {{
      transform: scale(0.95);
      background: var(--surface2);
    }}

    .btn-dock-sub.speaking {{
      border-color: var(--accent);
      color: var(--accent);
      background: rgba(11, 143, 122, 0.08);
    }}

    .btn-dock-sub.speaking .wave-1,
    .btn-dock-sub.speaking .wave-2 {{
      animation: speakPulse 0.9s ease-in-out infinite;
    }}

    .btn-dock-sub.speaking .wave-2 {{
      animation-delay: 0.2s;
    }}

    .btn-dock-copy {{
      width: 50px;
      height: 50px;
      flex-shrink: 0;
      border-radius: 16px;
      border: 1px solid var(--line);
      background: var(--surface);
      color: var(--ink);
      font-family: inherit;
      font-size: 17px;
      font-weight: 700;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      touch-action: manipulation;
      user-select: none;
      -webkit-user-select: none;
      transition: transform 0.1s ease, background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
    }}

    .btn-dock-copy:active {{
      transform: scale(0.93);
      background: var(--surface2);
    }}

    .btn-dock-copy.copied {{
      border-color: var(--accent);
      background: rgba(11, 143, 122, 0.12);
      color: var(--accent);
    }}

    .dock-meta {{
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      font-size: 12px;
      color: var(--muted);
      font-weight: 600;
    }}

    .counter {{
      font-size: 12.5px;
      font-weight: 800;
      color: var(--ink);
      letter-spacing: 0.02em;
    }}

    .swipe-hint {{
      font-size: 12px;
      color: var(--muted);
    }}

    /* Modals / Sheets (Quiz, All, Browse) */
    .hud-filter-chip {{
      appearance: none;
      height: 36px;
      padding: 0 11px;
      border-radius: 999px;
      border: 1px solid var(--line);
      background: var(--surface);
      color: var(--muted);
      font-size: 12.5px;
      font-weight: 700;
      white-space: nowrap;
      flex-shrink: 0;
      cursor: pointer;
      user-select: none;
      touch-action: manipulation;
      transition: background 0.16s ease, color 0.16s ease, border-color 0.16s ease, transform 0.12s ease;
    }}
    .hud-filter-chip:active {{ transform: scale(0.95); }}
    .hud-filter-chip.active {{
      background: var(--accent);
      border-color: var(--accent);
      color: #fff;
    }}
    html[data-theme="dark"] .hud-filter-chip {{
      background: var(--surface2);
      border-color: rgba(255, 255, 255, 0.1);
    }}
    html[data-theme="dark"] .hud-filter-chip.active {{
      background: var(--accent);
      border-color: var(--accent);
      color: #0b1412;
    }}
    /* Topbar-scoped likes pill: compact single-line row at 390px */
    .topbar .hud-filter-chip {{
      display: inline-flex;
      align-items: center;
      justify-content: center;
      height: 30px;
      padding: 0 9px;
      font-size: 12px;
      line-height: 1;
      gap: 3px;
    }}

    /* Topbar circular glass search button (opens the browse/search popup) */
    .hud-search-btn {{
      width: 34px;
      height: 34px;
      padding: 0;
      border-radius: 999px;
      border: 1px solid rgba(11, 143, 122, 0.22);
      background: var(--accent-soft);
      color: var(--accent);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      cursor: pointer;
      user-select: none;
      touch-action: manipulation;
    }}
    .hud-search-btn svg {{ width: 17px; height: 17px; display: block; }}
    html[data-theme="dark"] .hud-search-btn {{
      color: var(--accent);
    }}

    .sheet-overlay {{
      position: fixed;
      top: 0;
      left: 0;
      width: 100%;
      height: 100%;
      background: rgba(0, 0, 0, 0.45);
      z-index: 100;
      display: none;
      align-items: flex-end;
      justify-content: center;
      backdrop-filter: blur(4px);
    }}
    #browseSheetOverlay {{ z-index: 120; }}

    .sheet-overlay.open {{
      display: flex;
      animation: fadeIn 0.2s ease;
    }}
    .sheet-overlay.closing {{
      display: flex;
      animation: fadeOut 0.2s ease forwards;
    }}
    .sheet-overlay.closing .sheet {{
      animation: slideDown 0.22s cubic-bezier(0.32, 0.08, 0.24, 1) forwards;
    }}

    @keyframes slideDown {{
      from {{ transform: translateY(0); }}
      to {{ transform: translateY(100%); }}
    }}
    @keyframes fadeOut {{
      from {{ opacity: 1; }}
      to {{ opacity: 0; }}
    }}

    .sheet {{
      width: 100%;
      max-width: 640px;
      height: calc(100dvh - max(18px, env(safe-area-inset-top, 18px)));
      max-height: calc(100dvh - max(18px, env(safe-area-inset-top, 18px)));
      background: var(--surface);
      border-radius: 26px 26px 0 0;
      padding: 20px 20px calc(24px + env(safe-area-inset-bottom, 12px));
      box-shadow: var(--shadow);
      display: flex;
      flex-direction: column;
      animation: slideUp 0.28s cubic-bezier(0.16, 1, 0.3, 1);
    }}

    @keyframes slideUp {{
      from {{ transform: translateY(100%); }}
      to {{ transform: translateY(0); }}
    }}

    @keyframes fadeIn {{
      from {{ opacity: 0; }}
      to {{ opacity: 1; }}
    }}

    .sheet-header {{
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 16px;
    }}

    .sheet-title {{
      font-size: 20px;
      font-weight: 800;
      color: var(--ink);
    }}

    .btn-close {{
      background: var(--surface2);
      border: 0;
      width: 34px;
      height: 34px;
      border-radius: 50%;
      font-size: 18px;
      font-weight: 700;
      color: var(--ink);
      cursor: pointer;
    }}

    .sheet-body {{
      overflow-y: auto;
      overflow-x: hidden;
      overscroll-behavior-x: none;
      touch-action: pan-y;
      -webkit-overflow-scrolling: touch;
      flex: 1;
      min-width: 0;
      width: 100%;
      padding-right: 4px;
      padding-bottom: 24px;
    }}

    /* Study Review · Monthly Comparison & Yearly Card */
    #reviewModal {{ z-index: 130; }}
    .review-sheet {{
      background: linear-gradient(168deg, rgba(245, 253, 250, 0.97) 0%, rgba(232, 246, 242, 0.97) 58%, rgba(244, 249, 253, 0.98) 100%);
      border: 1px solid rgba(255, 255, 255, 0.85);
    }}
    html[data-theme="dark"] .review-sheet {{
      background: linear-gradient(168deg, rgba(13, 27, 25, 0.98) 0%, rgba(15, 24, 30, 0.98) 58%, rgba(17, 24, 34, 0.99) 100%);
      border-color: rgba(255, 255, 255, 0.10);
    }}
    @media (prefers-color-scheme: dark) {{
      :root:not([data-theme="light"]) .review-sheet {{
        background: linear-gradient(168deg, rgba(13, 27, 25, 0.98) 0%, rgba(15, 24, 30, 0.98) 58%, rgba(17, 24, 34, 0.99) 100%);
        border-color: rgba(255, 255, 255, 0.10);
      }}
    }}
    .review-year-nav {{
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 14px;
      margin: 0 0 14px;
    }}
    .review-year-btn {{
      width: 38px;
      height: 38px;
      border-radius: 999px;
      border: 1px solid var(--line);
      background: var(--surface);
      color: var(--ink);
      font-size: 20px;
      font-weight: 800;
      line-height: 1;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      padding: 0;
    }}
    .review-year-btn:disabled {{ opacity: 0.32; pointer-events: none; }}
    .review-year-label {{
      min-width: 84px;
      text-align: center;
      font-size: 24px;
      font-weight: 800;
      letter-spacing: -0.01em;
      color: var(--ink);
    }}
    .review-card {{
      background: rgba(255, 255, 255, 0.70);
      border: 1px solid rgba(255, 255, 255, 0.88);
      border-radius: 20px;
      padding: 14px 14px 15px;
      margin-bottom: 12px;
      box-shadow: 0 8px 24px rgba(11, 143, 122, 0.08);
      -webkit-backdrop-filter: blur(12px) saturate(150%);
      backdrop-filter: blur(12px) saturate(150%);
    }}
    html[data-theme="dark"] .review-card {{
      background: rgba(30, 40, 52, 0.70);
      border-color: rgba(255, 255, 255, 0.10);
      box-shadow: 0 8px 24px rgba(0, 0, 0, 0.24);
    }}
    @media (prefers-color-scheme: dark) {{
      :root:not([data-theme="light"]) .review-card {{
        background: rgba(30, 40, 52, 0.70);
        border-color: rgba(255, 255, 255, 0.10);
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.24);
      }}
    }}
    .review-card-head {{
      display: flex;
      align-items: baseline;
      justify-content: space-between;
      gap: 8px;
      margin-bottom: 10px;
    }}
    .review-card-title {{
      font-size: 14px;
      font-weight: 800;
      color: var(--ink);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      min-width: 0;
    }}
    .review-card-sub {{
      font-size: 11px;
      font-weight: 700;
      color: var(--muted);
      white-space: nowrap;
      flex-shrink: 0;
    }}
    .review-compare-grid {{
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
    }}
    .review-metric {{
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: 14px;
      padding: 9px 11px 10px;
      display: flex;
      flex-direction: column;
      gap: 5px;
      min-width: 0;
    }}
    .review-metric-top {{
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      min-width: 0;
    }}
    .review-metric-label {{
      font-size: 11.5px;
      font-weight: 800;
      color: var(--muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      min-width: 0;
    }}
    .review-delta {{
      font-size: 10.5px;
      font-weight: 800;
      border-radius: 999px;
      padding: 2px 6px;
      white-space: nowrap;
      flex-shrink: 0;
      background: var(--surface2);
      color: var(--muted);
    }}
    .review-delta.up {{ background: var(--accent-soft); color: var(--accent); }}
    .review-delta.down {{ background: var(--bad-soft); color: var(--bad); }}
    .review-metric-main {{
      display: flex;
      align-items: baseline;
      gap: 6px;
      min-width: 0;
    }}
    .review-metric-cur {{
      font-size: 25px;
      font-weight: 800;
      line-height: 1.08;
      color: var(--ink);
      letter-spacing: -0.01em;
    }}
    .review-metric-prev {{
      font-size: 11px;
      font-weight: 700;
      color: var(--muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }}
    .review-chart {{
      display: grid;
      grid-template-columns: repeat(12, minmax(0, 1fr));
      gap: 4px;
      height: 150px;
      padding-top: 2px;
    }}
    .review-bar-col {{
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: flex-end;
      gap: 4px;
      height: 100%;
      min-width: 0;
      cursor: pointer;
      border-radius: 8px;
      outline: none;
      -webkit-tap-highlight-color: transparent;
      touch-action: manipulation;
      padding: 0;
    }}
    .review-bar-col.is-target {{ background: rgba(11, 143, 122, 0.06); }}
    .review-bar-val {{
      font-size: 9px;
      font-weight: 800;
      color: var(--muted);
      height: 12px;
      line-height: 12px;
      white-space: nowrap;
    }}
    .review-bar-col.is-target .review-bar-val {{ color: var(--accent); }}
    .review-bar-track {{
      width: 100%;
      flex: 1;
      display: flex;
      align-items: flex-end;
      justify-content: center;
    }}
    .review-bar {{
      width: 76%;
      max-width: 20px;
      border-radius: 6px 6px 3px 3px;
      background: var(--accent-soft);
      min-height: 3px;
      transition: height 0.25s cubic-bezier(0.22, 1, 0.36, 1), background 0.2s ease;
    }}
    .review-bar.has-val {{ background: linear-gradient(180deg, rgba(11, 143, 122, 0.62) 0%, rgba(11, 143, 122, 0.34) 100%); }}
    .review-bar-col.is-target .review-bar.has-val {{
      background: linear-gradient(180deg, #12b89c 0%, var(--accent) 100%);
      box-shadow: 0 0 0 2px rgba(11, 143, 122, 0.18);
    }}
    .review-bar-month {{
      font-size: 9px;
      font-weight: 700;
      color: var(--muted);
      white-space: nowrap;
      line-height: 1.1;
    }}
    .review-bar-col.is-target .review-bar-month {{ color: var(--accent); font-weight: 800; }}
    .review-chart-hint {{
      font-size: 10.5px;
      font-weight: 600;
      color: var(--muted);
      margin-top: 6px;
      text-align: center;
    }}
    .review-summary-grid {{
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 8px;
    }}
    .review-sum-item {{
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: 14px;
      padding: 9px 11px 10px;
      display: flex;
      flex-direction: column;
      gap: 4px;
      min-width: 0;
    }}
    .review-sum-item.wide {{ grid-column: 1 / -1; }}
    .review-sum-label {{
      font-size: 11px;
      font-weight: 800;
      color: var(--muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }}
    .review-sum-value {{
      font-size: 22px;
      font-weight: 800;
      line-height: 1.1;
      color: var(--ink);
      letter-spacing: -0.01em;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }}
    .review-sum-sub {{
      font-size: 10.5px;
      font-weight: 700;
      color: var(--muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }}
    .review-empty {{
      text-align: center;
      padding: 4px 8px 14px;
    }}
    .review-empty-emoji {{ font-size: 28px; line-height: 1.2; }}
    .review-empty-title {{ font-size: 14px; font-weight: 800; color: var(--ink); margin-top: 4px; }}
    .review-empty-hint {{ font-size: 12px; font-weight: 600; color: var(--muted); margin-top: 3px; }}
    .review-card-create {{
      width: 100%;
      min-height: 46px;
      padding: 12px 14px;
      border-radius: 16px;
      font-size: 14px;
      font-weight: 800;
    }}
    .review-card-preview-wrap {{
      margin-top: 12px;
      display: none;
      flex-direction: column;
      gap: 10px;
      align-items: center;
    }}
    .review-card-preview-wrap.show {{ display: flex; }}
    .review-card-preview {{
      width: 100%;
      max-width: 280px;
      aspect-ratio: 4 / 5;
      height: auto;
      border-radius: 18px;
      display: block;
      box-shadow: 0 16px 36px rgba(11, 143, 122, 0.24);
      border: 1px solid rgba(255, 255, 255, 0.6);
      background: rgba(11, 143, 122, 0.12);
    }}
    .review-card-actions {{
      display: flex;
      gap: 10px;
      width: 100%;
    }}
    .review-card-actions button {{
      flex: 1;
      min-height: 44px;
      padding: 10px 12px;
      border-radius: 14px;
      font-size: 13px;
      font-weight: 800;
      color: var(--ink);
    }}
    .review-card-actions button.prj-btn-primary {{ color: #064e43; }}
    html[data-theme="dark"] .review-card-actions button.prj-btn-primary {{ color: #8ff5df; }}

    /* Quiz styles */
    .quiz-progress {{
      height: 4px;
      background: var(--surface2);
      border-radius: 2px;
      margin-bottom: 18px;
      overflow: hidden;
    }}
    .quiz-bar {{
      height: 100%;
      width: 0%;
      background: var(--accent);
      transition: width 0.2s ease;
    }}

    .quiz-q-label {{
      font-size: 12px;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--muted);
      margin-bottom: 6px;
    }}

    .quiz-question {{
      font-size: clamp(22px, 5.5vw, 32px);
      font-weight: 800;
      line-height: 1.25;
      color: var(--ink);
      margin-bottom: 20px;
    }}

    .quiz-options {{
      display: flex;
      flex-direction: column;
      gap: 10px;
      margin-bottom: 18px;
    }}

    .opt-btn {{
      padding: 14px 16px;
      border-radius: 16px;
      border: 1px solid var(--line);
      background: var(--surface);
      color: var(--ink);
      font-family: inherit;
      font-size: 15px;
      font-weight: 600;
      text-align: left;
      cursor: pointer;
      transition: background 0.12s, border 0.12s;
    }}

    .opt-btn.correct {{
      background: var(--accent-soft);
      border-color: var(--accent);
      color: var(--accent);
      font-weight: 700;
    }}

    .opt-btn.wrong {{
      background: var(--bad-soft);
      border-color: var(--bad);
      color: var(--bad);
    }}

    .quiz-feedback {{
      padding: 14px;
      border-radius: 14px;
      background: var(--surface2);
      font-size: 14px;
      line-height: 1.5;
      margin-bottom: 16px;
      display: none;
    }}

    /* All list */
    .list-item {{
      padding: 12px 14px;
      border-bottom: 1px solid var(--line);
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }}
    .list-item:hover {{
      background: var(--surface2);
    }}
    .list-item .li-expr {{
      font-size: 15px;
      font-weight: 800;
      color: var(--ink);
    }}
    .list-item .li-mean {{
      font-size: 13.5px;
      color: var(--muted);
      text-align: right;
    }}

    /* Browse search */
    .search-input {{
      width: 100%;
      padding: 13px 16px;
      border-radius: 14px;
      border: 1px solid var(--line);
      background: var(--surface2);
      color: var(--ink);
      font-family: inherit;
      font-size: 15px;
      margin-bottom: 14px;
      outline: none;
    }}
    .search-input:focus {{
      border-color: var(--accent);
    }}

    /* Browse Dedicated View (Clean & Roomy) */
    .btn-back-link {{
      background: transparent;
      border: none;
      color: var(--accent);
      font-family: inherit;
      font-size: 14.5px;
      font-weight: 700;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 0;
      margin-top: 10px;
      margin-bottom: 12px;
      touch-action: manipulation;
      -webkit-user-select: none;
      user-select: none;
      transition: opacity 0.15s ease;
    }}

    .btn-back-link:active {{
      opacity: 0.7;
    }}

    .browse-title {{
      font-size: 32px;
      font-weight: 800;
      letter-spacing: -0.025em;
      color: var(--ink);
      margin: 0 0 10px;
      line-height: 1.2;
    }}

    .browse-desc {{
      font-size: 15px;
      line-height: 1.6;
      color: var(--muted);
      margin: 0 0 18px;
      font-weight: 500;
      word-break: keep-all;
    }}

    .search-box-wrap {{
      margin-top: 10px;
      margin-bottom: 12px;
    }}

    .browse-filter-row {{
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      margin-bottom: 14px;
    }}
    .browse-filter-chip {{
      appearance: none;
      border: 1px solid var(--line);
      background: var(--surface);
      color: var(--muted);
      border-radius: 999px;
      padding: 7px 14px;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
      user-select: none;
      touch-action: manipulation;
      transition: background 0.16s ease, color 0.16s ease, border-color 0.16s ease, transform 0.12s ease;
    }}
    .browse-filter-chip:active {{ transform: scale(0.96); }}
    .browse-filter-chip.active {{
      background: var(--accent);
      border-color: var(--accent);
      color: #fff;
    }}
    html[data-theme="dark"] .browse-filter-chip {{
      background: var(--surface2);
      border-color: rgba(255, 255, 255, 0.1);
    }}
    html[data-theme="dark"] .browse-filter-chip.active {{
      background: var(--accent);
      border-color: var(--accent);
      color: #0b1412;
    }}
    .browse-card .bc-like {{
      margin-left: auto;
      font-size: 14px;
      flex-shrink: 0;
    }}

    .search-input-roomy {{
      width: 100%;
      background: var(--surface);
      border: 2px solid var(--accent);
      border-radius: 14px;
      padding: 15px 18px;
      font-size: 16px;
      font-weight: 600;
      font-family: inherit;
      color: var(--ink);
      outline: none;
      touch-action: manipulation;
      transition: box-shadow 0.15s ease;
      -webkit-appearance: none;
    }}

    html[data-theme="dark"] .search-input-roomy {{
      background: var(--surface2);
    }}

    .search-input-roomy:focus {{
      box-shadow: 0 0 0 4px rgba(11, 143, 122, 0.22);
    }}

    .search-input-roomy::placeholder {{
      color: var(--muted);
      font-weight: 500;
    }}

    .browse-count-label {{
      font-size: 13.5px;
      font-weight: 700;
      color: var(--muted);
      margin-bottom: 12px;
      letter-spacing: -0.01em;
    }}

    .browse-card-list {{
      display: flex;
      flex-direction: column;
      gap: 12px;
      padding-bottom: 40px;
      width: 100%;
      max-width: 100%;
      min-width: 0;
      overflow-x: hidden;
    }}

    .browse-card {{
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: 16px;
      padding: 16px 18px;
      cursor: pointer;
      touch-action: pan-y;
      -webkit-user-select: none;
      user-select: none;
      min-width: 0;
      max-width: 100%;
      overflow: hidden;
      transition: transform 0.12s ease, border-color 0.15s ease, background 0.15s ease;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }}

    html[data-theme="dark"] .browse-card {{
      background: var(--surface2);
      border-color: rgba(255, 255, 255, 0.08);
    }}

    .browse-card:active {{
      transform: scale(0.985);
      border-color: var(--accent);
    }}

    .browse-card .bc-title {{
      font-size: 17.5px;
      font-weight: 800;
      color: var(--ink);
      line-height: 1.3;
      display: flex;
      align-items: baseline;
      gap: 8px;
      min-width: 0;
      max-width: 100%;
    }}
    .browse-card .bc-expr {{
      min-width: 0;
      overflow-wrap: anywhere;
      word-break: break-word;
    }}

    .browse-card .bc-num {{
      font-size: 15px;
      font-weight: 700;
      color: var(--muted);
      opacity: 0.85;
      flex-shrink: 0;
    }}

    .browse-card .bc-mean {{
      font-size: 14.5px;
      font-weight: 700;
      color: var(--accent);
      line-height: 1.4;
      margin-top: 2px;
      min-width: 0;
      overflow-wrap: anywhere;
      word-break: break-word;
    }}

    /* Reduced motion override */
    @media (prefers-reduced-motion: reduce) {{
      * {{
        animation-duration: 0.01ms !important;
        transition-duration: 0.01ms !important;
      }}
      .card-flipper {{
        transition: transform 0.1s linear !important;
      }}
    }}

    /* PWA Dancing Icon Splash Overlay */
    .pwa-splash {{
      position: fixed;
      inset: 0;
      z-index: 99999;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      background: #f6f7f9;
      transition: opacity 0.34s cubic-bezier(0.22, 1, 0.36, 1), transform 0.34s cubic-bezier(0.22, 1, 0.36, 1);
    }}
    html[data-theme="dark"] .pwa-splash {{
      background: #0f1218;
    }}
    @media (prefers-color-scheme: dark) {{
      :root:not([data-theme="light"]) .pwa-splash {{
        background: #0f1218;
      }}
    }}
    .pwa-splash.is-hidden {{
      opacity: 0;
      transform: scale(1.03);
      pointer-events: none;
    }}
    .pwa-splash-stage {{
      position: relative;
      width: 148px;
      height: 148px;
      display: flex;
      align-items: center;
      justify-content: center;
      margin-top: -2vh;
    }}
    .pwa-splash-ring {{
      position: absolute;
      width: 96px;
      height: 96px;
      border-radius: 26px;
      border: 2px solid rgba(11, 143, 122, 0.28);
      animation: pwaSplashRing 1.4s cubic-bezier(0.22, 1, 0.36, 1) infinite;
      pointer-events: none;
    }}
    .pwa-splash-ring.r2 {{
      animation-delay: 0.7s;
    }}
    @keyframes pwaSplashRing {{
      0% {{ transform: scale(0.95); opacity: 0.65; }}
      100% {{ transform: scale(1.65); opacity: 0; }}
    }}
    .pwa-splash-icon {{
      position: relative;
      z-index: 2;
      width: 96px;
      height: 96px;
      border-radius: 23px;
      box-shadow: 0 14px 32px rgba(11, 143, 122, 0.22);
      animation: pwaSplashDance 1.05s cubic-bezier(0.36, 0.07, 0.19, 0.97) infinite;
      transform-origin: center bottom;
      will-change: transform;
    }}
    @keyframes pwaSplashDance {{
      0%, 100% {{ transform: translate3d(0, 0, 0) scaleX(1.04) scaleY(0.96) rotate(0deg); }}
      22% {{ transform: translate3d(0, -14px, 0) scaleX(0.96) scaleY(1.06) rotate(-7deg); }}
      48% {{ transform: translate3d(0, 0, 0) scaleX(1.06) scaleY(0.94) rotate(0deg); }}
      72% {{ transform: translate3d(0, -11px, 0) scaleX(0.97) scaleY(1.05) rotate(7deg); }}
    }}
    .pwa-splash-title {{
      margin-top: 16px;
      font-size: 16px;
      font-weight: 800;
      letter-spacing: -0.02em;
      color: #161a22;
    }}
    html[data-theme="dark"] .pwa-splash-title {{
      color: #f1f5f9;
    }}
    @media (prefers-color-scheme: dark) {{
      :root:not([data-theme="light"]) .pwa-splash-title {{
        color: #f1f5f9;
      }}
    }}
    .pwa-splash-dots {{
      display: flex;
      gap: 6px;
      margin-top: 10px;
    }}
    .pwa-splash-dots span {{
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #0b8f7a;
      animation: pwaSplashDot 0.9s ease-in-out infinite;
    }}
    .pwa-splash-dots span:nth-child(2) {{ animation-delay: 0.15s; }}
    .pwa-splash-dots span:nth-child(3) {{ animation-delay: 0.30s; }}
    @keyframes pwaSplashDot {{
      0%, 80%, 100% {{ transform: scale(0.7); opacity: 0.35; }}
      40% {{ transform: scale(1.15); opacity: 1; }}
    }}
    @media (prefers-reduced-motion: reduce) {{
      .pwa-splash-icon {{
        animation: pwaSplashPulse 1.6s ease-in-out infinite;
      }}
      .pwa-splash-ring {{ display: none; }}
    }}
    @keyframes pwaSplashPulse {{
      0%, 100% {{ transform: scale(1); opacity: 0.95; }}
      50% {{ transform: scale(1.04); opacity: 1; }}
    }}
  </style>
</head>
<body>
  <div id="pwaSplash" class="pwa-splash" aria-hidden="true">
    <div class="pwa-splash-stage">
      <div class="pwa-splash-ring"></div>
      <div class="pwa-splash-ring r2"></div>
      <img class="pwa-splash-icon" src="icon-192.png" alt="Daily Express" width="96" height="96" />
    </div>
    <div class="pwa-splash-title">Daily Express</div>
    <div class="pwa-splash-dots"><span></span><span></span><span></span></div>
  </div>
  <script>
    window.__pwaSplashAt = Date.now();
    setTimeout(function() {{
      var el = document.getElementById('pwaSplash');
      if (el && !el.classList.contains('is-hidden')) {{
        el.classList.add('is-hidden');
        setTimeout(function() {{ if (el.parentNode) el.parentNode.removeChild(el); }}, 380);
      }}
    }}, 2800);
  </script>
  <div class="bg-thumb-layer" aria-hidden="true"></div>
  <div class="bg-glass-layer" aria-hidden="true"></div>
  <div class="wrap">
    <!-- Top bar -->
    <header class="topbar stagger-in">
      <div class="brand">
        <span id="brandLabel">Eng</span>
      </div>
      <div class="topbar-actions">
        <!-- Search popup trigger + likes filter pill (language scope chip lives inside the browse popup) -->
        <button type="button" class="hud-search-btn prj-btn-icon" id="hudSearchBtn" aria-label="검색" title="검색">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.2-3.2"/></svg>
        </button>
        <button type="button" class="hud-filter-chip" id="hudFilterLiked" title="좋아요 필터">❤️ 0</button>
        <!-- More Menu Button (other controls live inside #moreMenu) -->
        <button type="button" class="btn-more" id="moreBtn" aria-label="더보기 메뉴" aria-expanded="false">
          ··· <span id="moreText">더보기</span>
        </button>

        <!-- Dropdown Menu -->
        <div class="more-menu" id="moreMenu" role="menu">
          <!-- Deck Selector (SelectStudyLangToggleBtn: fill) -->
          <div class="menu-deck-box" id="menuDeckBox">
            <div class="menu-deck-title">
              <span id="deckSelectLabel">학습 언어 · Deck</span>
              <span id="deckActiveBadge" style="font-size:10px;padding:1px 6px;border-radius:6px;background:var(--accent-soft);color:var(--accent);font-weight:800;">EN</span>
            </div>
            <div id="menuStudyLangSlot"></div>
          </div>
          <button type="button" class="menu-item" id="menuQuiz">
            <span>퀴즈 · Quiz</span>
          </button>
          <button type="button" class="menu-item" id="menuWordCloud">
            <span style="display:inline-flex;align-items:center;gap:7px;"><img src="icon-192.png" alt="" width="18" height="18" style="border-radius:5px;flex-shrink:0;" />지식맵 · Knowledge Map</span>
          </button>
          <button type="button" class="menu-item" id="menuReview">
            <span id="menuReviewLabel">📊 학습 회고 · 월간 비교</span>
          </button>
          <button type="button" class="menu-item" id="menuFontSelect">
            <span>✍️ 글씨체 · <strong id="menuFontCurrent" style="color:var(--accent);">개구쟁이</strong></span>
          </button>
          <div class="menu-divider"></div>
          <button type="button" class="menu-item" id="menuThemeBtn" aria-pressed="false">
            <span id="menuThemeLabel">🎨 테마</span>
            <span class="menu-ctl-chip" id="menuThemeState">☀️ 라이트</span>
          </button>
          <div class="menu-ctl-row">
            <span class="menu-ctl-label" id="menuFontSizeLabel">🔠 글자 크기</span>
            <div class="menu-ctl-slot" id="menuFontSizeSlot"></div>
          </div>
          <div class="menu-ctl-row">
            <span class="menu-ctl-label" id="menuLangLabel">🌐 UI 언어</span>
            <div class="menu-lang-pills" id="menuLangPills" role="group" aria-label="UI Language">
              <button type="button" class="menu-lang-pill" data-lang="ko" aria-pressed="false">한</button>
              <button type="button" class="menu-lang-pill" data-lang="en" aria-pressed="false">En</button>
              <button type="button" class="menu-lang-pill" data-lang="ja" aria-pressed="false">日</button>
            </div>
          </div>
          <button type="button" class="menu-item" id="menuShareBtn">
            <span id="menuShareLabel">📤 공유하기</span>
          </button>
          <div class="menu-divider"></div>
          <button type="button" class="menu-item on" id="soundToggle" aria-pressed="true">
            <span id="soundLabel">♪ 종이 소리 켜짐 · Page sound on</span>
          </button>
          <button type="button" class="menu-item" id="downloadPdf">
            <span>↓ 자료 다운받기 (PDF)</span>
          </button>
          <button type="button" class="menu-item" id="resetSeen">
            <span id="resetSeenLabel">본 기록 초기화 · Reset seen</span>
          </button>
          <button type="button" class="menu-item" id="menuClearCache">
            <span id="menuClearCacheLabel">🧹 로컬캐시 초기화</span>
          </button>
          <div class="menu-divider"></div>
          <div class="menu-stat" id="menuStats">
            <span id="statSeen">0 / 0 seen</span> · <span id="statKnow">0 known</span><br />
            <span id="statQuiz">Quiz: not started</span>
          </div>
        </div>
      </div>
    </header>

    <!-- Flashcard View -->
    <div id="flashcardView">
      <main class="card-scene stagger-in" id="cardScene">
        <div class="card-flipper" id="cardFlipper" role="button" tabindex="0" aria-label="Flashcard. Tap to flip">
          <!-- Front -->
          <div class="face face-front" id="cardFront">
            <div class="card-top-actions card-top-actions-front no-flip">
              <button type="button" class="card-action-btn btn-like no-flip" id="btnLikeFront" aria-label="좋아요" aria-pressed="false">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
              </button>
              <button type="button" class="card-action-btn btn-know no-flip" id="btnKnowFront" aria-label="알아요" aria-pressed="false" title="알아요 / 배우는 중">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="m8.5 12.2 2.4 2.4 4.8-5"/></svg>
              </button>
              <button type="button" class="card-action-btn btn-shuffle no-flip" id="btnShuffleFront" aria-label="섞기" title="카드 섞기">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>
              </button>
            </div>
            <span class="tag-seen" id="tagSeen">SEEN</span>
            <div class="expr-reading" id="frontReading"></div>
            <div class="expr-main" id="frontExpr">What's the T?</div>
            <div class="front-listen-wrap no-flip">
              <button type="button" class="btn-listen no-flip" id="btnSpeakFront" aria-label="Listen expression">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
                  <path class="wave-1" d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
                  <path class="wave-2" d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>
                </svg>
                <span id="listenFrontLabel">듣기</span>
              </button>
            </div>
            <div class="hint" id="frontHint">탭하면 뜻이 보여요 · Tap to flip / 좌우로 쓸어 넘기기 · Swipe ← →</div>
            <div class="card-bottom-bar card-bottom-bar-front no-flip">
              <button type="button" class="prj-btn btn-card-back no-flip is-disabled" id="btnCardBackFront" aria-label="이전 본 카드로 뒤로 가기">← <span class="card-back-label">뒤로</span></button>
            </div>
          </div>
          <!-- Back -->
          <div class="face face-back" id="cardBack">
            <div class="card-top-actions card-top-actions-back no-flip">
              <button type="button" class="card-action-btn btn-like no-flip" id="btnLikeBack" aria-label="좋아요" aria-pressed="false">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>
              </button>
              <button type="button" class="card-action-btn btn-know no-flip" id="btnKnowBack" aria-label="알아요" aria-pressed="false" title="알아요 / 배우는 중">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="m8.5 12.2 2.4 2.4 4.8-5"/></svg>
              </button>
              <button type="button" class="card-action-btn btn-shuffle no-flip" id="btnShuffleBack" aria-label="섞기" title="카드 섞기">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="16 3 21 3 21 8"/><line x1="4" y1="20" x2="21" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" y1="15" x2="21" y2="21"/><line x1="4" y1="4" x2="9" y2="9"/></svg>
              </button>
            </div>
            <div class="back-scroll" id="backScroll">
            <div>
              <div class="expr-title" id="backExpr">What's the T?</div>
              <div class="expr-reading-back" id="backReading"></div>
              <div class="mean-en" id="backMeanEn">What's the gossip?</div>
              <div class="mean-ko kr" id="backMeanKo">무슨 소문 있어?</div>
            </div>
            <div>
              <div class="sub-heading" id="backWhyLabel">Why it means that · 왜?</div>
              <div class="body-text" id="backWhy">T = tea. “Spilling the tea” means sharing gossip — like 썰 풀다 in Korean.</div>
              <div class="example-box no-flip" id="exampleBox">
                <div class="example-header">
                  <div class="sub-heading" id="backExampleLabel">Example · 예문</div>
                  <button type="button" class="btn-listen no-flip" id="btnSpeakExample" aria-label="Listen example">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
                      <path class="wave-1" d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
                      <path class="wave-2" d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>
                    </svg>
                    <span id="listenExLabel">듣기</span>
                  </button>
                </div>
                <div class="body-text" id="backExample">“You saw Minji yesterday? Okay, what's the T?”</div>
                <div class="example-footer">
                  <button type="button" class="btn-copy-ex no-flip" id="btnCopyExample" title="예문 복사" aria-label="예문 복사">📋</button>
                </div>
              </div>
            </div>
            </div>
            <div class="similar-box no-flip" id="backSimilarBox">
              <div class="sub-heading" id="backSimilarLabel">✨ 비슷한 표현 · Similar</div>
              <div class="similar-chips" id="backSimilarChips"></div>
            </div>
            <div class="card-bottom-bar card-bottom-bar-back no-flip">
              <button type="button" class="prj-btn btn-card-back no-flip is-disabled" id="btnCardBackBack" aria-label="이전 본 카드로 뒤로 가기">← <span class="card-back-label">뒤로</span></button>
              <div class="card-source-footer" id="backSource"></div>
            </div>
          </div>
        </div>
      </main>

      <!-- Common Bottom Dock -->
      <footer class="bottom-dock stagger-in">
        <div class="dock-row">
          <button type="button" class="btn-arrow" id="btnPrev" aria-label="이전 카드 (Previous Card)">‹</button>
          <span id="dockStudyLangSlot" style="display:contents;"></span>
          <button type="button" class="btn-primary" id="primaryBtn">
            <span class="pb-fit" id="primaryBtnFit"><span class="kr" id="primaryBtnKr">👀 뜻 보기</span><span id="primaryBtnSep" aria-hidden="true"></span><span id="primaryBtnEn"></span></span>
          </button>
          <button type="button" class="btn-dock-sub" id="dockListenBtn" aria-label="듣기" title="듣기">
            <svg class="speaker-svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon>
              <path class="wave-1" d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
              <path class="wave-2" d="M19.07 4.93a10 10 0 0 1 0 14.14"></path>
            </svg>
          </button>
          <button type="button" class="btn-dock-copy" id="dockCopyBtn" title="복사" aria-label="복사">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="9" y="9" width="13" height="13" rx="2.5" ry="2.5"></rect>
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
            </svg>
          </button>
          <button type="button" class="btn-arrow" id="btnNext" aria-label="다음 카드 (Next Card)">›</button>
        </div>
        <div class="dock-meta">
          <span class="counter" id="cardPos">— / —</span>
          <span>·</span>
          <span class="swipe-hint" id="swipeHint">좌우로 쓸어 넘기기 · Swipe ← →</span>
        </div>
      </footer>
    </div>

    <!-- Browse Dedicated View (Clean & Roomy, replaces modal sheet) -->
    <div id="browseView" style="display: none;">
      <button type="button" class="btn-back-link" id="btnBackToCards">
        ‹ 플래시카드로 돌아가기 · Back to flashcards
      </button>
      <h1 class="browse-title" id="browseHeading">찾아보기</h1>
      <p class="browse-desc kr" id="browseDesc">
        그게 뭐였더라... 아리까리할 때, 기억나는 연관 단어로 찾아보세요.<br />
        예: 긴장 · 곤란 · 비밀 · nervous
      </p>
      <div class="search-box-wrap">
        <input type="text" class="search-input-roomy" id="browseInput" placeholder="연관 단어로 검색 · Search" autocomplete="off" autocapitalize="none" />
      </div>
      <div class="browse-filter-row" id="browseFilterRow">
        <button type="button" class="browse-filter-chip active" id="filterAllBtn" data-filter="all">전체</button>
        <button type="button" class="browse-filter-chip" id="filterLikedBtn" data-filter="liked">❤️ 좋아요 (0)</button>
      </div>
      <div class="browse-count-label" id="browseCountLabel">
        전체 · All expressions
      </div>
      <div class="browse-card-list" id="browseResults"></div>
    </div>
  </div>

  <!-- WordCloud 3D Translucent Sphere Page -->
  <div id="wordCloudView" role="dialog" aria-modal="true" aria-label="지식맵 Knowledge Map">
    <div class="wc-topbar">
      <button type="button" class="prj-btn wc-top-icon-btn" id="wcBackBtn" aria-label="돌아가기" title="돌아가기">←</button>
      <div class="wc-title" id="wcTitle" style="display:inline-flex;align-items:center;gap:6px;"><img src="icon-192.png" alt="" width="20" height="20" style="border-radius:6px;flex-shrink:0;box-shadow:0 2px 6px rgba(11,143,122,0.18);" /><span>지식맵</span></div>
      <div class="wc-actions">
        <button type="button" class="prj-btn wc-top-icon-btn" id="wcScopeBtn" aria-label="언어 범위: 전체" title="언어 범위: 전체">🌐</button>
        <button type="button" class="prj-btn wc-top-icon-btn" id="wcRefreshBtn" aria-label="시점 초기화" title="시점 초기화">⟲</button>
      </div>
    </div>
    <div class="wc-filterbar">
      <div class="wc-search-box">
        <span aria-hidden="true" style="font-size:12px;opacity:0.7;">🔍</span>
        <input type="text" class="wc-search-input" id="wcSearchInput" placeholder="표현, 뜻 검색" autocomplete="off" autocapitalize="none" />
        <button type="button" class="wc-search-clear" id="wcSearchClear" aria-label="검색 지우기">✕</button>
      </div>
    </div>
    <div class="wc-stage" id="wcStage">
      <canvas id="wordCloudCanvas"></canvas>
      <div class="wc-zoom-pad">
        <button type="button" class="prj-btn wc-zoom-btn" id="wcZoomInBtn" aria-label="확대">+</button>
        <button type="button" class="prj-btn wc-zoom-btn" id="wcZoomOutBtn" aria-label="축소">−</button>
      </div>
      <div class="wc-popover" id="wcPopover">
        <div class="wc-pop-head">
          <div class="wc-pop-expr" id="wcPopExpr"></div>
          <button type="button" class="btn-close" id="wcPopCloseBtn" aria-label="닫기" style="width:26px;height:26px;font-size:13px;">✕</button>
        </div>
        <div class="wc-pop-reading" id="wcPopReading"></div>
        <div class="wc-pop-ko" id="wcPopKo"></div>
        <div class="wc-pop-en" id="wcPopEn"></div>
        <div class="wc-pop-links" id="wcPopLinks"></div>
        <div class="wc-pop-actions">
          <button type="button" class="prj-btn" id="wcPopListenBtn" style="padding:7px 12px;font-size:12.5px;border-radius:999px;">🔊 듣기</button>
          <button type="button" class="prj-btn prj-btn-primary" id="wcPopGoBtn" style="padding:7px 14px;font-size:12.5px;border-radius:999px;">카드로 가기 →</button>
        </div>
      </div>
      <div class="wc-hint-bar">
        <div class="wc-hint-pill" id="wcHintPill" role="group" aria-label="지식맵 표시 필터">
          <button type="button" class="prj-btn wc-legend-btn" id="wcLegendUnseenBtn" aria-pressed="false" title="미학습만 보기 · 다시 누르면 전체">🌹🌸 미학습</button>
          <button type="button" class="prj-btn wc-legend-btn" id="wcLegendSeenBtn" aria-pressed="false" title="본 것만 보기 · 다시 누르면 전체">🍎🍊 본 것</button>
          <span class="wc-hint-drag" id="wcHintDrag">드래그·줌</span>
        </div>
      </div>
    </div>
  </div>

  <!-- Browse Bottom Sheet (Triggered from HUD 2nd row) -->
  <div class="sheet-overlay" id="browseSheetOverlay">
    <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="browseSheetTitle">
      <div class="sheet-header">
        <div class="sheet-title" id="browseSheetTitle">찾아보기</div>
        <button type="button" class="btn-close" id="browseSheetCloseBtn">✕</button>
      </div>
      <div class="search-box-wrap" style="margin-top:0;">
        <input type="text" class="search-input-roomy" id="sheetBrowseInput" placeholder="연관 단어로 검색 · Search" autocomplete="off" autocapitalize="none" />
      </div>
      <div class="browse-filter-row" id="sheetBrowseFilterRow">
        <button type="button" class="browse-filter-chip active" id="sheetDeckCycleBtn" title="조회 언어 순환">🌐 ALL</button>
        <button type="button" class="browse-filter-chip" id="sheetFilterLikedBtn" data-filter="liked">❤️ 좋아요 (0)</button>
      </div>
      <div class="browse-count-label" id="sheetBrowseCountLabel">전체 · All expressions</div>
      <div class="sheet-body" style="padding: 0 2px;">
        <div class="browse-card-list" id="sheetBrowseResults"></div>
      </div>
    </div>
  </div>

  <!-- Quiz Sheet -->
  <div class="sheet-overlay" id="quizSheet">
    <div class="sheet">
      <div class="sheet-header">
        <div class="sheet-title" id="quizTitle">Quick Quiz</div>
        <button type="button" class="btn-close" id="quizCloseBtn">✕</button>
      </div>
      <div class="sheet-body" id="quizBody">
        <!-- Injected via JS -->
      </div>
    </div>
  </div>

  <!-- All List Sheet -->
  <div class="sheet-overlay" id="listSheet">
    <div class="sheet">
      <div class="sheet-header">
        <div class="sheet-title" id="listTitle">전체 표현 · All</div>
        <button type="button" class="btn-close" id="listCloseBtn">✕</button>
      </div>
      <div class="sheet-body" id="listBody">
        <!-- Injected via JS -->
      </div>
    </div>
  </div>

  <!-- Study Review · Monthly Comparison & Yearly Review Card Modal -->
  <div class="sheet-overlay" id="reviewModal">
    <div class="sheet review-sheet" role="dialog" aria-modal="true" aria-labelledby="reviewTitle">
      <div class="sheet-header">
        <div class="sheet-title" id="reviewTitle">📊 학습 회고</div>
        <button type="button" class="btn-close" id="reviewCloseBtn">✕</button>
      </div>
      <div class="sheet-body review-body" id="reviewBody">
        <div class="review-year-nav">
          <button type="button" class="prj-btn review-year-btn" id="reviewYearPrev" aria-label="이전 해">‹</button>
          <div class="review-year-label" id="reviewYearLabel">2026</div>
          <button type="button" class="prj-btn review-year-btn" id="reviewYearNext" aria-label="다음 해">›</button>
        </div>
        <div class="review-empty" id="reviewEmpty" style="display:none;">
          <div class="review-empty-emoji">🌱</div>
          <div class="review-empty-title" id="reviewEmptyTitle">이 해에는 아직 기록이 없어요</div>
          <div class="review-empty-hint" id="reviewEmptyHint">카드를 넘기고 퀴즈를 풀면 여기에 쌓여요</div>
        </div>
        <section class="review-card">
          <div class="review-card-head">
            <div class="review-card-title" id="reviewCompareTitle">이번 달 vs 지난 달</div>
            <div class="review-card-sub" id="reviewCompareSub"></div>
          </div>
          <div class="review-compare-grid" id="reviewCompareGrid"></div>
        </section>
        <section class="review-card">
          <div class="review-card-head">
            <div class="review-card-title" id="reviewChartTitle">월별 학습 활동</div>
            <div class="review-card-sub" id="reviewChartSub"></div>
          </div>
          <div class="review-chart" id="reviewChart" role="group" aria-label="월별 학습 활동 막대 그래프"></div>
          <div class="review-chart-hint" id="reviewChartHint"></div>
        </section>
        <section class="review-card">
          <div class="review-card-head">
            <div class="review-card-title" id="reviewSummaryTitle">연간 요약</div>
            <div class="review-card-sub" id="reviewSummarySub"></div>
          </div>
          <div class="review-summary-grid" id="reviewSummaryGrid"></div>
        </section>
        <section class="review-card">
          <div class="review-card-head">
            <div class="review-card-title" id="reviewShareTitle">✨ 연간 회고 카드</div>
          </div>
          <button type="button" class="prj-btn prj-btn-primary review-card-create" id="reviewCardCreate">✨ 연간 회고 카드 만들기</button>
          <div class="review-card-preview-wrap" id="reviewCardPreviewWrap">
            <img class="review-card-preview" id="reviewCardPreview" alt="연간 회고 카드 미리보기" />
            <div class="review-card-actions">
              <button type="button" class="prj-btn prj-btn-primary" id="reviewCardShare">공유하기</button>
              <button type="button" class="prj-btn" id="reviewCardSave">PNG 저장</button>
            </div>
          </div>
        </section>
      </div>
    </div>
  </div>

  <div class="share-toast" id="shareToast" role="status" aria-live="polite"></div>

  <!-- Firebase Storage MP3 영구 캐시(de_audio_cache_v1) + Firestore expressions 데이터 캐시 -->
  <script src="assets/firebase-media-cache.js"></script>
  <script src="assets/firebase-data-cache.js"></script>

  <script>
    let DATA = {data_json};
    let BROWSE_KEYWORDS = {keywords_json};

    // State
    let currentLang = 'ko'; // 'ko' | 'en' | 'ja'

    const UI_I18N = {{
      ko: {{
        shareTitle: '공유하기',
        shareAria: '공유 링크 복사',
        shareInvite: '요즘 짬짬이 보기 좋은 다국어 표현 카드예요 ☕️\\n하루 한두 개씩 가볍게 넘겨보고 원어민 발음으로 바로 들어볼 수 있어서, 이동할 때나 잠깐 쉬는 시간에 딱 좋더라고요.\\n\\nhttps://githubjoshuapark.github.io/DailyEnglishExpress/',
        shareCopied: '초대 문구와 링크를 복사했어요! 바로 붙여넣기 하세요 💚',
        shareFailed: '복사에 실패했어요. 주소를 직접 복사해 주세요.',
        menuCards: '플래시카드 · Flashcards',
        menuQuiz: '퀴즈 · Quiz',
        menuBrowse: '찾아보기 · Browse',
        listenBtn: '▶ 듣기 · Listen',
        markKnow: '✓ 알아요 · I know this',
        markLearn: '아직 배우는 중 · Still learning',
        shuffleBtn: '⇄ 섞기 · Shuffle',
        downloadPdf: '↓ 자료 다운받기 (PDF)',
        resetSeen: '본 기록 초기화 · Reset seen',
        menuClearCache: '🧹 로컬캐시 초기화',
        cacheClearToast: '캐시를 비우고 새로고침합니다',
        seenUnit: 'seen',
        knownUnit: 'known',
        quizNotStarted: 'Quiz: not started',
        quizLabel: 'Quiz',
        comingSoonKr: '준비 중',
        comingSoonSub: 'Coming Soon',
        emptyList: '등록된 표현이 없습니다.',
        noResults: '검색 결과가 없어요.',
        quizTitle: 'Quick Quiz',
        quizQ0: 'What does this mean?',
        quizQ1: 'Which expression means this?',
        quizNext: 'Next question →',
        quizSeeScore: 'See my score →',
        quizCorrect: 'Correct! 잘했어요.',
        quizWrong: 'Not quite.',
        quizFinished: 'Quiz finished',
        quizMsg10: 'Perfect — 10 out of 10! 완벽해요. These are yours now.',
        quizMsg8: "Great work! Almost there — review the ones below once and they'll stick.",
        quizMsg5: 'Good start. Flip through the cards below, then try again.',
        quizMsg0: "No worries — that's what practice is for. Look at these cards, then play again.",
        quizReview: 'Review these',
        quizPlayAgain: 'Play again (다시 풀기)',
        quizBackCards: 'Back to flashcards',
        pdfEmpty: '다운로드할 표현이 아직 없어요.',
        pdfTitleEn: 'Daily Express — {{n}}가지 영어 표현',
        pdfTitleJa: 'Daily Express — {{n}}가지 일본어 표현',
        pdfSubtitle: 'Daily Express · 실전 회화 플래시카드 노트',
        pdfMeaningLabel: 'MEANING · 뜻',
        pdfWhyLabel: 'WHY IT MEANS THAT · 왜?',
        pdfExampleLabel: 'EXAMPLE · 예문',
        pdfPageOf: '페이지 {{p}} / {{total}}',
        pdfGenerating: 'PDF 생성 중이에요… 📄',
        pdfDone: 'PDF 파일이 준비됐어요! 📄',
        exampleCopyTitle: '예문 복사',
        exampleCopied: '예문을 복사했어요! 📋',
        exprCopyTitle: '표현 복사',
        exprCopied: '표현을 복사했어요! 📋',
        likeAdded: '좋아요에 추가했어요 ❤️',
        likeRemoved: '좋아요를 해제했어요',
        knownAdded: '알아요로 표시했어요 ✅',
        knownRemoved: '아직 배우는 중으로 돌렸어요',
        shuffledToast: '카드를 무작위로 섞었어요 🔀',
        browseFilterAll: '전체',
        browseFilterLiked: '❤️ 좋아요 ({{n}})',
        noLikedResults: '아직 좋아요한 표현이 없어요. 카드의 🤍 버튼을 눌러 보세요!',
        dockListen: '듣기',
        pdfCoverBadge: 'DAILY EXPRESS · MULTILINGUAL EDITION',
        pdfCoverDescEn: '일상 회화에서 자주 쓰이는 핵심 영어 표현과 예문을 한 권에 담았어요.',
        pdfCoverDescJa: '일상 회화와 원어민 관용구·필수 문형을 로마자 읽기와 함께 정리했어요.',
        pdfCoverCount: '수록 표현',
        pdfCoverPages: '전체 분량',
        pdfCoverDate: '생성 날짜',
        pdfTocTitle: '목차 · Contents',
        pdfTocSub: '표현을 찾고 오른쪽 페이지 번호로 바로 이동해 보세요.',
        leitnerKnownToast: 'Box {{box}} · {{days}}일 뒤 다시 복습해요! 🧠',
        leitnerLearnToast: 'Box 1 · 오늘 다시 복습 목록에 넣었어요! 🔁',
        dueUnit: '복습',
        menuReview: '📊 학습 회고 · 월간 비교',
        menuThemeLabel: '🎨 테마',
        menuThemeLight: '☀️ 라이트',
        menuThemeDark: '🌙 다크',
        menuFontSizeLabel: '🔠 글자 크기',
        menuLangLabel: '🌐 UI 언어',
        menuShareLabel: '📤 공유하기',
        reviewTitle: '📊 학습 회고',
        reviewPrevYearAria: '이전 해',
        reviewNextYearAria: '다음 해',
        reviewCompareNow: '이번 달 vs 지난 달',
        reviewComparePair: '{{a}} vs {{b}}',
        reviewYearMonth: '{{y}}년 {{m}}',
        reviewMetricSeen: '학습 표현',
        reviewMetricKnown: '암기',
        reviewMetricQuiz: '퀴즈',
        reviewMetricDays: '활동 일수',
        reviewPrevValue: '지난 달 {{n}}',
        reviewNoChange: '변화 없음',
        reviewChartTitle: '월별 학습 활동',
        reviewChartAria: '월별 학습 활동 막대 그래프',
        reviewChartTapHint: '막대를 눌러 그 달을 비교해 보세요',
        reviewSummaryTitle: '연간 요약',
        reviewTotalStudied: '학습한 표현',
        reviewMastered: '암기 완료',
        reviewMasteredSub: 'Box 3+ {{box}} · Known {{known}}',
        reviewLongestStreak: '최장 연속',
        reviewCurrentStreak: '현재 연속',
        reviewQuizCount: '퀴즈',
        reviewActiveDays: '활동 일수',
        reviewSeenSub: 'EN {{en}} · JP {{ja}}',
        reviewDayValue: '{{n}}일',
        reviewTimesValue: '{{n}}회',
        reviewCreateCard: '✨ 연간 회고 카드 만들기',
        reviewRegenerateCard: '✨ 카드 다시 만들기',
        reviewShare: '공유하기',
        reviewSavePng: 'PNG 저장',
        reviewPreviewAria: '연간 회고 카드 미리보기',
        reviewCardSaved: '연간 회고 카드를 PNG로 저장했어요 📥',
        reviewShareFallback: '공유 대신 PNG로 저장했어요 📥',
        reviewCardReady: '연간 회고 카드가 준비됐어요 ✨',
        reviewGenerating: '카드를 만드는 중… ✨',
        reviewEmptyTitle: '이 해에는 아직 기록이 없어요',
        reviewEmptyHint: '카드를 넘기고 퀴즈를 풀면 여기에 쌓여요',
        reviewCardFooter: 'Daily Express · 손 안의 짜투리 학습',
        reviewCardBadge: 'DAILY EXPRESS',
        reviewCardTitle: '{{year}} Daily Express 연간 회고',
        reviewCardSub: '연간 회고 · Year in Review',
        reviewShareSectionTitle: '✨ 연간 회고 카드',
        wcLegendUnseen: '🌹🌸 미학습',
        wcLegendUnseenJa: '🌸 일어 미학습',
        wcLegendUnseenEn: '🌹 영어 미학습',
        wcLegendUnseenMuted: '🥀 미학습',
        wcLegendSeen: '🍎🍊 본 것',
        wcLegendSeenJa: '🍊 일어 본 것',
        wcLegendSeenEn: '🍎 영어 본 것',
        wcLegendSeenMuted: '🍏 본 것',
        wcLegendUnseenTitle: '미학습만 보기 · 전체 → 일어 → 영어 → 전체 순환',
        wcLegendSeenTitle: '본 것만 보기 · 전체 → 일어 → 영어 → 전체 순환',
        wcLegendGroupAria: '지식맵 표시 필터',
        wcHintDrag: '드래그·줌',
        wcTitle: '지식맵',
        wcBack: '돌아가기',
        wcScopeAriaAll: '언어 범위: 전체',
        wcScopeAriaEn: '언어 범위: 영어',
        wcScopeAriaJa: '언어 범위: 일본어',
        wcSearchPlaceholder: '표현, 뜻 검색',
        wcSearchClearAria: '검색 지우기',
        wcZoomInAria: '확대',
        wcZoomOutAria: '축소',
        wcCloseAria: '닫기',
        wcRefreshTitle: '시점 초기화',
        wcPopListen: '🔊 듣기',
        wcPopGo: '카드로 가기 →',
        wcBadgeUnseenEn: '🌹 미학습',
        wcBadgeUnseenJa: '🌸 미학습',
        wcBadgeSeenEn: '🍎 본 것',
        wcBadgeSeenJa: '🍊 본 것'
      }}, 
      en: {{
        shareTitle: 'Share',
        shareAria: 'Copy share link',
        shareInvite: "Here's a cozy little Daily Express flashcard app I've been enjoying ☕️\\nFlip through everyday expressions, listen to native audio, and quiz yourself in seconds!\\n\\nhttps://githubjoshuapark.github.io/DailyEnglishExpress/",
        shareCopied: 'Copied warm invite & link! Ready to paste 💚',
        shareFailed: 'Copy failed. Please copy the URL.',
        menuCards: 'Flashcards',
        menuQuiz: 'Quiz',
        menuBrowse: 'Browse',
        listenBtn: '▶ Listen',
        markKnow: '✓ I know this',
        markLearn: 'Still learning',
        shuffleBtn: '⇄ Shuffle',
        downloadPdf: '↓ Download PDF',
        resetSeen: 'Reset seen',
        menuClearCache: '🧹 Clear App Cache',
        cacheClearToast: 'Clearing cache and reloading...',
        seenUnit: 'seen',
        knownUnit: 'known',
        quizNotStarted: 'Quiz: not started',
        quizLabel: 'Quiz',
        comingSoonKr: 'Coming',
        comingSoonSub: 'Soon',
        emptyList: 'No expressions yet.',
        noResults: 'No matching expressions found.',
        quizTitle: 'Quick Quiz',
        quizQ0: 'What does this mean?',
        quizQ1: 'Which expression means this?',
        quizNext: 'Next question →',
        quizSeeScore: 'See my score →',
        quizCorrect: 'Correct!',
        quizWrong: 'Not quite.',
        quizFinished: 'Quiz finished',
        quizMsg10: 'Perfect — 10 out of 10! These are yours now.',
        quizMsg8: "Great work! Almost there — review the ones below once and they'll stick.",
        quizMsg5: 'Good start. Flip through the cards below, then try again.',
        quizMsg0: "No worries — that's what practice is for. Look at these cards, then play again.",
        quizReview: 'Review these',
        quizPlayAgain: 'Play again',
        quizBackCards: 'Back to flashcards',
        pdfEmpty: 'No expressions to download yet.',
        pdfTitleEn: 'Daily Express — {{n}} Everyday English Expressions',
        pdfTitleJa: 'Daily Express — {{n}} Everyday Japanese Expressions',
        pdfSubtitle: 'Daily Express · Practical Flashcard Reference',
        pdfMeaningLabel: 'MEANING',
        pdfWhyLabel: 'WHY IT MEANS THAT',
        pdfExampleLabel: 'EXAMPLE',
        pdfPageOf: 'Page {{p}} of {{total}}',
        pdfGenerating: 'Generating PDF… 📄',
        pdfDone: 'PDF downloaded! 📄',
        exampleCopyTitle: 'Copy example',
        exampleCopied: 'Example copied! 📋',
        exprCopyTitle: 'Copy expression',
        exprCopied: 'Expression copied! 📋',
        likeAdded: 'Added to Favorites ❤️',
        likeRemoved: 'Removed from Favorites',
        knownAdded: 'Marked as known ✅',
        knownRemoved: 'Moved back to learning',
        shuffledToast: 'Cards shuffled 🔀',
        browseFilterAll: 'All',
        browseFilterLiked: '❤️ Favorites ({{n}})',
        noLikedResults: 'No favorites yet. Tap 🤍 on any card to save it!',
        dockListen: 'Listen',
        pdfCoverBadge: 'DAILY EXPRESS · MULTILINGUAL EDITION',
        pdfCoverDescEn: 'Curated everyday English expressions with meanings, nuances, and natural examples.',
        pdfCoverDescJa: 'Practical Japanese expressions, idioms, and daily patterns with romaji readings.',
        pdfCoverCount: 'Expressions',
        pdfCoverPages: 'Total Pages',
        pdfCoverDate: 'Generated',
        pdfTocTitle: 'Table of Contents',
        pdfTocSub: 'Browse all expressions and jump straight to the matching page.',
        leitnerKnownToast: 'Box {{box}} · Next review in {{days}}d! 🧠',
        leitnerLearnToast: 'Box 1 · Queued for today’s review! 🔁',
        dueUnit: 'due',
        menuReview: '📊 Study Review · Monthly',
        menuThemeLabel: '🎨 Theme',
        menuThemeLight: '☀️ Light',
        menuThemeDark: '🌙 Dark',
        menuFontSizeLabel: '🔠 Font Size',
        menuLangLabel: '🌐 UI Language',
        menuShareLabel: '📤 Share',
        reviewTitle: '📊 Study Review',
        reviewPrevYearAria: 'Previous year',
        reviewNextYearAria: 'Next year',
        reviewCompareNow: 'This Month vs Last Month',
        reviewComparePair: '{{a}} vs {{b}}',
        reviewYearMonth: '{{m}} {{y}}',
        reviewMetricSeen: 'Expressions',
        reviewMetricKnown: 'Mastered',
        reviewMetricQuiz: 'Quiz',
        reviewMetricDays: 'Active Days',
        reviewPrevValue: 'Last month {{n}}',
        reviewNoChange: 'No change',
        reviewChartTitle: 'Monthly Activity',
        reviewChartAria: 'Monthly activity bar chart',
        reviewChartTapHint: 'Tap a bar to compare that month',
        reviewSummaryTitle: 'Yearly Summary',
        reviewTotalStudied: 'Studied',
        reviewMastered: 'Mastered',
        reviewMasteredSub: 'Box 3+ {{box}} · Known {{known}}',
        reviewLongestStreak: 'Longest Streak',
        reviewCurrentStreak: 'Current Streak',
        reviewQuizCount: 'Quiz',
        reviewActiveDays: 'Active Days',
        reviewSeenSub: 'EN {{en}} · JP {{ja}}',
        reviewDayValue: '{{n}} days',
        reviewTimesValue: '{{n}}×',
        reviewCreateCard: '✨ Create Yearly Review Card',
        reviewRegenerateCard: '✨ Regenerate Card',
        reviewShare: 'Share',
        reviewSavePng: 'Save PNG',
        reviewPreviewAria: 'Yearly review card preview',
        reviewCardSaved: 'Yearly review card saved as PNG 📥',
        reviewShareFallback: 'Saved as PNG instead of sharing 📥',
        reviewCardReady: 'Your yearly review card is ready ✨',
        reviewGenerating: 'Creating card… ✨',
        reviewEmptyTitle: 'No activity recorded this year yet',
        reviewEmptyHint: 'Flip cards and take quizzes to fill this in',
        reviewCardFooter: 'Daily Express · 손 안의 짜투리 학습',
        reviewCardBadge: 'DAILY EXPRESS',
        reviewCardTitle: '{{year}} Daily Express Year in Review',
        reviewCardSub: 'A year of daily moments',
        reviewShareSectionTitle: '✨ Yearly Review Card',
        wcLegendUnseen: '🌹🌸 Unseen',
        wcLegendUnseenJa: '🌸 JP Unseen',
        wcLegendUnseenEn: '🌹 EN Unseen',
        wcLegendUnseenMuted: '🥀 Unseen',
        wcLegendSeen: '🍎🍊 Seen',
        wcLegendSeenJa: '🍊 JP Seen',
        wcLegendSeenEn: '🍎 EN Seen',
        wcLegendSeenMuted: '🍏 Seen',
        wcLegendUnseenTitle: 'Show unseen only · all → JP → EN → all',
        wcLegendSeenTitle: 'Show seen only · all → JP → EN → all',
        wcLegendGroupAria: 'Knowledge map filter',
        wcHintDrag: 'Drag·Zoom',
        wcTitle: 'Knowledge Map',
        wcBack: 'Back',
        wcScopeAriaAll: 'Language scope: All',
        wcScopeAriaEn: 'Language scope: English',
        wcScopeAriaJa: 'Language scope: Japanese',
        wcSearchPlaceholder: 'Search expression or meaning',
        wcSearchClearAria: 'Clear search',
        wcZoomInAria: 'Zoom in',
        wcZoomOutAria: 'Zoom out',
        wcCloseAria: 'Close',
        wcRefreshTitle: 'Reset view',
        wcPopListen: '🔊 Listen',
        wcPopGo: 'Open card →',
        wcBadgeUnseenEn: '🌹 Unseen',
        wcBadgeUnseenJa: '🌸 Unseen',
        wcBadgeSeenEn: '🍎 Seen',
        wcBadgeSeenJa: '🍊 Seen'
      }},
      ja: {{
        shareTitle: '共有',
        shareAria: '共有リンクをコピー',
        shareInvite: 'すきま時間にぴったりな表現フラッシュカードアプリです ☕️\\nネイティブ音声を聞きながらサクッと復習できるので、移動中にもおすすめですよ。\\n\\nhttps://githubjoshuapark.github.io/DailyEnglishExpress/',
        shareCopied: '紹介メッセージとリンクをコピーしました 💚',
        shareFailed: 'コピーに失敗しました。URLを直接コピーしてください。',
        menuCards: 'フラッシュカード',
        menuQuiz: 'クイズ',
        menuBrowse: '検索',
        listenBtn: '▶ 再生',
        markKnow: '✓ 覚えた',
        markLearn: 'まだ練習中',
        shuffleBtn: '⇄ シャッフル',
        downloadPdf: '↓ 資料ダウンロード (PDF)',
        resetSeen: '学習履歴をリセット',
        menuClearCache: '🧹 ローカルキャッシュ初期化',
        cacheClearToast: 'キャッシュを消去して再読み込みします',
        seenUnit: '閲覧',
        knownUnit: '習得',
        quizNotStarted: 'クイズ: 未受験',
        quizLabel: 'クイズ',
        comingSoonKr: '準備中',
        comingSoonSub: 'Coming Soon',
        emptyList: '登録された表現がありません。',
        noResults: '一致する表現が見つかりません。',
        quizTitle: 'クイッククイズ',
        quizQ0: 'この表現の意味は？',
        quizQ1: 'この意味に合う表現は？',
        quizNext: '次の問題 →',
        quizSeeScore: '結果を見る →',
        quizCorrect: '正解！よくできました。',
        quizWrong: 'おしい！',
        quizFinished: 'クイズ終了',
        quizMsg10: '満点！10問全問正解です。完璧ですね！',
        quizMsg8: '素晴らしいです！間違えた表現だけ軽く復習しましょう。',
        quizMsg5: 'いいスタートです。カードを見直してもう一度挑戦しましょう。',
        quizMsg0: '大丈夫、練習あるのみです！カードを確認して再挑戦しましょう。',
        quizReview: '復習リスト',
        quizPlayAgain: 'もう一度解く',
        quizBackCards: 'カードに戻る',
        pdfEmpty: 'ダウンロードできる表現がまだありません。',
        pdfTitleEn: 'Daily Express — 英語表現 {{n}}選',
        pdfTitleJa: 'Daily Express — 日本語表現 {{n}}選',
        pdfSubtitle: 'Daily Express · 実践フレーズ帳',
        pdfMeaningLabel: 'MEANING · 意味',
        pdfWhyLabel: 'WHY IT MEANS THAT · 解説',
        pdfExampleLabel: 'EXAMPLE · 例文',
        pdfPageOf: '{{p}} / {{total}} ページ',
        pdfGenerating: 'PDFを作成中… 📄',
        pdfDone: 'PDFをダウンロードしました！ 📄',
        exampleCopyTitle: '例文をコピー',
        exampleCopied: '例文をコピーしました！ 📋',
        exprCopyTitle: '表現をコピー',
        exprCopied: '表現をコピーしました！ 📋',
        likeAdded: 'お気に入りに追加しました ❤️',
        likeRemoved: 'お気に入りを解除しました',
        knownAdded: '覚えたに設定しました ✅',
        knownRemoved: '練習中に戻しました',
        shuffledToast: 'カードをシャッフルしました 🔀',
        browseFilterAll: 'すべて',
        browseFilterLiked: '❤️ お気に入り ({{n}})',
        noLikedResults: 'まだお気に入りがありません。カードの 🤍 を押してみてください！',
        dockListen: '再生',
        pdfCoverBadge: 'DAILY EXPRESS · MULTILINGUAL EDITION',
        pdfCoverDescEn: '日常会話でよく使う英語表現・イディオムを例文付きでまとめました。',
        pdfCoverDescJa: '日常会話・慣用句・基本文型をローマ字読み付きで整理したフレーズ帳です。',
        pdfCoverCount: '収録表現',
        pdfCoverPages: '総ページ数',
        pdfCoverDate: '作成日',
        pdfTocTitle: '目次 · Contents',
        pdfTocSub: '表現の一覧と右側のページ番号からすぐに見つけられます。',
        leitnerKnownToast: 'Box {{box}} · {{days}}日後に復習します！ 🧠',
        leitnerLearnToast: 'Box 1 · 今日の復習リストに追加しました！ 🔁',
        dueUnit: '復習',
        menuReview: '📊 学習振り返り · 月別比較',
        menuThemeLabel: '🎨 テーマ',
        menuThemeLight: '☀️ ライト',
        menuThemeDark: '🌙 ダーク',
        menuFontSizeLabel: '🔠 文字サイズ',
        menuLangLabel: '🌐 UI 言語',
        menuShareLabel: '📤 共有',
        reviewTitle: '📊 学習振り返り',
        reviewPrevYearAria: '前の年',
        reviewNextYearAria: '次の年',
        reviewCompareNow: '今月 vs 先月',
        reviewComparePair: '{{a}} vs {{b}}',
        reviewYearMonth: '{{y}}年{{m}}',
        reviewMetricSeen: '学習表現',
        reviewMetricKnown: '暗記',
        reviewMetricQuiz: 'クイズ',
        reviewMetricDays: '学習日数',
        reviewPrevValue: '先月 {{n}}',
        reviewNoChange: '変化なし',
        reviewChartTitle: '月別学習アクティビティ',
        reviewChartAria: '月別学習アクティビティの棒グラフ',
        reviewChartTapHint: '棒をタップしてその月を比較',
        reviewSummaryTitle: '年間サマリー',
        reviewTotalStudied: '学習した表現',
        reviewMastered: '暗記完了',
        reviewMasteredSub: 'Box 3+ {{box}} · Known {{known}}',
        reviewLongestStreak: '最長連続',
        reviewCurrentStreak: '現在の連続',
        reviewQuizCount: 'クイズ',
        reviewActiveDays: '学習日数',
        reviewSeenSub: 'EN {{en}} · JP {{ja}}',
        reviewDayValue: '{{n}}日',
        reviewTimesValue: '{{n}}回',
        reviewCreateCard: '✨ 年間振り返りカードを作る',
        reviewRegenerateCard: '✨ カードを作り直す',
        reviewShare: '共有する',
        reviewSavePng: 'PNG保存',
        reviewPreviewAria: '年間振り返りカードのプレビュー',
        reviewCardSaved: '年間振り返りカードをPNGで保存しました 📥',
        reviewShareFallback: '共有の代わりにPNGで保存しました 📥',
        reviewCardReady: '年間振り返りカードができました ✨',
        reviewGenerating: 'カードを作成中… ✨',
        reviewEmptyTitle: 'この年の記録はまだありません',
        reviewEmptyHint: 'カードをめくったりクイズに答えると記録されます',
        reviewCardFooter: 'Daily Express · 손 안의 짜투리 학습',
        reviewCardBadge: 'DAILY EXPRESS',
        reviewCardTitle: '{{year}} Daily Express 年間振り返り',
        reviewCardSub: '1年間の学習の記録',
        reviewShareSectionTitle: '✨ 年間振り返りカード',
        wcLegendUnseen: '🌹🌸 未学習',
        wcLegendUnseenJa: '🌸 日本語 未学習',
        wcLegendUnseenEn: '🌹 英語 未学習',
        wcLegendUnseenMuted: '🥀 未学習',
        wcLegendSeen: '🍎🍊 学習済み',
        wcLegendSeenJa: '🍊 日本語 学習済み',
        wcLegendSeenEn: '🍎 英語 学習済み',
        wcLegendSeenMuted: '🍏 学習済み',
        wcLegendUnseenTitle: '未学習のみ表示 · すべて → 日本語 → 英語 → すべて',
        wcLegendSeenTitle: '学習済みのみ表示 · すべて → 日本語 → 英語 → すべて',
        wcLegendGroupAria: '知識マップの表示フィルター',
        wcHintDrag: 'ドラッグ·ズーム',
        wcTitle: '知識マップ',
        wcBack: '戻る',
        wcScopeAriaAll: '言語範囲: すべて',
        wcScopeAriaEn: '言語範囲: 英語',
        wcScopeAriaJa: '言語範囲: 日本語',
        wcSearchPlaceholder: '表現・意味を検索',
        wcSearchClearAria: '検索をクリア',
        wcZoomInAria: '拡大',
        wcZoomOutAria: '縮小',
        wcCloseAria: '閉じる',
        wcRefreshTitle: '視点リセット',
        wcPopListen: '🔊 聴く',
        wcPopGo: 'カードへ →',
        wcBadgeUnseenEn: '🌹 未学習',
        wcBadgeUnseenJa: '🌸 未学習',
        wcBadgeSeenEn: '🍎 学習済み',
        wcBadgeSeenJa: '🍊 学習済み'
      }}
    }};

    function t(key) {{
      const pack = UI_I18N[currentLang] || UI_I18N.ko;
      return pack[key] !== undefined ? pack[key] : (UI_I18N.ko[key] || '');
    }}
    let order = []; // index order of DATA items
    let pos = 0; // current index in order
    let isFlipped = false;
    let knownSet = new Set(); // localStorage persisted indices
    let seenArray = []; // localStorage persisted indices
    let quizHistory = []; // localStorage persisted quiz results
    let leitnerMap = {{}}; // localStorage persisted Leitner box & nextDue per item.id
    const LEITNER_DAYS = [0, 1, 3, 7, 14];
    let soundEnabled = true;
    let currentDeck = 'en';

    function getDeckConfig(deck = currentDeck) {{
      if (deck === 'ja') {{
        return {{
          id: 'ja',
          flag: '🇯🇵',
          name: 'Jpn',
          fullNameKo: '일본어 표현',
          fullNameEn: 'Japanese Expressions',
          badge: 'JA',
          dataFile: 'data/jap_expressions.json',
          cacheKey: 'english-expressions-practice:ja:expressions-cache-v1',
          seenKey: 'english-expressions-practice:ja:seen',
          knownKey: 'english-expressions-practice:ja:known',
          quizKey: 'english-expressions-practice:ja:quiz-history',
          leitnerKey: 'english-expressions-practice:ja:leitner',
          likesKey: 'english-expressions-practice:ja:likes',
          audioPrefix: 'audio/ja/',
          idbKeyPrefix: 'ja:',
          ttsLang: 'ja-JP',
          emptyTitleKo: '🇯🇵 준비 중인 일본어 덱이에요',
          emptyTitleEn: '🇯🇵 Japanese Deck Coming Soon',
          emptyTitleJa: '🇯🇵 準備中の日本語デッキです',
          emptyDescKo: '곧 일본어 일상 표현이 업데이트될 예정이에요.',
          emptyDescEn: 'Japanese everyday expressions will be added soon.',
          emptyDescJa: 'まもなく日本語の日常表現が追加されます。'
        }};
      }}
      return {{
        id: 'en',
        flag: '🇺🇸',
        name: 'Eng',
        fullNameKo: '영어 이디엄',
        fullNameEn: 'Everyday English Idioms',
        badge: 'EN',
        dataFile: 'data/eng_expressions.json',
        cacheKey: 'english-expressions-practice:expressions-cache-v1',
        seenKey: 'english-expressions-practice:seen',
        knownKey: 'english-expressions-practice:known',
        quizKey: 'english-expressions-practice:quiz-history',
        leitnerKey: 'english-expressions-practice:en:leitner',
        likesKey: 'english-expressions-practice:en:likes',
        audioPrefix: 'audio/',
        idbKeyPrefix: '',
        ttsLang: 'en-US',
        emptyTitleKo: '등록된 표현이 없습니다',
        emptyTitleEn: 'No Expressions Available',
        emptyTitleJa: '登録された表現がありません',
        emptyDescKo: '표현 데이터를 불러오지 못했습니다.',
        emptyDescEn: 'Could not load expressions.',
        emptyDescJa: '表現データを読み込めませんでした。'
      }};
    }}

    function getSeenKey() {{ return getDeckConfig().seenKey; }}
    function getKnownKey() {{ return getDeckConfig().knownKey; }}
    function getQuizKey() {{ return getDeckConfig().quizKey; }}
    function getLeitnerKey() {{ return getDeckConfig().leitnerKey; }}
    function getLikesKey() {{ return getDeckConfig().likesKey; }}
    function getDataCacheKey() {{ return getDeckConfig().cacheKey; }}

    // LocalStorage keys
    const KEY_LANG = 'english-expressions-practice:lang';
    const KEY_SOUND = 'english-expressions-practice:page-sound';
    const KEY_SELECTED_DECK = 'daily-express:selected-deck';

    // Elements
    const cardFlipper = document.getElementById('cardFlipper');
    const frontExpr = document.getElementById('frontExpr');
    const frontReading = document.getElementById('frontReading');
    const tagSeen = document.getElementById('tagSeen');
    const backExpr = document.getElementById('backExpr');
    const backReading = document.getElementById('backReading');
    const menuStudyLangSlot = document.getElementById('menuStudyLangSlot');
    const dockStudyLangSlot = document.getElementById('dockStudyLangSlot');
    const deckActiveBadge = document.getElementById('deckActiveBadge');
    const backMeanEn = document.getElementById('backMeanEn');
    const backMeanKo = document.getElementById('backMeanKo');
    const backWhy = document.getElementById('backWhy');
    const backExample = document.getElementById('backExample');
    const cardPos = document.getElementById('cardPos');
    const primaryBtn = document.getElementById('primaryBtn');
    const primaryBtnKr = document.getElementById('primaryBtnKr');
    const primaryBtnEn = document.getElementById('primaryBtnEn');
    const primaryBtnSep = document.getElementById('primaryBtnSep');
    const dockListenBtn = document.getElementById('dockListenBtn');
    const dockListenLabel = document.getElementById('dockListenLabel');
    const dockCopyBtn = document.getElementById('dockCopyBtn');
    const btnPrev = document.getElementById('btnPrev');
    const btnNext = document.getElementById('btnNext');

    // Menu Elements
    const themeToggleBtn = document.getElementById('menuThemeBtn');
    const KEY_THEME = 'english-expressions-practice:theme';
    function updateThemeButtonUI(theme) {{
      const isDark = theme === 'dark';
      if (themeToggleBtn) {{
        themeToggleBtn.setAttribute('aria-pressed', isDark ? 'true' : 'false');
      }}
      const stateEl = document.getElementById('menuThemeState');
      if (stateEl) stateEl.textContent = t(isDark ? 'menuThemeDark' : 'menuThemeLight');
      const labelEl = document.getElementById('menuThemeLabel');
      if (labelEl) labelEl.textContent = t('menuThemeLabel');
    }}
    function applyTheme(theme) {{
      const next = theme === 'dark' ? 'dark' : 'light';
      document.documentElement.setAttribute('data-theme', next);
      updateThemeButtonUI(next);
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) metaTheme.setAttribute('content', next === 'dark' ? '#0f1218' : '#f6f7f9');
    }}
    (function initTheme() {{
      let saved = null;
      try {{ saved = localStorage.getItem(KEY_THEME); }} catch (_) {{}}
      if (saved === 'dark' || saved === 'light') {{
        applyTheme(saved);
      }} else {{
        const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
        applyTheme(prefersDark ? 'dark' : 'light');
      }}
    }})();
    if (themeToggleBtn) {{
      themeToggleBtn.addEventListener('click', () => {{
        const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
        const next = cur === 'dark' ? 'light' : 'dark';
        applyTheme(next);
        try {{ localStorage.setItem(KEY_THEME, next); }} catch (_) {{}}
        if (typeof playTap === 'function') playTap();
      }});
    }}

    const moreBtn = document.getElementById('moreBtn');
    const moreMenu = document.getElementById('moreMenu');
    const menuCards = document.getElementById('menuCards');
    const menuQuiz = document.getElementById('menuQuiz');
    const menuList = document.getElementById('menuList');
    const menuBrowse = document.getElementById('menuBrowse');
    const listenBtn = document.getElementById('listenBtn');
    const markKnow = document.getElementById('markKnow');
    const markLearn = document.getElementById('markLearn');
    const shuffleBtn = document.getElementById('shuffleBtn');
    const soundToggle = document.getElementById('soundToggle');
    const soundLabel = document.getElementById('soundLabel');
    const downloadPdf = document.getElementById('downloadPdf');
    const resetSeen = document.getElementById('resetSeen');
    const statSeen = document.getElementById('statSeen');
    const statKnow = document.getElementById('statKnow');
    const statQuiz = document.getElementById('statQuiz');

    // Views & Sheets
    const flashcardView = document.getElementById('flashcardView');
    const browseView = document.getElementById('browseView');
    const btnBackToCards = document.getElementById('btnBackToCards');
    const browseHeading = document.getElementById('browseHeading');
    const browseDesc = document.getElementById('browseDesc');
    const browseInput = document.getElementById('browseInput');
    const browseCountLabel = document.getElementById('browseCountLabel');
    const browseResults = document.getElementById('browseResults');
    const filterAllBtn = document.getElementById('filterAllBtn');
    const filterLikedBtn = document.getElementById('filterLikedBtn');
    const hudSearchBtn = document.getElementById('hudSearchBtn');
    const hudFilterLiked = document.getElementById('hudFilterLiked');
    const browseSheetOverlay = document.getElementById('browseSheetOverlay');
    const browseSheetTitle = document.getElementById('browseSheetTitle');
    const browseSheetCloseBtn = document.getElementById('browseSheetCloseBtn');
    const sheetBrowseInput = document.getElementById('sheetBrowseInput');
    const sheetDeckCycleBtn = document.getElementById('sheetDeckCycleBtn');
    const sheetFilterAllBtn = document.getElementById('sheetFilterAllBtn');
    const sheetFilterLikedBtn = document.getElementById('sheetFilterLikedBtn');
    const sheetBrowseCountLabel = document.getElementById('sheetBrowseCountLabel');
    const sheetBrowseResults = document.getElementById('sheetBrowseResults');
    const btnLikeFront = document.getElementById('btnLikeFront');
    const btnLikeBack = document.getElementById('btnLikeBack');
    const btnKnowFront = document.getElementById('btnKnowFront');
    const btnKnowBack = document.getElementById('btnKnowBack');
    const btnShuffleFront = document.getElementById('btnShuffleFront');
    const btnShuffleBack = document.getElementById('btnShuffleBack');
    const quizSheet = document.getElementById('quizSheet');
    const quizBody = document.getElementById('quizBody');
    const quizCloseBtn = document.getElementById('quizCloseBtn');
    const listSheet = document.getElementById('listSheet');
    const listBody = document.getElementById('listBody');
    const listCloseBtn = document.getElementById('listCloseBtn');

    // UI text references
    const moreText = document.getElementById('moreText');
    const frontHint = document.getElementById('frontHint');
    const swipeHint = document.getElementById('swipeHint');
    const backWhyLabel = document.getElementById('backWhyLabel');
    const backExampleLabel = document.getElementById('backExampleLabel');

    // --- Audio Synthesis (Web Audio Page Turn) ---
    let audioCtx = null;
    function getAudioContext() {{
      if (!audioCtx) {{
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (AudioContextClass) {{
          audioCtx = new AudioContextClass();
        }}
      }}
      if (audioCtx && audioCtx.state === 'suspended') {{
        audioCtx.resume();
      }}
      return audioCtx;
    }}

    function unlockAudio() {{
      const ctx = getAudioContext();
      if (ctx && ctx.state === 'suspended') {{
        ctx.resume();
      }}
    }}
    ['pointerdown', 'touchend', 'click', 'keydown'].forEach(evt => {{
      document.addEventListener(evt, unlockAudio, {{ once: true, passive: true }});
    }});

    function playPageTurn(direction = 1) {{
      if (!soundEnabled) return;
      const ctx = getAudioContext();
      if (!ctx || ctx.state !== 'running') return;

      const duration = 0.27;
      const bufferSize = Math.floor(ctx.sampleRate * duration);
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const output = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {{
        output[i] = Math.random() * 2 - 1;
      }}

      const whiteNoise = ctx.createBufferSource();
      whiteNoise.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = direction > 0 ? 1200 : 950;
      filter.Q.value = 1.2;

      const gainNode = ctx.createGain();
      const now = ctx.currentTime;
      gainNode.gain.setValueAtTime(0.01, now);
      gainNode.gain.linearRampToValueAtTime(0.15, now + 0.08);
      gainNode.gain.exponentialRampToValueAtTime(0.001, now + duration);

      whiteNoise.connect(filter);
      filter.connect(gainNode);
      gainNode.connect(ctx.destination);

      whiteNoise.start(now);
      whiteNoise.stop(now + duration);
    }}

    // --- LocalStorage Seen Management (item.id based + lossless migration) ---
    function getItemId(item, fallbackIdx) {{
      if (item && item.id != null && String(item.id).trim() !== '') {{
        return String(item.id).trim();
      }}
      return String(fallbackIdx + 1).padStart(2, '0');
    }}

    function normalizeIdList(parsed) {{
      const validIds = new Set(DATA.map((it, idx) => getItemId(it, idx)));
      const out = [];
      const seenOut = new Set();
      let migrated = false;
      if (!Array.isArray(parsed)) return {{ list: out, migrated: false }};
      for (const v of parsed) {{
        let id = null;
        if (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v < DATA.length) {{
          id = getItemId(DATA[v], v);
          migrated = true;
        }} else if (typeof v === 'string') {{
          const trimmed = v.trim();
          if (validIds.has(trimmed)) id = trimmed;
        }}
        if (id && !seenOut.has(id)) {{
          seenOut.add(id);
          out.push(id);
        }}
      }}
      return {{ list: out, migrated }};
    }}

    // --- LocalStorage Likes Management (per-deck item.id) ---
    let likedSet = new Set();
    let browseFilter = 'all';
    let browseDeckScope = 'all'; // 'all' | 'en' | 'ja'
    const DECK_CYCLE_ORDER = ['all', 'en', 'ja'];
    const DECK_CYCLE_LABELS = {{ all: '🌐 ALL', en: '🇺🇸 EN', ja: '🇯🇵 JP' }};
    const DECK_ITEMS_CACHE = {{ en: [], ja: [] }};
    const DECK_LIKES_CACHE = {{ en: new Set(), ja: new Set() }};

    function getDeckLikesSet(deck) {{
      if (deck === currentDeck) return likedSet;
      return DECK_LIKES_CACHE[deck] || new Set();
    }}

    function syncAllDeckLikesFromStorage() {{
      ['en', 'ja'].forEach(d => {{
        try {{
          const key = getDeckConfig(d).likesKey;
          const raw = localStorage.getItem(key);
          const arr = raw ? JSON.parse(raw) : [];
          DECK_LIKES_CACHE[d] = new Set(Array.isArray(arr) ? arr.map(String) : []);
        }} catch (_) {{
          DECK_LIKES_CACHE[d] = new Set();
        }}
      }});
    }}

    function cycleBrowseDeckScope() {{
      const curIdx = DECK_CYCLE_ORDER.indexOf(browseDeckScope);
      browseDeckScope = DECK_CYCLE_ORDER[(curIdx + 1) % DECK_CYCLE_ORDER.length];
      updateBrowseFilterUI();
    }}

    function loadLikes() {{
      try {{
        const raw = localStorage.getItem(getLikesKey());
        const parsed = raw ? JSON.parse(raw) : [];
        const res = normalizeIdList(parsed);
        likedSet = new Set(res.list);
      }} catch (_) {{
        likedSet = new Set();
      }}
      updateBrowseFilterUI();
    }}

    function saveLikes() {{
      try {{
        localStorage.setItem(getLikesKey(), JSON.stringify(Array.from(likedSet)));
      }} catch (_) {{}}
    }}

    function updateLikeButtons(item) {{
      const itemId = item ? getItemId(item, order[pos] || 0) : null;
      const isLiked = !!(itemId && likedSet.has(itemId));
      const isKnown = !!(itemId && knownSet.has(itemId));
      [btnLikeFront, btnLikeBack].forEach(btn => {{
        if (!btn) return;
        btn.style.display = item ? 'inline-flex' : 'none';
        btn.classList.toggle('liked', isLiked);
        btn.setAttribute('aria-pressed', isLiked ? 'true' : 'false');
      }});
      [btnKnowFront, btnKnowBack].forEach(btn => {{
        if (!btn) return;
        btn.style.display = item ? 'inline-flex' : 'none';
        btn.classList.toggle('known', isKnown);
        btn.setAttribute('aria-pressed', isKnown ? 'true' : 'false');
      }});
      [btnShuffleFront, btnShuffleBack].forEach(btn => {{
        if (!btn) return;
        btn.style.display = item ? 'inline-flex' : 'none';
      }});
    }}

    function toggleCurrentKnow(e) {{
      if (e) e.stopPropagation();
      if (!order.length) return;
      const idx = order[pos];
      const item = DATA[idx];
      if (!item) return;
      const id = getItemId(item, idx);
      const willKnow = !knownSet.has(id);
      if (willKnow) {{ knownSet.add(id); bumpDailyLog('known', 1); }}
      else knownSet.delete(id);
      saveKnown();
      recordLeitner(idx, willKnow);
      updateLikeButtons(item);
      if (typeof playTap === 'function') playTap();
      showShareToast(t(willKnow ? 'knownAdded' : 'knownRemoved'));
    }}

    function shuffleDeckCards(e) {{
      if (e) e.stopPropagation();
      if (!order.length) return;
      const newOrder = [...order];
      for (let i = newOrder.length - 1; i > 0; i--) {{
        const j = Math.floor(Math.random() * (i + 1));
        [newOrder[i], newOrder[j]] = [newOrder[j], newOrder[i]];
      }}
      order = newOrder;
      pos = 0;
      renderCard(true);
      if (typeof playTap === 'function') playTap();
      showShareToast(t('shuffledToast'));
    }}

    function updateBrowseFilterUI() {{
      if (filterAllBtn) {{
        filterAllBtn.textContent = t('browseFilterAll');
        filterAllBtn.classList.toggle('active', browseFilter === 'all');
      }}
      if (filterLikedBtn) {{
        filterLikedBtn.textContent = t('browseFilterLiked').replace('{{n}}', String(likedSet.size));
        filterLikedBtn.classList.toggle('active', browseFilter === 'liked');
      }}
      if (sheetFilterAllBtn) {{
        sheetFilterAllBtn.textContent = t('browseFilterAll');
        sheetFilterAllBtn.classList.toggle('active', browseFilter === 'all');
      }}
      if (sheetFilterLikedBtn) {{
        sheetFilterLikedBtn.textContent = t('browseFilterLiked').replace('{{n}}', String(likedSet.size));
        sheetFilterLikedBtn.classList.toggle('active', browseFilter === 'liked');
      }}
      if (sheetDeckCycleBtn) {{
        sheetDeckCycleBtn.textContent = DECK_CYCLE_LABELS[browseDeckScope] || '🌐 ALL';
        sheetDeckCycleBtn.classList.toggle('active', true);
      }}
      if (hudFilterLiked) {{
        hudFilterLiked.textContent = `❤️ ${{likedSet.size}}`;
        hudFilterLiked.classList.toggle('active', browseFilter === 'liked');
      }}
    }}

    function toggleCurrentLike(e) {{
      if (e) e.stopPropagation();
      if (!DATA.length || !order.length) return;
      const dataIdx = order[pos];
      const item = DATA[dataIdx];
      if (!item) return;
      const id = getItemId(item, dataIdx);
      const willLike = !likedSet.has(id);
      if (willLike) likedSet.add(id);
      else likedSet.delete(id);
      saveLikes();
      updateLikeButtons(item);
      updateBrowseFilterUI();
      if (typeof playTap === 'function') playTap();
      showShareToast(t(willLike ? 'likeAdded' : 'likeRemoved'));
      if (browseView && browseView.style.display !== 'none') {{
        searchBrowse(browseInput.value);
      }}
      if (browseSheetOverlay && browseSheetOverlay.classList.contains('open')) {{
        searchBrowseInSheet(sheetBrowseInput ? sheetBrowseInput.value : '');
      }}
    }}

    if (btnLikeFront) btnLikeFront.addEventListener('click', toggleCurrentLike);
    if (btnLikeBack) btnLikeBack.addEventListener('click', toggleCurrentLike);
    if (btnKnowFront) btnKnowFront.addEventListener('click', toggleCurrentKnow);
    if (btnKnowBack) btnKnowBack.addEventListener('click', toggleCurrentKnow);
    if (btnShuffleFront) btnShuffleFront.addEventListener('click', shuffleDeckCards);
    if (btnShuffleBack) btnShuffleBack.addEventListener('click', shuffleDeckCards);
    if (filterAllBtn) filterAllBtn.addEventListener('click', () => {{
      browseFilter = 'all';
      updateBrowseFilterUI();
      searchBrowse(browseInput.value);
    }});
    if (filterLikedBtn) filterLikedBtn.addEventListener('click', () => {{
      browseFilter = 'liked';
      updateBrowseFilterUI();
      searchBrowse(browseInput.value);
    }});
    if (sheetFilterLikedBtn) sheetFilterLikedBtn.addEventListener('click', () => {{
      browseFilter = browseFilter === 'liked' ? 'all' : 'liked';
      updateBrowseFilterUI();
      searchBrowseInSheet(sheetBrowseInput ? sheetBrowseInput.value : '');
    }});

    function loadSeen() {{
      try {{
        const raw = localStorage.getItem(getSeenKey());
        if (raw) {{
          const parsed = JSON.parse(raw);
          const res = normalizeIdList(parsed);
          seenArray = res.list;
          if (res.migrated) {{
            localStorage.setItem(getSeenKey(), JSON.stringify(seenArray));
          }}
        }} else {{
          seenArray = [];
        }}
      }} catch (e) {{
        seenArray = [];
      }}
    }}

    function saveSeen() {{
      try {{
        localStorage.setItem(getSeenKey(), JSON.stringify(seenArray));
      }} catch (e) {{}}
      updateStats();
    }}

    function markSeen(dataIndex) {{
      if (dataIndex < 0 || dataIndex >= DATA.length) return;
      const id = getItemId(DATA[dataIndex], dataIndex);
      if (!seenArray.includes(id)) {{
        seenArray.push(id);
        saveSeen();
        bumpDailyLog(currentDeck === 'ja' ? 'jaSeen' : 'enSeen', 1);
      }}
    }}

    // --- LocalStorage Known & Quiz History Management ---
    function loadKnown() {{
      try {{
        const raw = localStorage.getItem(getKnownKey());
        if (raw) {{
          const parsed = JSON.parse(raw);
          const res = normalizeIdList(parsed);
          knownSet = new Set(res.list);
          if (res.migrated) {{
            localStorage.setItem(getKnownKey(), JSON.stringify(res.list));
          }}
        }} else {{
          knownSet = new Set();
        }}
      }} catch (e) {{
        knownSet = new Set();
      }}
    }}

    function saveKnown() {{
      try {{
        localStorage.setItem(getKnownKey(), JSON.stringify(Array.from(knownSet)));
      }} catch (e) {{}}
      updateStats();
    }}

    function loadLeitner() {{
      try {{
        const raw = localStorage.getItem(getLeitnerKey());
        if (raw) {{
          const parsed = JSON.parse(raw);
          leitnerMap = (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) ? parsed : {{}};
        }} else {{
          leitnerMap = {{}};
        }}
      }} catch (e) {{
        leitnerMap = {{}};
      }}
    }}

    function saveLeitner() {{
      try {{
        localStorage.setItem(getLeitnerKey(), JSON.stringify(leitnerMap));
      }} catch (e) {{}}
      updateStats();
    }}

    function recordLeitner(dataIndex, isKnown) {{
      if (dataIndex < 0 || dataIndex >= DATA.length) return;
      const id = getItemId(DATA[dataIndex], dataIndex);
      const now = Date.now();
      const prev = leitnerMap[id] && typeof leitnerMap[id] === 'object' ? leitnerMap[id] : null;
      const curBox = prev && typeof prev.box === 'number' ? prev.box : 0;
      if (isKnown) {{
        const nextBox = curBox === 0 ? 1 : Math.min(4, curBox + 1);
        const days = LEITNER_DAYS[nextBox] || 1;
        leitnerMap[id] = {{ box: nextBox, nextDue: now + days * 86400000 }};
        saveLeitner();
        showToast(t('leitnerKnownToast').replace('{{box}}', String(nextBox)).replace('{{days}}', String(days)));
      }} else {{
        leitnerMap[id] = {{ box: 1, nextDue: now }};
        saveLeitner();
        showToast(t('leitnerLearnToast'));
      }}
    }}

    function getDueCount() {{
      const now = Date.now();
      let count = 0;
      for (let i = 0; i < DATA.length; i++) {{
        const id = getItemId(DATA[i], i);
        const entry = leitnerMap[id];
        if (entry && typeof entry.nextDue === 'number' && entry.nextDue <= now) {{
          count++;
        }}
      }}
      return count;
    }}

    function loadQuizHistory() {{
      try {{
        const raw = localStorage.getItem(getQuizKey());
        if (raw) {{
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed)) {{
            quizHistory = parsed;
            if (quizHistory.length > 0 && statQuiz) {{
              const last = quizHistory[0];
              if (last && typeof last.score === 'number') {{
                statQuiz.textContent = `${{t('quizLabel')}}: ${{last.score}} / ${{last.total || 10}}`;
              }}
            }} else if (statQuiz) {{
              statQuiz.textContent = t('quizNotStarted');
            }}
          }} else {{
            quizHistory = [];
            if (statQuiz) statQuiz.textContent = t('quizNotStarted');
          }}
        }} else {{
          quizHistory = [];
          if (statQuiz) statQuiz.textContent = t('quizNotStarted');
        }}
      }} catch (e) {{
        quizHistory = [];
        if (statQuiz) statQuiz.textContent = t('quizNotStarted');
      }}
    }}

    function saveQuizResult(score, mistakes) {{
      try {{
        const entry = {{
          date: new Date().toISOString(),
          score: score,
          total: 10,
          mistakes: (mistakes || []).map(m => ({{ id: m.id || '', e: m.e, k: m.k }}))
        }};
        quizHistory = [entry].concat(quizHistory).slice(0, 10);
        localStorage.setItem(getQuizKey(), JSON.stringify(quizHistory));
        bumpDailyLog('quiz', 1);
      }} catch (e) {{}}
    }}

    // --- Daily Activity Log (de_daily_log_v1) · Monthly Comparison & Yearly Review ---
    const DAILY_LOG_KEY = 'de_daily_log_v1';
    const REVIEW_MONTH_LABELS = {{
      ko: ['1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월'],
      en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
      ja: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月']
    }};
    let dailyLog = {{}};
    let reviewYear = new Date().getFullYear();
    let reviewMonth = null;
    let reviewCardDataUrl = '';
    let reviewCardBlob = null;

    function pad2Num(n) {{
      return n < 10 ? '0' + n : String(n);
    }}
    function getLocalDateKey(d) {{
      const dt = d || new Date();
      return dt.getFullYear() + '-' + pad2Num(dt.getMonth() + 1) + '-' + pad2Num(dt.getDate());
    }}
    function emptyDailyBucket() {{
      return {{ enSeen: 0, jaSeen: 0, known: 0, quiz: 0 }};
    }}
    function sanitizeDailyBucket(b) {{
      const out = emptyDailyBucket();
      if (b && typeof b === 'object') {{
        ['enSeen', 'jaSeen', 'known', 'quiz'].forEach(k => {{
          const v = Number(b[k]);
          out[k] = (isFinite(v) && v > 0) ? Math.floor(v) : 0;
        }});
      }}
      return out;
    }}
    function bucketTotal(b) {{
      if (!b) return 0;
      return (b.enSeen || 0) + (b.jaSeen || 0) + (b.known || 0) + (b.quiz || 0);
    }}
    function loadDailyLog() {{
      dailyLog = {{}};
      try {{
        const raw = localStorage.getItem(DAILY_LOG_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {{
          Object.keys(parsed).forEach(k => {{
            if (/^\\d{{4}}-\\d{{2}}-\\d{{2}}$/.test(k)) dailyLog[k] = sanitizeDailyBucket(parsed[k]);
          }});
        }}
      }} catch (_) {{
        dailyLog = {{}};
      }}
    }}
    function saveDailyLog() {{
      try {{
        localStorage.setItem(DAILY_LOG_KEY, JSON.stringify(dailyLog));
      }} catch (_) {{}}
    }}
    function readJsonArrayFromStorage(key) {{
      try {{
        const raw = localStorage.getItem(key);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
      }} catch (_) {{
        return [];
      }}
    }}
    function bumpDailyLog(field, delta) {{
      const step = typeof delta === 'number' ? delta : 1;
      const key = getLocalDateKey();
      const bucket = sanitizeDailyBucket(dailyLog[key]);
      bucket[field] = Math.max(0, (bucket[field] || 0) + step);
      dailyLog[key] = bucket;
      saveDailyLog();
    }}
    function backfillDailyLogIfNeeded() {{
      let raw = null;
      try {{ raw = localStorage.getItem(DAILY_LOG_KEY); }} catch (_) {{ raw = null; }}
      if (raw !== null) {{
        loadDailyLog();
        return;
      }}
      dailyLog = {{}};
      // 1) Import quiz completion dates from both decks' quizHistory -> quiz += 1 per attempt
      ['english-expressions-practice:quiz-history', 'english-expressions-practice:ja:quiz-history'].forEach(key => {{
        readJsonArrayFromStorage(key).forEach(entry => {{
          const d = entry && entry.date ? new Date(entry.date) : null;
          if (d && !isNaN(d.getTime())) {{
            const dk = getLocalDateKey(d);
            const bucket = sanitizeDailyBucket(dailyLog[dk]);
            bucket.quiz += 1;
            dailyLog[dk] = bucket;
          }}
        }});
      }});
      // 2) Seed today's baseline from existing seen/known arrays (en + ja)
      const enSeenArr = readJsonArrayFromStorage('english-expressions-practice:seen');
      const jaSeenArr = readJsonArrayFromStorage('english-expressions-practice:ja:seen');
      const enKnownArr = readJsonArrayFromStorage('english-expressions-practice:known');
      const jaKnownArr = readJsonArrayFromStorage('english-expressions-practice:ja:known');
      const todayKey = getLocalDateKey();
      const today = sanitizeDailyBucket(dailyLog[todayKey]);
      const anyProgress = enSeenArr.length + jaSeenArr.length + enKnownArr.length + jaKnownArr.length > 0;
      if (anyProgress && (today.enSeen + today.jaSeen + today.known) === 0) {{
        today.enSeen = enSeenArr.length;
        today.jaSeen = jaSeenArr.length;
        today.known = enKnownArr.length + jaKnownArr.length;
        dailyLog[todayKey] = today;
      }}
      saveDailyLog();
    }}
    function getMonthMetrics(year, month) {{
      const prefix = String(year) + '-' + pad2Num(month) + '-';
      const out = {{ enSeen: 0, jaSeen: 0, seen: 0, known: 0, quiz: 0, activeDays: 0, total: 0 }};
      Object.keys(dailyLog).forEach(k => {{
        if (!k.startsWith(prefix)) return;
        const b = sanitizeDailyBucket(dailyLog[k]);
        const tot = bucketTotal(b);
        if (tot <= 0) return;
        out.enSeen += b.enSeen;
        out.jaSeen += b.jaSeen;
        out.known += b.known;
        out.quiz += b.quiz;
        out.total += tot;
        out.activeDays += 1;
      }});
      out.seen = out.enSeen + out.jaSeen;
      return out;
    }}
    function computeLongestStreak(dateKeys) {{
      if (!dateKeys || !dateKeys.length) return 0;
      const sorted = Array.from(new Set(dateKeys)).sort();
      let longest = 0, cur = 0, prevTime = null;
      sorted.forEach(k => {{
        const parts = k.split('-').map(Number);
        const time = new Date(parts[0], parts[1] - 1, parts[2]).getTime();
        if (prevTime !== null) {{
          const diffDays = Math.round((time - prevTime) / 86400000);
          cur = diffDays === 1 ? cur + 1 : 1;
        }} else {{
          cur = 1;
        }}
        if (cur > longest) longest = cur;
        prevTime = time;
      }});
      return longest;
    }}
    function computeCurrentStreak() {{
      const active = new Set();
      Object.keys(dailyLog).forEach(k => {{
        if (bucketTotal(dailyLog[k]) > 0) active.add(k);
      }});
      const cursor = new Date();
      cursor.setHours(12, 0, 0, 0);
      if (!active.has(getLocalDateKey(cursor))) {{
        cursor.setDate(cursor.getDate() - 1);
        if (!active.has(getLocalDateKey(cursor))) return 0;
      }}
      let streak = 0;
      while (active.has(getLocalDateKey(cursor))) {{
        streak += 1;
        cursor.setDate(cursor.getDate() - 1);
      }}
      return streak;
    }}
    function getMasteredStats() {{
      let knownCount = 0, box3Plus = 0;
      const union = new Set();
      const decks = [
        {{ id: 'en', knownKey: 'english-expressions-practice:known', leitnerKey: 'english-expressions-practice:en:leitner' }},
        {{ id: 'ja', knownKey: 'english-expressions-practice:ja:known', leitnerKey: 'english-expressions-practice:ja:leitner' }}
      ];
      decks.forEach(d => {{
        const knownArr = readJsonArrayFromStorage(d.knownKey);
        knownCount += knownArr.length;
        knownArr.forEach(id => union.add(d.id + ':' + String(id)));
        let map = {{}};
        try {{ map = JSON.parse(localStorage.getItem(d.leitnerKey) || '{{}}') || {{}}; }} catch (_) {{ map = {{}}; }}
        Object.keys(map).forEach(id => {{
          const box = map[id] && typeof map[id].box === 'number' ? map[id].box : 0;
          if (box >= 3) {{
            box3Plus += 1;
            union.add(d.id + ':' + String(id));
          }}
        }});
      }});
      return {{ known: knownCount, box3Plus: box3Plus, mastered: union.size }};
    }}
    function getReviewYearOverview(year) {{
      const months = [];
      for (let m = 1; m <= 12; m++) months.push(getMonthMetrics(year, m));
      const totals = {{ enSeen: 0, jaSeen: 0, seen: 0, known: 0, quiz: 0, activeDays: 0, total: 0 }};
      months.forEach(mo => {{
        totals.enSeen += mo.enSeen;
        totals.jaSeen += mo.jaSeen;
        totals.seen += mo.seen;
        totals.known += mo.known;
        totals.quiz += mo.quiz;
        totals.activeDays += mo.activeDays;
        totals.total += mo.total;
      }});
      const activeDates = Object.keys(dailyLog).filter(k => k.startsWith(String(year) + '-') && bucketTotal(dailyLog[k]) > 0).sort();
      return {{
        year: year,
        months: months,
        totals: totals,
        activeDates: activeDates,
        longestStreak: computeLongestStreak(activeDates),
        currentStreak: computeCurrentStreak(),
        mastered: getMasteredStats()
      }};
    }}
    loadDailyLog();

    function priorityOrder() {{
      const now = Date.now();
      const seenSet = new Set(seenArray);
      const dueList = [];
      const unseen = [];
      const seen = [];
      for (let i = 0; i < DATA.length; i++) {{
        const id = getItemId(DATA[i], i);
        const entry = leitnerMap[id];
        if (entry && typeof entry.nextDue === 'number' && entry.nextDue <= now) {{
          dueList.push({{ idx: i, due: entry.nextDue }});
        }} else if (seenSet.has(id)) {{
          seen.push(i);
        }} else {{
          unseen.push(i);
        }}
      }}
      dueList.sort((a, b) => a.due - b.due);
      const due = dueList.map(d => d.idx);
      if (!due.length && (unseen.length === 0 || seen.length === 0)) {{
        return Array.from({{ length: DATA.length }}, (_, i) => i);
      }}
      return due.concat(unseen, seen);
    }}

    // --- Sound Setting ---
    function loadSoundSetting() {{
      try {{
        const saved = localStorage.getItem(KEY_SOUND);
        if (saved !== null) {{
          soundEnabled = saved === 'on';
        }}
      }} catch (e) {{
        soundEnabled = true;
      }}
      soundToggle.classList.toggle('on', soundEnabled);
      soundToggle.setAttribute('aria-pressed', soundEnabled ? 'true' : 'false');
      soundLabel.textContent = soundEnabled
        ? (currentLang === 'en' ? '♪ Page sound on' : (currentLang === 'ja' ? '♪ ページ音 オン' : '♪ 종이 소리 켜짐 · Page sound on'))
        : (currentLang === 'en' ? '♪ Page sound off' : (currentLang === 'ja' ? '♪ ページ音 オフ' : '♪ 종이 소리 꺼짐 · Page sound off'));
    }}

    // --- Render Card ---
    function renderCard(resetFlip = true) {{
      const cfg = getDeckConfig();
      if (!DATA.length || !order.length) {{
        isFlipped = false;
        cardFlipper.style.transform = '';
        cardFlipper.classList.remove('flipped');

        const title = currentLang === 'en' ? cfg.emptyTitleEn : (currentLang === 'ja' ? (cfg.emptyTitleJa || cfg.emptyTitleEn) : cfg.emptyTitleKo);
        const desc = currentLang === 'en' ? cfg.emptyDescEn : (currentLang === 'ja' ? (cfg.emptyDescJa || cfg.emptyDescEn) : cfg.emptyDescKo);

        frontExpr.textContent = title;
        frontExpr.style.fontSize = '24px';
        if (frontReading) frontReading.classList.remove('visible');
        tagSeen.classList.remove('visible');
        frontHint.textContent = desc;

        backExpr.textContent = title;
        if (backReading) backReading.classList.remove('visible');
        backMeanEn.textContent = cfg.emptyDescEn;
        backMeanKo.textContent = cfg.emptyDescKo;
        backWhy.textContent = '';
        backExample.textContent = '';
        const backSourceEmpty = document.getElementById('backSource');
        if (backSourceEmpty) {{
          backSourceEmpty.textContent = '';
          backSourceEmpty.classList.remove('visible');
        }}
        const backSimilarEmpty = document.getElementById('backSimilarBox');
        if (backSimilarEmpty) backSimilarEmpty.classList.remove('visible');

        cardPos.textContent = '0 / 0';
        primaryBtnKr.textContent = t('comingSoonKr');
        primaryBtnEn.textContent = t('comingSoonSub');
        if (primaryBtnSep) primaryBtnSep.textContent = ' · ';
        primaryBtn.setAttribute('disabled', 'true');
        primaryBtn.style.opacity = '0.45';
        primaryBtn.style.pointerEvents = 'none';
        btnPrev.style.opacity = '0.35';
        btnNext.style.opacity = '0.35';
        if (dockListenBtn) {{
          dockListenBtn.setAttribute('disabled', 'true');
          dockListenBtn.style.opacity = '0.35';
          dockListenBtn.style.pointerEvents = 'none';
        }}
        if (dockCopyBtn) {{
          dockCopyBtn.setAttribute('disabled', 'true');
          dockCopyBtn.style.opacity = '0.35';
          dockCopyBtn.style.pointerEvents = 'none';
        }}
        btnSpeakFront.style.display = 'none';
        btnSpeakExample.style.display = 'none';
        updateLikeButtons(null);
        return;
      }}

      primaryBtn.removeAttribute('disabled');
      primaryBtn.style.opacity = '';
      primaryBtn.style.pointerEvents = '';
      btnPrev.style.opacity = '';
      btnNext.style.opacity = '';
      if (dockListenBtn) {{
        dockListenBtn.removeAttribute('disabled');
        dockListenBtn.style.opacity = '';
        dockListenBtn.style.pointerEvents = '';
      }}
      if (dockCopyBtn) {{
        dockCopyBtn.removeAttribute('disabled');
        dockCopyBtn.style.opacity = '';
        dockCopyBtn.style.pointerEvents = '';
      }}
      btnSpeakFront.style.display = '';
      btnSpeakExample.style.display = '';
      frontExpr.style.fontSize = '';

      if (resetFlip) isFlipped = false;
      cardFlipper.style.transform = '';
      cardFlipper.classList.toggle('flipped', isFlipped);

      const dataIdx = order[pos];
      const item = DATA[dataIdx];

      // Reset inline styles & apply Japanese line-break / length-adaptive sizing
      frontExpr.style.fontSize = '';
      frontExpr.removeAttribute('data-pkl-fs-base');
      const isJaItem = cfg.id === 'ja' || /[\u3040-\u30ff\u4e00-\u9faf]/.test(item.e || '');
      const exprLen = (item.e || '').length;
      frontExpr.classList.toggle('is-ja', isJaItem);
      frontExpr.classList.toggle('len-md', isJaItem && exprLen >= 13 && exprLen < 22);
      frontExpr.classList.toggle('len-lg', isJaItem && exprLen >= 22);
      frontExpr.textContent = item.e;
      backExpr.textContent = item.e;
      updateLikeButtons(item);

      // Restore normal frontHint text (clear any leftover empty-deck message)
      if (frontHint) {{
        frontHint.textContent = getFrontHintText(currentLang);
      }}
      if (item.r) {{
        if (frontReading) {{
          frontReading.textContent = item.r;
          frontReading.classList.add('visible');
        }}
        if (backReading) {{
          backReading.textContent = item.r;
          backReading.classList.add('visible');
        }}
      }} else {{
        if (frontReading) frontReading.classList.remove('visible');
        if (backReading) backReading.classList.remove('visible');
      }}

      backMeanEn.textContent = item.m || '';
      backMeanKo.textContent = item.k || '';
      backWhy.textContent = item.w || '';
      backExample.textContent = item.x || '';
      const backSourceEl = document.getElementById('backSource');
      if (backSourceEl) {{
        const srcText = (item.source || '').trim() || 'Daily Express · Core';
        const srcPrefix = currentLang === 'en' ? 'Source' : (currentLang === 'ja' ? '出典' : '출처');
        backSourceEl.textContent = `${{srcPrefix}} · ${{srcText}}`;
        backSourceEl.classList.add('visible');
      }}
      renderSimilarChips(item);
      updateCardBackButtons();
      updateBackScrollHint();

      tagSeen.classList.toggle('visible', seenArray.includes(getItemId(item, dataIdx)));

      cardPos.textContent = `${{pos + 1}} / ${{DATA.length}}`;
      updatePrimary();

      // Step 24 rule: cards flipped to see back are marked seen
      if (isFlipped) {{
        markSeen(dataIdx);
      }}
      if (typeof prefetchCardAudio === 'function') {{
        prefetchCardAudio(pos);
      }}
    }}

    function updatePrimary() {{
      if (!isFlipped) {{
        if (currentLang === 'ja') {{
          primaryBtnKr.textContent = '👀 意味を見る';
        }} else if (currentLang === 'en') {{
          primaryBtnKr.textContent = '👀 Meaning';
        }} else {{
          primaryBtnKr.textContent = '👀 뜻 보기';
        }}
      }} else {{
        if (currentLang === 'ja') {{
          primaryBtnKr.textContent = '次へ';
        }} else if (currentLang === 'en') {{
          primaryBtnKr.textContent = 'Next';
        }} else {{
          primaryBtnKr.textContent = '다음';
        }}
      }}
      if (primaryBtnEn) primaryBtnEn.textContent = '';
      if (primaryBtnSep) primaryBtnSep.textContent = '';
      if (typeof fitPrimaryLabel === 'function') fitPrimaryLabel();
    }}

    function fitPrimaryLabel() {{
      const fit = document.getElementById('primaryBtnFit');
      if (!fit || !primaryBtn) return;
      fit.style.transform = '';
      const avail = primaryBtn.clientWidth - 20;
      const need = fit.scrollWidth;
      if (!avail || !need) return;
      if (need > avail) {{
        const s = Math.max(0.7, (avail / need) * 0.985);
        fit.style.transform = 'scale(' + s.toFixed(3) + ')';
      }}
    }}

    window.addEventListener('resize', fitPrimaryLabel);
    document.addEventListener('DOMContentLoaded', fitPrimaryLabel);
    if (window.ResizeObserver) {{
      const pbFitObserver = new ResizeObserver(() => fitPrimaryLabel());
      [primaryBtnKr, primaryBtnEn].forEach((el) => {{ if (el) pbFitObserver.observe(el); }});
    }}

    function flipCard() {{
      if (!DATA.length || !order.length) return;
      stopSpeaking();
      isFlipped = !isFlipped;
      cardFlipper.style.transform = '';
      cardFlipper.classList.toggle('flipped', isFlipped);
      updatePrimary();
      if (isFlipped) {{
        markSeen(order[pos]);
      }}
    }}

    let cardHistory = [];
    function updateCardBackButtons() {{
      const hasHist = cardHistory.length > 0;
      const lbl = currentLang === 'en' ? 'Back' : (currentLang === 'ja' ? '戻る' : '뒤로');
      ['btnCardBackFront', 'btnCardBackBack'].forEach((id) => {{
        const btn = document.getElementById(id);
        if (!btn) return;
        btn.classList.toggle('is-disabled', !hasHist);
        btn.disabled = !hasHist;
        const sp = btn.querySelector('.card-back-label');
        if (sp) sp.textContent = lbl;
      }});
    }}

    function pushCardHistory() {{
      if (!DATA.length || !order.length) return;
      const cur = DATA[order[pos]];
      if (!cur) return;
      const entry = {{ trackId: currentDeck, id: String(cur.id) }};
      const last = cardHistory[cardHistory.length - 1];
      if (last && last.trackId === entry.trackId && last.id === entry.id) return;
      cardHistory.push(entry);
      if (cardHistory.length > 40) cardHistory.shift();
      updateCardBackButtons();
    }}

    async function goBackCardHistory() {{
      if (!cardHistory.length) return;
      const prev = cardHistory.pop();
      updateCardBackButtons();
      await jumpToExpression(prev.trackId, prev.id, false);
    }}

    ['btnCardBackFront', 'btnCardBackBack'].forEach((id) => {{
      const btn = document.getElementById(id);
      if (btn) btn.addEventListener('click', (ev) => {{
        ev.stopPropagation();
        goBackCardHistory();
      }});
    }});

    function navigate(delta, playSound = 1) {{
      if (!DATA.length || !order.length) return;
      stopSpeaking();
      pushCardHistory();
      const oldPos = pos;
      pos = (pos + delta + order.length) % order.length;
      renderCard(true);
      if (playSound && soundEnabled) {{
        playPageTurn(delta);
      }}
    }}

    // --- Stats Update ---
    function updateStats() {{
      statSeen.textContent = `${{seenArray.length}} / ${{DATA.length}} ${{t('seenUnit')}}`;
      const dueCount = getDueCount();
      statKnow.textContent = dueCount > 0
        ? `${{knownSet.size}} ${{t('knownUnit')}} · ${{t('dueUnit')}} ${{dueCount}}`
        : `${{knownSet.size}} ${{t('knownUnit')}}`;
      if (statQuiz) {{
        if (quizHistory && quizHistory.length > 0 && typeof quizHistory[0].score === 'number') {{
          statQuiz.textContent = `${{t('quizLabel')}}: ${{quizHistory[0].score}} / ${{quizHistory[0].total || 10}}`;
        }} else {{
          statQuiz.textContent = t('quizNotStarted');
        }}
      }}
    }}

    // --- Swipe Navigation (Pointer Events + WAAPI) ---
    let pointerStartX = 0;
    let pointerStartY = 0;
    let isDragging = false;
    let isHorizontalSwipe = false;
    const SWIPE_THRESHOLD = 52;

    const cardScene = document.getElementById('cardScene');

    cardScene.addEventListener('pointerdown', (e) => {{
      if (e.target.closest('button')) return;
      pointerStartX = e.clientX;
      pointerStartY = e.clientY;
      isDragging = true;
      isHorizontalSwipe = false;
    }});

    cardScene.addEventListener('pointermove', (e) => {{
      if (!isDragging) return;
      const dx = e.clientX - pointerStartX;
      const dy = e.clientY - pointerStartY;

      if (!isHorizontalSwipe) {{
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {{
          isHorizontalSwipe = true;
        }} else if (Math.abs(dy) > 10) {{
          isDragging = false;
          return;
        }}
      }}

      if (isHorizontalSwipe) {{
        cardFlipper.style.transform = isFlipped
          ? `rotateY(180deg) translate3d(${{dx * 0.4}}px, 0, 0)`
          : `translate3d(${{dx * 0.4}}px, 0, 0)`;
      }}
    }});

    function endDrag(e) {{
      if (!isDragging) return;
      isDragging = false;
      const dx = e.clientX - pointerStartX;

      if (isHorizontalSwipe && Math.abs(dx) > SWIPE_THRESHOLD) {{
        const dir = dx < 0 ? 1 : -1;
        cardFlipper.style.transform = '';
        navigate(dir, 1);
      }} else {{
        // Spring back
        cardFlipper.animate([
          {{ transform: cardFlipper.style.transform }},
          {{ transform: isFlipped ? 'rotateY(180deg)' : 'none' }}
        ], {{
          duration: 180,
          easing: 'ease-out'
        }}).onfinish = () => {{
          cardFlipper.style.transform = isFlipped ? 'rotateY(180deg)' : '';
        }};
      }}
      isHorizontalSwipe = false;
    }}

    cardScene.addEventListener('pointerup', endDrag);
    cardScene.addEventListener('pointercancel', endDrag);

    // Click on card flipper (differentiate from drag and ignore .no-flip isolated zones)
    cardFlipper.addEventListener('click', (e) => {{
      if (e.target.closest('.no-flip')) return;
      if (Math.abs(e.clientX - pointerStartX) < 8) {{
        flipCard();
      }}
    }});

    // Keyboard support
    document.addEventListener('keydown', (e) => {{
      if (e.target.tagName === 'INPUT') return;
      if (e.key === 'ArrowRight') {{
        navigate(1, 1);
      }} else if (e.key === 'ArrowLeft') {{
        navigate(-1, 1);
      }} else if (e.key === ' ' || e.key === 'Enter') {{
        e.preventDefault();
        flipCard();
      }}
    }});

    // Button interactions
    primaryBtn.addEventListener('click', () => {{
      if (!isFlipped) {{
        flipCard();
      }} else {{
        navigate(1, 1);
      }}
    }});

    btnPrev.addEventListener('click', () => navigate(-1, 1));
    btnNext.addEventListener('click', () => navigate(1, 1));

    // --- Share Button inside More Menu (Copy warm invite + URL to clipboard) ---
    const shareBtn = document.getElementById('menuShareBtn');
    const shareToast = document.getElementById('shareToast');
    let toastTimer = null;

    function showShareToast(msg) {{
      if (!shareToast) return;
      shareToast.textContent = msg;
      shareToast.classList.add('show');
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {{
        shareToast.classList.remove('show');
      }}, 2600);
    }}

    // Generic status toast (PDF export and other non-share notices reuse the share toast)
    function showToast(msg) {{
      showShareToast(msg);
    }}

    async function copyTextSafe(text) {{
      if (navigator.clipboard && navigator.clipboard.writeText) {{
        try {{
          await navigator.clipboard.writeText(text);
          return true;
        }} catch (_) {{}}
      }}
      try {{
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, text.length);
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return ok;
      }} catch (_) {{
        return false;
      }}
    }}

    if (shareBtn) {{
      shareBtn.addEventListener('click', async () => {{
        moreMenu.classList.remove('open');
        moreBtn.setAttribute('aria-expanded', 'false');
        const copied = await copyTextSafe(t('shareInvite'));
        if (copied) {{
          showShareToast(t('shareCopied'));
        }} else {{
          showShareToast(t('shareFailed'));
        }}
      }});
    }}

    // --- More Menu ---
    moreBtn.addEventListener('click', (e) => {{
      e.stopPropagation();
      const isOpen = moreMenu.classList.toggle('open');
      moreBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    }});

    document.addEventListener('click', (e) => {{
      if (!moreMenu.contains(e.target) && e.target !== moreBtn) {{
        moreMenu.classList.remove('open');
        moreBtn.setAttribute('aria-expanded', 'false');
      }}
    }});

    if (menuCards) menuCards.addEventListener('click', () => {{
      moreMenu.classList.remove('open');
      openFlashcardView();
      renderCard(false);
    }});

    // Common SpeechSynthesis (Listen) helper
    const btnSpeakFront = document.getElementById('btnSpeakFront');
    const btnSpeakExample = document.getElementById('btnSpeakExample');
    const listenFrontLabel = document.getElementById('listenFrontLabel');
    const listenExLabel = document.getElementById('listenExLabel');
    let activeSpeakBtn = null;

    let activeAudio = null;
    let speakRequestSeq = 0;

    function stopSpeaking() {{
      speakRequestSeq++;
      if (activeAudio) {{
        try {{
          activeAudio.pause();
          activeAudio.currentTime = 0;
        }} catch (_) {{}}
        activeAudio = null;
      }}
      if ('speechSynthesis' in window) {{
        window.speechSynthesis.cancel();
      }}
      if (activeSpeakBtn) {{
        activeSpeakBtn.classList.remove('speaking');
        activeSpeakBtn = null;
      }}
    }}

    function pickBestEnglishVoice() {{
      if (!('speechSynthesis' in window) || !window.speechSynthesis.getVoices) return null;
      const voices = window.speechSynthesis.getVoices() || [];
      const enVoices = voices.filter(v => v.lang && v.lang.toLowerCase().startsWith('en'));
      if (!enVoices.length) return null;
      const score = (v) => {{
        const name = (v.name || '').toLowerCase();
        const lang = (v.lang || '').toLowerCase();
        let s = 0;
        if (lang.startsWith('en-us')) s += 40;
        if (name.includes('natural') || name.includes('neural') || name.includes('premium')) s += 50;
        if (name.includes('enhanced') || name.includes('siri') || name.includes('google us english')) s += 35;
        if (name.includes('ava') || name.includes('allison') || name.includes('samantha') || name.includes('daniel')) s += 20;
        if (v.localService === false) s += 10;
        return s;
      }};
      enVoices.sort((a, b) => score(b) - score(a));
      return enVoices[0];
    }}

    function pickBestJapaneseVoice() {{
      if (!('speechSynthesis' in window) || !window.speechSynthesis.getVoices) return null;
      const voices = window.speechSynthesis.getVoices() || [];
      const jaVoices = voices.filter(v => v.lang && v.lang.toLowerCase().startsWith('ja'));
      if (!jaVoices.length) return null;
      const score = (v) => {{
        const name = (v.name || '').toLowerCase();
        let s = 0;
        if (name.includes('natural') || name.includes('neural') || name.includes('premium')) s += 50;
        if (name.includes('kyoko') || name.includes('otoya') || name.includes('siri') || name.includes('haruka')) s += 30;
        if (v.localService === false) s += 10;
        return s;
      }};
      jaVoices.sort((a, b) => score(b) - score(a));
      return jaVoices[0];
    }}

    function speakFallbackTTS(rawText, btnEl) {{
      if (!('speechSynthesis' in window)) {{
        if (btnEl) btnEl.classList.remove('speaking');
        if (activeSpeakBtn === btnEl) activeSpeakBtn = null;
        return;
      }}
      let text = String(rawText || '').replace(/[“”"]/g, '').trim();
      if (currentDeck === 'en' && text === '86') text = 'eighty-six';
      if (!text) return;

      const cfg = getDeckConfig();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = cfg.ttsLang;
      if (cfg.id === 'ja') {{
        utter.rate = 0.95;
        const bestVoice = pickBestJapaneseVoice();
        if (bestVoice) utter.voice = bestVoice;
      }} else {{
        utter.rate = 0.94;
        const bestVoice = pickBestEnglishVoice();
        if (bestVoice) utter.voice = bestVoice;
      }}

      utter.onend = () => {{
        if (btnEl) btnEl.classList.remove('speaking');
        if (activeSpeakBtn === btnEl) activeSpeakBtn = null;
      }};
      utter.onerror = () => {{
        if (btnEl) btnEl.classList.remove('speaking');
        if (activeSpeakBtn === btnEl) activeSpeakBtn = null;
      }};
      setTimeout(() => {{
        window.speechSynthesis.speak(utter);
      }}, 20);
    }}

    // MP3 영구 캐시: IndexedDB `de_audio_cache_v1`(store `audio`, keyPath `path`)
    // 조회 순서(assets/firebase-media-cache.js · window.DeFirebaseMedia):
    //   1) IndexedDB 히트 → 즉시 재생(네트워크 0건)  2) Firebase Storage  3) GitHub Pages ./audio 폴백
    const audioBlobCache = new Map();
    const audioPendingCache = new Map();
    const failedAudioKeys = new Set();

    function audioRelPath(key) {{
      return getDeckConfig().audioPrefix + key + '.mp3';
    }}

    async function loadAudioIntoCache(key) {{
      if (!key) return null;
      const cfg = getDeckConfig();
      const cacheKey = cfg.id + ':' + key;
      if (failedAudioKeys.has(cacheKey)) return null;
      if (audioBlobCache.has(cacheKey)) return audioBlobCache.get(cacheKey);
      if (audioPendingCache.has(cacheKey)) return audioPendingCache.get(cacheKey);

      const relPath = audioRelPath(key);
      const task = (async () => {{
        try {{
          const media = window.DeFirebaseMedia || window.FirebaseMediaCache;
          if (!media || typeof media.resolve !== 'function') {{
            failedAudioKeys.add(cacheKey);
            return null;
          }}
          const res = await media.resolve(relPath);
          if (!res || !res.url) {{
            failedAudioKeys.add(cacheKey);
            return null;
          }}
          audioBlobCache.set(cacheKey, res.url);
          return res.url;
        }} catch (_) {{
          failedAudioKeys.add(cacheKey);
          return null;
        }} finally {{
          audioPendingCache.delete(cacheKey);
        }}
      }})();
      audioPendingCache.set(cacheKey, task);
      return task;
    }}

    function prefetchCardAudio(posIdx) {{
      if (!order.length) return;
      const targets = [posIdx];
      if (posIdx + 1 < order.length) targets.push(posIdx + 1);
      targets.forEach((p) => {{
        const it = DATA[order[p]];
        const prefix = (it && it.id) ? String(it.id) : String(order[p] + 1).padStart(2, '0');
        loadAudioIntoCache(prefix + '-e');
        loadAudioIntoCache(prefix + '-ex');
      }});
    }}

    function speakEnglish(rawText, btnEl, audioKey) {{
      if (btnEl && activeSpeakBtn === btnEl && btnEl.classList.contains('speaking')) {{
        stopSpeaking();
        return;
      }}
      stopSpeaking();
      const reqSeq = ++speakRequestSeq;
      if (btnEl) {{
        btnEl.classList.add('speaking');
        activeSpeakBtn = btnEl;
      }}
      const cfg = getDeckConfig();
      const cacheKey = cfg.id + ':' + audioKey;

      const startPlayback = (src) => {{
        if (reqSeq !== speakRequestSeq) return;
        try {{
          const audio = new Audio(src);
          activeAudio = audio;
          let fellBack = false;
          const triggerFallback = () => {{
            if (fellBack || activeAudio !== audio) return;
            fellBack = true;
            activeAudio = null;
            speakFallbackTTS(rawText, btnEl);
          }};
          audio.onended = () => {{
            if (activeAudio === audio) activeAudio = null;
            if (btnEl) btnEl.classList.remove('speaking');
            if (activeSpeakBtn === btnEl) activeSpeakBtn = null;
          }};
          audio.onerror = triggerFallback;
          const p = audio.play();
          if (p && typeof p.catch === 'function') {{
            p.catch(triggerFallback);
          }}
        }} catch (_) {{
          speakFallbackTTS(rawText, btnEl);
        }}
      }};

      if (audioKey && !failedAudioKeys.has(cacheKey)) {{
        const cachedSrc = audioBlobCache.get(cacheKey);
        if (cachedSrc) {{
          startPlayback(cachedSrc);
          return;
        }}
        loadAudioIntoCache(audioKey).then((src) => {{
          if (reqSeq !== speakRequestSeq) return;
          if (src) {{
            startPlayback(src);
          }} else {{
            speakFallbackTTS(rawText, btnEl);
          }}
        }});
        return;
      }}
      speakFallbackTTS(rawText, btnEl);
    }}

    function currentAudioPrefix() {{
      const item = DATA[order[pos]];
      return (item && item.id) ? String(item.id) : String(order[pos] + 1).padStart(2, '0');
    }}

    if (listenBtn) listenBtn.addEventListener('click', () => {{
      moreMenu.classList.remove('open');
      if (!DATA.length || !order.length) return;
      const item = DATA[order[pos]];
      if (!item) return;
      speakEnglish(item.e, null, currentAudioPrefix() + '-e');
    }});

    btnSpeakFront.addEventListener('click', (e) => {{
      e.stopPropagation();
      if (!DATA.length || !order.length) return;
      const item = DATA[order[pos]];
      if (!item) return;
      speakEnglish(item.e, btnSpeakFront, currentAudioPrefix() + '-e');
    }});

    btnSpeakExample.addEventListener('click', (e) => {{
      e.stopPropagation();
      if (!DATA.length || !order.length) return;
      const item = DATA[order[pos]];
      if (!item) return;
      speakEnglish(item.x, btnSpeakExample, currentAudioPrefix() + '-ex');
    }});

    if (dockListenBtn) {{
      dockListenBtn.addEventListener('click', (e) => {{
        e.stopPropagation();
        if (!DATA.length || !order.length) return;
        const item = DATA[order[pos]];
        if (!item) return;
        if (!isFlipped) {{
          speakEnglish(item.e, dockListenBtn, currentAudioPrefix() + '-e');
        }} else {{
          speakEnglish(item.x, dockListenBtn, currentAudioPrefix() + '-ex');
        }}
      }});
    }}

    if (dockCopyBtn) {{
      const copyIconSvg = dockCopyBtn.innerHTML;
      let dockCopyTimer = null;
      dockCopyBtn.addEventListener('click', async (e) => {{
        e.stopPropagation();
        if (!DATA.length || !order.length) return;
        const item = DATA[order[pos]];
        if (!item) return;
        const rawText = !isFlipped ? item.e : item.x;
        if (!rawText) return;
        const cleanText = String(rawText).replace(/^[“"]|[”"]$/g, '').trim();
        const ok = await copyTextSafe(cleanText);
        if (ok) {{
          dockCopyBtn.classList.add('copied');
          dockCopyBtn.textContent = '✓';
          if (dockCopyTimer) clearTimeout(dockCopyTimer);
          dockCopyTimer = setTimeout(() => {{
            dockCopyBtn.classList.remove('copied');
            dockCopyBtn.innerHTML = copyIconSvg;
          }}, 1400);
          showShareToast(t(!isFlipped ? 'exprCopied' : 'exampleCopied'));
        }} else {{
          showShareToast(t('shareFailed'));
        }}
      }});
    }}

    const btnCopyExample = document.getElementById('btnCopyExample');
    let copyExTimer = null;
    if (btnCopyExample) {{
      btnCopyExample.addEventListener('click', async (e) => {{
        e.stopPropagation();
        if (!DATA.length || !order.length) return;
        const item = DATA[order[pos]];
        if (!item || !item.x) return;
        const cleanEx = String(item.x).replace(/^[“"]|[”"]$/g, '').trim();
        let ok = false;
        if (navigator.clipboard && navigator.clipboard.writeText) {{
          try {{
            await navigator.clipboard.writeText(cleanEx);
            ok = true;
          }} catch (err) {{}}
        }}
        if (!ok) {{
          try {{
            const ta = document.createElement('textarea');
            ta.value = cleanEx;
            ta.setAttribute('readonly', '');
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            ok = document.execCommand('copy');
            document.body.removeChild(ta);
          }} catch (err) {{}}
        }}
        if (ok) {{
          btnCopyExample.classList.add('copied');
          btnCopyExample.textContent = '✓';
          if (copyExTimer) clearTimeout(copyExTimer);
          copyExTimer = setTimeout(() => {{
            btnCopyExample.classList.remove('copied');
            btnCopyExample.textContent = '📋';
          }}, 1400);
          showShareToast(t('exampleCopied'));
        }} else {{
          showShareToast(t('shareFailed'));
        }}
      }});
    }}

    // I know this / Still learning
    if (markKnow) markKnow.addEventListener('click', () => {{
      moreMenu.classList.remove('open');
      if (!order.length) return;
      const idx = order[pos];
      knownSet.add(getItemId(DATA[idx], idx));
      saveKnown();
      recordLeitner(idx, true);
    }});

    if (markLearn) markLearn.addEventListener('click', () => {{
      moreMenu.classList.remove('open');
      if (!order.length) return;
      const idx = order[pos];
      knownSet.delete(getItemId(DATA[idx], idx));
      saveKnown();
      recordLeitner(idx, false);
    }});

    // Shuffle (Fisher-Yates)
    if (shuffleBtn) shuffleBtn.addEventListener('click', shuffleDeckCards);

    // Sound toggle
    soundToggle.addEventListener('click', () => {{
      soundEnabled = !soundEnabled;
      try {{
        localStorage.setItem(KEY_SOUND, soundEnabled ? 'on' : 'off');
      }} catch (e) {{}}
      loadSoundSetting();
    }});

    // Reset seen
    resetSeen.addEventListener('click', () => {{
      moreMenu.classList.remove('open');
      if (!DATA.length) return;
      seenArray = [];
      try {{
        localStorage.removeItem(getSeenKey());
      }} catch (e) {{}}
      order = Array.from({{ length: DATA.length }}, (_, i) => i);
      pos = 0;
      renderCard(true);
      updateStats();
    }});

    // Clear local cache only — diary/progress/settings in localStorage are kept
    const menuClearCache = document.getElementById('menuClearCache');
    if (menuClearCache) menuClearCache.addEventListener('click', async () => {{
      moreMenu.classList.remove('open');
      moreBtn.setAttribute('aria-expanded', 'false');
      showToast(t('cacheClearToast'));
      try {{
        if (window.caches && caches.keys) {{
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }}
      }} catch (_) {{}}
      try {{
        if ('serviceWorker' in navigator && navigator.serviceWorker.getRegistrations) {{
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((r) => r.unregister()));
        }}
      }} catch (_) {{}}
      let nextUrl = location.href;
      try {{
        const u = new URL(location.href);
        u.searchParams.set('_cb', String(Date.now()));
        nextUrl = u.toString();
      }} catch (_) {{}}
      setTimeout(() => {{ location.replace(nextUrl); }}, 700);
    }});

    // --- Quiz (10 questions, weighted unseen) ---
    let quizState = {{}};

    function buildQuiz() {{
      const seenSet = new Set(seenArray);
      const unseen = [];
      const seen = [];
      for (let i = 0; i < DATA.length; i++) {{
        if (seenSet.has(getItemId(DATA[i], i))) seen.push(i);
        else unseen.push(i);
      }}

      // Shuffle unseen and seen separately
      const shuffleArr = (arr) => {{
        const copy = [...arr];
        for (let i = copy.length - 1; i > 0; i--) {{
          const j = Math.floor(Math.random() * (i + 1));
          [copy[i], copy[j]] = [copy[j], copy[i]];
        }}
        return copy;
      }};

      const candidateIndices = shuffleArr(unseen).concat(shuffleArr(seen)).slice(0, 10);
      const finalIndices = shuffleArr(candidateIndices);

      quizState = {{
        indices: finalIndices,
        current: 0,
        score: 0,
        mistakes: []
      }};
      renderQuizQuestion();
    }}

    function renderQuizQuestion() {{
      const idx = quizState.indices[quizState.current];
      const target = DATA[idx];
      const type = quizState.current % 2; // 0: expr -> mean, 1: mean -> expr

      // 1 correct + 3 random distractors
      const distractors = [];
      const pool = Array.from({{ length: DATA.length }}, (_, i) => i).filter(i => i !== idx);
      while (distractors.length < 3 && pool.length > 0) {{
        const r = Math.floor(Math.random() * pool.length);
        distractors.push(pool.splice(r, 1)[0]);
      }}
      const options = [idx, ...distractors].sort(() => Math.random() - 0.5);

      const progressPct = ((quizState.current) / 10) * 100;

      let html = `
        <div class="quiz-progress"><div class="quiz-bar" style="width: ${{progressPct}}%;"></div></div>
        <div class="quiz-q-label">${{quizState.current + 1}} / 10 · ${{type === 0 ? t('quizQ0') : t('quizQ1')}}</div>
        <div class="quiz-question">${{type === 0 ? target.e : target.m}}</div>
        <div class="quiz-options">
      `;

      options.forEach(optIdx => {{
        const optItem = DATA[optIdx];
        const label = type === 0 ? optItem.m : optItem.e;
        html += `<button type="button" class="opt-btn" data-idx="${{optIdx}}">${{label}}</button>`;
      }});

      html += `
        </div>
        <div class="quiz-feedback" id="quizFeedback"></div>
        <button type="button" class="btn-primary" id="quizNextBtn" style="display:none; margin: 14px auto 0;">
          ${{quizState.current === 9 ? t('quizSeeScore') : t('quizNext')}}
        </button>
      `;

      quizBody.innerHTML = html;

      const optBtns = quizBody.querySelectorAll('.opt-btn');
      const feedback = document.getElementById('quizFeedback');
      const nextBtn = document.getElementById('quizNextBtn');

      optBtns.forEach(btn => {{
        btn.addEventListener('click', () => {{
          optBtns.forEach(b => b.disabled = true);
          const chosenIdx = parseInt(btn.dataset.idx, 10);
          const isCorrect = chosenIdx === idx;
          const meaningText = currentLang === 'en' ? target.m : target.k;

          if (isCorrect) {{
            btn.classList.add('correct');
            quizState.score++;
            feedback.innerHTML = `<strong>${{t('quizCorrect')}}</strong><br>${{target.e}} — ${{meaningText}}<br>${{target.w}}`;
          }} else {{
            btn.classList.add('wrong');
            const correctBtn = Array.from(optBtns).find(b => parseInt(b.dataset.idx, 10) === idx);
            if (correctBtn) correctBtn.classList.add('correct');
            quizState.mistakes.push(target);
            feedback.innerHTML = `<strong>${{t('quizWrong')}}</strong> <b>${{target.e}}</b> — ${{meaningText}}<br>${{target.w}}`;
          }}
          feedback.style.display = 'block';
          nextBtn.style.display = 'flex';
        }});
      }});

      nextBtn.addEventListener('click', () => {{
        quizState.current++;
        if (quizState.current < 10) {{
          renderQuizQuestion();
        }} else {{
          renderQuizEnd();
        }}
      }});
    }}

    function renderQuizEnd() {{
      const score = quizState.score;
      statQuiz.textContent = `${{t('quizLabel')}}: ${{score}} / 10`;
      saveQuizResult(score, quizState.mistakes);

      let message = '';
      if (score === 10) {{
        message = t('quizMsg10');
      }} else if (score >= 8) {{
        message = t('quizMsg8');
      }} else if (score >= 5) {{
        message = t('quizMsg5');
      }} else {{
        message = t('quizMsg0');
      }}

      let mistakesHtml = '';
      if (quizState.mistakes.length > 0) {{
        mistakesHtml = `<h3>${{t('quizReview')}} (${{quizState.mistakes.length}}):</h3><ul>`;
        quizState.mistakes.forEach(m => {{
          const mMean = currentLang === 'en' ? m.m : m.k;
          mistakesHtml += `<li><b>${{m.e}}</b> — ${{mMean}}</li>`;
        }});
        mistakesHtml += `</ul>`;
      }}

      quizBody.innerHTML = `
        <div style="text-align:center; padding: 18px 0;">
          <div style="font-size: 14px; font-weight: 800; color: var(--muted); text-transform: uppercase;">${{t('quizFinished')}}</div>
          <div style="font-size: 56px; font-weight: 800; color: var(--accent); margin: 12px 0;">${{score}} / 10</div>
          <div style="font-size: 15px; line-height: 1.5; color: var(--ink); margin-bottom: 20px;">${{message}}</div>
        </div>
        ${{mistakesHtml}}
        <div style="display:flex; flex-direction:column; gap:10px; margin-top:20px;">
          <button type="button" class="btn-primary" id="btnPlayAgain">${{t('quizPlayAgain')}}</button>
          <button type="button" class="opt-btn" style="text-align:center;" id="btnBackCards">${{t('quizBackCards')}}</button>
        </div>
      `;

      document.getElementById('btnPlayAgain').addEventListener('click', buildQuiz);
      document.getElementById('btnBackCards').addEventListener('click', () => {{
        quizSheet.classList.remove('open');
      }});
    }}

    menuQuiz.addEventListener('click', () => {{
      moreMenu.classList.remove('open');
      if (!DATA.length) {{
        alert(currentLang === 'en' ? 'No expressions available for quiz yet.' : '표현이 등록된 후 퀴즈를 풀 수 있어요.');
        return;
      }}
      buildQuiz();
      quizSheet.classList.add('open');
    }});

    quizCloseBtn.addEventListener('click', () => quizSheet.classList.remove('open'));

    // --- All List ---
    function renderList() {{
      if (!DATA.length) {{
        listBody.innerHTML = `<div style="padding:48px 20px;text-align:center;color:var(--muted);font-weight:600;">${{t('emptyList')}}</div>`;
        return;
      }}
      let html = '';
      DATA.forEach((item, idx) => {{
        const readingHtml = item.r ? `<div style="font-size:12px;font-weight:600;color:var(--accent);margin-bottom:2px;">${{item.r}}</div>` : '';
        html += `
          <div class="list-item" data-idx="${{idx}}">
            ${{readingHtml}}
            <div class="li-expr">${{idx + 1}}. ${{item.e}}</div>
            <div class="li-mean kr">${{item.k}}</div>
          </div>
        `;
      }});
      listBody.innerHTML = html;
      listBody.querySelectorAll('.list-item').forEach(el => {{
        el.addEventListener('click', () => {{
          const targetDataIdx = parseInt(el.dataset.idx, 10);
          const foundPos = order.indexOf(targetDataIdx);
          if (foundPos !== -1) {{
            pos = foundPos;
          }}
          listSheet.classList.remove('open');
          renderCard(true);
        }});
      }});
    }}

    if (menuList) menuList.addEventListener('click', () => {{
      moreMenu.classList.remove('open');
      renderList();
      listSheet.classList.add('open');
    }});

    listCloseBtn.addEventListener('click', () => listSheet.classList.remove('open'));

    // --- Pre-tokenized Search Index & Language-Agnostic Token Query ---
    const CHOSUNG_LIST = ['ㄱ','ㄲ','ㄴ','ㄷ','ㄸ','ㄹ','ㅁ','ㅂ','ㅃ','ㅅ','ㅆ','ㅇ','ㅈ','ㅉ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ'];
    function getKoreanChosung(str) {{
      let out = '';
      for (let i = 0; i < str.length; i++) {{
        const code = str.charCodeAt(i);
        if (code >= 0xAC00 && code <= 0xD7A3) {{
          out += CHOSUNG_LIST[Math.floor((code - 0xAC00) / 588)];
        }} else if (/[ㄱ-ㅎ]/.test(str[i])) {{
          out += str[i];
        }}
      }}
      return out;
    }}

    function isChosungQuery(q) {{
      return /^[ㄱ-ㅎ]+$/.test(q);
    }}

    function stripKoSuffix(tok) {{
      const m = tok.match(/^([가-힣]{{1,}}?)(?:은|는|이|가|을|를|에|에서|으로|로|와|과|도|만|까지|부터|처럼|하다|한다|했다|해요|어요|아요|입니다|습니다|니다|다|요|고|며|서)$/);
      return m && m[1].length >= 1 ? m[1] : '';
    }}

    function stripEnStem(tok) {{
      if (tok.length <= 4) return '';
      if (tok.endsWith('ing')) return tok.slice(0, -3);
      if (tok.endsWith('ied')) return tok.slice(0, -3) + 'y';
      if (tok.endsWith('ed')) return tok.slice(0, -2);
      if (tok.endsWith('es')) return tok.slice(0, -2);
      if (tok.endsWith('s') && !tok.endsWith('ss')) return tok.slice(0, -1);
      return '';
    }}

    function tokenizeText(str) {{
      const base = String(str || '')
        .toLowerCase()
        .replace(/[’']/g, "'")
        .replace(/[“”".,!?;:()\\-—/·（）「」『』【】、。・〜！？\\[\\]]/g, ' ')
        .split(/\\s+/)
        .filter(Boolean);
      const expanded = [];
      for (let i = 0; i < base.length; i++) {{
        const tok = base[i];
        expanded.push(tok);
        const koRoot = stripKoSuffix(tok);
        if (koRoot && koRoot !== tok) expanded.push(koRoot);
        const enRoot = stripEnStem(tok);
        if (enRoot && enRoot !== tok) expanded.push(enRoot);
        if (tok.length >= 2 && /[\\u3040-\\u30ff\\u4e00-\\u9faf가-힣]/.test(tok)) {{
          for (let j = 0; j < tok.length - 1; j++) {{
            expanded.push(tok.slice(j, j + 2));
          }}
        }}
      }}
      return expanded;
    }}

    function buildIndexForDeck(deck, items) {{
      const flag = deck === 'ja' ? '🇯🇵' : '🇺🇸';
      return (items || []).map((item, idx) => {{
        const kwRaw = item.keywords || (deck === currentDeck ? BROWSE_KEYWORDS[idx] : '');
        const kw = Array.isArray(kwRaw) ? kwRaw.join(' ') : (kwRaw || '');
        const tokens = Array.from(new Set([
          ...tokenizeText(item.e),
          ...tokenizeText(item.r),
          ...tokenizeText(item.m),
          ...tokenizeText(item.k),
          ...tokenizeText(item.w),
          ...tokenizeText(item.x),
          ...tokenizeText(kw)
        ]));
        const koChosung = [
          getKoreanChosung(item.k || ''),
          getKoreanChosung(kw)
        ].filter(Boolean).join(' ');
        return {{
          deck,
          deckFlag: flag,
          idx,
          id: getItemId(item, idx),
          item,
          exprLower: (item.e || '').toLowerCase().replace(/[’']/g, "'"),
          koLower: (item.k || '').toLowerCase(),
          kwLower: kw.toLowerCase(),
          chosung: koChosung,
          tokens,
          fullCorpus: tokens.join(' ')
        }};
      }});
    }}

    let SEARCH_INDEX = [];
    let ALL_SEARCH_INDEX = [];
    function buildSearchIndex() {{
      DECK_ITEMS_CACHE[currentDeck] = DATA;
      SEARCH_INDEX = buildIndexForDeck(currentDeck, DATA);
      ALL_SEARCH_INDEX = [
        ...buildIndexForDeck('en', DECK_ITEMS_CACHE.en),
        ...buildIndexForDeck('ja', DECK_ITEMS_CACHE.ja)
      ];
    }}

    function findExpressionItem(trackId, itemId) {{
      const t = String(trackId || 'en');
      const pool = (DECK_ITEMS_CACHE[t] && DECK_ITEMS_CACHE[t].length)
        ? DECK_ITEMS_CACHE[t]
        : (ALL_UNIFIED_ITEMS || []).filter(x => String(x.trackId || 'en') === t);
      return pool.find(x => String(x.id) === String(itemId)) || null;
    }}

    function updateBackScrollHint() {{
      const bs = document.getElementById('backScroll');
      const cardBackEl = document.getElementById('cardBack');
      if (!bs || !cardBackEl) return;
      bs.scrollTop = 0;
      cardBackEl.classList.remove('fit-1', 'fit-2', 'fit-3');
      bs.classList.remove('is-scrollable');
      const over = () => bs.scrollHeight - bs.clientHeight > 2;
      ['fit-1', 'fit-2', 'fit-3'].some((cls) => {{
        if (!over()) return true;
        cardBackEl.classList.add(cls);
        return false;
      }});
      if (over()) bs.classList.add('is-scrollable');
    }}

    function playWheelTick() {{
      try {{
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return;
        if (!window.__wheelAudioCtx) window.__wheelAudioCtx = new Ctx();
        const ctx = window.__wheelAudioCtx;
        if (ctx.state === 'suspended') ctx.resume().catch(() => {{}});
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        const now = ctx.currentTime;
        osc.frequency.setValueAtTime(1350, now);
        osc.frequency.exponentialRampToValueAtTime(620, now + 0.012);
        gain.gain.setValueAtTime(0.022, now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.014);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.016);
      }} catch (_e) {{}}
    }}

    function buildWheelPicker(containerEl, rows, onSelect) {{
      containerEl.innerHTML = '';
      if (!rows || !rows.length) return;
      const wrap = document.createElement('div');
      wrap.className = 'wheel-picker-wrap no-flip';
      const lens = document.createElement('div');
      lens.className = 'wheel-picker-lens';
      const track = document.createElement('div');
      track.className = 'wheel-picker-track no-flip';
      wrap.appendChild(lens);
      wrap.appendChild(track);

      const btnEls = [];
      rows.forEach((row, idx) => {{
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'wheel-picker-item no-flip';
        btn.innerHTML = `<span class="sim-flag" aria-hidden="true">${{row.flag}}</span><span class="sim-expr"></span><span class="sim-score">${{row.pct}}%</span>`;
        btn.querySelector('.sim-expr').textContent = row.label;
        btn.addEventListener('click', (ev) => {{
          ev.stopPropagation();
          track.scrollTo({{ top: idx * 30, behavior: 'smooth' }});
          onSelect(row, idx);
        }});
        track.appendChild(btn);
        btnEls.push(btn);
      }});

      let lastIdx = 0;
      let userInteracted = false;
      const applyClasses = (centerIdx) => {{
        btnEls.forEach((el, i) => {{
          el.classList.remove('is-center', 'is-near-up', 'is-near-down', 'is-far-up', 'is-far-down');
          const d = i - centerIdx;
          if (d === 0) el.classList.add('is-center');
          else if (d === -1) el.classList.add('is-near-up');
          else if (d === 1) el.classList.add('is-near-down');
          else if (d < -1) el.classList.add('is-far-up');
          else el.classList.add('is-far-down');
        }});
      }};
      applyClasses(0);

      track.addEventListener('touchstart', (ev) => {{
        ev.stopPropagation();
        userInteracted = true;
      }}, {{ passive: true }});
      track.addEventListener('wheel', () => {{ userInteracted = true; }}, {{ passive: true }});
      track.addEventListener('scroll', () => {{
        const centerIdx = Math.max(0, Math.min(btnEls.length - 1, Math.round(track.scrollTop / 30)));
        if (centerIdx !== lastIdx) {{
          lastIdx = centerIdx;
          applyClasses(centerIdx);
          if (userInteracted) playWheelTick();
        }}
      }}, {{ passive: true }});

      containerEl.appendChild(wrap);
    }}

    function renderSimilarChips(item) {{
      const box = document.getElementById('backSimilarBox');
      const chipsEl = document.getElementById('backSimilarChips');
      const labelEl = document.getElementById('backSimilarLabel');
      if (!box || !chipsEl) return;
      const sims = Array.isArray(item && item.cosSimilarity) ? item.cosSimilarity.slice(0, 5) : [];
      if (!sims.length) {{
        chipsEl.innerHTML = '';
        box.classList.remove('visible');
        return;
      }}
      if (labelEl) {{
        labelEl.textContent = currentLang === 'en'
          ? '✨ Similar Expressions'
          : (currentLang === 'ja' ? '✨ 似た表現 · Similar' : '✨ 비슷한 표현 · Similar');
      }}
      const rows = [];
      sims.forEach((sim) => {{
        const tId = String(sim.trackId || 'en');
        const target = findExpressionItem(tId, sim.id);
        if (!target) return;
        const flag = tId === 'ja' ? '🇯🇵' : '🇺🇸';
        const pct = Math.max(1, Math.min(99, Math.round((Number(sim.score) || 0) * 100)));
        rows.push({{ trackId: tId, target, flag, label: target.e, pct }});
      }});
      buildWheelPicker(chipsEl, rows, (row) => {{
        jumpToExpression(row.trackId, row.target.id);
      }});
      box.classList.toggle('visible', rows.length > 0);
    }}

    async function jumpToExpression(trackId, itemId, recordHistory = true) {{
      const targetTrack = String(trackId || 'en');
      if (recordHistory) pushCardHistory();
      const wcView = document.getElementById('wordCloudView');
      if (wcView && wcView.style.display === 'flex') {{
        closeWordCloud();
      }}
      if (browseSheetOverlay && browseSheetOverlay.classList.contains('open')) {{
        closeBrowseSheet();
      }}
      if (listSheet && listSheet.classList.contains('open')) {{
        listSheet.classList.remove('open');
      }}
      if (targetTrack !== currentDeck) {{
        await switchDeck(targetTrack);
      }}
      const idx = DATA.findIndex(it => String(it.id) === String(itemId));
      if (idx >= 0) {{
        const foundPos = order.indexOf(idx);
        pos = foundPos >= 0 ? foundPos : 0;
      }}
      openFlashcardView();
      renderCard(true);
      updateStats();
      if (typeof playTap === 'function') playTap();
    }}

    async function preloadOtherDeckForSearch() {{
      if (ALL_UNIFIED_ITEMS && ALL_UNIFIED_ITEMS.length) {{
        buildSearchIndex();
        return;
      }}
      await fetchAndSyncExpressions(false);
    }}

    function openBrowseView() {{
      moreMenu.classList.remove('open');
      stopSpeaking();
      flashcardView.style.display = 'none';
      browseView.style.display = 'block';
      browseInput.value = '';
      searchBrowse('');
      window.scrollTo({{ top: 0, behavior: 'instant' }});
      setTimeout(() => browseInput.focus(), 120);
    }}

    function openFlashcardView() {{
      browseView.style.display = 'none';
      flashcardView.style.display = 'flex';
      window.scrollTo({{ top: 0, behavior: 'instant' }});
    }}

    function renderBrowseInto(query, targetResultsEl, targetCountEl, onCardSelect, useAllDecks = false) {{
      updateBrowseFilterUI();
      syncAllDeckLikesFromStorage();
      const q = (query || '').trim().toLowerCase().replace(/[’']/g, "'");
      const sourcePool = useAllDecks
        ? (browseDeckScope === 'all' ? ALL_SEARCH_INDEX : ALL_SEARCH_INDEX.filter(e => e.deck === browseDeckScope))
        : SEARCH_INDEX;
      const baseIndex = browseFilter === 'liked'
        ? sourcePool.filter(entry => getDeckLikesSet(entry.deck).has(entry.id))
        : sourcePool;
      let itemsToRender = [];

      if (!q) {{
        targetCountEl.textContent = currentLang === 'en'
          ? `${{browseFilter === 'liked' ? 'Favorites' : 'All'}} ${{baseIndex.length}} expression${{baseIndex.length === 1 ? '' : 's'}}`
          : (browseFilter === 'liked'
            ? `❤️ 좋아요 ${{baseIndex.length}}개 · Favorites`
            : `전체 ${{baseIndex.length}}개 · All ${{baseIndex.length}} expressions`);
        itemsToRender = baseIndex;
      }} else {{
        const rawTokens = q.split(/\\s+/).filter(Boolean);
        const qTokens = rawTokens.map(tok => {{
          const koR = stripKoSuffix(tok);
          const enR = stripEnStem(tok);
          return koR || enR || tok;
        }});
        const scored = [];
        for (let i = 0; i < baseIndex.length; i++) {{
          const entry = baseIndex[i];
          const allMatch = qTokens.every((tok, tIdx) => {{
            const rawTok = rawTokens[tIdx];
            if (isChosungQuery(rawTok)) {{
              return entry.chosung.includes(rawTok);
            }}
            return entry.tokens.some(t => t.includes(tok))
              || entry.fullCorpus.includes(tok)
              || (rawTok !== tok && entry.fullCorpus.includes(rawTok));
          }});
          if (allMatch) {{
            let score = 0;
            if (entry.exprLower.startsWith(q)) score += 40;
            else if (entry.exprLower.includes(q)) score += 30;
            if (entry.koLower.includes(q)) score += 25;
            if (entry.kwLower.includes(q)) score += 20;
            qTokens.forEach((tok, tIdx) => {{
              const rawTok = rawTokens[tIdx];
              if (isChosungQuery(rawTok) && entry.chosung.includes(rawTok)) score += 18;
              else if (entry.tokens.some(t => t === tok)) score += 15;
              else if (entry.tokens.some(t => t.startsWith(tok))) score += 10;
            }});
            score += 5;
            scored.push({{ deck: entry.deck, deckFlag: entry.deckFlag, idx: entry.idx, id: entry.id, item: entry.item, score }});
          }}
        }}
        scored.sort((a, b) => b.score - a.score);
        itemsToRender = scored;

        targetCountEl.textContent = currentLang === 'en'
          ? `${{itemsToRender.length}} expression${{itemsToRender.length === 1 ? '' : 's'}} found`
          : `검색 결과 ${{itemsToRender.length}}개 · ${{itemsToRender.length}} found`;
      }}

      if (!baseIndex.length && !ALL_SEARCH_INDEX.length) {{
        targetResultsEl.innerHTML = `<div style="padding: 48px 20px; text-align:center; color:var(--muted); font-weight:600;">${{t('emptyList')}}</div>`;
        return;
      }}
      if (itemsToRender.length === 0) {{
        const emptyMsg = (browseFilter === 'liked' && !q) ? t('noLikedResults') : t('noResults');
        targetResultsEl.innerHTML = `<div style="padding: 32px 20px; text-align:center; color:var(--muted); font-weight:600;">${{emptyMsg}}</div>`;
        return;
      }}

      let html = '';
      itemsToRender.forEach(res => {{
        const readingHtml = res.item.r ? `<div style="font-size:12px;font-weight:600;color:var(--accent);margin-bottom:2px;">${{res.item.r}}</div>` : '';
        const likeBadge = getDeckLikesSet(res.deck).has(res.id) ? `<span class="bc-like" aria-label="Liked">❤️</span>` : '';
        const deckPill = useAllDecks && browseDeckScope === 'all' ? `<span style="font-size:12px;margin-right:4px;">${{res.deckFlag}}</span>` : '';
        html += `
          <div class="browse-card" data-idx="${{res.idx}}" data-deck="${{res.deck}}">
            <div class="bc-title">
              ${{deckPill}}<span class="bc-num">${{res.idx + 1}}</span>
              <span class="bc-expr">${{res.item.e}}</span>
              ${{likeBadge}}
            </div>
            ${{readingHtml}}
            <div class="bc-mean kr">${{res.item.k}}</div>
          </div>
        `;
      }});
      targetResultsEl.innerHTML = html;

      targetResultsEl.querySelectorAll('.browse-card').forEach(el => {{
        el.addEventListener('click', () => {{
          const targetDataIdx = parseInt(el.dataset.idx, 10);
          const targetDeck = el.dataset.deck || currentDeck;
          onCardSelect(targetDataIdx, targetDeck);
        }});
      }});
    }}

    function searchBrowse(query) {{
      renderBrowseInto(query, browseResults, browseCountLabel, (targetDataIdx) => {{
        const foundPos = order.indexOf(targetDataIdx);
        if (foundPos !== -1) pos = foundPos;
        openFlashcardView();
        renderCard(false);
        if (!isFlipped) flipCard();
      }}, false);
    }}

    function searchBrowseInSheet(query) {{
      if (!sheetBrowseResults || !sheetBrowseCountLabel) return;
      renderBrowseInto(query, sheetBrowseResults, sheetBrowseCountLabel, async (targetDataIdx, targetDeck) => {{
        closeBrowseSheet();
        if (targetDeck && targetDeck !== currentDeck) {{
          await switchDeck(targetDeck);
        }}
        const foundPos = order.indexOf(targetDataIdx);
        if (foundPos !== -1) pos = foundPos;
        renderCard(true);
      }}, true);
    }}

    function openBrowseSheet(initialQuery) {{
      if (!browseSheetOverlay) return;
      stopSpeaking();
      browseSheetOverlay.classList.remove('closing');
      browseSheetOverlay.classList.add('open');
      if (sheetBrowseInput && typeof initialQuery === 'string') {{
        sheetBrowseInput.value = initialQuery;
      }}
      searchBrowseInSheet(sheetBrowseInput ? sheetBrowseInput.value : '');
    }}

    function closeBrowseSheet() {{
      if (!browseSheetOverlay || !browseSheetOverlay.classList.contains('open')) return;
      browseSheetOverlay.classList.add('closing');
      setTimeout(() => {{
        browseSheetOverlay.classList.remove('open', 'closing');
      }}, 210);
    }}

    if (hudSearchBtn) {{
      hudSearchBtn.addEventListener('click', () => {{
        openBrowseSheet('');
        setTimeout(() => {{
          if (sheetBrowseInput) {{
            try {{ sheetBrowseInput.focus({{ preventScroll: true }}); }} catch (_) {{ sheetBrowseInput.focus(); }}
          }}
        }}, 280);
      }});
    }}
    if (sheetDeckCycleBtn) {{
      sheetDeckCycleBtn.addEventListener('click', () => {{
        cycleBrowseDeckScope();
        searchBrowseInSheet(sheetBrowseInput ? sheetBrowseInput.value : '');
      }});
    }}
    if (hudFilterLiked) {{
      hudFilterLiked.addEventListener('click', () => {{
        browseFilter = browseFilter === 'liked' ? 'all' : 'liked';
        updateBrowseFilterUI();
        openBrowseSheet('');
      }});
    }}
    if (sheetBrowseInput) {{
      sheetBrowseInput.addEventListener('input', (e) => {{
        const val = e.target.value || '';
        searchBrowseInSheet(val);
      }});
    }}
    if (browseSheetCloseBtn) browseSheetCloseBtn.addEventListener('click', closeBrowseSheet);
    if (browseSheetOverlay) {{
      browseSheetOverlay.addEventListener('click', (e) => {{
        if (e.target === browseSheetOverlay) closeBrowseSheet();
      }});
    }}

    if (btnBackToCards) btnBackToCards.addEventListener('click', openFlashcardView);
    if (menuBrowse) menuBrowse.addEventListener('click', openBrowseView);
    if (browseInput) browseInput.addEventListener('input', (e) => searchBrowse(e.target.value));

    // --- Zero-Dependency Client A4 PDF Generator (Multilingual + CJK Wrap) ---
    downloadPdf.addEventListener('click', async () => {{
      moreMenu.classList.remove('open');
      if (!DATA.length) {{
        showToast(t('pdfEmpty'));
        return;
      }}
      showToast(t('pdfGenerating'));

      if (document.fonts && document.fonts.ready) {{
        try {{ await document.fonts.ready; }} catch (e) {{}}
      }}

      const FONT_STACK = '"Plus Jakarta Sans", "Noto Sans KR", "Noto Sans JP", sans-serif';
      const canvas = document.createElement('canvas');
      canvas.width = 1240;
      canvas.height = 1754;
      const ctx = canvas.getContext('2d');

      const itemsPerPage = 3;
      const bodyPages = Math.ceil(DATA.length / itemsPerPage);
      const tocPerPage = 36; // 2 columns x 18 rows
      const tocPages = Math.ceil(DATA.length / tocPerPage);
      const totalPages = 1 + tocPages + bodyPages;
      const pageImages = [];
      const deckTitleTpl = currentDeck === 'ja' ? t('pdfTitleJa') : t('pdfTitleEn');
      const headerTitle = deckTitleTpl.replace('{{n}}', String(DATA.length));
      const nowDate = new Date();
      const todayStr = `${{nowDate.getFullYear()}}-${{String(nowDate.getMonth() + 1).padStart(2, '0')}}-${{String(nowDate.getDate()).padStart(2, '0')}}`;

      // --- 1. Cover Page ---
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Top accent band
      ctx.fillStyle = '#0b8f7a';
      ctx.fillRect(0, 0, canvas.width, 28);

      // Soft background card
      ctx.fillStyle = '#f6faf9';
      ctx.strokeStyle = '#d7ebe6';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(80, 140, 1080, 1420, 32);
      ctx.fill();
      ctx.stroke();

      // Badge pill
      ctx.fillStyle = '#e0f3ee';
      ctx.beginPath();
      ctx.roundRect(140, 230, 510, 48, 24);
      ctx.fill();
      ctx.fillStyle = '#0b8f7a';
      ctx.font = `bold 18px ${{FONT_STACK}}`;
      ctx.fillText(t('pdfCoverBadge'), 168, 261);

      // Cover main title
      ctx.fillStyle = '#161a22';
      ctx.font = `bold 56px ${{FONT_STACK}}`;
      const coverTitleLines = wrapText(ctx, headerTitle, 140, 380, 960, 72, 3);

      const descY = 380 + coverTitleLines * 72 + 24;
      ctx.fillStyle = '#4b5563';
      ctx.font = `500 26px ${{FONT_STACK}}`;
      wrapText(ctx, currentDeck === 'ja' ? t('pdfCoverDescJa') : t('pdfCoverDescEn'), 140, descY, 940, 38, 3);

      // Divider
      ctx.strokeStyle = '#d7ebe6';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(140, 1020);
      ctx.lineTo(1100, 1020);
      ctx.stroke();

      // 3 Summary stat boxes
      const stats = [
        {{ label: t('pdfCoverCount'), val: `${{DATA.length}}` }},
        {{ label: t('pdfCoverPages'), val: `${{totalPages}}p` }},
        {{ label: t('pdfCoverDate'), val: todayStr }}
      ];
      stats.forEach((st, idx) => {{
        const bx = 140 + idx * 330;
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#dce7e4';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(bx, 1080, 300, 150, 20);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#6a7280';
        ctx.font = `600 18px ${{FONT_STACK}}`;
        ctx.fillText(st.label, bx + 28, 1126);

        ctx.fillStyle = '#0b8f7a';
        ctx.font = `bold 36px ${{FONT_STACK}}`;
        ctx.fillText(st.val, bx + 28, 1184);
      }});

      // Cover footer
      ctx.fillStyle = '#6a7280';
      ctx.font = `500 20px ${{FONT_STACK}}`;
      ctx.fillText(t('pdfSubtitle'), 140, 1480);

      pageImages.push(canvas.toDataURL('image/jpeg', 0.92));

      // --- 2. Table of Contents Pages ---
      for (let tp = 0; tp < tocPages; tp++) {{
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        ctx.fillStyle = '#0b8f7a';
        ctx.font = `bold 34px ${{FONT_STACK}}`;
        ctx.fillText(t('pdfTocTitle'), 80, 96);

        ctx.fillStyle = '#6a7280';
        ctx.font = `500 20px ${{FONT_STACK}}`;
        ctx.fillText(t('pdfTocSub'), 80, 132);

        ctx.strokeStyle = '#e3e6eb';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(80, 158);
        ctx.lineTo(1160, 158);
        ctx.stroke();

        const tocStart = tp * tocPerPage;
        const tocSlice = DATA.slice(tocStart, tocStart + tocPerPage);
        const rowsPerCol = 18;

        tocSlice.forEach((item, idx) => {{
          const globalIdx = tocStart + idx;
          const col = Math.floor(idx / rowsPerCol);
          const row = idx % rowsPerCol;
          const colX = col === 0 ? 80 : 640;
          const rowY = 216 + row * 78;
          const colW = 520;
          const targetPage = 1 + tocPages + Math.floor(globalIdx / itemsPerPage) + 1;

          // Subtle row divider
          ctx.strokeStyle = '#f1f5f9';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(colX, rowY + 18);
          ctx.lineTo(colX + colW, rowY + 18);
          ctx.stroke();

          // Page number badge on right
          const pgLabel = `p.${{targetPage}}`;
          ctx.fillStyle = '#0b8f7a';
          ctx.font = `bold 18px ${{FONT_STACK}}`;
          const pgW = ctx.measureText(pgLabel).width;
          ctx.fillText(pgLabel, colX + colW - pgW, rowY);

          // Number + title (ellipsis if long)
          ctx.fillStyle = '#161a22';
          ctx.font = `600 19px ${{FONT_STACK}}`;
          const maxLabelW = colW - pgW - 24;
          let label = `${{globalIdx + 1}}. ${{item.e || ''}}`;
          if (ctx.measureText(label).width > maxLabelW) {{
            while (label.length > 2 && ctx.measureText(label + '…').width > maxLabelW) {{
              label = label.slice(0, -1);
            }}
            label += '…';
          }}
          ctx.fillText(label, colX, rowY);
        }});

        // Footer page number
        const curPageNo = 1 + tp + 1;
        ctx.fillStyle = '#9aa3b2';
        ctx.font = `500 18px ${{FONT_STACK}}`;
        const pageStr = t('pdfPageOf').replace('{{p}}', String(curPageNo)).replace('{{total}}', String(totalPages));
        const pageW = ctx.measureText(pageStr).width;
        ctx.fillText(pageStr, (canvas.width - pageW) / 2, 1706);

        pageImages.push(canvas.toDataURL('image/jpeg', 0.92));
      }}

      // --- 3. Body Card Pages ---
      for (let p = 0; p < bodyPages; p++) {{
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Header
        ctx.fillStyle = '#0b8f7a';
        ctx.font = `bold 34px ${{FONT_STACK}}`;
        ctx.fillText(headerTitle, 80, 96);

        ctx.fillStyle = '#6a7280';
        ctx.font = `500 20px ${{FONT_STACK}}`;
        ctx.fillText(t('pdfSubtitle'), 80, 132);

        ctx.strokeStyle = '#e3e6eb';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(80, 158);
        ctx.lineTo(1160, 158);
        ctx.stroke();

        const startIdx = p * itemsPerPage;
        const pageItems = DATA.slice(startIdx, startIdx + itemsPerPage);

        let y = 195;
        pageItems.forEach((item, i) => {{
          const num = startIdx + i + 1;
          const cardH = 450;

          // Card container box
          ctx.fillStyle = '#f8fafc';
          ctx.strokeStyle = '#e2e8f0';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(80, y, 1080, cardH, 20);
          ctx.fill();
          ctx.stroke();

          let curY = y + 48;

          // Expression title (wrapped for long words / CJK)
          ctx.fillStyle = '#161a22';
          ctx.font = `bold 27px ${{FONT_STACK}}`;
          const titleLines = wrapText(ctx, `${{num}}. ${{item.e || ''}}`, 110, curY, 1020, 34, 2);
          curY += titleLines * 34 + 2;

          // Optional reading (Japanese romaji / kana)
          if (item.r) {{
            ctx.fillStyle = '#0b8f7a';
            ctx.font = `600 18px ${{FONT_STACK}}`;
            const rLines = wrapText(ctx, item.r, 110, curY, 1020, 24, 1);
            curY += rLines * 24 + 4;
          }}

          // Korean meaning
          if (item.k) {{
            ctx.fillStyle = '#0b8f7a';
            ctx.font = `bold 21px ${{FONT_STACK}}`;
            const kLines = wrapText(ctx, item.k, 110, curY, 1020, 27, 2);
            curY += kLines * 27 + 2;
          }}

          // English meaning
          if (item.m) {{
            ctx.fillStyle = '#3c4452';
            ctx.font = `600 18px ${{FONT_STACK}}`;
            const mLines = wrapText(ctx, `${{t('pdfMeaningLabel')}}: ${{item.m}}`, 110, curY, 1020, 24, 2);
            curY += mLines * 24 + 8;
          }}

          // Why Box
          const whyH = 112;
          ctx.fillStyle = '#eef5f3';
          ctx.beginPath();
          ctx.roundRect(110, curY, 1020, whyH, 12);
          ctx.fill();

          ctx.fillStyle = '#0b8f7a';
          ctx.font = `bold 15px ${{FONT_STACK}}`;
          ctx.fillText(t('pdfWhyLabel'), 128, curY + 26);

          ctx.fillStyle = '#161a22';
          ctx.font = `18px ${{FONT_STACK}}`;
          wrapText(ctx, item.w || '', 128, curY + 54, 984, 25, 3);
          curY += whyH + 22;

          // Example (wrapped up to 3 lines for long EN/JA sentences)
          ctx.fillStyle = '#6a7280';
          ctx.font = `bold 15px ${{FONT_STACK}}`;
          ctx.fillText(t('pdfExampleLabel'), 110, curY);
          curY += 26;

          ctx.fillStyle = '#161a22';
          ctx.font = `italic 19px ${{FONT_STACK}}`;
          wrapText(ctx, item.x || '', 110, curY, 1020, 26, 3);

          y += cardH + 34;
        }});

        // Footer & Page number
        const curBodyPageNo = 1 + tocPages + p + 1;
        ctx.fillStyle = '#9aa3b2';
        ctx.font = `500 18px ${{FONT_STACK}}`;
        const pageStr = t('pdfPageOf').replace('{{p}}', String(curBodyPageNo)).replace('{{total}}', String(totalPages));
        const pageW = ctx.measureText(pageStr).width;
        ctx.fillText(pageStr, (canvas.width - pageW) / 2, 1706);

        const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
        pageImages.push(dataUrl);
      }}

      const pdfBlob = createPdfFromJpegDataUrls(pageImages, 1240, 1754);
      const url = URL.createObjectURL(pdfBlob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `daily-express-${{currentDeck}}-${{DATA.length}}-${{currentLang}}.pdf`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      showToast(t('pdfDone'));
    }});

    function wrapText(ctx, text, x, y, maxWidth, lineHeight, maxLines = 0) {{
      const src = String(text || '').replace(/\\r?\\n/g, ' ').trim();
      if (!src) return 0;
      const tokens = src.split(/(\\s+)/);
      const lines = [];
      let line = '';

      function pushWrappedChars(word) {{
        for (const ch of Array.from(word)) {{
          const test = line + ch;
          if (ctx.measureText(test).width > maxWidth && line) {{
            lines.push(line.trimEnd());
            line = ch;
          }} else {{
            line = test;
          }}
        }}
      }}

      for (const tok of tokens) {{
        if (!tok) continue;
        if (/^\\s+$/.test(tok)) {{
          if (line && ctx.measureText(line + ' ').width <= maxWidth) {{
            line += ' ';
          }}
          continue;
        }}
        const testLine = line + tok;
        if (ctx.measureText(testLine).width <= maxWidth) {{
          line = testLine;
        }} else {{
          if (line.trim()) {{
            lines.push(line.trimEnd());
            line = '';
          }}
          if (ctx.measureText(tok).width > maxWidth) {{
            pushWrappedChars(tok);
          }} else {{
            line = tok;
          }}
        }}
      }}
      if (line.trim()) lines.push(line.trimEnd());

      const limit = maxLines > 0 ? Math.min(lines.length, maxLines) : lines.length;
      for (let i = 0; i < limit; i++) {{
        let out = lines[i];
        if (maxLines > 0 && i === limit - 1 && lines.length > maxLines) {{
          while (out.length > 1 && ctx.measureText(out + '…').width > maxWidth) {{
            out = out.slice(0, -1);
          }}
          out += '…';
        }}
        ctx.fillText(out, x, y + i * lineHeight);
      }}
      return limit;
    }}

    function createPdfFromJpegDataUrls(dataUrls, widthPt, heightPt) {{
      // Standard minimal PDF 1.4 structure
      let pdfStr = '%PDF-1.4\\n';
      const offsets = [];

      function addObj(content) {{
        offsets.push(pdfStr.length);
        pdfStr += `${{offsets.length}} 0 obj\\n${{content}}\\nendobj\\n`;
        return offsets.length;
      }}

      // 1: Catalog
      // 2: Pages
      const catalogObj = 1;
      const pagesObj = 2;

      const pageObjIds = [];
      const imageObjIds = [];

      // Pre-reserve
      offsets.push(pdfStr.length);
      pdfStr += '1 0 obj\\n<< /Type /Catalog /Pages 2 0 R >>\\nendobj\\n';

      offsets.push(pdfStr.length);
      // Pages placeholder, will overwrite later
      const pagesPlaceholderIdx = pdfStr.length;
      pdfStr += '2 0 obj\\n<< /Type /Pages /Count ' + dataUrls.length + ' /Kids [';
      for (let i = 0; i < dataUrls.length; i++) {{
        pdfStr += `${{5 + i * 3}} 0 R `;
      }}
      pdfStr += '] >>\\nendobj\\n';

      dataUrls.forEach((dUrl, idx) => {{
        const base64Data = dUrl.split(',')[1];
        const binary = atob(base64Data);
        const imgLen = binary.length;

        // Image XObject
        const imgObjId = addObj(
          `<< /Type /XObject /Subtype /Image /Width ${{widthPt}} /Height ${{heightPt}} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${{imgLen}} >>\\nstream\\n` +
          binary +
          '\\nendstream'
        );

        // Content stream to draw image full page
        const contentStream = `q ${{widthPt}} 0 0 ${{heightPt}} 0 0 cm /Im${{idx + 1}} Do Q`;
        const contentObjId = addObj(
          `<< /Length ${{contentStream.length}} >>\\nstream\\n${{contentStream}}\\nendstream`
        );

        // Page Object
        addObj(
          `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${{widthPt}} ${{heightPt}}] /Contents ${{contentObjId}} 0 R /Resources << /XObject << /Im${{idx + 1}} ${{imgObjId}} 0 R >> >> >>`
        );
      }});

      const xrefOffset = pdfStr.length;
      pdfStr += `xref\\n0 ${{offsets.length + 1}}\\n0000000000 65535 f \\n`;
      offsets.forEach(off => {{
        pdfStr += String(off).padStart(10, '0') + ' 00000 n \\n';
      }});
      pdfStr += `trailer\\n<< /Size ${{offsets.length + 1}} /Root 1 0 R >>\\nstartxref\\n${{xrefOffset}}\\n%%EOF`;

      // Convert binary string to Uint8Array
      const len = pdfStr.length;
      const bytes = new Uint8Array(len);
      for (let i = 0; i < len; i++) {{
        bytes[i] = pdfStr.charCodeAt(i) & 0xff;
      }}
      return new Blob([bytes], {{ type: 'application/pdf' }});
    }}

    function updateDynamicCounts() {{
      const cfg = getDeckConfig();
      const total = DATA.length;
      const brandLabelEl = document.getElementById('brandLabel');
      const listTitleEl = document.getElementById('listTitle');
      const menuListSpan = menuList ? menuList.querySelector('span') : null;
      if (brandLabelEl) {{
        brandLabelEl.textContent = total > 0 ? `${{total}} ${{cfg.name}}` : `${{cfg.name}} (0)`;
      }}
      if (currentLang === 'en') {{
        if (menuListSpan) menuListSpan.textContent = `All ${{total}}`;
        if (listTitleEl) listTitleEl.textContent = `All ${{total}} ${{cfg.fullNameEn}}`;
      }} else if (currentLang === 'ja') {{
        if (menuListSpan) menuListSpan.textContent = `すべて ${{total}}件`;
        if (listTitleEl) listTitleEl.textContent = `全${{total}}件 · ${{cfg.fullNameEn}}`;
      }} else {{
        if (menuListSpan) menuListSpan.textContent = `전체 ${{total}}개 · All ${{total}}`;
        if (listTitleEl) listTitleEl.textContent = `전체 ${{total}}개 ${{cfg.fullNameKo}} · All ${{total}}`;
      }}
      if (browseCountLabel) {{
        if (currentLang === 'en') browseCountLabel.textContent = `All ${{total}} expressions`;
        else if (currentLang === 'ja') browseCountLabel.textContent = `全${{total}}件の表現`;
        else browseCountLabel.textContent = `전체 ${{total}}개 · All ${{total}} expressions`;
      }}
    }}

    function getFrontHintText(lang) {{
      if (lang === 'en') return 'Tap to flip / Swipe ← →';
      if (lang === 'ja') return 'タップで意味表示 / 左右にスワイプ ← →';
      return '탭하면 뜻이 보여요 · Tap to flip / 좌우로 쓸어 넘기기 · Swipe ← →';
    }}

    // --- Language Toggle Logic (공통 순환 토글 한/En/日) ---
    function setLanguage(lang, persist = true) {{
      if (lang !== 'ko' && lang !== 'en' && lang !== 'ja') lang = 'ko';
      currentLang = lang;
      document.documentElement.lang = lang;
      if (persist) {{
        try {{
          localStorage.setItem(KEY_LANG, lang);
        }} catch (e) {{}}
      }}
      if (window.pklLangCtrl && window.pklLangCtrl.getLang() !== lang) {{
        window.pklLangCtrl.setLang(lang, false);
      }}
      updateDynamicCounts();

      // Update share button, all moreMenu items, quiz title & bottom stats
      if (shareBtn) {{
        shareBtn.setAttribute('title', t('shareTitle'));
        shareBtn.setAttribute('aria-label', t('shareAria'));
      }}
      const setSpanText = (el, text) => {{
        if (!el) return;
        const sp = el.querySelector('span');
        if (sp) sp.textContent = text;
        else el.textContent = text;
      }};
      setSpanText(menuCards, t('menuCards'));
      setSpanText(menuQuiz, t('menuQuiz'));
      setSpanText(document.getElementById('menuReview'), t('menuReview'));
      setSpanText(shareBtn, t('menuShareLabel'));
      const menuFontSizeLabelEl = document.getElementById('menuFontSizeLabel');
      if (menuFontSizeLabelEl) menuFontSizeLabelEl.textContent = t('menuFontSizeLabel');
      const menuLangLabelEl = document.getElementById('menuLangLabel');
      if (menuLangLabelEl) menuLangLabelEl.textContent = t('menuLangLabel');
      updateThemeButtonUI(document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light');
      syncMenuLangPills();
      setSpanText(menuBrowse, t('menuBrowse'));
      setSpanText(listenBtn, t('listenBtn'));
      setSpanText(markKnow, t('markKnow'));
      setSpanText(markLearn, t('markLearn'));
      setSpanText(shuffleBtn, t('shuffleBtn'));
      setSpanText(downloadPdf, t('downloadPdf'));
      const resetSeenLabelEl = document.getElementById('resetSeenLabel');
      if (resetSeenLabelEl) resetSeenLabelEl.textContent = t('resetSeen');
      const menuClearCacheLabelEl = document.getElementById('menuClearCacheLabel');
      if (menuClearCacheLabelEl) menuClearCacheLabelEl.textContent = t('menuClearCache');
      const quizTitleEl = document.getElementById('quizTitle');
      if (quizTitleEl) quizTitleEl.textContent = t('quizTitle');
      updateStats();

      const deckSelectLabelEl = document.getElementById('deckSelectLabel');

      if (lang === 'en') {{
        moreText.textContent = 'More';
        frontHint.textContent = 'Tap to flip / Swipe ← →';
        swipeHint.textContent = 'Swipe left/right ← →';
        backWhyLabel.textContent = 'Why it means that';
        backExampleLabel.textContent = 'Example';
        listenFrontLabel.textContent = 'Listen';
        listenExLabel.textContent = 'Listen';
        btnBackToCards.textContent = '‹ Back to flashcards';
        browseHeading.textContent = 'Browse';
        browseDesc.innerHTML = 'Can\\'t recall the exact expression? Search by related keywords or situation.<br />Ex: nervous, stuck, secret, comparison';
        browseInput.placeholder = 'Search by keyword · Search';
        if (browseSheetTitle) browseSheetTitle.textContent = 'Browse';
        if (sheetBrowseInput) sheetBrowseInput.placeholder = 'Search by keyword · Search';
        if (deckSelectLabelEl) deckSelectLabelEl.textContent = 'Learning Deck';
      }} else if (lang === 'ja') {{
        moreText.textContent = 'その他';
        frontHint.textContent = 'タップで意味表示 / 左右にスワイプ ← →';
        swipeHint.textContent = '左右にスワイプ ← →';
        backWhyLabel.textContent = '意味・ニュアンス';
        backExampleLabel.textContent = '例文';
        listenFrontLabel.textContent = '再生';
        listenExLabel.textContent = '再生';
        btnBackToCards.textContent = '‹ カードに戻る';
        browseHeading.textContent = '検索';
        browseDesc.innerHTML = '思い浮かぶキーワードで表現を探せます。<br />例: 緊張 · 秘密 · nervous';
        browseInput.placeholder = 'キーワードで検索';
        if (browseSheetTitle) browseSheetTitle.textContent = '検索';
        if (sheetBrowseInput) sheetBrowseInput.placeholder = 'キーワードで検索';
        if (deckSelectLabelEl) deckSelectLabelEl.textContent = '学習言語 · Deck';
      }} else {{
        moreText.textContent = '더보기';
        frontHint.textContent = '탭하면 뜻이 보여요 · Tap to flip / 좌우로 쓸어 넘기기 · Swipe ← →';
        swipeHint.textContent = '좌우로 쓸어 넘기기 · Swipe ← →';
        backWhyLabel.textContent = 'Why it means that · 왜?';
        backExampleLabel.textContent = 'Example · 예문';
        listenFrontLabel.textContent = '듣기';
        listenExLabel.textContent = '듣기';
        btnBackToCards.textContent = '‹ 플래시카드로 돌아가기 · Back to flashcards';
        browseHeading.textContent = '찾아보기';
        browseDesc.innerHTML = '그게 뭐였더라... 아리까리할 때, 기억나는 연관 단어로 찾아보세요.<br />예: 긴장 · 곤란 · 비밀 · nervous';
        browseInput.placeholder = '연관 단어로 검색 · Search';
        if (browseSheetTitle) browseSheetTitle.textContent = '찾아보기';
        if (sheetBrowseInput) sheetBrowseInput.placeholder = '연관 단어로 검색 · Search';
        if (deckSelectLabelEl) deckSelectLabelEl.textContent = '학습 언어 · Deck';
      }}
      if (typeof syncSelectStudyLangToggleBtns === 'function') {{
        syncSelectStudyLangToggleBtns(currentDeck, lang);
      }}
      if (dockListenBtn) {{
        dockListenBtn.setAttribute('aria-label', t('dockListen'));
        dockListenBtn.title = t('dockListen');
      }}
      if (dockCopyBtn) {{
        const copyTitle = t(!isFlipped ? 'exprCopyTitle' : 'exampleCopyTitle');
        dockCopyBtn.title = copyTitle;
        dockCopyBtn.setAttribute('aria-label', copyTitle);
      }}
      const copyExEl = document.getElementById('btnCopyExample');
      if (copyExEl) {{
        copyExEl.title = t('exampleCopyTitle');
        copyExEl.setAttribute('aria-label', t('exampleCopyTitle'));
      }}
      if (browseView && browseView.style.display !== 'none') {{
        searchBrowse(browseInput.value);
      }} else {{
        updateBrowseFilterUI();
      }}
      if (browseSheetOverlay && browseSheetOverlay.classList.contains('open')) {{
        searchBrowseInSheet(sheetBrowseInput ? sheetBrowseInput.value : '');
      }}
      if (listSheet && listSheet.classList.contains('open')) {{
        renderList();
      }}
      if (quizSheet && quizSheet.classList.contains('open') && DATA.length > 0) {{
        renderQuizQuestion();
      }}
      if (reviewModal && reviewModal.classList.contains('open')) {{
        renderReview();
      }} else if (typeof localizeReviewStatic === 'function') {{
        localizeReviewStatic();
      }}
      if (typeof syncWcStatusUI === 'function') syncWcStatusUI();
      loadSoundSetting();
      renderCard(false);
    }}

    // --- UI Language 3-Pill Toggle inside #moreMenu (한 / En / 日) ---
    function syncMenuLangPills() {{
      document.querySelectorAll('#menuLangPills .menu-lang-pill').forEach(btn => {{
        const on = btn.dataset.lang === currentLang;
        btn.classList.toggle('active', on);
        btn.setAttribute('aria-pressed', on ? 'true' : 'false');
      }});
    }}
    document.querySelectorAll('#menuLangPills .menu-lang-pill').forEach(btn => {{
      btn.addEventListener('click', () => {{
        const next = btn.dataset.lang;
        if (next && next !== currentLang) {{
          if (typeof playTap === 'function') playTap();
          setLanguage(next, true);
        }} else {{
          syncMenuLangPills();
        }}
      }});
    }});
    syncMenuLangPills();

    // --- Unified Expressions Loader ---
    // 조회 순서: localStorage 캐시(de_expressions_cache_v1, 버전/updatedAt·metaKey 비교)
    //   → Firestore `expressions` (meta 1회 + 바뀐 경우에만 트랙 문서)
    //   → 실패/미적재 시 data/expressions.json 정적 폴백 → 그래도 실패하면 build.py 내장 DATA 유지
    const UNIFIED_DATA_FILE = 'data/expressions.json';
    const UNIFIED_CACHE_KEY = 'daily-express:expressions-unified-v2';
    const EXPRESSIONS_FB_CACHE_KEY = 'de_expressions_cache_v1';
    let ALL_UNIFIED_ITEMS = [];

    function readCachedExpressionsPayload() {{
      // 1) Firebase 캐시(de_expressions_cache_v1): {{version, schema, updatedAt, metaKey, source, syncedAt, items}}
      try {{
        const raw = localStorage.getItem(EXPRESSIONS_FB_CACHE_KEY);
        if (raw) {{
          const parsed = JSON.parse(raw);
          if (parsed && Array.isArray(parsed.items) && parsed.items.length) return parsed;
        }}
      }} catch (_) {{}}
      // 2) 레거시 캐시(daily-express:expressions-unified-v2)
      try {{
        const raw = localStorage.getItem(UNIFIED_CACHE_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.items)) return parsed;
      }} catch (_) {{}}
      return null;
    }}

    function cachedExpressionsMetaKey() {{
      try {{
        const raw = localStorage.getItem(EXPRESSIONS_FB_CACHE_KEY);
        if (!raw) return '';
        const parsed = JSON.parse(raw);
        return parsed && parsed.metaKey ? String(parsed.metaKey) : '';
      }} catch (_) {{}}
      return '';
    }}

    function saveCachedExpressionsPayload(payload, source) {{
      try {{
        const items = Array.isArray(payload.items) ? payload.items : [];
        const envelope = {{
          version: payload.version || 2,
          schema: payload.schema || 'unified-iso-639-1',
          updatedAt: payload.updatedAt || null,
          contentHash: payload.contentHash || null,
          metaKey: payload.metaKey || null,
          source: source || 'static',
          syncedAt: Date.now(),
          itemCount: items.length,
          items: items
        }};
        localStorage.setItem(EXPRESSIONS_FB_CACHE_KEY, JSON.stringify(envelope));
        // 레거시 키도 최신 내용으로 유지(이전 버전 앱·롤백 호환)
        localStorage.setItem(UNIFIED_CACHE_KEY, JSON.stringify({{ version: envelope.version, schema: envelope.schema, items: items }}));
      }} catch (_) {{}}
    }}

    function splitUnifiedItems(allItems) {{
      ALL_UNIFIED_ITEMS = Array.isArray(allItems) ? allItems : [];
      DECK_ITEMS_CACHE.en = ALL_UNIFIED_ITEMS.filter(it => String(it.trackId || 'en') === 'en');
      DECK_ITEMS_CACHE.ja = ALL_UNIFIED_ITEMS.filter(it => String(it.trackId || 'en') === 'ja');
    }}

    function applyExpressionsItems(items, preservePosition) {{
      if (typeof failedAudioKeys !== 'undefined') failedAudioKeys.clear();
      const prevItem = (preservePosition && DATA.length && order.length && DATA[order[pos]]) ? DATA[order[pos]] : null;
      const prevId = prevItem ? (prevItem.id || prevItem.e) : null;
      DATA = items;
      BROWSE_KEYWORDS = items.map(it => it.keywords || []);
      buildSearchIndex();
      loadSeen();
      loadKnown();
      loadLeitner();
      loadLikes();
      loadQuizHistory();
      order = priorityOrder();
      if (preservePosition && prevId) {{
        const foundPos = order.findIndex(idx => (DATA[idx].id || DATA[idx].e) === prevId);
        pos = foundPos >= 0 ? foundPos : Math.min(pos, Math.max(0, order.length - 1));
      }} else {{
        pos = 0;
      }}
      updateDynamicCounts();
    }}

    async function fetchAndSyncExpressions(hasCached) {{
      let payload = null;
      let source = null;

      // 1) Firestore `expressions` — meta 문서 1회 비교, 바뀐 경우에만 트랙 문서 읽기
      try {{
        const fb = window.DeFirebaseData || window.FirebaseDataCache;
        if (fb && typeof fb.loadExpressions === 'function') {{
          const r = await fb.loadExpressions({{ cachedMetaKey: cachedExpressionsMetaKey() }});
          if (r && r.status === 'unchanged') {{
            const cachedNow = readCachedExpressionsPayload();
            return cachedNow && Array.isArray(cachedNow.items) ? cachedNow.items : null;
          }}
          if (r && r.status === 'ok' && Array.isArray(r.items) && r.items.length) {{
            payload = {{
              version: r.version || 2,
              schema: r.schema || 'unified-iso-639-1',
              updatedAt: r.updatedAt || null,
              contentHash: r.contentHash || null,
              metaKey: r.metaKey || null,
              items: r.items
            }};
            source = 'firestore';
          }}
        }}
      }} catch (_) {{}}

      // 2) 정적 폴백: data/expressions.json
      if (!payload) {{
        try {{
          const resp = await fetch(UNIFIED_DATA_FILE, {{ cache: 'no-cache' }});
          if (resp && resp.ok) {{
            const p = await resp.json();
            if (p && Array.isArray(p.items)) {{
              payload = p;
              source = 'static';
            }}
          }}
        }} catch (_) {{}}
      }}

      if (!payload) return null;

      const nextRaw = JSON.stringify(payload.items);
      const prev = readCachedExpressionsPayload();
      const prevRaw = prev ? JSON.stringify(prev.items) : null;
      saveCachedExpressionsPayload(payload, source);
      splitUnifiedItems(payload.items);
      if (hasCached && prevRaw !== nextRaw) {{
        applyExpressionsItems(DECK_ITEMS_CACHE[currentDeck] || [], true);
        renderCard(true);
        updateStats();
        if (browseView && browseView.style.display !== 'none') {{
          searchBrowse(browseInput.value);
        }}
        if (listSheet && listSheet.classList.contains('open')) {{
          renderList();
        }}
      }}
      return payload.items;
    }}

    const STUDY_LANG_OPTIONS = [
      {{ deck: 'en', flag: '🇺🇸', code: 'EN', labels: {{ ko: '영어', en: 'English', ja: '英語' }} }},
      {{ deck: 'ja', flag: '🇯🇵', code: 'JP', labels: {{ ko: '일본어', en: 'Japanese', ja: '日本語' }} }},
    ];
    const studyLangToggleBtns = [];

    function SelectStudyLangToggleBtn(options) {{
      const opts = options || {{}};
      const display = opts.display === 'compact' ? 'compact' : 'fill';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = opts.id || ('studyLangToggle_' + display);
      btn.className = 'prj-btn study-lang-toggle is-' + display;
      btn.dataset.display = display;
      btn.addEventListener('click', () => {{
        const curIdx = Math.max(0, STUDY_LANG_OPTIONS.findIndex((item) => item.deck === currentDeck));
        const nextOpt = STUDY_LANG_OPTIONS[(curIdx + 1) % STUDY_LANG_OPTIONS.length];
        switchDeck(nextOpt.deck);
      }});
      studyLangToggleBtns.push(btn);
      return btn;
    }}

    function syncSelectStudyLangToggleBtns(deck, lang) {{
      const activeOpt = STUDY_LANG_OPTIONS.find((item) => item.deck === deck) || STUDY_LANG_OPTIONS[0];
      const l = lang || currentLang || 'ko';
      const langLabel = activeOpt.labels[l] || activeOpt.labels.ko;
      const ariaSwitch = l === 'en' ? 'Switch study language' : (l === 'ja' ? '学習言語を切り替え' : '학습 언어 전환');
      studyLangToggleBtns.forEach((btn) => {{
        const display = btn.dataset.display;
        btn.setAttribute('aria-label', ariaSwitch + ': ' + langLabel);
        btn.title = ariaSwitch + ' (' + langLabel + ')';
        if (display === 'compact') {{
          btn.innerHTML = '<span class="slt-flag">' + activeOpt.flag + '</span><span class="slt-code">' + activeOpt.code + '</span>';
        }} else {{
          btn.innerHTML = '<span class="slt-main"><span class="slt-flag">' + activeOpt.flag + '</span><span class="slt-label">' + langLabel + '</span></span><span class="slt-cycle" aria-hidden="true">⇄</span>';
        }}
      }});
    }}

    if (menuStudyLangSlot) {{
      menuStudyLangSlot.appendChild(SelectStudyLangToggleBtn({{ id: 'menuStudyLangToggleBtn', display: 'fill' }}));
    }}
    if (dockStudyLangSlot) {{
      dockStudyLangSlot.appendChild(SelectStudyLangToggleBtn({{ id: 'dockStudyLangToggleBtn', display: 'compact' }}));
    }}

    function updateDeckUI(deck) {{
      document.documentElement.setAttribute('data-deck', deck);
      syncSelectStudyLangToggleBtns(deck, currentLang);
      if (deckActiveBadge) {{
        deckActiveBadge.textContent = deck === 'ja' ? 'JA' : 'EN';
      }}
    }}

    async function loadAndApplyDeck(deck) {{
      currentDeck = deck;
      updateDeckUI(deck);
      if (ALL_UNIFIED_ITEMS.length) {{
        applyExpressionsItems(DECK_ITEMS_CACHE[deck] || [], false);
        renderCard(true);
        updateStats();
        return;
      }}
      const cached = readCachedExpressionsPayload();
      if (cached && Array.isArray(cached.items)) {{
        splitUnifiedItems(cached.items);
        applyExpressionsItems(DECK_ITEMS_CACHE[deck] || [], false);
        renderCard(true);
        fetchAndSyncExpressions(true);
      }} else {{
        const freshItems = await fetchAndSyncExpressions(false);
        if (freshItems && freshItems.length) {{
          applyExpressionsItems(DECK_ITEMS_CACHE[deck] || [], false);
        }} else if (DATA.length) {{
          // Firestore·정적 JSON 둘 다 실패 → build.py가 내장한 DATA(영어 덱)로 폴백
          const embedded = DATA.filter(it => String(it.trackId || 'en') === deck);
          applyExpressionsItems(embedded, false);
        }} else {{
          applyExpressionsItems([], false);
        }}
        renderCard(true);
      }}
      updateStats();
    }}

    // --- WordCloud 3D Translucent Glass Sphere (1000+ Ready · Flower/Fruit Nodes) ---
    const menuWordCloud = document.getElementById('menuWordCloud');
    const wordCloudView = document.getElementById('wordCloudView');
    const wcBackBtn = document.getElementById('wcBackBtn');
    const wcScopeBtn = document.getElementById('wcScopeBtn');
    const wcLegendUnseenBtn = document.getElementById('wcLegendUnseenBtn');
    const wcLegendSeenBtn = document.getElementById('wcLegendSeenBtn');
    const wcHintDrag = document.getElementById('wcHintDrag');
    const wcRefreshBtn = document.getElementById('wcRefreshBtn');
    const wcSearchInput = document.getElementById('wcSearchInput');
    const wcSearchClear = document.getElementById('wcSearchClear');
    const wcZoomInBtn = document.getElementById('wcZoomInBtn');
    const wcZoomOutBtn = document.getElementById('wcZoomOutBtn');
    const wcStage = document.getElementById('wcStage');
    const wcCanvas = document.getElementById('wordCloudCanvas');
    const wcPopover = document.getElementById('wcPopover');
    const wcPopCloseBtn = document.getElementById('wcPopCloseBtn');
    const wcPopExpr = document.getElementById('wcPopExpr');
    const wcPopReading = document.getElementById('wcPopReading');
    const wcPopKo = document.getElementById('wcPopKo');
    const wcPopEn = document.getElementById('wcPopEn');
    const wcPopLinks = document.getElementById('wcPopLinks');
    const wcPopListenBtn = document.getElementById('wcPopListenBtn');
    const wcPopGoBtn = document.getElementById('wcPopGoBtn');

    let wcScope = 'all';   // 'all' | 'en' | 'ja'
    let wcStatus = 'all';  // 'all' | 'unseen' | 'seen'
    let wcNodes = [];
    let wcSelectedKey = null;
    let wcRafId = null;

    // 3D Sphere camera & physics state
    let wcYaw = 0.35;
    let wcPitch = -0.18;
    let wcVelYaw = 0.0022;
    let wcVelPitch = 0;
    let wcZoom = 1.0;
    let wcTargetZoom = 1.0;
    let wcTargetYaw = null;
    let wcTargetPitch = null;
    let wcDragging = false;
    let wcMoved = false;
    let wcLastX = 0;
    let wcLastY = 0;
    let wcPinchDist = 0;
    let wcTouchStartZoom = 1.0;

    // Bottom legend cycle-filter pills (synced with #wcScopeBtn)
    // wcStatus: 'all' | 'unseen' | 'unseen:ja' | 'unseen:en' | 'seen' | 'seen:ja' | 'seen:en'
    function parseWcStatus(st) {{
      if (st === 'unseen' || st === 'seen') return {{ kind: st, track: 'all' }};
      if (st === 'unseen:ja' || st === 'seen:ja') return {{ kind: st.slice(0, st.indexOf(':')), track: 'ja' }};
      if (st === 'unseen:en' || st === 'seen:en') return {{ kind: st.slice(0, st.indexOf(':')), track: 'en' }};
      return {{ kind: 'all', track: 'all' }};
    }}

    function wcStatusValue(kind, scope) {{
      if (kind !== 'unseen' && kind !== 'seen') return 'all';
      return (scope === 'en' || scope === 'ja') ? `${{kind}}:${{scope}}` : kind;
    }}

    function setWcScopeBtnLabel() {{
      if (!wcScopeBtn) return;
      wcScopeBtn.textContent = wcScope === 'en' ? '🇺🇸' : (wcScope === 'ja' ? '🇯🇵' : '🌐');
      const scopeLabel = wcScope === 'en' ? t('wcScopeAriaEn') : (wcScope === 'ja' ? t('wcScopeAriaJa') : t('wcScopeAriaAll'));
      wcScopeBtn.setAttribute('aria-label', scopeLabel);
      wcScopeBtn.title = scopeLabel;
    }}

    function syncWcStatusUI() {{
      const info = parseWcStatus(wcStatus);
      const unseenBtn = document.getElementById('wcLegendUnseenBtn');
      const seenBtn = document.getElementById('wcLegendSeenBtn');
      const dragHint = document.getElementById('wcHintDrag');
      const groupPill = document.getElementById('wcHintPill');
      let unseenLabel = t('wcLegendUnseen');
      let seenLabel = t('wcLegendSeen');
      let unseenSel = false, seenSel = false, unseenMute = false, seenMute = false;
      if (info.kind === 'unseen') {{
        unseenSel = true;
        seenMute = true;
        unseenLabel = info.track === 'ja' ? t('wcLegendUnseenJa') : (info.track === 'en' ? t('wcLegendUnseenEn') : t('wcLegendUnseen'));
        seenLabel = t('wcLegendSeenMuted');
      }} else if (info.kind === 'seen') {{
        seenSel = true;
        unseenMute = true;
        seenLabel = info.track === 'ja' ? t('wcLegendSeenJa') : (info.track === 'en' ? t('wcLegendSeenEn') : t('wcLegendSeen'));
        unseenLabel = t('wcLegendUnseenMuted');
      }}
      if (unseenBtn) {{
        unseenBtn.textContent = unseenLabel;
        unseenBtn.classList.toggle('is-selected', unseenSel);
        unseenBtn.classList.toggle('is-muted', unseenMute);
        unseenBtn.setAttribute('aria-pressed', unseenSel ? 'true' : 'false');
        unseenBtn.title = t('wcLegendUnseenTitle');
      }}
      if (seenBtn) {{
        seenBtn.textContent = seenLabel;
        seenBtn.classList.toggle('is-selected', seenSel);
        seenBtn.classList.toggle('is-muted', seenMute);
        seenBtn.setAttribute('aria-pressed', seenSel ? 'true' : 'false');
        seenBtn.title = t('wcLegendSeenTitle');
      }}
      if (dragHint) dragHint.textContent = t('wcHintDrag');
      if (groupPill) groupPill.setAttribute('aria-label', t('wcLegendGroupAria'));
      // Surrounding 지식맵 static UI (kept in sync with UI_I18N ko/en/ja)
      const wcTitleEl = document.getElementById('wcTitle');
      if (wcTitleEl) {{
        const sp = wcTitleEl.querySelector('span');
        if (sp) sp.textContent = t('wcTitle');
      }}
      if (wcBackBtn) {{
        wcBackBtn.setAttribute('aria-label', t('wcBack'));
        wcBackBtn.title = t('wcBack');
      }}
      if (wcRefreshBtn) {{
        wcRefreshBtn.setAttribute('aria-label', t('wcRefreshTitle'));
        wcRefreshBtn.title = t('wcRefreshTitle');
      }}
      setWcScopeBtnLabel();
      if (wcSearchInput) wcSearchInput.placeholder = t('wcSearchPlaceholder');
      if (wcSearchClear) wcSearchClear.setAttribute('aria-label', t('wcSearchClearAria'));
      if (wcZoomInBtn) wcZoomInBtn.setAttribute('aria-label', t('wcZoomInAria'));
      if (wcZoomOutBtn) wcZoomOutBtn.setAttribute('aria-label', t('wcZoomOutAria'));
      if (wcPopCloseBtn) wcPopCloseBtn.setAttribute('aria-label', t('wcCloseAria'));
      if (wcPopListenBtn) wcPopListenBtn.textContent = t('wcPopListen');
      if (wcPopGoBtn) wcPopGoBtn.textContent = t('wcPopGo');
    }}

    function setWcStatus(next) {{
      const validStates = ['all', 'unseen', 'unseen:ja', 'unseen:en', 'seen', 'seen:ja', 'seen:en'];
      wcStatus = validStates.indexOf(next) >= 0 ? next : 'all';
      const info = parseWcStatus(wcStatus);
      // Keep the top scope chip aligned: a language-specific status owns the scope, and
      // returning to 'all' always shows every node (scope back to ALL).
      wcScope = info.kind === 'all' ? 'all' : info.track;
      setWcScopeBtnLabel();
      wcSelectedKey = null;
      if (wcPopover) wcPopover.classList.remove('open');
      syncWcStatusUI();
      buildWordCloudScene();
    }}

    function cycleWcLegendStatus(kind) {{
      const cyc = kind === 'seen'
        ? ['seen', 'seen:ja', 'seen:en']
        : ['unseen', 'unseen:ja', 'unseen:en'];
      const idx = cyc.indexOf(wcStatus);
      // From 'all' (or the other kind) -> kind:all -> kind:ja -> kind:en -> all
      const next = idx === -1 ? cyc[0] : (idx + 1 < cyc.length ? cyc[idx + 1] : 'all');
      setWcStatus(next);
    }}

    function getSeenSetForTrack(trackId) {{
      if (trackId === currentDeck) {{
        return new Set(seenArray.map(String));
      }}
      try {{
        const cfg = getDeckConfig(trackId);
        if (cfg && cfg.seenKey) {{
          const raw = localStorage.getItem(cfg.seenKey);
          if (raw) {{
            const arr = JSON.parse(raw);
            if (Array.isArray(arr)) return new Set(arr.map(String));
          }}
        }}
      }} catch (_) {{}}
      return new Set();
    }}

    function isNodeSeen(trackId, itemId) {{
      return getSeenSetForTrack(trackId).has(String(itemId));
    }}

    // Draw custom crisp Flower (Rose / Sakura) or Fruit (Apple / Persimmon) vector glyph
    function drawSphereNodeGlyph(ctx, x, y, r, trackId, isSeen, alpha) {{
      ctx.save();
      ctx.globalAlpha = Math.max(0.12, Math.min(1, alpha));
      ctx.translate(x, y);
      if (!isSeen) {{
        if (trackId === 'ja') {{
          // 🌸 Cherry Blossom (Sakura): 5 soft pink petals + golden center
          for (let p = 0; p < 5; p++) {{
            ctx.save();
            ctx.rotate((p * Math.PI * 2) / 5 - Math.PI / 2);
            ctx.beginPath();
            ctx.moveTo(0, 0);
            ctx.bezierCurveTo(-r * 0.55, -r * 0.45, -r * 0.42, -r * 1.05, 0, -r * 0.88);
            ctx.bezierCurveTo(r * 0.42, -r * 1.05, r * 0.55, -r * 0.45, 0, 0);
            ctx.fillStyle = p % 2 === 0 ? '#f9a8d4' : '#fbcfe8';
            ctx.fill();
            ctx.strokeStyle = 'rgba(219, 39, 119, 0.35)';
            ctx.lineWidth = 0.7;
            ctx.stroke();
            ctx.restore();
          }}
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
          ctx.fillStyle = '#fbbf24';
          ctx.fill();
        }} else {{
          // 🌹 Rose: layered crimson petals + emerald sepal leaves
          ctx.fillStyle = '#10b981';
          ctx.beginPath();
          ctx.ellipse(-r * 0.48, r * 0.46, r * 0.36, r * 0.16, -0.5, 0, Math.PI * 2);
          ctx.ellipse(r * 0.48, r * 0.46, r * 0.36, r * 0.16, 0.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
          ctx.fillStyle = '#e11d48';
          ctx.fill();
          ctx.beginPath();
          ctx.arc(-r * 0.12, -r * 0.08, r * 0.54, 0, Math.PI * 2);
          ctx.fillStyle = '#fb7185';
          ctx.fill();
          ctx.beginPath();
          ctx.arc(r * 0.06, r * 0.04, r * 0.30, 0, Math.PI * 2);
          ctx.fillStyle = '#be123c';
          ctx.fill();
        }}
      }} else {{
        if (trackId === 'ja') {{
          // 🍊 Persimmon (감): warm orange-red rounded fruit + 4-leaf green calyx (꼭지)
          const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r * 0.88);
          grad.addColorStop(0, '#fdba74');
          grad.addColorStop(0.45, '#f97316');
          grad.addColorStop(1, '#c2410c');
          ctx.beginPath();
          ctx.ellipse(0, r * 0.08, r * 0.84, r * 0.74, 0, 0, Math.PI * 2);
          ctx.fillStyle = grad;
          ctx.fill();
          // Green 4-point calyx leaf on top
          ctx.fillStyle = '#15803d';
          ctx.beginPath();
          ctx.moveTo(0, -r * 0.52);
          ctx.lineTo(-r * 0.44, -r * 0.72);
          ctx.lineTo(-r * 0.14, -r * 0.42);
          ctx.lineTo(0, -r * 0.84);
          ctx.lineTo(r * 0.14, -r * 0.42);
          ctx.lineTo(r * 0.44, -r * 0.72);
          ctx.closePath();
          ctx.fill();
        }} else {{
          // 🍎 Apple: glossy red apple + stem + green leaf
          const grad = ctx.createRadialGradient(-r * 0.28, -r * 0.22, r * 0.1, 0, 0, r * 0.88);
          grad.addColorStop(0, '#fca5a5');
          grad.addColorStop(0.35, '#ef4444');
          grad.addColorStop(1, '#b91c1c');
          ctx.beginPath();
          ctx.arc(-r * 0.22, r * 0.08, r * 0.62, 0, Math.PI * 2);
          ctx.arc(r * 0.22, r * 0.08, r * 0.62, 0, Math.PI * 2);
          ctx.fillStyle = grad;
          ctx.fill();
          ctx.strokeStyle = '#78350f';
          ctx.lineWidth = Math.max(1.2, r * 0.16);
          ctx.beginPath();
          ctx.moveTo(0, -r * 0.42);
          ctx.lineTo(r * 0.08, -r * 0.86);
          ctx.stroke();
          ctx.fillStyle = '#22c55e';
          ctx.beginPath();
          ctx.ellipse(r * 0.34, -r * 0.66, r * 0.32, r * 0.16, -0.45, 0, Math.PI * 2);
          ctx.fill();
        }}
      }}
      ctx.restore();
    }}

    function buildWordCloudScene(focusItem = null) {{
      if (!wcCanvas || !wcStage) return;
      const w = wcStage.clientWidth || 390;
      const h = wcStage.clientHeight || 640;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      wcCanvas.width = Math.floor(w * dpr);
      wcCanvas.height = Math.floor(h * dpr);

      const enSeen = getSeenSetForTrack('en');
      const jaSeen = getSeenSetForTrack('ja');
      const stInfo = parseWcStatus(wcStatus);
      const pool = (ALL_UNIFIED_ITEMS || []).filter((it) => {{
        const tid = String(it.trackId || 'en');
        if (wcScope !== 'all' && tid !== wcScope) return false;
        if (stInfo.track !== 'all' && tid !== stInfo.track) return false;
        const seen = tid === 'ja' ? jaSeen.has(String(it.id)) : enSeen.has(String(it.id));
        if (stInfo.kind === 'seen' && !seen) return false;
        if (stInfo.kind === 'unseen' && seen) return false;
        return true;
      }});
      if (!pool.length) {{
        wcNodes = [];
        return;
      }}

      // Fibonacci Sphere uniform placement (handles 100 to 2,000+ expressions evenly!)
      const n = pool.length;
      const goldenAngle = Math.PI * (3 - Math.sqrt(5));
      wcNodes = pool.map((it, idx) => {{
        const tid = String(it.trackId || 'en');
        const key = `${{tid}}:${{it.id}}`;
        const seen = tid === 'ja' ? jaSeen.has(String(it.id)) : enSeen.has(String(it.id));
        const y = n === 1 ? 0 : 1 - (idx / (n - 1)) * 2;
        const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
        const theta = goldenAngle * idx;
        const x = Math.cos(theta) * radiusAtY;
        const z = Math.sin(theta) * radiusAtY;
        const raw = it.e || '';
        const label = raw.length > 20 ? raw.slice(0, 18) + '…' : raw;
        return {{
          key,
          trackId: tid,
          item: it,
          seen,
          label,
          sx: x,
          sy: y,
          sz: z,
          px: 0,
          py: 0,
          pz: 0,
          scale: 1,
          hitR: 22
        }};
      }});

      if (focusItem) {{
        const fk = `${{String(focusItem.trackId || 'en')}}:${{focusItem.id}}`;
        const fNode = wcNodes.find(nd => nd.key === fk);
        if (fNode) rotateSphereToNode(fNode, true);
      }}
    }}

    function rotateSphereToNode(node, zoomIn = true) {{
      if (!node) return;
      // Rotate unit vector (sx, sy, sz) to front-center (0, 0, +1)
      // First Yaw around Y: x' = sx*cos(yaw) + sz*sin(yaw) = 0 -> tan(yaw) = -sx/sz
      // z' = -sx*sin(yaw) + sz*cos(yaw) > 0
      const targetYaw = Math.atan2(-node.sx, node.sz);
      const zAfterYaw = -node.sx * Math.sin(targetYaw) + node.sz * Math.cos(targetYaw);
      // Then Pitch around X: y'' = sy*cos(pitch) - z'*sin(pitch) = 0 -> tan(pitch) = sy/z'
      const targetPitch = Math.atan2(node.sy, zAfterYaw);
      wcTargetYaw = targetYaw;
      wcTargetPitch = Math.max(-1.25, Math.min(1.25, targetPitch));
      wcVelYaw = 0;
      wcVelPitch = 0;
      if (zoomIn) wcTargetZoom = Math.max(wcZoom, 1.32);
    }}

    function projectSpherePoint(x, y, z, cx, cy, R) {{
      const cyaw = Math.cos(wcYaw), syaw = Math.sin(wcYaw);
      const cpitch = Math.cos(wcPitch), spitch = Math.sin(wcPitch);
      // Yaw around Y
      const x1 = x * cyaw + z * syaw;
      const z1 = -x * syaw + z * cyaw;
      // Pitch around X
      const y2 = y * cpitch - z1 * spitch;
      const z2 = y * spitch + z1 * cpitch;
      const persp = 2.6 / (2.6 - z2 * 0.55);
      return {{
        px: cx + x1 * R * persp,
        py: cy + y2 * R * persp,
        pz: z2,
        persp
      }};
    }}

    function drawWordCloudFrame() {{
      if (!wcCanvas || !wcStage || !wordCloudView || wordCloudView.style.display !== 'flex') return;
      const ctx = wcCanvas.getContext('2d');
      if (!ctx) return;
      const w = wcStage.clientWidth || 390;
      const h = wcStage.clientHeight || 640;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (wcCanvas.width !== Math.floor(w * dpr) || wcCanvas.height !== Math.floor(h * dpr)) {{
        wcCanvas.width = Math.floor(w * dpr);
        wcCanvas.height = Math.floor(h * dpr);
      }}
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      // Update camera physics
      if (wcTargetYaw !== null && wcTargetPitch !== null) {{
        // Shortest angular delta for yaw
        let dyaw = wcTargetYaw - wcYaw;
        while (dyaw > Math.PI) dyaw -= Math.PI * 2;
        while (dyaw < -Math.PI) dyaw += Math.PI * 2;
        const dpitch = wcTargetPitch - wcPitch;
        wcYaw += dyaw * 0.14;
        wcPitch += dpitch * 0.14;
        if (Math.abs(dyaw) < 0.004 && Math.abs(dpitch) < 0.004) {{
          wcYaw = wcTargetYaw;
          wcPitch = wcTargetPitch;
          wcTargetYaw = null;
          wcTargetPitch = null;
        }}
      }} else if (!wcDragging) {{
        wcYaw += wcVelYaw;
        wcPitch = Math.max(-1.25, Math.min(1.25, wcPitch + wcVelPitch));
        wcVelYaw *= 0.94;
        wcVelPitch *= 0.92;
        if (!wcSelectedKey && Math.abs(wcVelYaw) < 0.0012) {{
          wcYaw += 0.0014;
        }}
      }}
      wcZoom += (wcTargetZoom - wcZoom) * 0.16;

      const isDark = document.documentElement.getAttribute('data-theme') === 'dark' ||
        (!document.documentElement.getAttribute('data-theme') && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);

      const cx = w * 0.5;
      const cy = wcSelectedKey ? h * 0.36 : h * 0.47;
      const baseR = Math.min(w, h) * 0.40 * wcZoom;

      // 1. Draw Translucent 3D Glass Sphere Backdrop
      ctx.save();
      const sphereGrad = ctx.createRadialGradient(
        cx - baseR * 0.32, cy - baseR * 0.32, baseR * 0.08,
        cx, cy, baseR * 1.04
      );
      if (isDark) {{
        sphereGrad.addColorStop(0, 'rgba(45, 212, 191, 0.18)');
        sphereGrad.addColorStop(0.55, 'rgba(15, 118, 110, 0.09)');
        sphereGrad.addColorStop(1, 'rgba(15, 23, 42, 0.34)');
      }} else {{
        sphereGrad.addColorStop(0, 'rgba(255, 255, 255, 0.68)');
        sphereGrad.addColorStop(0.55, 'rgba(15, 118, 110, 0.08)');
        sphereGrad.addColorStop(1, 'rgba(15, 118, 110, 0.16)');
      }}
      ctx.beginPath();
      ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
      ctx.fillStyle = sphereGrad;
      ctx.fill();
      ctx.strokeStyle = isDark ? 'rgba(94, 234, 212, 0.24)' : 'rgba(15, 118, 110, 0.22)';
      ctx.lineWidth = 1.4;
      ctx.stroke();

      // Subtle latitude / longitude grid rings for 3D depth cue
      ctx.strokeStyle = isDark ? 'rgba(94, 234, 212, 0.08)' : 'rgba(15, 118, 110, 0.08)';
      ctx.lineWidth = 0.8;
      for (let m = 0; m < 3; m++) {{
        const ang = (m * Math.PI) / 3;
        ctx.beginPath();
        for (let s = 0; s <= 40; s++) {{
          const t = (s / 40) * Math.PI * 2;
          const pt = projectSpherePoint(Math.cos(t) * Math.cos(ang), Math.sin(t), Math.cos(t) * Math.sin(ang), cx, cy, baseR * 0.99);
          if (s === 0) ctx.moveTo(pt.px, pt.py);
          else ctx.lineTo(pt.px, pt.py);
        }}
        ctx.stroke();
      }}
      ctx.restore();

      // 2. Project all sphere nodes
      const selNode = wcSelectedKey ? wcNodes.find(n => n.key === wcSelectedKey) : null;
      const connectedKeys = new Set();
      if (selNode && Array.isArray(selNode.item.cosSimilarity)) {{
        selNode.item.cosSimilarity.slice(0, 5).forEach(s => connectedKeys.add(s.key));
      }}

      wcNodes.forEach((nd) => {{
        const p = projectSpherePoint(nd.sx, nd.sy, nd.sz, cx, cy, baseR * 0.90);
        nd.px = p.px;
        nd.py = p.py;
        nd.pz = p.pz;
        nd.scale = p.persp;
      }});

      // 3. Draw curved glowing connection arcs between selected node & Top-5 neighbors
      if (selNode) {{
        (selNode.item.cosSimilarity || []).slice(0, 5).forEach((sim) => {{
          const nb = wcNodes.find(n => n.key === sim.key);
          if (!nb) return;
          ctx.save();
          // Midpoint lifted slightly outward along sphere normal for graceful 3D arc
          const mx = (selNode.sx + nb.sx) * 0.5;
          const my = (selNode.sy + nb.sy) * 0.5;
          const mz = (selNode.sz + nb.sz) * 0.5;
          const mLen = Math.hypot(mx, my, mz) || 1;
          const arcMid = projectSpherePoint((mx / mLen) * 1.16, (my / mLen) * 1.16, (mz / mLen) * 1.16, cx, cy, baseR * 0.90);
          ctx.beginPath();
          ctx.moveTo(selNode.px, selNode.py);
          ctx.quadraticCurveTo(arcMid.px, arcMid.py, nb.px, nb.py);
          ctx.strokeStyle = isDark ? 'rgba(94, 234, 212, 0.78)' : 'rgba(11, 143, 122, 0.78)';
          ctx.lineWidth = 2.1;
          ctx.setLineDash([5, 4]);
          ctx.stroke();
          ctx.restore();
        }});
      }}

      // 4. Painter's algorithm z-sort (back to front)
      const sortedNodes = [...wcNodes].sort((a, b) => a.pz - b.pz);
      const placedLabels = [];
      const maxLabels = Math.min(34, Math.round(18 * wcZoom));

      sortedNodes.forEach((nd) => {{
        const isSel = nd.key === wcSelectedKey;
        const isConn = connectedKeys.has(nd.key);
        const depthAlpha = 0.20 + ((nd.pz + 1) * 0.5) * 0.80;
        const alpha = wcSelectedKey && !isSel && !isConn ? depthAlpha * 0.34 : depthAlpha;
        const glyphR = (isSel ? 13 : (isConn ? 10.5 : 8.2)) * Math.max(0.75, Math.min(1.25, nd.scale * 0.92));
        nd.hitR = Math.max(18, glyphR + 10);

        // Selection or neighbor glow ring
        if (isSel || isConn) {{
          ctx.save();
          ctx.beginPath();
          ctx.arc(nd.px, nd.py, glyphR + (isSel ? 5 : 3), 0, Math.PI * 2);
          ctx.fillStyle = isSel
            ? (isDark ? 'rgba(45, 212, 191, 0.32)' : 'rgba(11, 143, 122, 0.22)')
            : (isDark ? 'rgba(94, 234, 212, 0.16)' : 'rgba(11, 143, 122, 0.12)');
          ctx.fill();
          ctx.strokeStyle = isDark ? '#5eead4' : '#0b8f7a';
          ctx.lineWidth = isSel ? 2.0 : 1.2;
          ctx.stroke();
          ctx.restore();
        }}

        drawSphereNodeGlyph(ctx, nd.px, nd.py, glyphR, nd.trackId, nd.seen, alpha);

        // LOD Label: always show for selected/connected, or front-facing non-overlapping nodes
        const showCandidate = isSel || isConn || (nd.pz > 0.18 && placedLabels.length < maxLabels);
        if (showCandidate) {{
          ctx.save();
          const fontSize = isSel ? 12 : (isConn ? 11 : 10);
          ctx.font = `${{isSel ? 700 : 600}} ${{fontSize}}px ${{getAppFontFamilyForCanvas()}}`;
          const tw = ctx.measureText(nd.label).width;
          const pw = tw + 14;
          const ph = fontSize + 8;
          const lx = Math.max(pw * 0.5 + 8, Math.min(w - pw * 0.5 - 8, nd.px));
          const ly = nd.py + glyphR + ph * 0.5 + 3;
          const overlaps = !isSel && !isConn && placedLabels.some((b) =>
            Math.abs(lx - b.x) < (pw + b.w) * 0.52 && Math.abs(ly - b.y) < (ph + b.h) * 0.56
          );
          if (!overlaps) {{
            placedLabels.push({{ x: lx, y: ly, w: pw, h: ph }});
            ctx.globalAlpha = isSel || isConn ? 1 : Math.min(0.92, depthAlpha);
            ctx.beginPath();
            ctx.roundRect(lx - pw * 0.5, ly - ph * 0.5, pw, ph, ph * 0.5);
            if (isSel) {{
              ctx.fillStyle = '#0b8f7a';
            }} else if (isDark) {{
              ctx.fillStyle = isConn ? 'rgba(13, 148, 136, 0.42)' : 'rgba(22, 30, 40, 0.76)';
            }} else {{
              ctx.fillStyle = isConn ? 'rgba(231, 244, 241, 0.95)' : 'rgba(255, 255, 255, 0.84)';
            }}
            ctx.fill();
            ctx.strokeStyle = isSel
              ? '#0b8f7a'
              : (isConn ? 'rgba(11, 143, 122, 0.65)' : (isDark ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.10)'));
            ctx.lineWidth = isSel ? 1.4 : 0.8;
            ctx.stroke();
            ctx.fillStyle = isSel ? '#ffffff' : (isDark ? '#f1f5f9' : '#111827');
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(nd.label, lx, ly + 0.5);
          }}
          ctx.restore();
        }}
      }});

      wcRafId = requestAnimationFrame(drawWordCloudFrame);
    }}

    function showWordCloudPopover(node) {{
      if (!node || !wcPopover) return;
      const it = node.item;
      const flag = node.trackId === 'ja' ? '🇯🇵' : '🇺🇸';
      const statusBadge = node.seen
        ? (node.trackId === 'ja' ? t('wcBadgeSeenJa') : t('wcBadgeSeenEn'))
        : (node.trackId === 'ja' ? t('wcBadgeUnseenJa') : t('wcBadgeUnseenEn'));
      wcPopExpr.textContent = `${{flag}} ${{it.e}} · ${{statusBadge}}`;
      if (it.r) {{
        wcPopReading.textContent = it.r;
        wcPopReading.style.display = 'block';
      }} else {{
        wcPopReading.style.display = 'none';
      }}
      wcPopKo.textContent = it.k || '';
      wcPopEn.textContent = it.m || '';
      wcPopLinks.innerHTML = '';
      const wcRows = [];
      (it.cosSimilarity || []).slice(0, 5).forEach((sim) => {{
        const target = findExpressionItem(sim.trackId, sim.id);
        if (!target) return;
        const f = sim.trackId === 'ja' ? '🇯🇵' : '🇺🇸';
        const pct = Math.max(1, Math.min(99, Math.round((Number(sim.score) || 0) * 100)));
        wcRows.push({{ sim, target, flag: f, label: target.e, pct }});
      }});
      buildWheelPicker(wcPopLinks, wcRows, (row) => {{
        const {{ sim, target }} = row;
        let existing = wcNodes.find(n => n.key === sim.key);
        if (!existing) {{
          if (wcScope !== 'all' && sim.trackId !== wcScope) {{
            wcScope = 'all';
            setWcScopeBtnLabel();
          }}
          if (wcStatus !== 'all') {{
            wcStatus = 'all';
            syncWcStatusUI();
          }}
          buildWordCloudScene(target);
          existing = wcNodes.find(n => n.key === sim.key);
        }}
        if (existing) {{
          wcSelectedKey = existing.key;
          rotateSphereToNode(existing, true);
          showWordCloudPopover(existing);
        }}
      }});
      wcPopover.classList.add('open');
      if (typeof playTap === 'function') playTap();
    }}

    function openWordCloud() {{
      moreMenu.classList.remove('open');
      stopSpeaking();
      wcSelectedKey = null;
      wcZoom = 1.0;
      wcTargetZoom = 1.0;
      wcTargetYaw = null;
      wcTargetPitch = null;
      if (wcPopover) wcPopover.classList.remove('open');
      wordCloudView.style.display = 'flex';
      syncWcStatusUI();
      buildWordCloudScene();
      if (wcRafId) cancelAnimationFrame(wcRafId);
      wcRafId = requestAnimationFrame(drawWordCloudFrame);
    }}

    function closeWordCloud() {{
      if (wcRafId) {{
        cancelAnimationFrame(wcRafId);
        wcRafId = null;
      }}
      if (wcPopover) wcPopover.classList.remove('open');
      wordCloudView.style.display = 'none';
    }}

    if (menuWordCloud) menuWordCloud.addEventListener('click', openWordCloud);
    if (wcBackBtn) wcBackBtn.addEventListener('click', closeWordCloud);
    if (wcPopCloseBtn) wcPopCloseBtn.addEventListener('click', () => {{
      wcSelectedKey = null;
      wcTargetZoom = 1.0;
      if (wcPopover) wcPopover.classList.remove('open');
    }});
    if (wcScopeBtn) wcScopeBtn.addEventListener('click', () => {{
      const orderScopes = ['all', 'en', 'ja'];
      const curInfo = parseWcStatus(wcStatus);
      wcScope = orderScopes[(orderScopes.indexOf(wcScope) + 1) % orderScopes.length];
      // Keep the legend status aligned with the chosen scope (e.g. unseen + en -> unseen:en)
      wcStatus = wcStatusValue(curInfo.kind, wcScope);
      setWcScopeBtnLabel();
      wcSelectedKey = null;
      if (wcPopover) wcPopover.classList.remove('open');
      syncWcStatusUI();
      buildWordCloudScene();
    }});
    if (wcLegendUnseenBtn) wcLegendUnseenBtn.addEventListener('click', () => cycleWcLegendStatus('unseen'));
    if (wcLegendSeenBtn) wcLegendSeenBtn.addEventListener('click', () => cycleWcLegendStatus('seen'));
    syncWcStatusUI();
    if (wcRefreshBtn) wcRefreshBtn.addEventListener('click', () => {{
      wcSelectedKey = null;
      wcTargetZoom = 1.0;
      wcTargetYaw = null;
      wcTargetPitch = null;
      wcYaw = 0.35;
      wcPitch = -0.18;
      if (wcPopover) wcPopover.classList.remove('open');
    }});
    if (wcZoomInBtn) wcZoomInBtn.addEventListener('click', () => {{
      wcTargetZoom = Math.min(2.4, wcTargetZoom + 0.25);
    }});
    if (wcZoomOutBtn) wcZoomOutBtn.addEventListener('click', () => {{
      wcTargetZoom = Math.max(0.75, wcTargetZoom - 0.25);
    }});

    // Search inside 3D Sphere -> rotate directly to matching node
    if (wcSearchInput) {{
      wcSearchInput.addEventListener('input', () => {{
        const q = (wcSearchInput.value || '').trim().toLowerCase();
        if (wcSearchClear) wcSearchClear.style.display = q ? 'inline-block' : 'none';
        if (!q) return;
        let best = null;
        for (const nd of wcNodes) {{
          const e = (nd.item.e || '').toLowerCase();
          const k = (nd.item.k || '').toLowerCase();
          const m = (nd.item.m || '').toLowerCase();
          if (e.includes(q) || k.includes(q) || m.includes(q)) {{
            best = nd;
            break;
          }}
        }}
        if (best) {{
          wcSelectedKey = best.key;
          rotateSphereToNode(best, true);
          showWordCloudPopover(best);
        }}
      }});
    }}
    if (wcSearchClear) {{
      wcSearchClear.addEventListener('click', () => {{
        if (wcSearchInput) wcSearchInput.value = '';
        wcSearchClear.style.display = 'none';
      }});
    }}

    // Drag rotation + pinch zoom + tap node selection
    if (wcCanvas) {{
      wcCanvas.addEventListener('pointerdown', (ev) => {{
        wcDragging = true;
        wcMoved = false;
        wcTargetYaw = null;
        wcTargetPitch = null;
        wcLastX = ev.clientX;
        wcLastY = ev.clientY;
        try {{ wcCanvas.setPointerCapture(ev.pointerId); }} catch (_) {{}}
      }});
      wcCanvas.addEventListener('pointermove', (ev) => {{
        if (!wcDragging) return;
        const dx = ev.clientX - wcLastX;
        const dy = ev.clientY - wcLastY;
        if (Math.abs(dx) > 3 || Math.abs(dy) > 3) wcMoved = true;
        wcLastX = ev.clientX;
        wcLastY = ev.clientY;
        wcVelYaw = dx * 0.008;
        wcVelPitch = dy * 0.008;
        wcYaw += wcVelYaw;
        wcPitch = Math.max(-1.25, Math.min(1.25, wcPitch + wcVelPitch));
      }});
      wcCanvas.addEventListener('pointerup', (ev) => {{
        wcDragging = false;
        if (wcMoved) return;
        const rect = wcCanvas.getBoundingClientRect();
        const x = ev.clientX - rect.left;
        const y = ev.clientY - rect.top;
        // Hit test front-to-back
        const frontToBack = [...wcNodes].sort((a, b) => b.pz - a.pz);
        let hit = null;
        for (const nd of frontToBack) {{
          if (nd.pz < -0.25) continue;
          const dist = Math.hypot(x - nd.px, y - nd.py);
          if (dist <= nd.hitR) {{
            hit = nd;
            break;
          }}
        }}
        if (hit) {{
          wcSelectedKey = hit.key;
          rotateSphereToNode(hit, true);
          showWordCloudPopover(hit);
        }} else {{
          wcSelectedKey = null;
          wcTargetZoom = 1.0;
          if (wcPopover) wcPopover.classList.remove('open');
        }}
      }});
      wcCanvas.addEventListener('touchstart', (ev) => {{
        if (ev.touches.length === 2) {{
          wcPinchDist = Math.hypot(
            ev.touches[0].clientX - ev.touches[1].clientX,
            ev.touches[0].clientY - ev.touches[1].clientY
          );
          wcTouchStartZoom = wcTargetZoom;
          wcMoved = true;
        }}
      }}, {{ passive: true }});
      wcCanvas.addEventListener('touchmove', (ev) => {{
        if (ev.touches.length === 2 && wcPinchDist > 0) {{
          const d = Math.hypot(
            ev.touches[0].clientX - ev.touches[1].clientX,
            ev.touches[0].clientY - ev.touches[1].clientY
          );
          wcTargetZoom = Math.max(0.75, Math.min(2.4, wcTouchStartZoom * (d / wcPinchDist)));
        }}
      }}, {{ passive: true }});
      wcCanvas.addEventListener('wheel', (ev) => {{
        ev.preventDefault();
        wcTargetZoom = Math.max(0.75, Math.min(2.4, wcTargetZoom - ev.deltaY * 0.0012));
      }}, {{ passive: false }});
    }}

    if (wcPopListenBtn) wcPopListenBtn.addEventListener('click', () => {{
      const node = wcNodes.find(n => n.key === wcSelectedKey);
      if (!node) return;
      const audioPath = (node.trackId === 'ja' ? 'audio/ja/' : 'audio/') + node.item.id + '-e.mp3';
      const media = window.DeFirebaseMedia || window.FirebaseMediaCache;
      const playUrl = (url) => {{
        try {{
          const audio = new Audio(url);
          audio.play().catch(() => {{}});
        }} catch (_) {{}}
      }};
      if (media && typeof media.resolve === 'function') {{
        media.resolve(audioPath).then((res) => {{ if (res && res.url) playUrl(res.url); }}).catch(() => {{}});
      }} else {{
        playUrl('./' + audioPath);
      }}
    }});
    if (wcPopGoBtn) wcPopGoBtn.addEventListener('click', () => {{
      const node = wcNodes.find(n => n.key === wcSelectedKey);
      if (!node) return;
      jumpToExpression(node.trackId, node.item.id);
    }});
    window.addEventListener('resize', () => {{
      if (wordCloudView && wordCloudView.style.display === 'flex') buildWordCloudScene();
    }});

    async function switchDeck(newDeck) {{
      if (newDeck === currentDeck) {{
        moreMenu.classList.remove('open');
        return;
      }}
      stopSpeaking();
      moreMenu.classList.remove('open');
      try {{
        localStorage.setItem(KEY_SELECTED_DECK, newDeck);
      }} catch (_) {{}}
      try {{
        const url = new URL(window.location);
        url.searchParams.set('deck', newDeck);
        window.history.replaceState({{}}, '', url.toString());
      }} catch (_) {{}}
      await loadAndApplyDeck(newDeck);
      if (browseView && browseView.style.display !== 'none') {{
        searchBrowse(browseInput.value);
      }}
      if (listSheet && listSheet.classList.contains('open')) {{
        renderList();
      }}
    }}

    // --- Study Review Modal · Monthly Comparison & Yearly Review Card (1080×1350) ---
    const reviewModal = document.getElementById('reviewModal');
    const reviewCloseBtn = document.getElementById('reviewCloseBtn');
    const reviewYearPrev = document.getElementById('reviewYearPrev');
    const reviewYearNext = document.getElementById('reviewYearNext');
    const reviewYearLabel = document.getElementById('reviewYearLabel');
    const reviewCompareTitle = document.getElementById('reviewCompareTitle');
    const reviewCompareSub = document.getElementById('reviewCompareSub');
    const reviewCompareGrid = document.getElementById('reviewCompareGrid');
    const reviewChartTitle = document.getElementById('reviewChartTitle');
    const reviewChartSub = document.getElementById('reviewChartSub');
    const reviewChart = document.getElementById('reviewChart');
    const reviewChartHint = document.getElementById('reviewChartHint');
    const reviewSummaryTitle = document.getElementById('reviewSummaryTitle');
    const reviewSummarySub = document.getElementById('reviewSummarySub');
    const reviewSummaryGrid = document.getElementById('reviewSummaryGrid');
    const reviewEmpty = document.getElementById('reviewEmpty');
    const reviewEmptyTitle = document.getElementById('reviewEmptyTitle');
    const reviewEmptyHint = document.getElementById('reviewEmptyHint');
    const reviewCardCreate = document.getElementById('reviewCardCreate');
    const reviewCardPreviewWrap = document.getElementById('reviewCardPreviewWrap');
    const reviewCardPreview = document.getElementById('reviewCardPreview');
    const reviewCardShare = document.getElementById('reviewCardShare');
    const reviewCardSave = document.getElementById('reviewCardSave');
    const menuReview = document.getElementById('menuReview');

    function getReviewMonthLabels() {{
      const lang = (currentLang === 'en' || currentLang === 'ja') ? currentLang : 'ko';
      return REVIEW_MONTH_LABELS[lang] || REVIEW_MONTH_LABELS.ko;
    }}
    function formatReviewYearMonth(year, month) {{
      const labels = getReviewMonthLabels();
      return t('reviewYearMonth').replace('{{y}}', String(year)).replace('{{m}}', labels[month - 1] || String(month));
    }}
    function getReviewYearBounds() {{
      const cur = new Date().getFullYear();
      let min = cur - 1;
      Object.keys(dailyLog).forEach(k => {{
        const y = parseInt(k.slice(0, 4), 10);
        if (y && y < min) min = y;
      }});
      return {{ min: min, max: cur }};
    }}
    function getReviewTargetMonth(year) {{
      if (reviewMonth && reviewMonth >= 1 && reviewMonth <= 12) return reviewMonth;
      const now = new Date();
      return year === now.getFullYear() ? (now.getMonth() + 1) : 12;
    }}
    function makeReviewDeltaBadge(diff) {{
      if (diff > 0) return '<span class="review-delta up">▲ +' + diff + '</span>';
      if (diff < 0) return '<span class="review-delta down">▼ ' + diff + '</span>';
      return '<span class="review-delta" title="' + t('reviewNoChange') + '">—</span>';
    }}
    function localizeReviewStatic() {{
      const reviewTitleEl = document.getElementById('reviewTitle');
      if (reviewTitleEl) reviewTitleEl.textContent = t('reviewTitle');
      if (reviewYearPrev) reviewYearPrev.setAttribute('aria-label', t('reviewPrevYearAria'));
      if (reviewYearNext) reviewYearNext.setAttribute('aria-label', t('reviewNextYearAria'));
      if (reviewEmptyTitle) reviewEmptyTitle.textContent = t('reviewEmptyTitle');
      if (reviewEmptyHint) reviewEmptyHint.textContent = t('reviewEmptyHint');
      if (reviewChart) reviewChart.setAttribute('aria-label', t('reviewChartAria'));
      if (reviewChartHint) reviewChartHint.textContent = t('reviewChartTapHint');
      if (reviewChartTitle) reviewChartTitle.textContent = t('reviewChartTitle');
      if (reviewSummaryTitle) reviewSummaryTitle.textContent = t('reviewSummaryTitle');
      const shareSecTitle = document.getElementById('reviewShareTitle');
      if (shareSecTitle) shareSecTitle.textContent = t('reviewShareSectionTitle');
      if (reviewCardCreate) reviewCardCreate.textContent = reviewCardDataUrl ? t('reviewRegenerateCard') : t('reviewCreateCard');
      if (reviewCardShare) reviewCardShare.textContent = t('reviewShare');
      if (reviewCardSave) reviewCardSave.textContent = t('reviewSavePng');
      if (reviewCardPreview) reviewCardPreview.setAttribute('alt', t('reviewPreviewAria'));
    }}
    function renderReview() {{
      loadDailyLog();
      const now = new Date();
      const curYear = now.getFullYear();
      const curMonth = now.getMonth() + 1;
      const bounds = getReviewYearBounds();
      if (!(reviewYear >= bounds.min && reviewYear <= bounds.max)) reviewYear = curYear;
      const year = reviewYear;
      const labels = getReviewMonthLabels();
      const yearData = getReviewYearOverview(year);
      const targetMonth = getReviewTargetMonth(year);
      const prevInfo = targetMonth === 1 ? {{ year: year - 1, month: 12 }} : {{ year: year, month: targetMonth - 1 }};
      const curM = yearData.months[targetMonth - 1];
      const prevM = getMonthMetrics(prevInfo.year, prevInfo.month);

      localizeReviewStatic();
      if (reviewYearLabel) reviewYearLabel.textContent = String(year);
      if (reviewYearPrev) reviewYearPrev.disabled = year <= bounds.min;
      if (reviewYearNext) reviewYearNext.disabled = year >= bounds.max;
      if (reviewEmpty) reviewEmpty.style.display = yearData.totals.total === 0 ? 'block' : 'none';

      const isCurrent = (year === curYear && targetMonth === curMonth);
      if (reviewCompareTitle) {{
        reviewCompareTitle.textContent = isCurrent
          ? t('reviewCompareNow')
          : t('reviewComparePair').replace('{{a}}', labels[targetMonth - 1]).replace('{{b}}', labels[prevInfo.month - 1]);
      }}
      if (reviewCompareSub) reviewCompareSub.textContent = formatReviewYearMonth(year, targetMonth) + ' · ' + formatReviewYearMonth(prevInfo.year, prevInfo.month);

      const metrics = [
        {{ key: 'seen', label: t('reviewMetricSeen'), cur: curM.seen, prev: prevM.seen }},
        {{ key: 'known', label: t('reviewMetricKnown'), cur: curM.known, prev: prevM.known }},
        {{ key: 'quiz', label: t('reviewMetricQuiz'), cur: curM.quiz, prev: prevM.quiz }},
        {{ key: 'activeDays', label: t('reviewMetricDays'), cur: curM.activeDays, prev: prevM.activeDays }}
      ];
      if (reviewCompareGrid) {{
        reviewCompareGrid.innerHTML = metrics.map(m => {{
          const prevLabel = t('reviewPrevValue').replace('{{n}}', String(m.prev));
          return '<div class="review-metric" data-metric="' + m.key + '">' +
            '<div class="review-metric-top"><span class="review-metric-label">' + m.label + '</span>' + makeReviewDeltaBadge(m.cur - m.prev) + '</div>' +
            '<div class="review-metric-main"><span class="review-metric-cur">' + m.cur + '</span></div>' +
            '<div class="review-metric-prev">' + prevLabel + '</div>' +
          '</div>';
        }}).join('');
      }}

      if (reviewChartSub) reviewChartSub.textContent = String(year);
      const months = yearData.months;
      const maxTotal = Math.max.apply(null, [1].concat(months.map(m => m.total)));
      if (reviewChart) {{
        reviewChart.innerHTML = months.map((mo, idx) => {{
          const mNum = idx + 1;
          const pct = mo.total > 0 ? Math.max(8, Math.round((mo.total / maxTotal) * 100)) : 0;
          const isTarget = mNum === targetMonth;
          const hasVal = mo.total > 0;
          return '<div class="review-bar-col' + (isTarget ? ' is-target' : '') + '" role="button" tabindex="0" data-month="' + mNum + '" aria-pressed="' + (isTarget ? 'true' : 'false') + '" aria-label="' + labels[idx] + ' ' + mo.total + '">' +
            '<span class="review-bar-val">' + (hasVal ? mo.total : '') + '</span>' +
            '<span class="review-bar-track"><span class="review-bar' + (hasVal ? ' has-val' : '') + '" style="height:' + pct + '%"></span></span>' +
            '<span class="review-bar-month">' + labels[idx] + '</span>' +
          '</div>';
        }}).join('');
      }}

      if (reviewSummarySub) reviewSummarySub.textContent = String(year);
      const ms = yearData.mastered;
      const sumItems = [
        {{ label: t('reviewTotalStudied'), value: String(yearData.totals.seen), sub: t('reviewSeenSub').replace('{{en}}', String(yearData.totals.enSeen)).replace('{{ja}}', String(yearData.totals.jaSeen)), wide: false }},
        {{ label: t('reviewMastered'), value: String(ms.mastered), sub: t('reviewMasteredSub').replace('{{box}}', String(ms.box3Plus)).replace('{{known}}', String(ms.known)), wide: false }},
        {{ label: t('reviewLongestStreak'), value: '🔥 ' + t('reviewDayValue').replace('{{n}}', String(yearData.longestStreak)), sub: t('reviewCurrentStreak') + ' ' + t('reviewDayValue').replace('{{n}}', String(yearData.currentStreak)), wide: false }},
        {{ label: t('reviewQuizCount'), value: t('reviewTimesValue').replace('{{n}}', String(yearData.totals.quiz)), sub: '', wide: false }},
        {{ label: t('reviewActiveDays'), value: t('reviewDayValue').replace('{{n}}', String(yearData.totals.activeDays)), sub: '', wide: true }}
      ];
      if (reviewSummaryGrid) {{
        reviewSummaryGrid.innerHTML = sumItems.map(it => {{
          return '<div class="review-sum-item' + (it.wide ? ' wide' : '') + '">' +
            '<span class="review-sum-label">' + it.label + '</span>' +
            '<span class="review-sum-value">' + it.value + '</span>' +
            (it.sub ? '<span class="review-sum-sub">' + it.sub + '</span>' : '') +
          '</div>';
        }}).join('');
      }}
    }}
    function openReview() {{
      moreMenu.classList.remove('open');
      if (moreBtn) moreBtn.setAttribute('aria-expanded', 'false');
      reviewMonth = null;
      reviewYear = new Date().getFullYear();
      renderReview();
      if (reviewModal) reviewModal.classList.add('open');
      if (typeof playTap === 'function') playTap();
    }}
    function closeReview() {{
      if (reviewModal) reviewModal.classList.remove('open');
    }}
    if (menuReview) menuReview.addEventListener('click', openReview);
    if (reviewCloseBtn) reviewCloseBtn.addEventListener('click', closeReview);
    if (reviewModal) reviewModal.addEventListener('click', (e) => {{ if (e.target === reviewModal) closeReview(); }});
    if (reviewYearPrev) reviewYearPrev.addEventListener('click', () => {{
      reviewYear -= 1;
      reviewMonth = null;
      renderReview();
      if (typeof playTap === 'function') playTap();
    }});
    if (reviewYearNext) reviewYearNext.addEventListener('click', () => {{
      reviewYear += 1;
      reviewMonth = null;
      renderReview();
      if (typeof playTap === 'function') playTap();
    }});
    if (reviewChart) {{
      const selectReviewMonthFromEvent = (e) => {{
        const col = e.target.closest ? e.target.closest('.review-bar-col') : null;
        if (!col) return;
        const m = parseInt(col.dataset.month, 10);
        if (!m) return;
        reviewMonth = m;
        if (typeof playTap === 'function') playTap();
        renderReview();
      }};
      reviewChart.addEventListener('click', selectReviewMonthFromEvent);
      reviewChart.addEventListener('keydown', (e) => {{
        if (e.key === 'Enter' || e.key === ' ') {{
          e.preventDefault();
          selectReviewMonthFromEvent(e);
        }}
      }});
    }}

    function getAppFontFamilyForCanvas() {{
      try {{
        const ff = getComputedStyle(document.body).fontFamily;
        if (ff && ff.trim()) return ff;
      }} catch (_) {{}}
      return '"Plus Jakarta Sans", "Noto Sans KR", sans-serif';
    }}
    function roundRectPath(ctx2, x, y, w, h, r) {{
      const rr = Math.min(r, w / 2, h / 2);
      ctx2.beginPath();
      ctx2.moveTo(x + rr, y);
      ctx2.arcTo(x + w, y, x + w, y + h, rr);
      ctx2.arcTo(x + w, y + h, x, y + h, rr);
      ctx2.arcTo(x, y + h, x, y, rr);
      ctx2.arcTo(x, y, x + w, y, rr);
      ctx2.closePath();
    }}
    function fitCanvasText(ctx2, text, maxWidth, startSize, minSize, weight, family) {{
      let size = startSize;
      while (size > minSize) {{
        ctx2.font = weight + ' ' + size + 'px ' + family;
        if (ctx2.measureText(text).width <= maxWidth) break;
        size -= 2;
      }}
      return size;
    }}
    function drawReviewCardCanvas(canvas, year, yearData) {{
      const W = 1080, H = 1350;
      const ctx2 = canvas.getContext('2d');
      const family = getAppFontFamilyForCanvas();
      const lang = (currentLang === 'en' || currentLang === 'ja') ? currentLang : 'ko';
      const labels = REVIEW_MONTH_LABELS[lang] || REVIEW_MONTH_LABELS.ko;
      const cx = W / 2;
      const white = '#f4fffc';
      const muted = 'rgba(244, 255, 252, 0.76)';
      const glassFill = 'rgba(255, 255, 255, 0.13)';
      const glassStroke = 'rgba(255, 255, 255, 0.36)';

      // Emerald glass gradient background
      const bg = ctx2.createLinearGradient(0, 0, W, H);
      bg.addColorStop(0, '#13a98e');
      bg.addColorStop(0.52, '#0b8f7a');
      bg.addColorStop(1, '#075c56');
      ctx2.fillStyle = bg;
      ctx2.fillRect(0, 0, W, H);

      // Pastel glow blobs
      const blobs = [
        {{ x: 150, y: 110, r: 430, c0: 'rgba(167, 243, 208, 0.44)', c1: 'rgba(167, 243, 208, 0)' }},
        {{ x: 980, y: 310, r: 390, c0: 'rgba(186, 230, 253, 0.32)', c1: 'rgba(186, 230, 253, 0)' }},
        {{ x: 910, y: 1250, r: 470, c0: 'rgba(253, 230, 210, 0.28)', c1: 'rgba(253, 230, 210, 0)' }},
        {{ x: 130, y: 1190, r: 390, c0: 'rgba(224, 231, 255, 0.26)', c1: 'rgba(224, 231, 255, 0)' }}
      ];
      blobs.forEach(b => {{
        const g = ctx2.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
        g.addColorStop(0, b.c0);
        g.addColorStop(1, b.c1);
        ctx2.fillStyle = g;
        ctx2.fillRect(0, 0, W, H);
      }});

      // Soft diagonal sheen
      const sheen = ctx2.createLinearGradient(0, 0, W, H * 0.62);
      sheen.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
      sheen.addColorStop(0.34, 'rgba(255, 255, 255, 0.02)');
      sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx2.fillStyle = sheen;
      ctx2.fillRect(0, 0, W, H);

      // Top badge pill
      ctx2.save();
      ctx2.font = '800 30px ' + family;
      const badgeText = t('reviewCardBadge');
      const bw = ctx2.measureText(badgeText).width + 68;
      roundRectPath(ctx2, cx - bw / 2, 66, bw, 60, 30);
      ctx2.fillStyle = 'rgba(255, 255, 255, 0.18)';
      ctx2.fill();
      ctx2.lineWidth = 2;
      ctx2.strokeStyle = 'rgba(255, 255, 255, 0.44)';
      ctx2.stroke();
      ctx2.fillStyle = white;
      ctx2.textAlign = 'center';
      ctx2.textBaseline = 'middle';
      ctx2.fillText(badgeText, cx, 97);
      ctx2.restore();

      // Big year
      ctx2.save();
      ctx2.textAlign = 'center';
      ctx2.textBaseline = 'middle';
      ctx2.fillStyle = white;
      ctx2.font = '800 160px ' + family;
      ctx2.shadowColor = 'rgba(4, 60, 54, 0.30)';
      ctx2.shadowBlur = 28;
      ctx2.shadowOffsetY = 10;
      ctx2.fillText(String(year), cx, 218);
      ctx2.restore();

      // Full title + subtitle
      ctx2.save();
      ctx2.textAlign = 'center';
      ctx2.textBaseline = 'middle';
      ctx2.fillStyle = white;
      const titleText = t('reviewCardTitle').replace('{{year}}', String(year));
      const titleSize = fitCanvasText(ctx2, titleText, W - 120, 54, 30, '800', family);
      ctx2.font = '800 ' + titleSize + 'px ' + family;
      ctx2.fillText(titleText, cx, 338);
      ctx2.fillStyle = muted;
      ctx2.font = '700 27px ' + family;
      ctx2.fillText(t('reviewCardSub'), cx, 392);
      ctx2.restore();

      // Hero glass panel: total expressions studied
      const px = 72;
      const pw = W - 144;
      const heroY = 446;
      const heroH = 304;
      ctx2.save();
      roundRectPath(ctx2, px, heroY, pw, heroH, 44);
      ctx2.fillStyle = glassFill;
      ctx2.fill();
      ctx2.lineWidth = 2.5;
      ctx2.strokeStyle = glassStroke;
      ctx2.stroke();
      roundRectPath(ctx2, px + 10, heroY + 10, pw - 20, heroH - 20, 34);
      ctx2.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx2.lineWidth = 1.5;
      ctx2.stroke();
      ctx2.restore();

      ctx2.save();
      ctx2.textAlign = 'center';
      ctx2.textBaseline = 'middle';
      ctx2.fillStyle = muted;
      ctx2.font = '700 30px ' + family;
      ctx2.fillText(t('reviewTotalStudied'), cx, heroY + 60);

      ctx2.fillStyle = white;
      ctx2.font = '800 144px ' + family;
      ctx2.shadowColor = 'rgba(4, 60, 54, 0.28)';
      ctx2.shadowBlur = 22;
      ctx2.shadowOffsetY = 8;
      ctx2.fillText(String(yearData.totals.seen), cx, heroY + 156);
      ctx2.shadowColor = 'transparent';
      ctx2.shadowBlur = 0;
      ctx2.shadowOffsetY = 0;

      const chipY = heroY + 250;
      const enText = 'EN ' + yearData.totals.enSeen;
      const jaText = 'JP ' + yearData.totals.jaSeen;
      ctx2.font = '800 30px ' + family;
      const enW = ctx2.measureText(enText).width + 52;
      const jaW = ctx2.measureText(jaText).width + 52;
      const chipGap = 20;
      const chipX = cx - (enW + jaW + chipGap) / 2;
      const drawChip = (x, w, text) => {{
        roundRectPath(ctx2, x, chipY - 27, w, 54, 27);
        ctx2.fillStyle = 'rgba(255, 255, 255, 0.16)';
        ctx2.fill();
        ctx2.strokeStyle = 'rgba(255, 255, 255, 0.36)';
        ctx2.lineWidth = 2;
        ctx2.stroke();
        ctx2.fillStyle = white;
        ctx2.textAlign = 'center';
        ctx2.textBaseline = 'middle';
        ctx2.fillText(text, x + w / 2, chipY + 1);
      }};
      drawChip(chipX, enW, enText);
      drawChip(chipX + enW + chipGap, jaW, jaText);
      ctx2.restore();

      // 2×2 glass stat tiles
      const ms = yearData.mastered;
      const tiles = [
        {{ label: t('reviewMastered'), value: String(ms.mastered), sub: t('reviewMasteredSub').replace('{{box}}', String(ms.box3Plus)).replace('{{known}}', String(ms.known)) }},
        {{ label: t('reviewLongestStreak'), value: '🔥 ' + t('reviewDayValue').replace('{{n}}', String(yearData.longestStreak)), sub: t('reviewCurrentStreak') + ' ' + t('reviewDayValue').replace('{{n}}', String(yearData.currentStreak)) }},
        {{ label: t('reviewQuizCount'), value: t('reviewTimesValue').replace('{{n}}', String(yearData.totals.quiz)), sub: '' }},
        {{ label: t('reviewActiveDays'), value: t('reviewDayValue').replace('{{n}}', String(yearData.totals.activeDays)), sub: '' }}
      ];
      const gridY = 780;
      const tileGap = 22;
      const tileW = (pw - tileGap) / 2;
      const tileH = 150;
      tiles.forEach((tile, i) => {{
        const col = i % 2;
        const row = Math.floor(i / 2);
        const tx = px + col * (tileW + tileGap);
        const ty = gridY + row * (tileH + tileGap);
        ctx2.save();
        roundRectPath(ctx2, tx, ty, tileW, tileH, 36);
        ctx2.fillStyle = glassFill;
        ctx2.fill();
        ctx2.lineWidth = 2.5;
        ctx2.strokeStyle = glassStroke;
        ctx2.stroke();
        ctx2.textAlign = 'left';
        ctx2.textBaseline = 'middle';
        ctx2.fillStyle = muted;
        ctx2.font = '700 27px ' + family;
        ctx2.fillText(tile.label, tx + 34, ty + 40);
        ctx2.fillStyle = white;
        const valSize = fitCanvasText(ctx2, tile.value, tileW - 68, 52, 30, '800', family);
        ctx2.font = '800 ' + valSize + 'px ' + family;
        ctx2.fillText(tile.value, tx + 34, ty + 88);
        if (tile.sub) {{
          ctx2.fillStyle = 'rgba(244, 255, 252, 0.66)';
          const subSize = fitCanvasText(ctx2, tile.sub, tileW - 68, 22, 15, '700', family);
          ctx2.font = '700 ' + subSize + 'px ' + family;
          ctx2.fillText(tile.sub, tx + 34, ty + 124);
        }}
        ctx2.restore();
      }});

      // 12-month mini bars
      const chartTop = 1150;
      const chartBottom = 1244;
      const chartLabelY = 1118;
      ctx2.save();
      ctx2.fillStyle = muted;
      ctx2.font = '700 24px ' + family;
      ctx2.textAlign = 'left';
      ctx2.textBaseline = 'top';
      ctx2.fillText(t('reviewChartTitle'), px, chartLabelY);
      const maxTotal = Math.max.apply(null, [1].concat(yearData.months.map(m => m.total)));
      const targetMonth = getReviewTargetMonth(year);
      const slotW = pw / 12;
      const barW = Math.min(34, slotW * 0.52);
      yearData.months.forEach((mo, idx) => {{
        const bx = px + idx * slotW + (slotW - barW) / 2;
        const h = mo.total > 0 ? Math.max(10, Math.round((mo.total / maxTotal) * (chartBottom - chartTop))) : 4;
        const isT = (idx + 1) === targetMonth;
        ctx2.fillStyle = isT ? '#ffffff' : (mo.total > 0 ? 'rgba(255, 255, 255, 0.55)' : 'rgba(255, 255, 255, 0.22)');
        roundRectPath(ctx2, bx, chartBottom - h, barW, h, 8);
        ctx2.fill();
        ctx2.fillStyle = isT ? '#ffffff' : 'rgba(255, 255, 255, 0.56)';
        ctx2.font = (isT ? '800' : '700') + ' 18px ' + family;
        ctx2.textAlign = 'center';
        ctx2.textBaseline = 'top';
        ctx2.fillText(labels[idx], bx + barW / 2, chartBottom + 10);
      }});
      ctx2.restore();

      // Subtle humble footer
      ctx2.save();
      ctx2.textAlign = 'center';
      ctx2.textBaseline = 'middle';
      ctx2.fillStyle = 'rgba(244, 255, 252, 0.72)';
      ctx2.font = '700 26px ' + family;
      ctx2.fillText(t('reviewCardFooter'), cx, 1312);
      ctx2.restore();
    }}
    function dataUrlToBlob(dataUrl) {{
      try {{
        const parts = dataUrl.split(',');
        const mimeMatch = parts[0].match(/:(.*?);/);
        const mime = mimeMatch ? mimeMatch[1] : 'image/png';
        const bin = atob(parts[1]);
        const arr = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
        return new Blob([arr], {{ type: mime }});
      }} catch (_) {{
        return null;
      }}
    }}
    async function generateReviewCard() {{
      loadDailyLog();
      const year = reviewYear;
      const yearData = getReviewYearOverview(year);
      const family = getAppFontFamilyForCanvas();
      try {{
        if (document.fonts && document.fonts.load) {{
          const sample = '2026 Daily Express Study Review 0123456789 · EN JP';
          const loads = ['400', '700', '800'].map(w => document.fonts.load(w + ' 64px ' + family, sample).catch(() => null));
          await Promise.all(loads);
          if (document.fonts.ready) {{ try {{ await document.fonts.ready; }} catch (_) {{}} }}
        }}
      }} catch (_) {{}}
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1350;
      drawReviewCardCanvas(canvas, year, yearData);
      const dataUrl = canvas.toDataURL('image/png');
      reviewCardDataUrl = dataUrl;
      reviewCardBlob = dataUrlToBlob(dataUrl);
      if (reviewCardPreview) reviewCardPreview.src = dataUrl;
      if (reviewCardPreviewWrap) reviewCardPreviewWrap.classList.add('show');
      if (reviewCardCreate) reviewCardCreate.textContent = t('reviewRegenerateCard');
      showToast(t('reviewCardReady'));
      return dataUrl;
    }}
    function downloadReviewCardPng() {{
      if (!reviewCardDataUrl) return;
      const a = document.createElement('a');
      a.href = reviewCardDataUrl;
      a.download = 'daily-express-review-' + reviewYear + '.png';
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {{ if (a.parentNode) a.parentNode.removeChild(a); }}, 120);
    }}
    async function shareReviewCard() {{
      if (!reviewCardDataUrl) return;
      try {{
        if (reviewCardBlob && navigator.share && navigator.canShare) {{
          const file = new File([reviewCardBlob], 'daily-express-review-' + reviewYear + '.png', {{ type: 'image/png' }});
          if (navigator.canShare({{ files: [file] }})) {{
            await navigator.share({{
              files: [file],
              title: t('reviewCardTitle').replace('{{year}}', String(reviewYear)),
              text: t('reviewCardFooter')
            }});
            return;
          }}
        }}
      }} catch (err) {{
        if (err && (err.name === 'AbortError' || err.name === 'NotAllowedError')) return;
      }}
      downloadReviewCardPng();
      showToast(t('reviewShareFallback'));
    }}
    if (reviewCardCreate) reviewCardCreate.addEventListener('click', async () => {{
      if (typeof playTap === 'function') playTap();
      if (reviewCardCreate.disabled) return;
      reviewCardCreate.disabled = true;
      reviewCardCreate.textContent = t('reviewGenerating');
      try {{
        await generateReviewCard();
      }} catch (_) {{
        showToast(t('reviewShareFallback'));
      }}
      reviewCardCreate.disabled = false;
      reviewCardCreate.textContent = t('reviewRegenerateCard');
    }});
    if (reviewCardSave) reviewCardSave.addEventListener('click', () => {{
      if (!reviewCardDataUrl) return;
      downloadReviewCardPng();
      showToast(t('reviewCardSaved'));
    }});
    if (reviewCardShare) reviewCardShare.addEventListener('click', shareReviewCard);

    async function initApp() {{
      const urlParams = new URLSearchParams(window.location.search);
      const paramDeck = (urlParams.get('deck') || '').toLowerCase();
      let initDeck = 'en';
      if (paramDeck === 'ja' || paramDeck === 'jp' || paramDeck === 'japanese') {{
        initDeck = 'ja';
      }} else if (paramDeck === 'en' || paramDeck === 'english') {{
        initDeck = 'en';
      }} else {{
        try {{
          const saved = localStorage.getItem(KEY_SELECTED_DECK);
          if (saved === 'ja') initDeck = 'ja';
        }} catch (_) {{}}
      }}
      currentDeck = initDeck;
      updateDeckUI(initDeck);

      await loadAndApplyDeck(initDeck);
      backfillDailyLogIfNeeded();
      localizeReviewStatic();
      (function dismissPwaSplash() {{
        const splashEl = document.getElementById('pwaSplash');
        if (!splashEl) return;
        const elapsed = Date.now() - (window.__pwaSplashAt || Date.now());
        const waitMs = Math.max(0, 680 - elapsed);
        setTimeout(() => {{
          splashEl.classList.add('is-hidden');
          setTimeout(() => {{
            if (splashEl.parentNode) splashEl.parentNode.removeChild(splashEl);
          }}, 380);
        }}, waitMs);
      }})();
      preloadOtherDeckForSearch();

      // Check URL parameter (?lang=en / ?lang=ko / ?lang=ja), then saved preference, then browser language
      const paramLang = (urlParams.get('lang') || '').toLowerCase();
      let savedLang = null;
      try {{ savedLang = localStorage.getItem(KEY_LANG); }} catch (_) {{}}
      if (paramLang === 'en' || paramLang === 'ko' || paramLang === 'ja') {{
        setLanguage(paramLang, true);
      }} else if (savedLang === 'en' || savedLang === 'ko' || savedLang === 'ja') {{
        setLanguage(savedLang, false);
      }} else {{
        const userLang = (navigator.language || navigator.userLanguage || '').toLowerCase();
        if (userLang.startsWith('ja')) setLanguage('ja', false);
        else if (userLang.startsWith('en')) setLanguage('en', false);
        else setLanguage('ko', false);
      }}

      loadSoundSetting();
      renderCard(true);
      updateStats();
    }}

    initApp();
  </script>
  <script src="assets/lang-cycle-toggle.js"></script>
  <script src="assets/font-size-toggle.js"></script>
  <script src="assets/prj-btn-style.js"></script>
  <script>
    // Topbar is clean (brand + 🔍 search + ❤️ likes + ··· 더보기): PickleFontSize is mounted inside #moreMenu.
    if (window.PickleFontSize) {{
      window.pklFontSizeCtrl = window.PickleFontSize.mount('#menuFontSizeSlot', {{
        compact: true,
        storageKey: 'dee:font-size-step',
        exclude: ['.topbar', '.bottom-dock', '.btn-listen', '.btn-example-listen'],
        getLang: function () {{ return typeof currentLang !== 'undefined' ? currentLang : 'ko'; }},
        onChange: function () {{ if (typeof playTap === 'function') playTap(); }}
      }});
    }}
    if (window.PrjBtnStyle) {{
      window.PrjBtnStyle.init({{
        selector: 'button',
        primarySelector: '.btn-primary',
        soundEnabled: function () {{ return typeof soundEnabled === 'boolean' ? soundEnabled : true; }}
      }});
    }}
    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {{
      window.addEventListener('load', function () {{
        navigator.serviceWorker.register('./sw.js').catch(function () {{}});
      }});
    }}
  </script>
  <script src="assets/font-select.js"></script>
  <script>
    if (window.FontSelect) {{
      var deFontCurEl = document.getElementById('menuFontCurrent');
      var deMoreMenu = document.getElementById('moreMenu');
      var deMoreBtn = document.getElementById('moreBtn');
      var deFontBtn = document.getElementById('menuFontSelect');
      if (deFontBtn) {{
        deFontBtn.addEventListener('click', function () {{
          if (deMoreMenu) deMoreMenu.classList.remove('open');
          if (deMoreBtn) deMoreBtn.setAttribute('aria-expanded', 'false');
        }});
      }}
      FontSelect.init({{
        button: deFontBtn,
        storageKey: 'daily-express:font-v1',
        defaultFontId: 'gaegu',
        cssVar: '--app-font',
        onChange: function (font) {{
          if (deFontCurEl && font && font.name) deFontCurEl.textContent = font.name;
        }}
      }});
    }}
  </script>
</body>
</html>
'''

from pathlib import Path
_OUT_HTML = Path(__file__).resolve().parent / 'index.html'
with open(_OUT_HTML, 'w', encoding='utf-8') as f:
    f.write(html_template)

print(f"Generated {_OUT_HTML} successfully!")
