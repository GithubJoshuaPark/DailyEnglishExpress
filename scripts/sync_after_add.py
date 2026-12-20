#!/usr/bin/env python3
"""
Daily Express 신규 자료 추가 후 필수 일괄 파이프라인 (`sync_after_add.py`)
1. `scripts/cosSimilarityCalcAndApply.py` 기반 교차 언어 cosSimilarity Top-5 전체 재계산 및 적용
2. 영어/일본어 신규 신경망 MP3 생성 (generate_audio.py --deck en / ja)
3. 덱 정합성·MP3·토큰 검증 (validate_deck.py)
4. Vite 데이터 정본 점검 (build.py — React + Vite 는 data/ 정본을 직접 번들하므로 재생성 산출물 없음)
5. (선택) Firebase 동기화 — Firestore `expressions` + Storage MP3 (인증이 없으면 건너뛰고 안내만 출력)
"""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORKSPACE = ROOT.parent


def run_step(label: str, cmd: list[str]) -> None:
    print(f"\n==> [{label}] {' '.join(cmd)}")
    subprocess.run(cmd, cwd=ROOT, check=True)


def main() -> int:
    py = sys.executable
    run_step("1/4 교차 언어 코사인 유사도 Top-5 계산 및 적용", [py, "scripts/cosSimilarityCalcAndApply.py"])
    run_step("2/4 영어 신경망 MP3 생성", [py, "generate_audio.py", "--deck", "en"])
    run_step("2/4 일본어 신경망 MP3 생성", [py, "generate_audio.py", "--deck", "ja"])
    run_step("3/4 덱·MP3·토큰 검증", [py, "scripts/validate_deck.py"])
    run_step("4/4 Vite 데이터 정본 점검", [py, "build.py"])

    # 5) Firebase 동기화(선택) — 서비스 계정/ADC 인증이 준비된 기기에서만 실제 반영된다.
    print("\n==> [5/5 Firebase 동기화(선택)] Firestore expressions + Storage MP3")
    fb_ok = True
    for label, script in (("Firestore expressions", "scripts/sync_firebase_data.py"),
                          ("Storage MP3", "scripts/sync_firebase_media.py")):
        rc = subprocess.run([py, script], cwd=ROOT).returncode
        if rc != 0:
            fb_ok = False
            print(f"  · {label} 동기화 실패/건너뜀(rc={rc}) — 인증·패키지를 확인한 뒤 `python3 {script}` 를 직접 실행하세요.")
    if fb_ok:
        print("  · Firebase 동기화 완료")
    print("\nALL DONE: 자료 추가 후처리 파이프라인(유사도 Top-5·음성·검증·빌드) 완료")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
