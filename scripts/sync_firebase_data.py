#!/usr/bin/env python3
"""
Daily Express `data/expressions.json` → Firestore `expressions` 동기화 (`scripts/sync_firebase_data.py`)

Firestore 구조 (프로젝트 joshua-24f46):
    expressions/meta      { version, schema, updatedAt, contentHash, itemCount, tracks: [{ trackId, count, doc|docs }], syncedAt }
    expressions/track_en  { trackId:'en', count, contentHash, updatedAt, itemsJson: '[…]' }
    expressions/track_ja  { trackId:'ja', count, contentHash, updatedAt, itemsJson: '[…]' }
    → 트랙 JSON이 900KB를 넘으면 `track_{id}_1`, `track_{id}_2` … 청크 문서로 나눈다(meta.tracks[].docs).
    → 브라우저는 재방문 시 meta 1회, 변경 시 meta + 트랙 문서(현재 2개) = 총 3회 읽기.

- 경로는 모두 `Path(__file__).resolve()` 기준 상대 경로다(절대경로·비밀값 없음).
- 같은 내용(contentHash 동일)이면 --force 없이 건너뛴다.

준비(최초 1회):
    pip install google-cloud-firestore
    # 인증 — gcloud auth application-default login 또는 --credentials 서비스 계정 JSON

실행:
    python3 scripts/sync_firebase_data.py --dry-run     # 문서 크기·구조만 확인(인증 불필요)
    python3 scripts/sync_firebase_data.py               # Firestore에 적재
    python3 scripts/sync_firebase_data.py --force
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA_FILE = ROOT / "data" / "expressions.json"
PROJECT_ID = "joshua-24f46"
COLLECTION = "expressions"
MAX_DOC_BYTES = 900_000  # Firestore 문서 한도 1,048,576 bytes 안전 마진


def now_iso() -> str:
    return datetime.now(timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")


def compact_json(obj) -> str:
    return json.dumps(obj, ensure_ascii=False, separators=(",", ":"))


def build_docs(raw: dict) -> tuple[dict, dict[str, dict], dict]:
    """expressions.json → (meta, {doc_id: doc_fields}, summary)."""
    items = raw.get("items", [])
    if not isinstance(items, list) or not items:
        raise SystemExit(f"items가 비어 있습니다: {DATA_FILE}")
    version = int(raw.get("version", 2))
    schema = str(raw.get("schema", "unified-iso-639-1"))
    content_hash = hashlib.sha256(compact_json(items).encode("utf-8")).hexdigest()
    updated_at = now_iso()

    order: list[str] = []
    by_track: dict[str, list] = {}
    for it in items:
        tid = str(it.get("trackId", "en"))
        if tid not in by_track:
            by_track[tid] = []
            order.append(tid)
        by_track[tid].append(it)

    tracks_meta: list[dict] = []
    docs: dict[str, dict] = {}
    for tid in order:
        track_items = by_track[tid]
        # 한 문서가 900KB를 넘지 않게 항목을 청크로 나눈다.
        chunks: list[list] = []
        cur: list = []
        cur_bytes = 2
        for it in track_items:
            it_bytes = len(compact_json(it).encode("utf-8")) + 1
            if cur and cur_bytes + it_bytes > MAX_DOC_BYTES:
                chunks.append(cur)
                cur = []
                cur_bytes = 2
            cur.append(it)
            cur_bytes += it_bytes
        if cur:
            chunks.append(cur)

        if len(chunks) == 1:
            doc_id = f"track_{tid}"
            docs[doc_id] = {
                "trackId": tid,
                "chunk": 1,
                "chunks": 1,
                "count": len(track_items),
                "contentHash": content_hash,
                "updatedAt": updated_at,
                "itemsJson": compact_json(track_items),
            }
            tracks_meta.append({"trackId": tid, "count": len(track_items), "doc": doc_id})
        else:
            doc_ids = []
            for i, chunk in enumerate(chunks, 1):
                doc_id = f"track_{tid}_{i}"
                doc_ids.append(doc_id)
                docs[doc_id] = {
                    "trackId": tid,
                    "chunk": i,
                    "chunks": len(chunks),
                    "count": len(chunk),
                    "contentHash": content_hash,
                    "updatedAt": updated_at,
                    "itemsJson": compact_json(chunk),
                }
            tracks_meta.append({"trackId": tid, "count": len(track_items), "docs": doc_ids})

    meta = {
        "version": version,
        "schema": schema,
        "updatedAt": updated_at,
        "syncedAt": updated_at,
        "contentHash": content_hash,
        "itemCount": len(items),
        "tracks": tracks_meta,
    }
    summary = {
        "dataFile": DATA_FILE.relative_to(ROOT).as_posix(),
        "itemCount": len(items),
        "contentHash": content_hash,
        "metaDoc": f"{COLLECTION}/meta",
        "docs": [{"id": k, "bytes": len(compact_json(v).encode("utf-8"))} for k, v in docs.items()],
    }
    return meta, docs, summary


def main() -> int:
    ap = argparse.ArgumentParser(description="Sync data/expressions.json to Firestore expressions collection")
    ap.add_argument("--credentials", default=os.environ.get("GOOGLE_APPLICATION_CREDENTIALS"),
                    help="서비스 계정 JSON 경로(없으면 ADC 사용)")
    ap.add_argument("--dry-run", action="store_true", help="Firestore에 쓰지 않고 문서 크기·구조만 출력")
    ap.add_argument("--force", action="store_true", help="contentHash가 같아도 다시 쓰기")
    ap.add_argument("--json-out", default="", help="요약 JSON을 저장할 경로(선택)")
    args = ap.parse_args()

    if not DATA_FILE.is_file():
        raise SystemExit(f"데이터 파일 없음: {DATA_FILE}")
    raw = json.loads(DATA_FILE.read_text(encoding="utf-8"))
    meta, docs, summary = build_docs(raw)

    print(f"[expressions] {summary['itemCount']}개 항목 · meta + {len(docs)}개 문서")
    for d in summary["docs"]:
        print(f"  {COLLECTION}/{d['id']}: {d['bytes']:,} bytes")
    for d in summary["docs"]:
        if d["bytes"] > MAX_DOC_BYTES:
            raise SystemExit(f"문서 크기 초과: {d['id']} ({d['bytes']:,} > {MAX_DOC_BYTES:,})")

    if args.dry_run:
        summary["dryRun"] = True
        summary["meta"] = meta
        if args.json_out:
            Path(args.json_out).write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
        print("[dry-run] Firestore에 쓰지 않았습니다.")
        return 0

    try:
        from google.cloud import firestore  # type: ignore
    except Exception as e:
        raise SystemExit(
            "google-cloud-firestore 가 필요합니다: pip install google-cloud-firestore\n"
            f"(import 오류: {e})"
        )

    if args.credentials:
        db = firestore.Client.from_service_account_json(args.credentials, project=PROJECT_ID)
    else:
        db = firestore.Client(project=PROJECT_ID)

    col = db.collection(COLLECTION)
    meta_ref = col.document("meta")
    existing = meta_ref.get()
    if existing.exists and not args.force:
        old_hash = (existing.to_dict() or {}).get("contentHash")
        if old_hash == summary["contentHash"]:
            summary["skipped"] = True
            print("[skip] contentHash가 같아 그대로 둡니다 (--force 로 강제 가능)")
            if args.json_out:
                Path(args.json_out).write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
            return 0

    batch = db.batch()
    # 청크 수가 줄었을 때 이전 잔여 문서가 남지 않도록 tracks 문서를 먼저 정리한다.
    old_meta = existing.to_dict() if existing.exists else {}
    old_docs: set[str] = set()
    for t in (old_meta or {}).get("tracks", []) or []:
        if isinstance(t, dict):
            if t.get("doc"):
                old_docs.add(t["doc"])
            for dd in t.get("docs", []) or []:
                old_docs.add(dd)

    for doc_id, fields in docs.items():
        batch.set(col.document(doc_id), fields)
    for stale in sorted(old_docs - set(docs.keys())):
        batch.delete(col.document(stale))
    batch.set(meta_ref, meta)
    batch.commit()

    summary["written"] = True
    print(f"완료: Firestore {COLLECTION} 적재 (meta + {len(docs)}개 문서)")
    if args.json_out:
        Path(args.json_out).write_text(json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
