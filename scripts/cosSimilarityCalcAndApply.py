#!/usr/bin/env python3
"""
Daily Express 교차 언어 코사인 유사도 계산 및 적용 스크립트 (`scripts/cosSimilarityCalcAndApply.py`)
- 외부 라이브러리 없이 순수 Python 표준 라이브러리만으로 동작 (단독 실행·재활용 가능)
- 한국어 뜻(`k`)·핵심 키워드(`keywords`)·영문 뜻(`m`)·표현(`e`) 기반 TF-IDF 코사인 유사도 계산
- 언어(`trackId`) 구분 없이 전체 표현 간 Top-K(기본 10개 · 임계값 미만은 채우지 않음)를 계산해 `data/expressions.json`에 반영
- **PR #47** — 역색인(inverted index, `term → [(doc_idx, tfidf)]` 포스팅 리스트)으로 `dot > 0` 후보만 누적 계산
  (기존 O(N²) 전수 이중 루프 제거 · 점수·순위 100% 동일).
- **PR #47** — `N >= COMPACT_THRESHOLD(2,000)` 이면 사람 손 없이 자동으로 압축 배열 포맷(`["en:02", 0.1913]`)을 출력한다.
  `N < 2,000` 이면 기존 객체 포맷(`{"key":"en:02","trackId":"en","id":"02","score":0.1913}`)을 그대로 유지한다.
  테스트용 수동 override: `--compact` / `--no-compact`.
- **정본 메타 보존** — 입력 `expressions.json` 의 최상위 메타(`version` · `schema` · `audioVersion` 등)를 그대로 이어받아
  `items` 만 새 `cosSimilarity` 로 교체한다(`audioVersion` 을 지우지 않는다 · 없으면 새로 만들지도 않는다).
  항목(`items[]`)의 다른 필드도 `dict(it)` 복사로 그대로 보존한다.
"""

from __future__ import annotations

import argparse
import json
import math
import re
from collections import Counter
from pathlib import Path
from typing import Iterable

ROOT = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT / "data"
DEFAULT_UNIFIED_PATH = DATA_DIR / "expressions.json"
DEFAULT_EN_PATH = DATA_DIR / "eng_expressions.json"
DEFAULT_JA_PATH = DATA_DIR / "jap_expressions.json"

DEFAULT_STOPWORDS = frozenset({
    "to", "a", "an", "the", "of", "in", "on", "at", "for", "with", "and", "or",
    "is", "are", "be", "it", "this", "that", "you", "your", "something", "someone",
    "하다", "되다", "있다", "없다", "이다", "하는", "때", "말", "표현", "뜻",
})

KO_SUFFIXES = (
    "에서는", "에서도", "으로는", "으로도", "에게서", "한테서", "까지도", "마저도",
    "입니다", "습니다", "했어요", "해요", "에서", "에게", "한테", "으로", "부터",
    "까지", "처럼", "보다", "라고", "이라는", "에는", "에도", "이나", "거나",
    "은", "는", "이", "가", "을", "를", "에", "의", "와", "과", "도", "로", "만", "요", "다",
)

DEFAULT_FIELD_WEIGHTS: dict[str, float] = {
    "k": 2.5,
    "keywords": 2.0,
    "m": 2.0,
    "e": 1.0,
}

# PR #47 — 이 건수 이상이면 사람 손 없이 자동으로 압축 배열 포맷(["track:id", score])으로 전환한다.
COMPACT_THRESHOLD = 2000


def strip_ko_suffix(tok: str) -> str:
    if len(tok) <= 2:
        return tok
    for suf in KO_SUFFIXES:
        if len(tok) > len(suf) + 1 and tok.endswith(suf):
            return tok[: -len(suf)]
    return tok


def extract_features(
    item: dict,
    field_weights: dict[str, float] | None = None,
    stopwords: Iterable[str] = DEFAULT_STOPWORDS,
) -> Counter[str]:
    feats: Counter[str] = Counter()
    weights = field_weights or DEFAULT_FIELD_WEIGHTS
    sw = stopwords if isinstance(stopwords, (set, frozenset)) else set(stopwords)

    def add_text(text: str, weight: float) -> None:
        if not text:
            return
        cleaned = re.sub(r"[\[\]()\"'“”‘’.,!?·/:\n]+", " ", text.lower())
        for raw_tok in cleaned.split():
            tok = raw_tok.strip()
            if not tok or tok in sw:
                continue
            if re.search(r"[가-힣]", tok):
                stem = strip_ko_suffix(tok)
                feats[f"w:{stem}"] += weight
                if len(stem) >= 2:
                    for i in range(len(stem) - 1):
                        feats[f"bg:{stem[i:i+2]}"] += weight * 0.6
            elif re.search(r"[a-z]", tok):
                if len(tok) >= 2:
                    feats[f"w:{tok}"] += weight
            elif re.search(r"[\u3040-\u30ff\u4e00-\u9faf]", tok):
                feats[f"w:{tok}"] += weight
                for i in range(len(tok) - 1):
                    feats[f"bg:{tok[i:i+2]}"] += weight * 0.6

    for field, w in weights.items():
        val = item.get(field, "")
        if isinstance(val, list):
            val = " ".join(str(x) for x in val)
        add_text(str(val or ""), w)
    return feats


def compute_cosine_similarity(
    items: list[dict],
    top_k: int = 10,
    min_score: float = 0.01,
    track_field: str = "trackId",
    id_field: str = "id",
    out_field: str = "cosSimilarity",
    field_weights: dict[str, float] | None = None,
    compact: bool | None = None,
) -> list[dict]:
    """모든 항목에 대해 교차 트랙 TF-IDF 코사인 유사도 Top-K를 계산해 반환한다.

    역색인(inverted index): `term → [(doc_idx, tfidf)]` 포스팅 리스트를 한 번 만들어 두고,
    각 문서 i 는 자기 벡터의 term 포스팅만 훑어 `dot > 0` 인 후보 j 에만 누적한다.
    (기존 O(N²) 전수 이중 루프 제거 · 점수·순위는 기존 계산과 동일.)

    compact:
      - None(기본): 자동 — `len(items) >= COMPACT_THRESHOLD(2000)` 이면 압축 배열 포맷,
        아니면 기존 객체 포맷.
      - True: 압축 배열 포맷 강제 — 각 원소 `["{trackId}:{id}", round(score, 4)]`.
      - False: 기존 객체 포맷 강제 — `{"key", trackId, id, score}`.
    """
    n = len(items)
    if n == 0:
        return []

    # 자동 임계치 판정(사람 손 없이 건수만으로 발화)
    auto = compact is None
    use_compact = (n >= COMPACT_THRESHOLD) if auto else bool(compact)
    if auto and use_compact:
        print(f"[auto-compact] N={n} >= {COMPACT_THRESHOLD} → compact tuple format enabled")

    raw_feats = [extract_features(it, field_weights=field_weights) for it in items]
    df: Counter[str] = Counter()
    for fc in raw_feats:
        for term in fc:
            df[term] += 1

    vecs: list[dict[str, float]] = []
    norms: list[float] = []
    for fc in raw_feats:
        vec: dict[str, float] = {}
        sq_sum = 0.0
        for term, tf in fc.items():
            idf = math.log((n + 1) / (df[term] + 1)) + 1.0
            val = tf * idf
            vec[term] = val
            sq_sum += val * val
        vecs.append(vec)
        norms.append(math.sqrt(sq_sum) if sq_sum > 0 else 1.0)

    # 역색인 구축 — term → [(문서 번호, tf-idf 값)] (문서 번호 오름차순)
    postings: dict[str, list[tuple[int, float]]] = {}
    for j, vec in enumerate(vecs):
        for term, val in vec.items():
            postings.setdefault(term, []).append((j, val))

    out_items: list[dict] = []
    for i, it in enumerate(items):
        vi = vecs[i]
        ni = norms[i]
        # 자기 문서와 term 을 공유하는 후보 j 에만 내적을 누적한다.
        dots: dict[int, float] = {}
        for term, val_i in vi.items():
            plist = postings.get(term)
            if not plist:
                continue
            for j, val_j in plist:
                if j == i:
                    continue
                dots[j] = dots.get(j, 0.0) + val_i * val_j

        sims: list[tuple[float, int]] = []
        for j, dot in dots.items():
            if dot <= 0:
                continue
            score = dot / (ni * norms[j])
            if score > min_score:
                sims.append((score, j))

        sims.sort(key=lambda x: (-x[0], x[1]))
        top_list = []
        for score, j in sims[:top_k]:
            target = items[j]
            t_track = str(target.get(track_field, "en"))
            t_id = str(target.get(id_field, ""))
            if use_compact:
                # 압축 배열 포맷 — ["track:id", round(score, 4)]
                top_list.append([f"{t_track}:{t_id}", round(score, 4)])
            else:
                # 기존 객체 포맷 그대로
                top_list.append({
                    "key": f"{t_track}:{t_id}",
                    track_field: t_track,
                    id_field: t_id,
                    "score": round(score, 4),
                })

        new_item = dict(it)
        if track_field in it or track_field == "trackId":
            new_item[track_field] = str(it.get(track_field, "en"))
        new_item[out_field] = top_list
        out_items.append(new_item)

    return out_items


def sim_track_id(sim: object) -> str:
    """cosSimilarity 원소(객체 포맷 | 압축 배열 포맷)에서 trackId 를 꺼낸다."""
    if isinstance(sim, dict):
        return str(sim.get("trackId", ""))
    if isinstance(sim, (list, tuple)) and sim and isinstance(sim[0], str):
        return sim[0].split(":", 1)[0]
    return ""


def load_source_items(input_path: Path) -> list[dict]:
    if input_path.exists():
        raw = json.loads(input_path.read_text(encoding="utf-8"))
        items = raw.get("items", raw) if isinstance(raw, dict) else raw
        if isinstance(items, list) and items:
            return items

    merged: list[dict] = []
    for track_id, path in (("en", DEFAULT_EN_PATH), ("ja", DEFAULT_JA_PATH)):
        if not path.exists():
            continue
        raw = json.loads(path.read_text(encoding="utf-8"))
        items = raw.get("items", raw) if isinstance(raw, dict) else raw
        for it in items:
            row = dict(it)
            row["trackId"] = track_id
            merged.append(row)
    return merged


def load_source_meta(input_path: Path) -> dict:
    """입력 파일의 최상위 메타(version · schema · audioVersion 등, `items` 제외)를 읽는다.

    파일이 없거나(레거시 en/ja 병합 경로) object 가 아니면 빈 dict — 이때는 기존처럼
    `version` · `schema` · `items` 만 있는 페이로드를 만든다(없는 메타를 새로 지어내지 않는다).
    """
    if not input_path.exists():
        return {}
    try:
        raw = json.loads(input_path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return {}
    if not isinstance(raw, dict):
        return {}
    return {k: v for k, v in raw.items() if k != "items"}


def build_output_payload(updated: list[dict], source_meta: dict) -> dict:
    """출력 페이로드 — 입력 정본의 최상위 키 순서·값(`audioVersion` 등)을 보존하고 `version`/`schema`/`items` 만 갱신한다."""
    payload: dict = {}
    for key, value in source_meta.items():
        if key == "version":
            payload[key] = 2
        elif key == "schema":
            payload[key] = "unified-iso-639-1"
        else:
            payload[key] = value  # audioVersion 등 정본 메타 보존
    payload.setdefault("version", 2)
    payload.setdefault("schema", "unified-iso-639-1")
    payload["items"] = updated
    return payload


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Daily Express 교차 언어 cosSimilarity Top-K 계산 및 적용"
    )
    parser.add_argument(
        "--input",
        type=Path,
        default=DEFAULT_UNIFIED_PATH,
        help="입력 expressions JSON 경로 (기본: data/expressions.json)",
    )
    parser.add_argument(
        "--output",
        type=Path,
        default=None,
        help="출력 JSON 경로 (기본: --input 덮어쓰기)",
    )
    parser.add_argument(
        "--top-k",
        type=int,
        default=10,
        help="항목당 저장할 유사 표현 개수 (기본: 10)",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="파일을 쓰지 않고 통계만 출력",
    )
    fmt_group = parser.add_mutually_exclusive_group()
    fmt_group.add_argument(
        "--compact",
        dest="compact",
        action="store_true",
        default=None,
        help="테스트용 수동 override: 압축 배열 포맷([\"track:id\", score]) 강제",
    )
    fmt_group.add_argument(
        "--no-compact",
        dest="compact",
        action="store_false",
        default=None,
        help="테스트용 수동 override: 기존 객체 포맷 강제",
    )
    args = parser.parse_args()

    out_path = args.output or args.input
    items = load_source_items(args.input)
    if not items:
        raise SystemExit("표현 데이터가 없습니다.")

    updated = compute_cosine_similarity(items, top_k=args.top_k, compact=args.compact)
    payload = build_output_payload(updated, load_source_meta(args.input))

    if not args.dry_run:
        out_path.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    tracks = Counter(it["trackId"] for it in updated)
    cross_matches = sum(
        1 for it in updated
        if any(sim_track_id(sim) != it["trackId"] for sim in it.get("cosSimilarity", []))
    )
    use_compact = (len(updated) >= COMPACT_THRESHOLD) if args.compact is None else bool(args.compact)
    fmt = "compact-array" if use_compact else "object"
    mode = "DRY-RUN" if args.dry_run else "APPLIED"
    print(
        f"[{mode}] {out_path} "
        f"({len(updated)} items: {dict(tracks)}, top_k={args.top_k}, format={fmt}, cross-track matches={cross_matches})"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
