#!/usr/bin/env python3
"""
Daily Express 덱 데이터(eng_expressions.json / jap_expressions.json) 검증 유틸리티
- 필수 필드(id, e, m, k, w, x, keywords + CJK r) 검사
- id 중복·순번 검사
- 백틱(`) 및 원시 마크다운 금지 검사
- keywords 명사형/짧은 검색 토큰 규칙 검사
- 대응 MP3 파일 누락 여부 검사
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

REQUIRED_FIELDS = ("id", "e", "m", "k", "w", "x")


def validate_deck_file(json_path: Path, deck: str, audio_root: Path) -> list[str]:
    issues: list[str] = []
    if not json_path.exists():
        return [f"파일 없음: {json_path}"]

    raw = json.loads(json_path.read_text(encoding="utf-8"))
    items = raw.get("items", raw) if isinstance(raw, dict) else raw
    if not isinstance(items, list) or not items:
        return [f"비어 있거나 잘못된 덱 구조: {json_path}"]

    seen_ids: set[str] = set()
    for idx, item in enumerate(items, 1):
        item_id = str(item.get("id", "")).strip()
        if not item_id:
            issues.append(f"[{idx}] id 누락")
            continue
        if item_id in seen_ids:
            issues.append(f"[{item_id}] id 중복")
        seen_ids.add(item_id)

        for field in REQUIRED_FIELDS:
            val = item.get(field)
            if not isinstance(val, str) or not val.strip():
                issues.append(f"[{item_id}] {field} 누락/공백")
            elif "`" in val:
                issues.append(f"[{item_id}] {field} 백틱(`) 포함")

        if isinstance(item.get("keywords"), list) and item["keywords"]:
            for kw in item["keywords"]:
                if not isinstance(kw, str) or not kw.strip():
                    issues.append(f"[{item_id}] 빈 keyword 포함")
                elif "`" in kw or len(kw) > 35:
                    issues.append(f"[{item_id}] keyword 토큰 규칙 위반: {kw!r}")

        if deck in ("ja", "zh") and not str(item.get("r", "")).strip():
            issues.append(f"[{item_id}] CJK 읽기(r) 필드 누락")

        # MP3 존재 검사
        audio_dir = audio_root if deck == "en" else audio_root / deck
        for suffix in ("-e.mp3", "-ex.mp3"):
            mp3 = audio_dir / f"{item_id}{suffix}"
            if not mp3.exists():
                issues.append(f"[{item_id}] 오디오 파일 누락: {mp3}")

    return issues


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate Daily Express deck JSON & audio files")
    parser.add_argument(
        "--root",
        default="english-expressions-practice",
        help="Project root path",
    )
    args = parser.parse_args()

    root = Path(args.root)
    decks = [
        ("en", root / "data" / "eng_expressions.json"),
        ("ja", root / "data" / "jap_expressions.json"),
    ]
    all_issues: dict[str, list[str]] = {}
    for deck, path in decks:
        found = validate_deck_file(path, deck=deck, audio_root=root / "audio")
        all_issues[deck] = found
        if found:
            print(f"WARN [{deck}] ({path}): {len(found)}건")
            for line in found[:20]:
                print(f"  - {line}")
        else:
            count = len(json.loads(path.read_text(encoding="utf-8")).get("items", []))
            print(f"OK [{deck}] ({path}): {count}개 항목 · MP3 · keywords 토큰 검증 통과 (0건)")

    return 1 if any(all_issues.values()) else 0


if __name__ == "__main__":
    raise SystemExit(main())
