#!/usr/bin/env python3
"""
Daily Express 덱 데이터(data/expressions.json 통합 · 레거시 eng_expressions.json / jap_expressions.json) 검증 유틸리티
- 필수 필드(id, e, m, k, w, x, keywords + CJK r) 검사
- 예문 한국어 해석 `xk`(en·ja·zh 전 트랙) · 예문 병음 `xr`(zh) 필수 검사(PR #53)
- 문법 설명 `g`(en·ja·zh 전 트랙) · 한자 뜻 `hj`(zh 필수 · ja 는 표현에 한자가 있으면 필수, 각 한자 누락 검사) 필수 검사(PR #56)
- id 중복·순번 검사
- **고아(orphan) cosSimilarity edge 검사(P1-7)** — 각 edge 의 대상 key(`track:id`)가 정본 `expressions.json` 에 없으면 보고한다
  (압축 배열 포맷 포함 · 클라이언트가 조용히 skip 하는 dangling edge 를 검증기에서 잡는다)
- 백틱(`) 및 원시 마크다운 금지 검사
- keywords 명사형/짧은 검색 토큰 규칙 검사
- 대응 MP3 검사 — `--audio-mode` 로 기준 선택:
    storage (기본): Firebase Storage 공개 버킷 `daily-express/audio/**` 객체 목록을 1회 일괄 조회해
                    `-e.mp3`·`-ex.mp3` 누락 여부와 크기 0바이트 여부를 검사(실서비스 기준 · PR #34)
    local          : 로컬 `audio/` 폴더의 존재 여부 검사(신규 표현 추가 직후 · 업로드 전 검증용)
                     + PR #57 오디오 잘림·손상 가드(`scripts/check_audio.py`: ffprobe 길이 · 글자 수 대비 길이 · ffmpeg 디코딩 0오류)를 항상 함께 실행
    skip           : 오디오 검사 없이 JSON 스키마·중복·백틱·keywords·CJK r 만 빠르게 검사(오프라인/CI 용)

`--deep-audio`(storage 모드 전용 · 느림): Storage 객체를 내려받아 같은 길이·디코딩 가드를 실행한다.

사용 예:
    python3 scripts/validate_deck.py                    # 기본 storage 모드
    python3 scripts/validate_deck.py --audio-mode local
    python3 scripts/validate_deck.py --deep-audio        # Storage 전체 길이·디코딩까지
    python3 scripts/validate_deck.py --audio-mode skip
"""

from __future__ import annotations

import argparse
import json
import math
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import check_audio  # noqa: E402  (PR #57 오디오 잘림·손상 가드)

REQUIRED_FIELDS = ("id", "e", "m", "k", "w", "x")
# PR #53 — 트랙별 추가 필수 필드: 전 트랙 예문 한국어 해석 `xk`, zh 는 예문 병음 `xr`
# PR #56 — 전 트랙 문법 설명 `g`, zh 는 한자 뜻 `hj`(ja 는 표현 e 에 한자가 있으면 `hj` 필수 · 아래 hj_errors)
EXTRA_REQUIRED_BY_TRACK = {
    "en": ("xk", "g"),
    "ja": ("xk", "g"),
    "zh": ("xr", "xk", "g", "hj"),
}
# PR #56 — 한자 판별(기본 한자 영역) · `hj` 는 리스트라 문자열 검사와 따로 검사한다
KANJI_RE = re.compile(r"[\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff]")
HJ_ALWAYS_REQUIRED_TRACKS = ("zh",)
HJ_KANJI_CHECK_TRACKS = ("ja", "zh")
AUDIO_SUFFIXES = ("-e.mp3", "-ex.mp3")
AUDIO_MODES = ("storage", "local", "skip")

BUCKET_NAME = "joshua-24f46.firebasestorage.app"
STORAGE_PREFIX = "daily-express/audio/"
DEFAULT_CREDENTIALS = Path.home() / ".config" / "firebase" / "joshua-24f46-adminsdk.json"
BASE_LIMITS = {"en": 95, "ja": 29, "zh": 0}

# audio_mode → 원격/로컬 오디오 색인. 값은 바이트 크기(int), 크기를 알 수 없으면 None.
AudioIndex = dict[str, int | None]


class StorageListError(RuntimeError):
    """Firebase Storage 객체 목록을 가져오지 못했을 때 — 조용히 PASS 하지 않고 실패로 반환한다."""


def hj_errors(item: dict, *, required_always: bool) -> list[str]:
    """PR #56 — `hj`(한자 뜻) 검사. 리스트 구조·각 원소 {c, m}·표현 e 의 한자 누락·중복 여부.

    - zh: 한자 표현이므로 `hj` 필수(required_always=True)
    - ja: 표현 e 에 한자가 있으면 `hj` 필수, 순수 히라가나/가타카나는 `hj` 없이 통과
    """
    errs: list[str] = []
    e_kanji = list(dict.fromkeys(KANJI_RE.findall(str(item.get("e", "")))))
    hj = item.get("hj")
    if hj is None:
        if required_always or e_kanji:
            errs.append("hj 누락")
        return errs
    if not isinstance(hj, list):
        return ["hj 배열 아님"]
    if not hj:
        if required_always or e_kanji:
            errs.append("hj 빈 배열")
        return errs
    chars: list[str] = []
    for pos, entry in enumerate(hj):
        if not isinstance(entry, dict):
            errs.append(f"hj[{pos}] 객체 아님")
            continue
        c = entry.get("c")
        m = entry.get("m")
        if not isinstance(c, str) or not c.strip():
            errs.append(f"hj[{pos}] c 누락/공백")
        else:
            if "`" in c:
                errs.append(f"hj[{pos}] c 백틱(`) 포함")
            chars.append(c.strip())
        if not isinstance(m, str) or not m.strip():
            errs.append(f"hj[{pos}] m 누락/공백")
        elif "`" in m:
            errs.append(f"hj[{pos}] m 백틱(`) 포함")
    missing = [ch for ch in e_kanji if ch not in chars]
    if missing:
        errs.append(f"hj 한자 누락: {''.join(missing)}")
    dup = sorted({ch for ch in chars if chars.count(ch) > 1})
    if dup:
        errs.append(f"hj 한자 중복: {''.join(dup)}")
    return errs


def cos_entry_key(entry: object) -> str | None:
    """P1-7 — cosSimilarity 원소에서 대상 key(`track:id`)를 꺼낸다(객체·압축 배열 둘 다). 형식이 틀리면 None."""
    if isinstance(entry, dict):
        key = entry.get("key")
        return key if isinstance(key, str) and key.strip() else None
    if isinstance(entry, (list, tuple)) and len(entry) == 2 and isinstance(entry[0], str) and ":" in entry[0]:
        return entry[0]
    return None


def cos_entry_error(entry: object) -> str | None:
    """cosSimilarity 원소 1건 검사 — 객체 포맷 · 압축 배열 포맷(["track:id", score]) 둘 다 통과(PR #47).

    정상이면 None, 문제가 있으면 사유 문자열을 돌려준다.
    """
    if isinstance(entry, dict):
        key = entry.get("key")
        track = entry.get("trackId")
        iid = entry.get("id")
        score = entry.get("score")
        if not isinstance(key, str) or not key.strip():
            return "key 누락"
        if not isinstance(track, str) or not track.strip():
            return "trackId 누락"
        if not isinstance(iid, str) or not iid.strip():
            return "id 누락"
        if key != f"{track}:{iid}":
            return f"key 불일치({key!r})"
        if isinstance(score, bool) or not isinstance(score, (int, float)) or not math.isfinite(score) or not (0.0 <= score <= 1.0):
            return f"score 범위 오류({score!r})"
        return None
    if isinstance(entry, (list, tuple)):
        if len(entry) != 2:
            return f"압축 항목 길이 {len(entry)} (2 필요)"
        key, score = entry
        if not isinstance(key, str) or ":" not in key:
            return f"압축 key 형식 오류({key!r})"
        track, iid = key.split(":", 1)
        if not track.strip() or not iid.strip():
            return f"압축 key 비어 있음({key!r})"
        if isinstance(score, bool) or not isinstance(score, (int, float)) or not math.isfinite(score) or not (0.0 <= score <= 1.0):
            return f"score 범위 오류({score!r})"
        return None
    return "항목 타입 오류(객체 | [track:id, score] 배열 아님)"


def audio_rel_paths(deck: str, item_id: str) -> list[str]:
    """`audio/` 기준 상대 경로 목록(학습 MP3 2개) — Storage 객체 이름의 접미사와 동일하다."""
    deck_dir = "" if deck == "en" else f"{deck}/"
    return [f"{deck_dir}{item_id}{suffix}" for suffix in AUDIO_SUFFIXES]


def find_credentials(explicit: str | None) -> Path | None:
    for cand in (explicit, os.environ.get("GOOGLE_APPLICATION_CREDENTIALS"), str(DEFAULT_CREDENTIALS)):
        if cand:
            p = Path(cand).expanduser()
            if p.is_file():
                return p
    return None


def _list_storage_admin_sdk(credentials: Path) -> AudioIndex:
    try:
        from google.cloud import storage  # type: ignore
    except Exception as e:  # pragma: no cover - 안내용
        raise StorageListError(
            "google-cloud-storage 가 필요합니다: pip install google-cloud-storage "
            f"(import 오류: {e})"
        )
    try:
        client = storage.Client.from_service_account_json(str(credentials))
        index: AudioIndex = {}
        # prefix 로 1회 일괄 조회(개별 935회 요청 없음) · 느린 실패를 막기 위해 timeout 30초 · 재시도 없음
        for blob in client.list_blobs(BUCKET_NAME, prefix=STORAGE_PREFIX, timeout=30, retry=None):
            rel = blob.name[len(STORAGE_PREFIX):] if blob.name.startswith(STORAGE_PREFIX) else None
            if rel:
                index[rel] = int(blob.size or 0)
        return index
    except Exception as e:
        raise StorageListError(
            f"Firebase Storage 목록 조회 실패(Admin SDK · {credentials} · gs://{BUCKET_NAME}/{STORAGE_PREFIX}): {e}"
        ) from e


def _list_storage_public_api(timeout: int = 30) -> tuple[AudioIndex, int]:
    """공개 JSON list API로 이름만 1회 일괄 조회(페이지네이션). 이 API는 객체 크기를 제공하지 않는다."""
    base = f"https://firebasestorage.googleapis.com/v0/b/{BUCKET_NAME}/o"
    names: list[str] = []
    token: str | None = None
    pages = 0
    while True:
        params = {"prefix": STORAGE_PREFIX, "maxResults": "1000"}
        if token:
            params["pageToken"] = token
        url = f"{base}?{urllib.parse.urlencode(params)}"
        req = urllib.request.Request(url, headers={"Accept": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                payload = json.loads(resp.read().decode("utf-8"))
        except (urllib.error.URLError, TimeoutError, OSError, ValueError) as e:
            raise StorageListError(
                f"Firebase Storage 공개 목록 조회 실패(gs://{BUCKET_NAME}/{STORAGE_PREFIX}, {url}): {e}"
            ) from e
        pages += 1
        for entry in payload.get("items", []) or []:
            name = entry.get("name", "")
            if name.startswith(STORAGE_PREFIX):
                names.append(name[len(STORAGE_PREFIX):])
        token = payload.get("nextPageToken")
        if not token:
            break
    return {name: None for name in names}, pages


def load_storage_index(credentials: str | None) -> tuple[AudioIndex, str, str]:
    """(색인, 출처 설명, 경고) — Admin SDK 우선, 없으면 공개 list API(이름만)."""
    cred_path = find_credentials(credentials)
    if cred_path is not None:
        try:
            from google.cloud import storage as _gcs  # noqa: F401
        except Exception:
            pass
        else:
            return _list_storage_admin_sdk(cred_path), f"Admin SDK · {cred_path}", ""
    index, pages = _list_storage_public_api()
    warn = (
        "공개 list API는 객체 크기를 제공하지 않아 0바이트 검사는 생략했습니다 "
        "(크기까지 검사하려면 서비스 계정 JSON 또는 GOOGLE_APPLICATION_CREDENTIALS 지정)"
    )
    return index, f"공개 list API · {pages}회 요청", warn


def load_local_index(root: Path) -> AudioIndex:
    audio_root = root / "audio"
    index: AudioIndex = {}
    if audio_root.is_dir():
        for p in audio_root.rglob("*.mp3"):
            rel = p.relative_to(audio_root).as_posix()
            index[rel] = p.stat().st_size
    return index


def validate_items(
    deck: str,
    items: list[dict],
    *,
    audio_mode: str,
    audio_index: AudioIndex,
    unified: bool,
    audio_probes: dict[str, dict] | None = None,
    known_keys: set[str] | None = None,
) -> tuple[list[str], dict[str, int]]:
    """한 트랙의 규칙 검사. (issues, 통계) 반환.

    P1-7 — `known_keys`(전체 정본의 `track:id` 집합)를 넘기면 존재하지 않는 대상을 가리키는
    고아 cosSimilarity edge 를 issue 로 보고한다. None 이면 형식 검사만 한다(레거시 단일 덱 파일).
    """
    issues: list[str] = []
    stats = {
        "items": len(items),
        "mp3_expected": 0,
        "mp3_found": 0,
        "mp3_missing": 0,
        "mp3_zero": 0,
        "mp3_bad": 0,
        "xk": 0,
        "xr": 0,
        "g": 0,
        "hj": 0,
        "hj_expected": 0,
    }
    seen_ids: set[str] = set()

    def deep_issues(rel: str) -> list[str]:
        """PR #57 — `check_audio` 실측 결과의 잘림·손상 사유(없으면 빈 목록)."""
        info = (audio_probes or {}).get(rel)
        if not info:
            return []
        return list(info.get("issues") or [])

    for idx, item in enumerate(items, 1):
        item_id = str(item.get("id", "")).strip()
        if not item_id:
            issues.append(f"[{idx}] id 누락")
            continue
        if item_id in seen_ids:
            issues.append(f"[{deck}:{item_id}] id 중복")
        seen_ids.add(item_id)

        for field in REQUIRED_FIELDS:
            val = item.get(field)
            if not isinstance(val, str) or not val.strip():
                issues.append(f"[{deck}:{item_id}] {field} 누락/공백")
            elif "`" in val:
                issues.append(f"[{deck}:{item_id}] {field} 백틱(`) 포함")

        for field in EXTRA_REQUIRED_BY_TRACK.get(deck, ("xk", "g")):
            if field == "hj":
                continue
            val = item.get(field)
            label = "예문 " if field in ("xk", "xr") else ""
            if not isinstance(val, str) or not val.strip():
                issues.append(f"[{deck}:{item_id}] {label}{field} 누락/공백")
            elif "`" in val:
                issues.append(f"[{deck}:{item_id}] {label}{field} 백틱(`) 포함")
        if deck in HJ_KANJI_CHECK_TRACKS:
            # PR #56 — ja 는 표현 e 에 한자가 있으면 hj 필수(+ 각 한자 누락 검사), zh 는 항상 필수
            if KANJI_RE.search(str(item.get("e", ""))):
                stats["hj_expected"] += 1
            for msg in hj_errors(item, required_always=deck in HJ_ALWAYS_REQUIRED_TRACKS):
                issues.append(f"[{deck}:{item_id}] {msg}")
        if isinstance(item.get("xk"), str) and item["xk"].strip():
            stats["xk"] += 1
        if isinstance(item.get("xr"), str) and item["xr"].strip():
            stats["xr"] += 1
        if isinstance(item.get("g"), str) and item["g"].strip():
            stats["g"] += 1
        if isinstance(item.get("hj"), list) and item["hj"]:
            stats["hj"] += 1

        if deck in ("ja", "zh") and not str(item.get("r", "")).strip():
            issues.append(f"[{deck}:{item_id}] CJK 읽기(r) 필드 누락")

        kw_val = item.get("keywords")
        kw_tokens = kw_val if isinstance(kw_val, list) else (kw_val.split() if isinstance(kw_val, str) else [])
        if not kw_tokens:
            issues.append(f"[{deck}:{item_id}] keywords 토큰 누락")
        else:
            for kw in kw_tokens:
                if not isinstance(kw, str) or not kw.strip():
                    issues.append(f"[{deck}:{item_id}] 빈 keyword 포함")
                elif "`" in kw or len(kw) > 35:
                    issues.append(f"[{deck}:{item_id}] keyword 토큰 규칙 위반: {kw!r}")

        if unified:
            cos = item.get("cosSimilarity")
            if cos is not None:
                if not isinstance(cos, list):
                    issues.append(f"[{deck}:{item_id}] cosSimilarity 배열 아님")
                else:
                    # PR #47 — 객체 포맷 · 압축 배열 포맷(["track:id", score]) 둘 다 허용
                    for cpos, entry in enumerate(cos):
                        err = cos_entry_error(entry)
                        if err:
                            issues.append(f"[{deck}:{item_id}] cosSimilarity[{cpos}] {err}")
                            continue
                        # P1-7 — 참조 무결성: 대상 key 가 정본에 없으면 고아 edge
                        if known_keys is not None:
                            ref_key = cos_entry_key(entry)
                            if ref_key is not None and ref_key not in known_keys:
                                issues.append(f"[{deck}:{item_id}] cosSimilarity[{cpos}] 고아 edge — 대상 없음: {ref_key}")
            # 신규 추가 자료(기본 덱 이후)는 출처(source) 필수
            try:
                num_id = int(item_id)
            except ValueError:
                num_id = 9999
            if num_id > BASE_LIMITS.get(deck, 0):
                src_val = item.get("source")
                if not isinstance(src_val, str) or not src_val.strip():
                    issues.append(f"[{deck}:{item_id}] 신규 자료 출처(source) 누락")
                elif "`" in src_val:
                    issues.append(f"[{deck}:{item_id}] source 백틱(`) 포함")

        # MP3 검사
        if audio_mode == "skip":
            continue
        for rel in audio_rel_paths(deck, item_id):
            stats["mp3_expected"] += 1
            if audio_mode == "local":
                if rel not in audio_index:
                    stats["mp3_missing"] += 1
                    issues.append(f"[{deck}:{item_id}] 오디오 파일 누락(local): audio/{rel}")
                    continue
                stats["mp3_found"] += 1
                if (audio_index.get(rel) or 0) == 0:
                    stats["mp3_zero"] += 1
                    issues.append(f"[{deck}:{item_id}] 오디오 파일 크기 0바이트(local): {rel}")
                    continue
                for msg in deep_issues(rel):
                    stats["mp3_bad"] += 1
                    issues.append(f"[{deck}:{item_id}] 오디오 잘림·손상(local): {rel} — {msg}")
                continue
            # storage
            if rel not in audio_index:
                stats["mp3_missing"] += 1
                issues.append(f"[{deck}:{item_id}] Storage 오디오 누락: {STORAGE_PREFIX}{rel}")
                continue
            size = audio_index.get(rel)
            if size is not None and size <= 0:
                stats["mp3_zero"] += 1
                issues.append(f"[{deck}:{item_id}] Storage 오디오 크기 0바이트: {STORAGE_PREFIX}{rel}")
                continue
            stats["mp3_found"] += 1
            for msg in deep_issues(rel):
                stats["mp3_bad"] += 1
                issues.append(f"[{deck}:{item_id}] Storage 오디오 잘림·손상: {rel} — {msg}")

    return issues, stats


def check_flip_book(audio_mode: str, audio_index: AudioIndex) -> str:
    """UI 효과음 flip-book.mp3 별도 확인(학습 MP3 대상 아님 · 안내용)."""
    if audio_mode == "skip":
        return ""
    if "flip-book.mp3" not in audio_index:
        return "flip-book.mp3 없음"
    size = audio_index["flip-book.mp3"]
    if size is None:
        return "flip-book.mp3 있음 (크기 미확인)"
    return f"flip-book.mp3 있음 ({size:,} bytes)"


def main() -> int:
    parser = argparse.ArgumentParser(description="Validate Daily Express deck JSON & audio files (storage / local / skip)")
    parser.add_argument(
        "--root",
        default=str(Path(__file__).resolve().parent.parent),
        help="Project root path",
    )
    parser.add_argument(
        "--audio-mode",
        choices=AUDIO_MODES,
        default="storage",
        help="MP3 검증 기준: storage(기본 · Firebase Storage 원격 목록 1회 조회) | local(로컬 audio/) | skip(오디오 검사 생략)",
    )
    parser.add_argument(
        "--credentials",
        default=None,
        help="Firebase Storage Admin SDK 서비스 계정 JSON 경로(선택 · 없으면 GOOGLE_APPLICATION_CREDENTIALS 또는 ~/.config/firebase/joshua-24f46-adminsdk.json)",
    )
    parser.add_argument(
        "--deep-audio",
        action="store_true",
        help="PR #57 — storage 모드에서도 내려받아 길이·글자수 대비·디코딩 가드(check_audio)까지 검사(느림 · local 모드는 항상 실행)",
    )
    args = parser.parse_args()

    root = Path(args.root)
    audio_mode = args.audio_mode

    audio_index: AudioIndex = {}
    storage_note = ""
    if audio_mode == "storage":
        try:
            audio_index, source_desc, warn = load_storage_index(args.credentials)
        except StorageListError as e:
            print(f"ERROR [storage] {e}", file=sys.stderr)
            print("FAIL: Firebase Storage 객체 목록을 조회하지 못했습니다 — 검증하지 않고 실패로 종료합니다.", file=sys.stderr)
            return 2
        storage_note = f"원격 객체 {len(audio_index)}개 (출처: {source_desc})"
        if warn:
            print(f"WARN [storage] {warn}")
        if not audio_index:
            print(f"ERROR [storage] gs://{BUCKET_NAME}/{STORAGE_PREFIX} 에서 객체를 하나도 찾지 못했습니다.", file=sys.stderr)
            return 2
    elif audio_mode == "local":
        audio_index = load_local_index(root)

    unified_path = root / "data" / "expressions.json"
    datasets: list[tuple[str, str, list[dict], bool]] = []  # (deck, label, items, unified)
    total_item_count = 0

    if unified_path.exists():
        raw_items = json.loads(unified_path.read_text(encoding="utf-8")).get("items", [])
        by_track: dict[str, list[dict]] = {}
        for it in raw_items:
            t_id = str(it.get("trackId", "")).strip()
            if not t_id:
                print(f"WARN [unified]: trackId 누락 항목 {it.get('id')!r}")
                return 1
            by_track.setdefault(t_id, []).append(it)
        for deck, items in sorted(by_track.items()):
            datasets.append((deck, str(unified_path), items, True))
            total_item_count += len(items)
    else:
        for deck, path in (
            ("en", root / "data" / "eng_expressions.json"),
            ("ja", root / "data" / "jap_expressions.json"),
        ):
            if not path.exists():
                print(f"WARN [{deck}] 파일 없음: {path}")
                datasets.append((deck, str(path), [], False))
                continue
            raw = json.loads(path.read_text(encoding="utf-8"))
            items = raw.get("items", raw) if isinstance(raw, dict) else raw
            if not isinstance(items, list) or not items:
                print(f"WARN [{deck}] 비어 있거나 잘못된 덱 구조: {path}")
                datasets.append((deck, str(path), [], False))
                continue
            datasets.append((deck, str(path), items, False))
            total_item_count += len(items)

    all_issues: dict[str, list[str]] = {}
    # P1-7 — 정본 전체의 `track:id` 집합(고아 cosSimilarity edge 판별용). 레거시 단일 덱 모드에서는 None.
    known_keys: set[str] | None = None
    if any(unified for _deck, _label, _items, unified in datasets):
        known_keys = {
            f"{deck}:{str(it.get('id', '')).strip()}"
            for deck, _label, items, _unified in datasets
            for it in items
            if isinstance(it, dict) and str(it.get('id', '')).strip()
        }
    totals = {
        "items": total_item_count,
        "mp3_expected": 0,
        "mp3_found": 0,
        "mp3_missing": 0,
        "mp3_zero": 0,
        "mp3_bad": 0,
        "xk": 0,
        "xr": 0,
        "g": 0,
        "hj": 0,
        "hj_expected": 0,
    }
    # Storage 공개 list API 폴백은 객체 크기를 주지 않는다 — 이때는 0바이트 검사를 하지 않았음을 표시한다.
    sizes_known = audio_mode == "local" or any(v is not None for v in audio_index.values())
    zero_desc = "0바이트 0" if sizes_known or audio_mode == "skip" else "0바이트 미검사"

    # PR #57 — 오디오 잘림·손상 가드(check_audio). local 모드는 항상, storage 모드는 --deep-audio 일 때만.
    audio_probes: dict[str, dict] | None = None
    deep_desc = ""
    if audio_mode in ("local", "storage") and (audio_mode == "local" or args.deep_audio):
        all_items: list[dict] = []
        for _deck, _label, _items, _unified in datasets:
            all_items.extend(_items)
        specs = check_audio.audio_specs(all_items)
        try:
            if audio_mode == "local":
                audio_probes = check_audio.check_local_specs(specs, root=root, workers=8)
                deep_desc = "길이·디코딩 가드(local)"
            else:
                # 존재하는 객체만 — 누락은 아래 Storage 목록 검사가 보고한다.
                present = [s for s in specs if s["rel"] in audio_index]
                audio_probes = check_audio.check_storage_specs(present, workers=6)
                deep_desc = "길이·디코딩 가드(storage · deep)"
        except check_audio.AudioToolError as e:
            print(f"ERROR [audio-guard] {e}", file=sys.stderr)
            print("FAIL: 오디오 길이·디코딩 가드를 실행하지 못했습니다 — 검증하지 않고 실패로 종료합니다.", file=sys.stderr)
            return 2

    for deck, label, items, unified in datasets:
        issues, stats = validate_items(
            deck,
            items,
            audio_mode=audio_mode,
            audio_index=audio_index,
            unified=unified,
            audio_probes=audio_probes,
            known_keys=known_keys,
        )
        all_issues[deck] = issues
        rule_desc = (
            "스키마 · trackId · cosSimilarity(객체|압축배열) · 고아 edge 0 · source · keywords · xk/xr/g/hj"
            if unified
            else "스키마 · keywords · xk/xr/g/hj"
        )
        for k in ("mp3_expected", "mp3_found", "mp3_missing", "mp3_zero", "mp3_bad", "xk", "xr", "g", "hj", "hj_expected"):
            totals[k] += stats[k]
        if issues:
            print(f"WARN [{deck}] ({label}): {len(issues)}건")
            for line in issues[:20]:
                print(f"  - {line}")
            if len(issues) > 20:
                print(f"  … 외 {len(issues) - 20}건")
        else:
            if audio_mode == "skip":
                audio_desc = "audio=skip"
            elif audio_mode == "local":
                audio_desc = f"local MP3 {stats['mp3_found']}/{stats['mp3_expected']} · 길이·디코딩 0건"
            elif audio_probes is not None:
                audio_desc = f"Storage MP3 {stats['mp3_found']}/{stats['mp3_expected']} (누락 0 · {zero_desc} · 길이·디코딩 0건)"
            else:
                audio_desc = f"Storage MP3 {stats['mp3_found']}/{stats['mp3_expected']} (누락 0 · {zero_desc})"
            extra_fields_desc = f"xk {stats['xk']}/{len(items)} · g {stats['g']}/{len(items)}"
            if deck == "zh":
                extra_fields_desc += f" · xr {stats['xr']}/{len(items)}"
            if deck in HJ_KANJI_CHECK_TRACKS:
                hj_denom = stats["hj_expected"] if deck == "ja" else len(items)
                extra_fields_desc += f" · hj {stats['hj']}/{hj_denom}"
            print(
                f"OK [{deck}] ({label}): {len(items)}개 항목 · {rule_desc} · "
                f"{extra_fields_desc} · {audio_desc} 검증 통과 (0건)"
            )

    passed = not any(all_issues.values())
    if audio_mode == "storage":
        mp3_desc = f"학습 MP3 {totals['mp3_found']}/{totals['mp3_expected']} (누락 {totals['mp3_missing']} · {zero_desc})"
        if audio_probes is not None:
            mp3_desc += f" · 잘림·손상 {totals['mp3_bad']}"
    elif audio_mode == "local":
        mp3_desc = (
            f"local MP3 {totals['mp3_found']}/{totals['mp3_expected']} (누락 {totals['mp3_missing']} · "
            f"0바이트 {totals['mp3_zero']} · 잘림·손상 {totals['mp3_bad']})"
        )
    else:
        mp3_desc = "오디오 검사 생략(skip)"
    extra = []
    if storage_note:
        extra.append(storage_note)
    if deep_desc:
        extra.append(deep_desc)
    if audio_mode in ("storage", "local"):
        fb = check_flip_book(audio_mode, audio_index)
        if fb:
            extra.append(fb)
    suffix = (" · " + " · ".join(extra)) if extra else ""
    zh_total = sum(len(items) for deck, _, items, _ in datasets if deck == "zh")
    field_desc = (
        f"xk {totals['xk']}/{totals['items']} · g {totals['g']}/{totals['items']} · "
        f"zh xr {totals['xr']}/{zh_total} · hj {totals['hj']}/{totals['hj_expected']}"
    )
    print(
        f"요약 [audio={audio_mode}]: {totals['items']}개 표현 · {field_desc} · {mp3_desc}{suffix} → "
        f"{'PASS' if passed else 'FAIL'}"
    )
    return 0 if passed else 1


if __name__ == "__main__":
    raise SystemExit(main())
