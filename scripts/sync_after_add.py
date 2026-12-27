#!/usr/bin/env python3
"""
Daily Express 신규 자료 추가 후 필수 일괄 파이프라인 (`sync_after_add.py`)

0. Git 가드 — 학습 MP3 Git 추적 금지(`audio/flip-book.mp3` 1개만 추적 · `audio/*.mp3`·`audio/ja/`·`audio/zh/` gitignore)
1. `scripts/cosSimilarityCalcAndApply.py` 기반 교차 언어 cosSimilarity Top-10 전체 재계산 및 적용
2. 영어/일본어/중국어 신규 신경망 MP3 생성 (scripts/generate_audio.py --deck en/ja/zh — PR #57) — 로컬 `audio/` 에만 생기고 gitignore 대상, **커밋 금지**. 생성 직후 `scripts/check_audio.py` 기준 미달이면 최대 3회 재합성 · 그래도 미달이면 exit 1 로 업로드 차단
3. 덱 정합성·MP3·토큰 검증 (validate_deck.py --audio-mode local — PR #57 길이·디코딩 가드 포함 · 업로드 전 로컬 확인)
4. Vite 데이터 정본 점검 (build.py — React + Vite 는 data/ 정본을 직접 번들하므로 재생성 산출물 없음)
5. Firebase 동기화 **필수(must)** — Firestore `expressions` + Storage `daily-express/audio/**` MP3 업로드.
   신규 MP3 는 Firebase Storage 업로드가 필수이며 Git 에는 절대 커밋하지 않는다(PR #33 · P1-1).
   업로드 후 validate_deck.py(기본 storage 모드)로 Storage 100% 반영을 확인한다(PR #34).
"""

from __future__ import annotations

import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FLIP_BOOK = "audio/flip-book.mp3"


def run_step(label: str, cmd: list[str]) -> None:
    print(f"\n==> [{label}] {' '.join(cmd)}")
    subprocess.run(cmd, cwd=ROOT, check=True)


def _git(args: list[str]) -> subprocess.CompletedProcess:
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True)


def git_guard(label: str = "0/5 Git 가드") -> bool:
    """학습 MP3 가 Git 에 추적·스테이징되지 않았는지 확인한다(flip-book.mp3 1개만 허용)."""
    print(f"\n==> [{label}] 학습 MP3 Git 추적 금지 확인")
    tracked_res = _git(["ls-files", "audio"])
    if tracked_res.returncode != 0:
        print("  · git 저장소가 아니어서 Git 가드를 건너뜁니다.")
        return True
    tracked = [line.strip() for line in tracked_res.stdout.splitlines() if line.strip()]
    learning = [p for p in tracked if p != FLIP_BOOK]
    ok = True
    if learning:
        ok = False
        print(
            f"  · 오류: 학습 MP3 {len(learning)}개가 Git 에 추적 중입니다(예: {learning[0]}). "
            "학습 MP3 는 Firebase Storage 전용입니다 — `git rm --cached` 로 추적을 해제하고 "
            "`python3 scripts/sync_firebase_media.py` 로 Storage 에 올리세요."
        )
    if FLIP_BOOK not in tracked:
        ok = False
        print(f"  · 오류: {FLIP_BOOK} 가 Git 에 추적되지 않았습니다(UI 책 넘김 효과음 — 유지 필수).")
    for sample in ("audio/01-e.mp3", "audio/ja/01-e.mp3", "audio/zh/01-e.mp3"):
        if _git(["check-ignore", "-q", sample]).returncode != 0:
            ok = False
            print(f"  · 오류: {sample} 가 .gitignore 로 무시되지 않습니다 — 학습 MP3 커밋 방지 규칙을 확인하세요.")
    staged_res = _git(["status", "--porcelain", "--", "audio"])
    if staged_res.returncode == 0:
        staged = [line for line in staged_res.stdout.splitlines() if line.strip()]
        if staged:
            ok = False
            print(f"  · 오류: audio/ 에 Git 변경이 대기 중입니다(예: {staged[0]!r}). 학습 MP3 는 커밋하지 않습니다.")
    if ok:
        print(f"  · OK: git ls-files audio = {FLIP_BOOK} 1개 · 학습 MP3 gitignore 정상 · 커밋 대기 0건")
    return ok


def main() -> int:
    py = sys.executable

    if not git_guard():
        print("\nSTOPPED: Git 가드 실패 — 학습 MP3 는 Git 추적 금지(Firebase Storage 전용).")
        return 1

    run_step("1/4 교차 언어 코사인 유사도 Top-10 계산 및 적용", [py, "scripts/cosSimilarityCalcAndApply.py"])
    run_step("2/4 영어 신경망 MP3 생성(잘림 가드 포함)", [py, "scripts/generate_audio.py", "--deck", "en"])
    run_step("2/4 일본어 신경망 MP3 생성(잘림 가드 포함)", [py, "scripts/generate_audio.py", "--deck", "ja"])
    run_step("2/4 중국어 신경망 MP3 생성(잘림 가드 포함)", [py, "scripts/generate_audio.py", "--deck", "zh"])
    # 업로드 전이므로 로컬 audio/ 존재·길이·디코딩 검사(local) — 업로드 후 Storage 검증은 5단계 뒤에 다시 한다(PR #34).
    run_step("3/4 덱·MP3(local)·토큰 검증", [py, "scripts/validate_deck.py", "--audio-mode", "local"])
    run_step("4/4 Vite 데이터 정본 점검", [py, "build.py"])

    # 5) Firebase 동기화 — 신규 MP3 는 Firebase Storage 업로드 필수(must). Git 커밋 금지.
    print("\n==> [5/5 Firebase 동기화(필수)] Firestore expressions + Storage MP3")
    failures: list[tuple[str, str, int]] = []
    for label, script in (("Firestore expressions", "scripts/sync_firebase_data.py"),
                          ("Storage MP3", "scripts/sync_firebase_media.py")):
        rc = subprocess.run([py, script], cwd=ROOT).returncode
        if rc != 0:
            failures.append((label, script, rc))
    if failures:
        for label, script, rc in failures:
            print(
                f"  · 오류: {label} 동기화 실패(rc={rc}) — 인증(`gcloud auth application-default login` 또는 "
                f"`--credentials`)·패키지(`pip install google-cloud-storage google-cloud-firestore`)를 확인한 뒤 "
                f"`python3 {script}` 를 다시 실행하세요."
            )
        print(
            "\nINCOMPLETE: 신규 MP3 는 Firebase Storage(daily-express/audio/**) 업로드가 필수(must)입니다 — "
            "업로드 전에는 완료가 아니며 Git 에 커밋하지 않습니다."
        )
        return 1
    print("  · Firebase 동기화 완료 (Firestore expressions + Storage daily-express/audio/**)")
    run_step("5/5 업로드 후 Storage MP3 검증", [py, "scripts/validate_deck.py"])

    if not git_guard("최종 Git 가드"):
        print("\nSTOPPED: 최종 Git 가드 실패 — 학습 MP3 는 Git 추적 금지.")
        return 1

    print(
        "\nALL DONE: 자료 추가 후처리 파이프라인(유사도 Top-5·음성·검증·빌드·Firebase Storage 업로드) 완료 "
        "— 신규 MP3 는 Firebase Storage 전용, Git 커밋 금지"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
