# English Expressions Practice — 48 Everyday English Idioms
### Daily English Express

Learn and master 48 everyday English idioms with interactive flashcards, 10-question quizzes, smart priority review, neural-voice MP3 audio (96 files) with a high-quality SpeechSynthesis fallback, and self-contained A4 PDF export.

## Architecture & State Machine

```mermaid
graph TD
    A[Page Load / priorityOrder] --> B[Seen Priority Queue: Unseen First]
    B --> C[Flashcard View: Face / Back Flip]
    C -->|Swipe or Arrow / Space| C
    C -->|Flip: renderCard + markSeen| D[(localStorage: seen)]
    C -->|More Menu| E[Action Sheets]
    E --> F[10-Question Quiz: unseen weighted]
    E --> G[All 48 Expressions Table]
    E --> H[Browse Keyword Search: AND token ranking]
    E --> I[Browser Client A4 PDF Generator]
    E --> J[SpeechSynthesis en-US / 86 pronunciation]
    E --> K[Paper Turn Sound Toggle]
```

## Features

- **Extreme Minimalist UI**: Main screen shows only 1 flashcard, arrow controls, counter, and a primary action button.
- **Swipe & Motion (WAAPI)**: Pointer Events with touch tracking and `translate3d` spring-back animations, respecting `prefers-reduced-motion` and iOS Safari WebKit quirks.
- **Neural-Voice Audio**: Each card plays a pre-generated neural TTS MP3 (`audio/NN-e.mp3`, `audio/NN-ex.mp3`) through a single `Audio` element; on any load/play error it falls back automatically to the best available English SpeechSynthesis voice (`pickBestEnglishVoice`).
- **Web Audio Paper Turn**: Synthesized bandpass filtered noise page-turn audio without external MP3 dependencies.
- **Zero-Dependency PDF Export**: Client-side canvas rendering directly structured into valid PDF 1.4 binary blobs.
- **Smart Seen Priority**: Cards flipped are saved to `localStorage`, automatically presenting unseen idioms first on next session.
- **Global Rules Compliant**: Complete OpenGraph metadata, PWA Add-to-Home-Screen app icons (`apple-touch-icon.png`, `icon-192.png`, `icon-512.png`), and instant `한` / `En` bilingual switch.

## Directory Structure

```
english-expressions-practice/
├── index.html                  # Single standalone web application
├── manifest.webmanifest        # PWA Add to Home Screen manifest
├── apple-touch-icon.png        # iOS Home Screen icon (180x180)
├── icon-192.png                # PWA Icon (192x192)
├── icon-512.png                # PWA Icon (512x512)
├── favicon-32.png               # Browser Favicon (32x32)
├── assets/
│   └── og-thumbnail.png        # 1200x630 OpenGraph social share card
├── audio/
│   ├── 01-e.mp3 … 48-e.mp3      # Neural-voice pronunciation of each expression
│   └── 01-ex.mp3 … 48-ex.mp3    # Neural-voice pronunciation of each example sentence
└── README.md                   # Project documentation
```

## Deployment

Deployed on GitHub Pages:
- Repository: `https://github.com/GithubJoshuaPark/DailyEnglishExpress`
- Live URL: `https://githubjoshuapark.github.io/DailyEnglishExpress/`
