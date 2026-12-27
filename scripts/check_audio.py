#!/usr/bin/env python3
"""
Daily Express 학습 MP3 잘림·손상 가드 (`scripts/check_audio.py`) — PR #57 (2026-12-27)

배경: `audio/156-ex.mp3`(EN 156 `Suit yourself.` 예문)이 **1.32초**로 잘린 채 Storage 에 올라가
있었고, IndexedDB 영구 캐시(`de_audio_cache_v2`)·Storage `Cache-Control: immutable` 때문에
파일만 교체해서는 기존 기기가 계속 잘린 음성을 재생하는 사고였다.
이 모듈은 생성(`scripts/generate_audio.py`)·검증(`scripts/validate_deck.py`)·업로드
(`scripts/sync_firebase_media.py`)가 **같은 기준**으로 3트랙(EN · JA · ZH) MP3 를 검사하도록 한다.

검사 항목 (ffprobe 길이 + ffmpeg 디코딩):
  1. `ffprobe -show_entries format=duration` 실측 길이 >= `MIN_DURATION_S`(0.8초)
  2. 글자 수 대비 길이 `duration / len(spoken_text) >= MIN_DUR_PER_CHAR[(track, kind)]`
       - EN `-ex.mp3`: 0.035 (교체 전 156-ex 1.32s / 70자 = 0.0189 FAIL · 정상 166개 최소 0.0522 PASS)
       - EN `-e.mp3` : 0.035 (정상 167개 최소 0.0776 PASS)
       - JA `-e/-ex`: 0.08  (정상 최소 0.1869 / 0.1569 PASS)
       - ZH `-e/-ex`: 0.12  (정상 최소 0.3120 / 0.2568 PASS)
     ※ `spoken_text` 는 TTS 에 실제로 보내는 텍스트(굽은/곧은 큰따옴표 제거 · trim · EN `86`→`eighty-six`).
  3. `ffmpeg -v error -i <file> -f null -` 디코딩 오류 0건
  4. 파일 크기 > `MIN_BLOB_BYTES`(1,000 B)

사용 예:
    python3 scripts/check_audio.py                                   # 로컬 audio/ 전체 검사(local)
    python3 scripts/check_audio.py --source storage --only en:156    # Storage 특정 항목 검사
    python3 scripts/check_audio.py --source storage --only en:156:ex
    python3 scripts/check_audio.py --json-out /tmp/audio_check.json
종료 코드: 0 PASS · 1 기준 미달 · 2 ffprobe/ffmpeg/네트워크 오류
"""

from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import subprocess
import sys
import tempfile
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
AUDIO_SUBDIR = "audio"
BUCKET_NAME = "joshua-24f46.firebasestorage.app"
STORAGE_PREFIX = "daily-express/audio/"

KINDS = ("e", "ex")
AUDIO_SUFFIXES = {"e": "-e.mp3", "ex": "-ex.mp3"}

MIN_BLOB_BYTES = 1000
MIN_DURATION_S = 0.8
MIN_DUR_PER_CHAR = {
    ("en", "e"): 0.035,
    ("en", "ex"): 0.035,
    ("ja", "e"): 0.08,
    ("ja", "ex"): 0.08,
    ("zh", "e"): 0.12,
    ("zh", "ex"): 0.12,
}
DEFAULT_MIN_DUR_PER_CHAR = 0.035


class AudioToolError(RuntimeError):
    """ffprobe/ffmpeg 가 없거나 실행할 수 없을 때 — 조용히 PASS 하지 않고 오류로 멈춘다."""


@dataclass
class AudioProbe:
    duration: float | None
    size: int
    decode_ok: bool
    probe_error: str = ""
    decode_error: str = ""


def clean_text(raw: object) -> str:
    """TTS·`generate_audio.py` 와 같은 텍스트 정리 — `“ ” "` 제거 후 trim."""
    return str(raw or "").replace("“", "").replace("”", "").replace('"', "").strip()


def spoken_text(item: dict, kind: str) -> str:
    """항목의 실제 발화 텍스트 — EN 표현 `86` 은 `eighty-six` 으로 치환(앱 `cleanSpeechText` 와 동일)."""
    text = clean_text(item.get("e" if kind == "e" else "x"))
    track = str(item.get("trackId", "")).strip() or "en"
    if track == "en" and kind == "e" and text == "86":
        return "eighty-six"
    return text


def audio_rel_path(track: str, item_id: str, kind: str) -> str:
    """`audio/` 기준 상대 경로 — Storage 객체 이름 `daily-express/audio/<rel>` 과 같다."""
    prefix = "" if track == "en" else f"{track}/"
    return f"{prefix}{item_id}{AUDIO_SUFFIXES[kind]}"


def audio_specs(items: list[dict]) -> list[dict]:
    """표현 목록 → 검사 대상 MP3 명세 `{track, id, kind, rel, text}` (표현당 -e · -ex 2개)."""
    specs: list[dict] = []
    for it in items:
        if not isinstance(it, dict):
            continue
        iid = str(it.get("id", "")).strip()
        if not iid:
            continue
        track = str(it.get("trackId", "")).strip() or "en"
        for kind in KINDS:
            specs.append(
                {
                    "track": track,
                    "id": iid,
                    "kind": kind,
                    "rel": audio_rel_path(track, iid, kind),
                    "text": spoken_text(it, kind),
                }
            )
    return specs


def min_dur_per_char(track: str, kind: str) -> float:
    return MIN_DUR_PER_CHAR.get((track, kind), DEFAULT_MIN_DUR_PER_CHAR)


def _run(cmd: list[str]) -> subprocess.CompletedProcess:
    try:
        return subprocess.run(cmd, capture_output=True, text=True, timeout=60)
    except FileNotFoundError as exc:
        raise AudioToolError(f"필요한 도구를 찾지 못했습니다: {cmd[0]} (ffmpeg/ffprobe 설치 필요)") from exc
    except subprocess.TimeoutExpired as exc:
        raise AudioToolError(f"명령 시간 초과: {' '.join(cmd[:3])}") from exc


def probe_audio(path: Path) -> AudioProbe:
    """ffprobe 길이 실측 + ffmpeg 디코딩 오류 검사."""
    path = Path(path)
    size = path.stat().st_size if path.is_file() else 0
    if not path.is_file():
        return AudioProbe(duration=None, size=0, decode_ok=False, probe_error="파일 없음")

    pr = _run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)])
    duration: float | None = None
    probe_error = ""
    raw = (pr.stdout or "").strip().splitlines()
    if pr.returncode == 0 and raw:
        try:
            duration = float(raw[0].strip())
        except ValueError:
            probe_error = f"ffprobe duration 파싱 실패({raw[0]!r})"
    else:
        probe_error = (pr.stderr or "").strip()[:200] or f"ffprobe rc={pr.returncode}"

    dec = _run(["ffmpeg", "-v", "error", "-i", str(path), "-f", "null", "-"])
    decode_error = (dec.stderr or "").strip()
    decode_ok = dec.returncode == 0 and not decode_error

    return AudioProbe(
        duration=duration,
        size=size,
        decode_ok=decode_ok,
        probe_error=probe_error,
        decode_error=decode_error[:200],
    )


def evaluate_audio(probe: AudioProbe, *, track: str, kind: str, text: str) -> list[str]:
    """실측 프로브 → 기준 미달 사유 목록(빈 목록 = 통과)."""
    issues: list[str] = []
    if probe.probe_error:
        issues.append(f"ffprobe 실패: {probe.probe_error}")
    if not probe.decode_ok:
        issues.append(f"ffmpeg 디코딩 오류: {probe.decode_error or 'rc!=0'}")
    if probe.size < MIN_BLOB_BYTES:
        issues.append(f"파일 크기 과소: {probe.size}B < {MIN_BLOB_BYTES}B")
    if probe.duration is not None:
        if probe.duration < MIN_DURATION_S:
            issues.append(f"길이 과소: {probe.duration:.2f}s < {MIN_DURATION_S:.1f}s")
        n_chars = len(text)
        limit = min_dur_per_char(track, kind)
        if n_chars > 0:
            dpc = probe.duration / n_chars
            if dpc < limit:
                issues.append(
                    f"잘림 의심: 길이 {probe.duration:.2f}s / 글자 {n_chars} = {dpc:.4f} < {limit:.3f}"
                )
    return issues


def check_audio_file(path: Path, *, track: str, kind: str, text: str) -> list[str]:
    return evaluate_audio(probe_audio(Path(path)), track=track, kind=kind, text=text)


def check_local_specs(specs: list[dict], *, root: Path = ROOT, workers: int = 8) -> dict[str, dict]:
    """로컬 `audio/**` 검사 — `{rel: {exists, issues, duration, size, durPerChar}}`."""
    audio_root = Path(root) / AUDIO_SUBDIR

    def one(spec: dict) -> tuple[str, dict]:
        rel = spec["rel"]
        p = audio_root / rel
        if not p.is_file():
            return rel, {"exists": False, "issues": [], "duration": None, "size": 0, "durPerChar": None}
        try:
            probe = probe_audio(p)
        except AudioToolError as exc:
            return rel, {"exists": True, "issues": [str(exc)], "duration": None, "size": 0, "durPerChar": None}
        issues = evaluate_audio(probe, track=spec["track"], kind=spec["kind"], text=spec["text"])
        dpc = round(probe.duration / len(spec["text"]), 4) if probe.duration and spec["text"] else None
        return rel, {
            "exists": True,
            "issues": issues,
            "duration": round(probe.duration, 3) if probe.duration is not None else None,
            "size": probe.size,
            "durPerChar": dpc,
        }

    with ThreadPoolExecutor(max_workers=max(1, workers)) as pool:
        return dict(pool.map(one, specs))


def storage_url(rel: str) -> str:
    return (
        f"https://firebasestorage.googleapis.com/v0/b/{BUCKET_NAME}/o/"
        + urllib.parse.quote(STORAGE_PREFIX + rel, safe="")
        + "?alt=media"
    )


def _fetch_to(url: str, dest: Path, timeout: int = 60) -> tuple[int | None, str]:
    """공개 GET → 파일 저장. (HTTP 상태 코드, 오류 메시지)."""
    try:
        req = urllib.request.Request(url, headers={"Accept": "audio/mpeg"})
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            data = resp.read()
            dest.write_bytes(data)
            return getattr(resp, "status", 200), ""
    except urllib.error.HTTPError as exc:
        return exc.code, f"HTTP {exc.code}"
    except (urllib.error.URLError, TimeoutError, OSError) as exc:
        return None, str(exc)[:200]


def check_storage_specs(specs: list[dict], *, workers: int = 6, timeout: int = 60) -> dict[str, dict]:
    """Firebase Storage 공개 GET 으로 내려받아 검사 — `{rel: {exists, http, issues, duration, size, md5, durPerChar}}`."""
    if not shutil.which("ffprobe") or not shutil.which("ffmpeg"):
        raise AudioToolError("ffprobe/ffmpeg 를 찾지 못했습니다 (PATH 확인).")

    def one(spec: dict) -> tuple[str, dict]:
        rel = spec["rel"]
        url = storage_url(rel)
        with tempfile.TemporaryDirectory(prefix="de_audio_check_") as td:
            dest = Path(td) / Path(rel).name
            http, err = _fetch_to(url, dest, timeout=timeout)
            if http != 200 or not dest.is_file():
                return rel, {
                    "exists": False,
                    "http": http,
                    "issues": [f"Storage GET 실패: {err or f'HTTP {http}'}"],
                    "duration": None,
                    "size": 0,
                    "md5": None,
                    "durPerChar": None,
                }
            data = dest.read_bytes()
            md5 = hashlib.md5(data).hexdigest()
            probe = probe_audio(dest)
            issues = evaluate_audio(probe, track=spec["track"], kind=spec["kind"], text=spec["text"])
            dpc = round(probe.duration / len(spec["text"]), 4) if probe.duration and spec["text"] else None
            return rel, {
                "exists": True,
                "http": http,
                "issues": issues,
                "duration": round(probe.duration, 3) if probe.duration is not None else None,
                "size": probe.size,
                "md5": md5,
                "durPerChar": dpc,
            }

    with ThreadPoolExecutor(max_workers=max(1, workers)) as pool:
        return dict(pool.map(one, specs))


def filter_specs(specs: list[dict], only: str | None) -> list[dict]:
    """`--only en:156,ja:202:ex` 필터 — `track:id` 는 -e·-ex 둘 다, `track:id:kind` 는 해당 종류만."""
    if not only:
        return specs
    wanted: set[tuple[str, str, str | None]] = set()
    for raw in only.split(","):
        parts = [p.strip() for p in raw.split(":") if p.strip()]
        if len(parts) == 2:
            wanted.add((parts[0], parts[1], None))
        elif len(parts) == 3:
            wanted.add((parts[0], parts[1], parts[2]))
        elif len(parts) == 1:
            # kind 또는 id 하나만 — id 로 간주(모든 트랙)
            wanted.add(("*", parts[0], None))
        else:
            raise SystemExit(f"--only 형식 오류: {raw!r} (예 en:156 · en:156:ex)")
    out = []
    for s in specs:
        for track, iid, kind in wanted:
            if (track == "*" or track == s["track"]) and iid == s["id"] and (kind is None or kind == s["kind"]):
                out.append(s)
                break
    return out


def load_items(root: Path = ROOT) -> list[dict]:
    path = Path(root) / "data" / "expressions.json"
    payload = json.loads(path.read_text(encoding="utf-8"))
    items = payload.get("items") if isinstance(payload, dict) else None
    if not isinstance(items, list):
        raise SystemExit(f"표현 정본을 읽지 못했습니다: {path}")
    return items


def main() -> int:
    ap = argparse.ArgumentParser(
        description="Daily Express 학습 MP3 잘림·손상 가드 (ffprobe 길이 + ffmpeg 디코딩 검사)"
    )
    ap.add_argument("--source", choices=("local", "storage"), default="local", help="검사 대상: local audio/ | Firebase Storage")
    ap.add_argument("--root", default=str(ROOT), help="저장소 루트(로컬 모드)")
    ap.add_argument("--only", default=None, help="특정 항목만: en:156 · en:156:ex · ja:202,zh:06 (콤마 구분)")
    ap.add_argument("--workers", type=int, default=8, help="동시 검사 수(기본 8)")
    ap.add_argument("--json-out", default="", help="결과 JSON 저장 경로(선택)")
    ap.add_argument("--verbose", action="store_true", help="통과 항목도 한 줄씩 출력")
    args = ap.parse_args()

    root = Path(args.root)
    if not shutil.which("ffprobe") or not shutil.which("ffmpeg"):
        print("ERROR [audio-guard] ffprobe/ffmpeg 를 찾지 못했습니다 — 검사하지 않고 실패로 종료합니다.", file=sys.stderr)
        return 2

    specs = filter_specs(audio_specs(load_items(root)), args.only)
    if not specs:
        print(f"ERROR [audio-guard] 검사 대상이 없습니다 (--only {args.only!r}).", file=sys.stderr)
        return 2

    try:
        results = (
            check_local_specs(specs, root=root, workers=args.workers)
            if args.source == "local"
            else check_storage_specs(specs, workers=args.workers)
        )
    except AudioToolError as exc:
        print(f"ERROR [audio-guard] {exc}", file=sys.stderr)
        return 2

    failures = 0
    for spec in specs:
        rel = spec["rel"]
        res = results.get(rel, {})
        issues = res.get("issues", [])
        label = f"[{spec['track']}:{spec['id']} {spec['kind']}] {rel}"
        if issues:
            failures += 1
            print(f"FAIL {label} — " + " · ".join(issues))
        elif args.verbose:
            dur = res.get("duration")
            dpc = res.get("durPerChar")
            print(
                f"PASS {label} — {dur:.2f}s / {len(spec['text'])}자 = {dpc} · {res.get('size', 0):,}B"
                if dur is not None
                else f"PASS {label}"
            )

    checked = len(specs)
    where = "local audio/" if args.source == "local" else f"gs://{BUCKET_NAME}/{STORAGE_PREFIX}"
    print(
        f"요약 [audio-guard · {args.source}]: {checked}개 MP3 검사 ({where}) · 실패 {failures}건 → "
        f"{'PASS' if failures == 0 else 'FAIL'}"
    )
    if args.json_out:
        payload = {
            "source": args.source,
            "checked": checked,
            "failures": failures,
            "only": args.only,
            "results": results,
        }
        Path(args.json_out).write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    return 0 if failures == 0 else 1


if __name__ == "__main__":
    raise SystemExit(main())
