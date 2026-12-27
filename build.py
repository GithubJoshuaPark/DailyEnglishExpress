# -*- coding: utf-8 -*-
"""Daily Express — 데이터 정본 점검기 (`build.py`)

React 19 + Vite 6 + TypeScript 5.7 라이브 전환(2026-12-20 Step 5) 이후 앱은
`data/expressions.json`(표현 정본)과 `data/daily-english-express_i18n.json`(UI i18n 정본)을
Vite 빌드에서 직접 번들·해시 URL 로 읽는다. 바닐라 시절의 내장 폴백
`js/daily-express-fallback.js` 생성기는 폐기됐다(파일 삭제).

이 스크립트는 자료 추가 파이프라인(`scripts/sync_after_add.py` 4/4)과 07:00 아침 말씀
자동화가 같은 이름으로 계속 호출할 수 있도록 남아 있는 **안전 점검 단계**다.

- `data/expressions.json` 이 읽히고 `items` 가 비어 있지 않은지, 트랙별(en/ja) 개수
- UI 책 넘김 효과음 `audio/flip-book.mp3` 1개가 Git·워킹트리에 유지되는지(PR #33 불변식)
- 학습 MP3 는 Firebase Storage(`daily-express/audio/**`) 전용 — 로컬 `audio/` 에
  학습 MP3 가 없어도 통과한다(기대 개수 = 표현 수 × 2: `-e.mp3` · `-ex.mp3`)
- `data/daily-english-express_i18n.json` 스키마 최소 요건(projectId · version · langs · strings)
- 정상이면 요약을 출력하고 exit 0, 비정상이면 무엇이 잘못됐는지 출력하고 exit 1

파일을 새로 쓰지 않는다(Vite 가 빌드 시 `data/` 를 직접 번들하므로 재생성할 산출물이 없다).
"""

from __future__ import annotations

import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA_PATH = ROOT / 'data' / 'expressions.json'
I18N_PATH = ROOT / 'data' / 'daily-english-express_i18n.json'
FIREBASE_CONFIG_PATH = ROOT / 'src' / 'config' / 'firebase.ts'
AUDIO_DIR = ROOT / 'audio'
FLIP_BOOK_MP3 = AUDIO_DIR / 'flip-book.mp3'


def audio_url_version_from_ts() -> int | None:
    """`src/config/firebase.ts` 의 `AUDIO_URL_VERSION` — `data/expressions.json` 의 `audioVersion` 과 일치해야 한다(PR #57)."""
    try:
        src = FIREBASE_CONFIG_PATH.read_text(encoding='utf-8')
    except OSError:
        return None
    m = re.search(r'AUDIO_URL_VERSION\s*=\s*(\d+)', src)
    return int(m.group(1)) if m else None


def count_mp3(directory: Path, exclude: set[Path] | None = None) -> int:
    if not directory.is_dir():
        return 0
    skip = exclude or set()
    return sum(1 for p in directory.glob('*.mp3') if p.is_file() and p not in skip)


def main() -> int:
    errors: list[str] = []

    # 1) 표현 정본
    try:
        payload = json.loads(DATA_PATH.read_text(encoding='utf-8'))
        items = payload.get('items') if isinstance(payload, dict) else None
        if not isinstance(items, list) or not items:
            errors.append(f'{DATA_PATH.relative_to(ROOT)}: items 가 비어 있거나 배열이 아닙니다.')
            items = []
    except Exception as exc:  # noqa: BLE001
        errors.append(f'{DATA_PATH.relative_to(ROOT)}: JSON 을 읽지 못했습니다 ({exc}).')
        items = []

    counts = {'en': 0, 'ja': 0, 'zh': 0}
    for it in items:
        if not isinstance(it, dict):
            continue
        track = str(it.get('trackId', 'en'))
        if track in counts:
            counts[track] += 1

    # 1b) 오디오 캐시 버스팅 버전 — data/expressions.json `audioVersion` == src/config/firebase.ts `AUDIO_URL_VERSION`(PR #57)
    audio_version = payload.get('audioVersion') if isinstance(payload, dict) else None
    ts_audio_version = audio_url_version_from_ts()
    if not isinstance(audio_version, int) or isinstance(audio_version, bool) or audio_version < 1:
        errors.append(f"expressions.json audioVersion 이 1 이상의 정수여야 합니다(현재 {audio_version!r})")
    elif ts_audio_version is None:
        errors.append('src/config/firebase.ts 에서 AUDIO_URL_VERSION 상수를 찾지 못했습니다.')
    elif audio_version != ts_audio_version:
        errors.append(
            f"audioVersion 불일치: data/expressions.json {audio_version} != src/config/firebase.ts AUDIO_URL_VERSION {ts_audio_version} "
            '(오디오 교체 시 두 값을 함께 올리세요)'
        )

    # 2) UI i18n 정본
    i18n_version = 0
    i18n_langs: list[str] = []
    i18n_keys = 0
    try:
        i18n = json.loads(I18N_PATH.read_text(encoding='utf-8'))
        if not isinstance(i18n, dict):
            raise ValueError('최상위가 object 가 아닙니다')
        if i18n.get('projectId') != 'daily-english-express':
            errors.append(f"i18n projectId 불일치: {i18n.get('projectId')!r}")
        i18n_version = int(i18n.get('version') or 0)
        i18n_langs = list(i18n.get('langs') or [])
        strings = i18n.get('strings') or {}
        if not isinstance(strings, dict) or not strings:
            errors.append('i18n strings 가 비어 있습니다.')
        else:
            i18n_keys = len(strings.get(i18n.get('defaultLang') or 'ko') or {})
            for lang in i18n_langs:
                if lang not in strings:
                    errors.append(f'i18n strings.{lang} 이 없습니다.')
    except Exception as exc:  # noqa: BLE001
        errors.append(f'{I18N_PATH.relative_to(ROOT)}: JSON 을 읽지 못했습니다 ({exc}).')

    # 3) 오디오 — Git·dist 에는 UI 효과음 flip-book.mp3 1개만. 학습 MP3 는 Firebase Storage 전용.
    if not FLIP_BOOK_MP3.is_file():
        errors.append(
            f'{FLIP_BOOK_MP3.relative_to(ROOT)}: UI 책 넘김 효과음이 없습니다 '
            '(Git 추적·dist 복사 대상 1개 — 절대 삭제 금지).'
        )
    en_mp3 = count_mp3(AUDIO_DIR, exclude={FLIP_BOOK_MP3})
    ja_mp3 = count_mp3(AUDIO_DIR / 'ja')
    zh_mp3 = count_mp3(AUDIO_DIR / 'zh')
    local_learning_mp3 = en_mp3 + ja_mp3 + zh_mp3
    expected_learning_mp3 = len(items) * 2  # 항목마다 -e.mp3 · -ex.mp3

    if errors:
        print('FAIL build.py data check:')
        for e in errors:
            print('  -', e)
        return 1

    print(
        f'OK build.py data check: data/expressions.json {len(items)} items '
        f'(en {counts["en"]} · ja {counts["ja"]} · zh {counts["zh"]}) · '
        f'audioVersion {audio_version} · '
        f'audio/flip-book.mp3 OK (UI 효과음 1개 유지) · '
        f'학습 MP3 {expected_learning_mp3}개 기대(en {counts["en"] * 2} · ja {counts["ja"] * 2} · zh {counts["zh"] * 2}) '
        f'= Firebase Storage daily-express/audio/** 전용 (로컬 학습 MP3 {local_learning_mp3}개 · Git 추적 금지) · '
        f'data/daily-english-express_i18n.json '
        f'v{i18n_version} ({"/".join(i18n_langs)} {i18n_keys} keys) — '
        f'Vite bundles data/ directly (no fallback JS to regenerate)'
    )
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
