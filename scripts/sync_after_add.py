#!/usr/bin/env python3
"""
Daily Express 신규 자료 추가 후 필수 일괄 파이프라인 (`sync_after_add.py`)
1. `scripts/cosSimilarityCalcAndApply.py` 기반 교차 언어 cosSimilarity Top-5 전체 재계산 및 적용
2. 영어/일본어 신규 신경망 MP3 생성 (generate_audio.py --deck en / ja)
3. 덱 정합성·MP3·토큰 검증 (validate_deck.py)
4. index.html 재빌드 (build.py)
"""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORKSPACE = ROOT.parent


def run_step(label: str, cmd: list[str]) -> None:
    print(f"\n==> [{label}] {' '.join(cmd)}")
    subprocess.run(cmd, cwd=WORKSPACE, check=True)


def main() -> int:
    py = sys.executable
    run_step("1/4 교차 언어 코사인 유사도 Top-5 계산 및 적용", [py, "english-expressions-practice/scripts/cosSimilarityCalcAndApply.py"])
    run_step("2/4 영어 신경망 MP3 생성", [py, "english-expressions-practice/generate_audio.py", "--deck", "en"])
    run_step("2/4 일본어 신경망 MP3 생성", [py, "english-expressions-practice/generate_audio.py", "--deck", "ja"])
    run_step("3/4 덱·MP3·토큰 검증", [py, "english-expressions-practice/scripts/validate_deck.py"])
    run_step("4/4 index.html 재빌드", [py, "english-expressions-practice/build.py"])
    print("\nALL DONE: 자료 추가 후처리 파이프라인(유사도 Top-5·음성·검증·빌드) 완료")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
