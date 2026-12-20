# -*- coding: utf-8 -*-
"""Daily Express — 데이터 정본 점검기 (`build.py`)

React 19 + Vite 6 + TypeScript 5.7 라이브 전환(2026-12-20 Step 5) 이후 앱은
`data/expressions.json`(표현 정본)과 `data/daily-english-express_i18n.json`(UI i18n 정본)을
Vite 빌드에서 직접 번들·해시 URL 로 읽는다. 바닐라 시절의 내장 폴백
`js/daily-express-fallback.js` 생성기는 폐기됐다(파일 삭제).

이 스크립트는 자료 추가 파이프라인(`scripts/sync_after_add.py` 4/4)과 07:00 아침 말씀
자동화가 같은 이름으로 계속 호출할 수 있도록 남아 있는 **안전 점검 단계**다.

- `data/expressions.json` 이 읽히고 `items` 가 비어 있지 않은지, 트랙별(en/ja) 개수
- 대응 MP3 파일 개수(`audio/*.mp3`, `audio/ja/*.mp3`)
- `data/daily-english-express_i18n.json` 스키마 최소 요건(projectId · version · langs · strings)
- 정상이면 요약을 출력하고 exit 0, 비정상이면 무엇이 잘못됐는지 출력하고 exit 1

파일을 새로 쓰지 않는다(Vite 가 빌드 시 `data/` 를 직접 번들하므로 재생성할 산출물이 없다).
"""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DATA_PATH = ROOT / 'data' / 'expressions.json'
I18N_PATH = ROOT / 'data' / 'daily-english-express_i18n.json'
AUDIO_DIR = ROOT / 'audio'


def count_mp3(directory: Path) -> int:
    if not directory.is_dir():
        return 0
    return sum(1 for p in directory.glob('*.mp3') if p.is_file())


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

    counts = {'en': 0, 'ja': 0}
    for it in items:
        if not isinstance(it, dict):
            continue
        track = str(it.get('trackId', 'en'))
        if track in counts:
            counts[track] += 1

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

    # 3) MP3 개수
    en_mp3 = count_mp3(AUDIO_DIR)
    ja_mp3 = count_mp3(AUDIO_DIR / 'ja')

    if errors:
        print('FAIL build.py data check:')
        for e in errors:
            print('  -', e)
        return 1

    print(
        f'OK build.py data check: data/expressions.json {len(items)} items '
        f'(en {counts["en"]} · ja {counts["ja"]}) · MP3 {en_mp3 + ja_mp3} '
        f'(en {en_mp3} · ja {ja_mp3}) · data/daily-english-express_i18n.json '
        f'v{i18n_version} ({"/".join(i18n_langs)} {i18n_keys} keys) — '
        f'Vite bundles data/ directly (no fallback JS to regenerate)'
    )
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
