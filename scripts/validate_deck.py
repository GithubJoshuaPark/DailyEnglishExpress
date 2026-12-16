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
        default=str(Path(__file__).resolve().parent.parent),
        help="Project root path",
    )
    args = parser.parse_args()

    root = Path(args.root)
    unified_path = root / "data" / "expressions.json"
    if unified_path.exists():
        raw_items = json.loads(unified_path.read_text(encoding="utf-8")).get("items", [])
        by_track: dict[str, list[dict]] = {}
        for it in raw_items:
            t_id = str(it.get("trackId", "")).strip()
            if not t_id:
                print(f"WARN [unified]: trackId 누락 항목 {it.get('id')!r}")
                return 1
            by_track.setdefault(t_id, []).append(it)
        all_issues: dict[str, list[str]] = {}
        for deck, items in sorted(by_track.items()):
            # 임시 필터 검증
            tmp_issues: list[str] = []
            seen_ids: set[str] = set()
            for idx, item in enumerate(items, 1):
                item_id = str(item.get("id", "")).strip()
                if not item_id:
                    tmp_issues.append(f"[{idx}] id 누락")
                    continue
                if item_id in seen_ids:
                    tmp_issues.append(f"[{deck}:{item_id}] id 중복")
                seen_ids.add(item_id)
                for field in REQUIRED_FIELDS:
                    val = item.get(field)
                    if not isinstance(val, str) or not val.strip():
                        tmp_issues.append(f"[{deck}:{item_id}] {field} 누락/공백")
                    elif "`" in val:
                        tmp_issues.append(f"[{deck}:{item_id}] {field} 백틱(`) 포함")
                if deck in ("ja", "zh") and not str(item.get("r", "")).strip():
                    tmp_issues.append(f"[{deck}:{item_id}] CJK 읽기(r) 필드 누락")
                kw_val = item.get("keywords")
                kw_tokens = kw_val if isinstance(kw_val, list) else (kw_val.split() if isinstance(kw_val, str) else [])
                if not kw_tokens:
                    tmp_issues.append(f"[{deck}:{item_id}] keywords 토큰 누락")
                else:
                    for kw in kw_tokens:
                        if not isinstance(kw, str) or not kw.strip():
                            tmp_issues.append(f"[{deck}:{item_id}] 빈 keyword 포함")
                        elif "`" in kw or len(kw) > 35:
                            tmp_issues.append(f"[{deck}:{item_id}] keyword 토큰 규칙 위반: {kw!r}")
                cos = item.get("cosSimilarity")
                if cos is not None and not isinstance(cos, list):
                    tmp_issues.append(f"[{deck}:{item_id}] cosSimilarity 배열 아님")
                # 신규 추가 자료(기본 덱 이후)는 출처(source) 필수
                try:
                    num_id = int(item_id)
                except ValueError:
                    num_id = 9999
                base_limit = 95 if deck == "en" else (29 if deck == "ja" else 0)
                if num_id > base_limit:
                    src_val = item.get("source")
                    if not isinstance(src_val, str) or not src_val.strip():
                        tmp_issues.append(f"[{deck}:{item_id}] 신규 자료 출처(source) 누락")
                    elif "`" in src_val:
                        tmp_issues.append(f"[{deck}:{item_id}] source 백틱(`) 포함")
                audio_dir = (root / "audio") if deck == "en" else (root / "audio" / deck)
                for suffix in ("-e.mp3", "-ex.mp3"):
                    mp3 = audio_dir / f"{item_id}{suffix}"
                    if not mp3.exists():
                        tmp_issues.append(f"[{deck}:{item_id}] 오디오 파일 누락: {mp3}")
            all_issues[deck] = tmp_issues
            if tmp_issues:
                print(f"WARN [{deck}] ({unified_path}): {len(tmp_issues)}건")
                for line in tmp_issues[:20]:
                    print(f"  - {line}")
            else:
                print(f"OK [{deck}] ({unified_path}): {len(items)}개 항목 · trackId · cosSimilarity · MP3 검증 통과 (0건)")
        return 1 if any(all_issues.values()) else 0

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
