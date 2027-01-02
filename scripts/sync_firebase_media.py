#!/usr/bin/env python3
"""
Daily Express MP3 → Firebase Storage 동기화 (`scripts/sync_firebase_media.py`)

- 로컬 `audio/**.mp3` (영어 `audio/{id}-e.mp3`·`{id}-ex.mp3` + 일본어 `audio/ja/…`)를
  Firebase Storage 버킷 `joshua-24f46.firebasestorage.app` 의
  `daily-express/audio/...` 경로로 업로드한다.
- **P1-7 고아 MP3 가드** — `data/expressions.json` 의 기대 목록(표현 수 × 2)에 없는 고아 MP3 는
  업로드하지 않고 보고만 한다(삭제하지 않는다 · 점검은 `scripts/audit_orphans.py`). UI 효과음 `flip-book.mp3` 는 허용.
- 원격 객체의 MD5(base64)와 로컬 파일 MD5를 비교해 같은 파일은 건너뛴다(중복 스킵).
- 경로는 모두 `Path(__file__).resolve()` 기준 상대 경로다(절대경로·비밀값 없음).

준비(최초 1회):
    pip install google-cloud-storage
    # 인증 — 둘 중 하나:
    #   gcloud auth application-default login
    #   또는 서비스 계정 JSON 경로를 --credentials / GOOGLE_APPLICATION_CREDENTIALS 로 지정

실행:
    python3 scripts/sync_firebase_media.py --dry-run          # 업로드 계획만 출력(인증 불필요)
    python3 scripts/sync_firebase_media.py                    # MD5 비교 후 바뀐/새 파일만 업로드
    python3 scripts/sync_firebase_media.py --force            # 전부 다시 업로드
    python3 scripts/sync_firebase_media.py --credentials /path/service-account.json
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import json
import os
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
import check_audio  # noqa: E402  (PR #57 — 업로드 전 잘림·손상 가드)

AUDIO_DIR = ROOT / "audio"
BUCKET_NAME = "joshua-24f46.firebasestorage.app"
STORAGE_PREFIX = "daily-express/audio/"
CACHE_CONTROL = "public, max-age=31536000, immutable"


def md5_hex(path: Path) -> str:
    h = hashlib.md5()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1024 * 1024), b""):
            h.update(chunk)
    return h.hexdigest()


def md5_b64(path: Path) -> str:
    return base64.b64encode(bytes.fromhex(md5_hex(path))).decode("ascii")


def guard_uploads(to_upload: list[tuple[Path, str]]) -> list[dict]:
    """PR #57 — 업로드할 파일을 `scripts/check_audio.py` 기준으로 먼저 검사한다(미달 시 업로드 차단)."""
    if not to_upload:
        return []
    items_path = ROOT / "data" / "expressions.json"
    if not items_path.is_file():
        return []
    try:
        items = json.loads(items_path.read_text(encoding="utf-8")).get("items", [])
    except (OSError, ValueError):
        return []
    spec_by_rel = {s["rel"]: s for s in check_audio.audio_specs(items)}
    failures: list[dict] = []
    checked = 0
    for path, name in to_upload:
        rel = name[len(STORAGE_PREFIX):] if name.startswith(STORAGE_PREFIX) else name
        spec = spec_by_rel.get(rel)
        if spec is None:  # flip-book.mp3 같은 UI 효과음은 학습 MP3 가드 대상이 아니다
            continue
        checked += 1
        issues = check_audio.check_audio_file(path, track=spec["track"], kind=spec["kind"], text=spec["text"])
        if issues:
            failures.append({"object": name, "issues": issues})
    print(f"  · 업로드 전 오디오 가드: {checked}개 검사 · 미달 {len(failures)}건")
    return failures


def iter_local_audio() -> list[tuple[Path, str]]:
    """(로컬 파일, Storage 객체 이름) 목록 — audio/ 기준 상대 경로 그대로."""
    if not AUDIO_DIR.is_dir():
        return []
    out: list[tuple[Path, str]] = []
    for p in sorted(AUDIO_DIR.rglob("*.mp3")):
        rel = p.relative_to(AUDIO_DIR).as_posix()
        out.append((p, STORAGE_PREFIX + rel))
    return out


ALLOWED_UI_AUDIO = {"flip-book.mp3"}


def expected_learning_rels() -> set[str] | None:
    """표현 정본 기준 기대 학습 MP3 상대경로 집합. 정본을 읽지 못하면 None(필터 생략)."""
    items_path = ROOT / "data" / "expressions.json"
    try:
        items = json.loads(items_path.read_text(encoding="utf-8")).get("items", [])
    except (OSError, ValueError):
        return None
    if not isinstance(items, list) or not items:
        return None
    return {s["rel"] for s in check_audio.audio_specs(items)}


def split_local_audio() -> tuple[list[tuple[Path, str]], list[tuple[Path, str]]]:
    """(업로드 대상, 고아) — P1-7: 표현 정본에 없는 고아 MP3 는 업로드 대상에서 빼고 보고만 한다."""
    files = iter_local_audio()
    expected = expected_learning_rels()
    if expected is None:
        return files, []
    allowed = expected | ALLOWED_UI_AUDIO
    kept: list[tuple[Path, str]] = []
    orphans: list[tuple[Path, str]] = []
    for item in files:
        rel = item[1][len(STORAGE_PREFIX):] if item[1].startswith(STORAGE_PREFIX) else item[1]
        (kept if rel in allowed else orphans).append(item)
    return kept, orphans


def build_client(credentials: str | None):
    try:
        from google.cloud import storage  # type: ignore
    except Exception as e:  # pragma: no cover - 안내용
        raise SystemExit(
            "google-cloud-storage 가 필요합니다: pip install google-cloud-storage\n"
            f"(import 오류: {e})"
        )
    if credentials:
        return storage.Client.from_service_account_json(credentials)
    return storage.Client()


def main() -> int:
    ap = argparse.ArgumentParser(description="Upload Daily Express MP3s to Firebase Storage (MD5 skip)")
    ap.add_argument("--credentials", default=os.environ.get("GOOGLE_APPLICATION_CREDENTIALS"),
                    help="서비스 계정 JSON 경로(없으면 ADC 사용)")
    ap.add_argument("--dry-run", action="store_true", help="업로드 없이 계획만 출력")
    ap.add_argument("--force", action="store_true", help="원격 MD5와 같아도 모두 업로드")
    ap.add_argument("--workers", type=int, default=8, help="동시 업로드 수(기본 8)")
    ap.add_argument("--json-out", default="", help="결과 요약 JSON을 저장할 경로(선택)")
    args = ap.parse_args()

    files, orphan_files = split_local_audio()
    total_bytes = sum(p.stat().st_size for p, _ in files)
    summary = {
        "bucket": BUCKET_NAME,
        "prefix": STORAGE_PREFIX,
        "localFiles": len(files),
        "localBytes": total_bytes,
        "orphanFiles": len(orphan_files),
        "dryRun": bool(args.dry_run),
        "uploaded": 0,
        "skipped": 0,
        "failed": 0,
        "failures": [],
    }

    if orphan_files:
        print(
            f"고아 MP3 {len(orphan_files)}개 — 표현 정본에 없어 업로드에서 제외합니다(삭제는 하지 않음 · "
            "점검: python3 scripts/audit_orphans.py)"
        )
        for _p, name in orphan_files[:20]:
            print(f"  · 고아(제외): {name}")
        if len(orphan_files) > 20:
            print(f"  … 외 {len(orphan_files) - 20}건")

    if not files:
        print(f"로컬 MP3가 없습니다: {AUDIO_DIR}")
        return 1

    if args.dry_run:
        sample = [{"local": p.relative_to(ROOT).as_posix(), "object": name, "size": p.stat().st_size}
                  for p, name in files[:5]]
        summary["sample"] = sample
        print(f"[dry-run] {len(files)}개 MP3 ({total_bytes:,} bytes) → gs://{BUCKET_NAME}/{STORAGE_PREFIX}")
        for s in sample:
            print(f"  {s['local']}  →  {s['object']}  ({s['size']:,} bytes)")
        if args.json_out:
            Path(args.json_out).write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
        return 0

    client = build_client(args.credentials)
    bucket = client.bucket(BUCKET_NAME)

    # 원격 객체 목록을 한 번에 받아 이름 → md5_hash(base64) 맵을 만든다.
    remote_md5: dict[str, str] = {}
    try:
        for blob in client.list_blobs(BUCKET_NAME, prefix=STORAGE_PREFIX):
            remote_md5[blob.name] = (blob.md5_hash or "")
    except Exception as e:  # 권한/네트워크 오류를 명확히 안내
        print(f"원격 목록 조회 실패: {e}", file=sys.stderr)
        return 2

    to_upload: list[tuple[Path, str]] = []
    for p, name in files:
        if not args.force and remote_md5.get(name) == md5_b64(p):
            summary["skipped"] += 1
        else:
            to_upload.append((p, name))

    def upload_one(item: tuple[Path, str]) -> tuple[str, str | None]:
        p, name = item
        try:
            blob = bucket.blob(name)
            blob.cache_control = CACHE_CONTROL
            blob.upload_from_filename(str(p), content_type="audio/mpeg", timeout=180)
            return name, None
        except Exception as e:  # 개별 실패는 모아서 보고
            return name, str(e)

    if to_upload:
        guard_failures = guard_uploads(to_upload)
        if guard_failures:
            for g in guard_failures:
                print(f"  · FAIL {g['object']}: {' · '.join(g['issues'])}", file=sys.stderr)
            print(
                f"업로드 차단: 오디오 가드 미달 {len(guard_failures)}건 — 잘린/손상된 MP3 는 Storage 에 올리지 않습니다.",
                file=sys.stderr,
            )
            return 1
        with ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
            futures = [pool.submit(upload_one, it) for it in to_upload]
            for fut in as_completed(futures):
                name, err = fut.result()
                if err:
                    summary["failed"] += 1
                    if len(summary["failures"]) < 20:
                        summary["failures"].append({"object": name, "error": err})
                else:
                    summary["uploaded"] += 1

    print(f"완료: 업로드 {summary['uploaded']} · 건너뜀(MD5 동일) {summary['skipped']} · 실패 {summary['failed']}")
    if args.json_out:
        Path(args.json_out).write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    return 0 if summary["failed"] == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
