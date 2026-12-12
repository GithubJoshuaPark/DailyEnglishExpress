# Daily Express — Multilingual Everyday Expressions
### Daily Express · 영어 81개 & 일본어 29개 실전 표현 플래시카드

Learn and master **81 everyday English idioms/expressions** and **29 Japanese daily expressions** with interactive flashcards, 10-question quizzes, smart priority review, neural-voice MP3 audio (**162 English + 58 Japanese = 220 MP3s**) with automatic SpeechSynthesis fallback, one-tap example copy, and self-contained A4 PDF export with cover page and 2-column table of contents.

## Architecture & State Machine

```mermaid
graph TD
    A[Page Load / Deck Select: ?deck=en or ja] --> B[Seen Priority Queue: Unseen First]
    B --> C[Flashcard View: Front / Back Flip]
    C -->|Swipe or Arrow / Space| C
    C -->|Flip: renderCard + markSeen| D[(localStorage: item.id per deck)]
    C -->|Copy Button 📋| E[Clipboard Copy + ✓ Toast]
    C -->|HUD Controls| F[FontSize Aa +0~+6px / UI Lang 한·En·日]
    C -->|More Menu ···| G[Action Sheets & Deck Switch 🇺🇸 / 🇯🇵]
    G --> H[10-Question Quiz: unseen weighted]
    G --> I[All Expressions List & Browse Search: AND + Romaji]
    G --> J[Client A4 PDF Export: Cover + 2-Col TOC + Cards]
    G --> K[Neural MP3 + IndexedDB Cache / TTS Fallback]
```

## Features

- **Extreme Minimalist UI**: Main screen shows only 1 flashcard, arrow controls, counter, and a primary action button. Secondary tools live cleanly inside the `··· More` sheet.
- **Multilingual Deck & UI Separation**:
  - **Decks (`🇺🇸 English 81` / `🇯🇵 Japanese 29`)**: Externalized in `data/eng_expressions.json` and `data/jap_expressions.json`, with separate `localStorage` and `IndexedDB` namespaces.
  - **UI Language (`한 / En / 日`)**: Powered by shared `PickleLangToggle` (`assets/lang-cycle-toggle.js`), syncing `<html lang>`, `?lang=`, menus, quiz, and PDF labels without altering study content.
  - **Font Size (`Aa`)**: 4-step (`+0 / +2 / +4 / +6px`) shared `PickleFontSize` (`assets/font-size-toggle.js`) dot control in the top HUD.
- **CJK Typography & Romaji Support**: Japanese cards disable `keep-all`, apply `line-break: strict; overflow-wrap: anywhere;`, length-based scaling, `Noto Sans JP`, and display romaji readings (`r`) across cards, lists, search, and PDF.
- **One-Tap Example Copy (`📋`)**: Bottom-right button inside the example box copies the clean sentence (stripping quotes) with `✓` visual feedback and localized toast without flipping the card.
- **Neural-Voice Audio + IndexedDB**: Pre-generated Azure Neural TTS MP3s (`audio/01-e.mp3`…`81-ex.mp3` & `audio/ja/01-e.mp3`…`29-ex.mp3`) cached in `IndexedDB`, with automatic `en-US` / `ja-JP` SpeechSynthesis fallback.
- **Client-Side A4 PDF Book Export**: Generates a complete A4 PDF directly in the browser—Cover page (local date, expression count, total pages), 2-column Table of Contents with auto-linked `p.N` body pages, and CJK-aware wrapped card pages.
- **Global Rules Compliant**: OpenGraph metadata (`og-thumbnail.png`), PWA Add-to-Home-Screen app icons (`apple-touch-icon.png`, `icon-192.png`, `icon-512.png`, `favicon-32.png`), double-tap zoom prevention, and iOS Safari WAAPI/AudioContext workarounds.

## Directory Structure

```text
english-expressions-practice/
├── index.html                   # Single standalone web application (built by build.py)
├── build.py                     # Generator script with UI_I18N, PDF builder & inline logic
├── generate_audio.py            # Azure Neural TTS MP3 generator (--deck en|ja)
├── manifest.webmanifest         # PWA Add to Home Screen manifest
├── apple-touch-icon.png         # iOS Home Screen icon (180x180)
├── icon-192.png                 # PWA Icon (192x192)
├── icon-512.png                 # PWA Icon (512x512)
├── favicon-32.png               # Browser Favicon (32x32)
├── data/
│   ├── eng_expressions.json     # 81 English expressions (id, e, m, k, w, x, keywords)
│   └── jap_expressions.json     # 29 Japanese expressions (id, e, r, m, k, w, x, keywords)
├── assets/
│   ├── og-thumbnail.png         # 1200x630 OpenGraph social share card
│   ├── font-size-toggle.js      # Shared 4-step FontSize HUD component
│   └── lang-cycle-toggle.js     # Shared 한/En/日 cycle toggle HUD component
├── audio/
│   ├── 01-e.mp3 … 81-ex.mp3     # 162 English neural-voice MP3s
│   └── ja/01-e.mp3 … 29-ex.mp3  # 58 Japanese neural-voice MP3s (Nanami / Keita)
├── docs/
│   └── ARCHITECTURE_AND_UPGRADE.md
└── README.md                    # Project documentation
```

## Run & Deploy

- **Local preview**: `python3 -m http.server 8000` inside `english-expressions-practice/`, then open `http://localhost:8000/`
- **Rebuild `index.html`**: `python3 build.py`
- **Audio regeneration**: `python3 generate_audio.py --deck en|ja`
- **Deploy**: Upload updated files to `main` of https://github.com/GithubJoshuaPark/DailyEnglishExpress (GitHub Pages root)
- **Live URL**: https://githubjoshuapark.github.io/DailyEnglishExpress/

