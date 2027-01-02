#!/usr/bin/env python3
"""
Daily Express 고아(orphan) 점검 — 읽기 전용 dry-run 리포트 (`scripts/audit_orphans.py`, P1-7)

고아 유사도 edge 와 고아 MP3 를 **탐지·리포트만** 한다.
어떤 파일도 삭제·수정·업로드하지 않는다(자동 삭제 금지 · 정리는 사람이 별도로 판단한다).

점검 항목:
  1) 고아 cosSimilarity edge — `key`(`track:id` · 객체/압축 배열 포맷 모두)가 가리키는 대상이
     `data/expressions.json` 에 없다.
  2) 고아 MP3 — `--source local`(기본): 로컬 `audio/**/*.mp3` 중 기대 목록(표현 수 × 2)에 없는 파일.
     `--source storage`: Firebase Storage `daily-express/audio/**` 객체 목록(읽기 전용 목록 조회) 중 기대 목록에 없는 객체.
     UI 효과음 `flip-book.mp3` 는 고아가 아니다. 누락(기대하는데 없는 파일)은 참고용으로 함께 센다.
  3) 발화 지문 불일치(참고 · P1-5) — `audio/audio_manifest.json` 이 있으면 저장된 지문과 현재 발화
     텍스트·음성·속도가 다른 항목을 리포트한다(합성·수정하지 않는다).

사용 예:
    python3 scripts/audit_orphans.py                    # 로컬 audio/ 기준 dry-run 리포트
    python3 scripts/audit_orphans.py --source storage   # Storage 객체 목록 기준(읽기 전용)
    python3 scripts/audit_orphans.py --source none      # edge + 지문만(파일 없음)
    python3 scripts/audit_orphans.py --json-out audit_orphans.json

종료 코드: 0 고아 0건 · 1 고아 발견 · 2 입력/조회 오류
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
import check_audio  # noqa: E402  (기대 MP3 목록 · 발화 텍스트)
import generate_audio  # noqa: E402  (P1-5 발화 지문 계산 재사용 — 합성은 하지 않는다)
import validate_deck  # noqa: E402  (Storage 읽기 전용 목록 · edge key 파서)

# UI 효과음 — 학습 MP3 가 아니므로 고아로 보지 않는다
UI_AUDIO_RELS = {"flip-book.mp3"}


def load_items(root: Path) -> list[dict]:
    path = root / "data" / "expressions.json"
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise SystemExit(f"ERROR 표현 정본을 읽지 못했습니다({path}): {exc}")
    items = payload.get("items") if isinstance(payload, dict) else None
    if not isinstance(items, list) or not items:
        raise SystemExit(f"ERROR 표현 정본 items 가 비어 있거나 배열이 아닙니다: {path}")
    return items


def find_orphan_edges(items: list[dict]) -> list[dict]:
    """`cosSimilarity` 대상 key 가 정본에 없는 edge 목록."""
    keys = {
        f"{str(it.get('trackId', '')).strip() or 'en'}:{str(it.get('id', '')).strip()}"
        for it in items
        if isinstance(it, dict) and str(it.get("id", "")).strip()
    }
    orphans: list[dict] = []
    for it in items:
        if not isinstance(it, dict):
            continue
        cos = it.get("cosSimilarity")
        if not isinstance(cos, list):
            continue
        src_key = f"{str(it.get('trackId', '')).strip() or 'en'}:{str(it.get('id', '')).strip()}"
        for pos, entry in enumerate(cos):
            ref = validate_deck.cos_entry_key(entry)
            if ref is None or ref in keys:
                continue
            orphans.append({"from": src_key, "index": pos, "key": ref})
    return orphans


def audit_audio(source: str, items: list[dict], root: Path, credentials: str | None) -> dict:
    """기대 목록과 실제 MP3 목록(로컬 또는 Storage)을 비교한다 — 읽기만 한다."""
    if source == "none":
        return {"source": "none", "skipped": True, "orphans": [], "missingCount": 0}
    specs = check_audio.audio_specs(items)
    expected = {s["rel"] for s in specs}
    allowed = expected | UI_AUDIO_RELS
    if source == "local":
        audio_root = root / "audio"
        present = (
            sorted(p.relative_to(audio_root).as_posix() for p in audio_root.rglob("*.mp3"))
            if audio_root.is_dir()
            else []
        )
        note = f"local audio/ ({audio_root})"
    else:
        try:
            index, desc, warn = validate_deck.load_storage_index(credentials)
        except validate_deck.StorageListError as exc:
            raise SystemExit(f"ERROR [storage] {exc}")
        present = sorted(index.keys())
        note = f"storage gs://{validate_deck.BUCKET_NAME}/{validate_deck.STORAGE_PREFIX} ({desc})"
        if warn:
            print(f"WARN [storage] {warn}")
    present_set = set(present)
    orphans = sorted(rel for rel in present if rel not in allowed)
    missing = sorted(rel for rel in expected if rel not in present_set)
    return {
        "source": source,
        "note": note,
        "expectedCount": len(expected),
        "presentCount": len(present),
        "orphans": orphans,
        "missingCount": len(missing),
        "missingSample": missing[:20],
    }


def audit_manifest(items: list[dict], root: Path) -> dict:
    """P1-5 매니페스트가 있으면 발화 지문 불일치를 참고용으로 리포트한다(수정하지 않는다)."""
    path = generate_audio.manifest_path(root)
    if not path.is_file():
        return {"available": False, "path": str(path)}
    entries = generate_audio.load_manifest(root)
    mismatched: list[str] = []
    unrecorded = 0
    for spec in check_audio.audio_specs(items):
        cfg = generate_audio.DECK_CONFIG.get(spec["track"])
        voice = (cfg["voice_expr"] if spec["kind"] == "e" else cfg["voice_ex"]) if cfg else ""
        rate = generate_audio.RATE_EXPR if spec["kind"] == "e" else generate_audio.RATE_EX
        expected_hash = generate_audio.synth_fingerprint(spec["text"], voice, rate)
        rec = entries.get(spec["rel"])
        if not isinstance(rec, dict):
            unrecorded += 1
        elif rec.get("hash") != expected_hash:
            mismatched.append(spec["rel"])
    return {
        "available": True,
        "path": str(path),
        "entries": len(entries),
        "mismatched": mismatched,
        "unrecorded": unrecorded,
    }


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Daily Express 고아 cosSimilarity edge · 고아 MP3 dry-run 점검 (읽기 전용)")
    ap.add_argument("--root", default=str(ROOT), help="저장소 루트(기본 이 스크립트의 저장소)")
    ap.add_argument("--source", choices=("local", "storage", "none"), default="local", help="MP3 목록 출처(기본 local · 읽기 전용)")
    ap.add_argument("--credentials", default=None, help="Storage 목록용 서비스 계정 JSON(선택 · 없으면 공개 list API)")
    ap.add_argument("--json-out", default="", help="결과 JSON 저장 경로(선택)")
    args = ap.parse_args(argv)

    root = Path(args.root)
    items = load_items(root)
    edges = find_orphan_edges(items)
    audio = audit_audio(args.source, items, root, args.credentials)
    manifest = audit_manifest(items, root)

    print(f"[orphan-audit] {len(items)}개 표현 · 고아 cosSimilarity edge {len(edges)}건")
    for e in edges[:20]:
        print(f"  - {e['from']} cosSimilarity[{e['index']}] → 대상 없음: {e['key']}")
    if len(edges) > 20:
        print(f"  … 외 {len(edges) - 20}건")

    if audio.get("skipped"):
        print("[orphan-audit] MP3 점검 생략(--source none)")
    else:
        orph = audio["orphans"]
        print(
            f"[orphan-audit] MP3({audio['source']}) 기대 {audio['expectedCount']}개 · 실제 {audio['presentCount']}개 · "
            f"고아 {len(orph)}개 · 누락 {audio['missingCount']}개 — {audio['note']}"
        )
        for rel in orph[:20]:
            print(f"  - 고아 MP3(업로드/재생 대상 아님): {rel}")
        if len(orph) > 20:
            print(f"  … 외 {len(orph) - 20}건")

    if manifest.get("available"):
        mm = manifest["mismatched"]
        print(
            f"[orphan-audit] 발화 지문(P1-5) 기록 {manifest['entries']}개 · 불일치 {len(mm)}건 · 미기록 {manifest['unrecorded']}건 "
            "(참고용 — 재합성은 generate_audio.py 가 판단)"
        )
        for rel in mm[:20]:
            print(f"  - 지문 불일치(텍스트/음성 변경): {rel}")
    else:
        print("[orphan-audit] audio/audio_manifest.json 없음 — 발화 지문 점검 생략")

    found = bool(edges) or bool(audio.get("orphans"))
    print(f"요약 [orphan-audit · dry-run]: 고아 {len(edges) + len(audio.get('orphans') or [])}건 → {'FAIL(고아 있음)' if found else 'PASS(고아 0)'}")

    if args.json_out:
        payload = {
            "dryRun": True,
            "items": len(items),
            "orphanEdges": edges,
            "audio": audio,
            "manifest": manifest,
            "orphanCount": len(edges) + len(audio.get("orphans") or []),
        }
        Path(args.json_out).write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    return 1 if found else 0


if __name__ == "__main__":
    raise SystemExit(main())
