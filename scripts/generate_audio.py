#!/usr/bin/env python3
"""
Daily Express 신경망 MP3 생성 + 잘림 가드 (`scripts/generate_audio.py`) — PR #57 (2026-12-27)

- 3트랙(EN · JA · ZH) `edge-tts` 신경망 음성을 `audio/**` 로 생성한다(증분 — 1KB 초과 파일은 건너뜀).
- 생성 직후 `scripts/check_audio.py` 와 같은 기준(ffprobe 길이 · 글자 수 대비 길이 · ffmpeg 디코딩 0오류)으로
  검사하고, **기준 미달이면 최대 3회 자동 재합성**한다. 그래도 미달이면 해당 파일을 남기지 않고 **exit 1**
  (업로드 차단 — `sync_after_add.py` 는 여기서 즉시 중단한다).
- 성공한 파일만 최종 경로로 옮긴다(생성 중 실패한 조각이 기존 정상 파일을 덮어쓰지 않는다).
- **P1-5 텍스트 변경 감지** — `audio/audio_manifest.json`(gitignore · 로컬 생성 산출물)에 파일별 발화 지문
  `hash = sha256(발화 텍스트 + voice + rate)` 을 기록한다. 기존 MP3 라도 지문이 없거나 다르면(표현 `e`/예문 `x`
  수정 · voice/rate 변경) `--force` 없이 **자동으로 재합성**한다. 재합성한 뒤에는 캐시를 뚫도록
  `data/expressions.json` `audioVersion` 과 `src/config/firebase.ts` `AUDIO_URL_VERSION` 을 함께 +1 하라고 안내한다.
  (`--force` 는 지문과 무관하게 전부 재합성 · 지문이 없던 기존 설치는 첫 실행에서 한 번 전체 재합성 대상이 된다.)

| 덱 | 출력 | 표현 `-e.mp3` | 예문 `-ex.mp3` | rate |
|---|---|---|---|---|
| en | `audio/{id}-*.mp3` | `en-US-AriaNeural` | `en-US-AndrewMultilingualNeural` | `-6%` / `-5%` |
| ja | `audio/ja/{id}-*.mp3` | `ja-JP-NanamiNeural` | `ja-JP-KeitaNeural` | `-6%` / `-5%` |
| zh | `audio/zh/{id}-*.mp3` | `zh-CN-XiaoxiaoNeural` | `zh-CN-YunxiNeural` | `-6%` / `-5%` |

사용 예:
    python3 scripts/generate_audio.py --deck en
    python3 scripts/generate_audio.py --deck en --only 156 --kinds ex --force
    python3 scripts/generate_audio.py --deck all
"""

from __future__ import annotations

import argparse
import asyncio
import hashlib
import json
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(Path(__file__).resolve().parent))
import check_audio  # noqa: E402

DECK_CONFIG = {
    "en": {
        "subdir": "",
        "voice_expr": "en-US-AriaNeural",
        "voice_ex": "en-US-AndrewMultilingualNeural",
    },
    "ja": {
        "subdir": "ja",
        "voice_expr": "ja-JP-NanamiNeural",
        "voice_ex": "ja-JP-KeitaNeural",
    },
    "zh": {
        "subdir": "zh",
        "voice_expr": "zh-CN-XiaoxiaoNeural",
        "voice_ex": "zh-CN-YunxiNeural",
    },
}
RATE_EXPR = "-6%"
RATE_EX = "-5%"
MAX_ATTEMPTS = 3
DEFAULT_TIMEOUT_S = 45.0

# P1-5 — 발화 텍스트 지문 매니페스트(로컬 `audio/` 와 같은 수명 · Git 추적 금지)
MANIFEST_FILENAME = "audio_manifest.json"
MANIFEST_VERSION = 1
KST = timezone(timedelta(hours=9))


def manifest_path(root: Path | None = None) -> Path:
    return (root or ROOT) / "audio" / MANIFEST_FILENAME


def synth_fingerprint(text: str, voice: str, rate: str) -> str:
    """발화 지문 — 텍스트·음성·속도를 함께 해시한다(16 hex). 값이 바뀌면 기존 MP3 를 재사용하지 않는다.

    `check_audio.spoken_text()` 와 같은 실제 발화 텍스트(`spec['text']`)를 받는다.
    """
    material = json.dumps({"text": text, "voice": voice, "rate": rate}, ensure_ascii=False, sort_keys=True)
    return hashlib.sha256(material.encode("utf-8")).hexdigest()[:16]


def load_manifest(root: Path | None = None) -> dict[str, dict]:
    """`{ rel: {hash, voice, rate, updatedAt} }` — 없거나 손상되면 빈 사전(다음 합성에서 다시 채운다)."""
    path = manifest_path(root)
    try:
        raw = json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    entries = raw.get("entries") if isinstance(raw, dict) else None
    if not isinstance(entries, dict):
        return {}
    return {str(k): v for k, v in entries.items() if isinstance(v, dict)}


def save_manifest(entries: dict[str, dict], root: Path | None = None) -> bool:
    """임시 파일에 쓰고 교체한다(실패해도 합성 결과를 되돌리지 않는다 — 경고만)."""
    path = manifest_path(root)
    payload = {"version": MANIFEST_VERSION, "entries": dict(sorted(entries.items()))}
    tmp = path.with_name(f".{path.name}.tmp{os.getpid()}")
    try:
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        os.replace(tmp, path)
        return True
    except OSError as exc:
        print(f"WARN 오디오 매니페스트 저장 실패({path}): {exc}", file=sys.stderr)
        return False
    finally:
        try:
            if tmp.exists():
                tmp.unlink()
        except OSError:
            pass


def manifest_entry(hash_value: str, voice: str, rate: str) -> dict:
    return {"hash": hash_value, "voice": voice, "rate": rate, "updatedAt": datetime.now(KST).isoformat(timespec="seconds")}


def load_items(deck: str) -> list[dict]:
    unified = ROOT / "data" / "expressions.json"
    if unified.is_file():
        items = json.loads(unified.read_text(encoding="utf-8")).get("items", [])
        return [it for it in items if (str(it.get("trackId", "")).strip() or "en") == deck]
    legacy = ROOT / "data" / ("eng_expressions.json" if deck == "en" else "jap_expressions.json")
    if not legacy.is_file():
        return []
    return json.loads(legacy.read_text(encoding="utf-8")).get("items", [])


async def _synth(text: str, voice: str, rate: str, dest: Path, timeout_s: float) -> None:
    import edge_tts  # 최초 1회: pip install edge-tts

    comm = edge_tts.Communicate(text, voice, rate=rate)
    await asyncio.wait_for(comm.save(str(dest)), timeout=timeout_s)


async def synth_guarded(
    spec: dict,
    *,
    out_dir: Path,
    voice: str,
    rate: str,
    force: bool,
    max_attempts: int,
    timeout_s: float,
    sem: asyncio.Semaphore,
    manifest: dict[str, dict] | None = None,
) -> dict:
    """한 파일 생성 + check_audio 기준 미달 시 최대 max_attempts 회 재합성.

    P1-5 — `manifest` 의 발화 지문(`hash`)이 기대 지문과 같고 파일이 정상 크기일 때만 skip 한다.
    지문이 없거나 다르면(텍스트/음성 변경) 기존 파일이 있어도 재합성한다.
    """
    rel = spec["rel"]
    out_path = out_dir / Path(rel).name
    text = spec["text"]
    expected_hash = synth_fingerprint(text, voice, rate)
    mismatch = False
    if not force and out_path.is_file() and out_path.stat().st_size > check_audio.MIN_BLOB_BYTES:
        recorded = (manifest or {}).get(rel) or {}
        if recorded.get("hash") == expected_hash:
            return {"rel": rel, "status": "skip", "attempts": 0, "issues": [], "hash": expected_hash}
        # 지문 기록 없음/불일치 → 텍스트·음성이 바뀌었거나 지문 도입 이전 파일 — 재합성
        mismatch = True

    if not text:
        return {"rel": rel, "status": "failed", "attempts": 0, "issues": ["발화 텍스트가 비어 있음"], "hash": expected_hash}

    last_issues: list[str] = []
    for attempt in range(1, max_attempts + 1):
        tmp = out_path.with_name(f"{out_path.stem}.tmp{os.getpid()}-{attempt}{out_path.suffix}")
        try:
            async with sem:
                for net_try in range(2):
                    try:
                        await _synth(text, voice, rate, tmp, timeout_s)
                        if tmp.is_file() and tmp.stat().st_size > 0:
                            break
                    except Exception as exc:  # noqa: BLE001
                        last_issues = [f"합성 오류: {exc}"]
                        if net_try == 1:
                            raise
                        await asyncio.sleep(1.0 + attempt)
            probe = check_audio.probe_audio(tmp)
            issues = check_audio.evaluate_audio(probe, track=spec["track"], kind=spec["kind"], text=text)
            if not issues:
                out_path.parent.mkdir(parents=True, exist_ok=True)
                os.replace(tmp, out_path)
                return {
                    "rel": rel,
                    "status": "ok" if attempt == 1 else "ok-retry",
                    "attempts": attempt,
                    "issues": [],
                    "duration": round(probe.duration, 3) if probe.duration is not None else None,
                    "size": probe.size,
                    "hash": expected_hash,
                    "voice": voice,
                    "rate": rate,
                    "mismatch": mismatch,
                }
            last_issues = issues
        except Exception as exc:  # noqa: BLE001
            last_issues = [f"합성 오류: {exc}"]
        finally:
            try:
                if tmp.exists():
                    tmp.unlink()
            except OSError:
                pass
        if attempt < max_attempts:
            await asyncio.sleep(0.8 * attempt)

    return {"rel": rel, "status": "failed", "attempts": max_attempts, "issues": last_issues, "hash": expected_hash}


async def run(deck: str, only: list[str], kinds: list[str], force: bool, max_attempts: int, workers: int) -> int:
    cfg = DECK_CONFIG[deck]
    subdir = cfg["subdir"]
    out_dir = ROOT / "audio" / subdir if subdir else ROOT / "audio"
    out_dir.mkdir(parents=True, exist_ok=True)
    manifest = load_manifest()

    items = load_items(deck)
    if only:
        wanted = set(only)
        items = [it for it in items if str(it.get("id", "")).strip() in wanted]
    specs = [s for s in check_audio.audio_specs(items) if s["kind"] in kinds]
    if not specs:
        print(f"[{deck}] 대상 없음 (only={only or '전체'} · kinds={kinds})")
        return 0

    sem = asyncio.Semaphore(max(1, workers))
    results = await asyncio.gather(
        *[
            synth_guarded(
                spec,
                out_dir=out_dir,
                voice=cfg["voice_expr"] if spec["kind"] == "e" else cfg["voice_ex"],
                rate=RATE_EXPR if spec["kind"] == "e" else RATE_EX,
                force=force,
                max_attempts=max_attempts,
                timeout_s=DEFAULT_TIMEOUT_S,
                sem=sem,
                manifest=manifest,
            )
            for spec in specs
        ]
    )

    # P1-5 — 성공한 파일의 발화 지문을 매니페스트에 기록한다(실패·skip 은 기존 기록 유지).
    manifest_changed = False
    for r in results:
        if r["status"] in ("ok", "ok-retry") and r.get("hash"):
            manifest[r["rel"]] = manifest_entry(r["hash"], r.get("voice", ""), r.get("rate", ""))
            manifest_changed = True
    if manifest_changed or not manifest_path().is_file():
        save_manifest(manifest)

    failed = [r for r in results if r["status"] == "failed"]
    mismatched = [r for r in results if r.get("mismatch")]
    counts: dict[str, int] = {}
    for r in results:
        counts[r["status"]] = counts.get(r["status"], 0) + 1
    for r in results:
        if r["status"] in ("ok-retry", "failed"):
            tail = f" — {' · '.join(r['issues'])}" if r["issues"] else ""
            dur = f" ({r['duration']:.2f}s)" if r.get("duration") else ""
            print(f"  [{r['status']}] {r['rel']} · 시도 {r['attempts']}회{dur}{tail}")
    if mismatched:
        print(
            f"  · 발화 지문 변경/미기록으로 재합성: {len(mismatched)}건 — "
            "교체된 MP3 가 있으면 audioVersion·AUDIO_URL_VERSION 을 +1 하세요"
        )
    print(
        f"[{deck}] {len(specs)}개 파일 · {counts} · 실패 {len(failed)}건 → "
        f"{'PASS' if not failed else 'FAIL (업로드 차단)'}"
    )
    return 0 if not failed else 1


def main() -> int:
    ap = argparse.ArgumentParser(description="Daily Express 신경망 MP3 생성 + 잘림 가드 (edge-tts)")
    ap.add_argument("--deck", choices=("en", "ja", "zh", "all"), default="en", help="대상 덱")
    ap.add_argument("--only", default="", help="특정 id 만(콤마 구분, 예 156 또는 156,157)")
    ap.add_argument("--kinds", default="e,ex", help="생성 종류: e,ex (기본 둘 다)")
    ap.add_argument("--force", action="store_true", help="이미 있어도 다시 합성")
    ap.add_argument("--max-attempts", type=int, default=MAX_ATTEMPTS, help="기준 미달 시 최대 합성 시도(기본 3)")
    ap.add_argument("--workers", type=int, default=6, help="동시 합성 수(기본 6)")
    args = ap.parse_args()

    kinds = [k.strip() for k in args.kinds.split(",") if k.strip() in check_audio.KINDS]
    if not kinds:
        print(f"ERROR --kinds 값이 올바르지 않습니다: {args.kinds!r} (e,ex)", file=sys.stderr)
        return 2
    only = [x.strip() for x in args.only.split(",") if x.strip()]

    decks = ["en", "ja", "zh"] if args.deck == "all" else [args.deck]
    rc = 0
    for deck in decks:
        rc = max(rc, asyncio.run(run(deck, only, kinds, args.force, max(1, args.max_attempts), args.workers)))
    return rc


if __name__ == "__main__":
    raise SystemExit(main())
