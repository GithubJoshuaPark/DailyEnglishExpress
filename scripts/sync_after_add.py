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

인증 (`--credentials` 생략 시 안전한 기본 폴백 — 비밀값·절대경로 하드코딩 없음):
    1. `--credentials <service-account.json>`
    2. 환경변수 `GOOGLE_APPLICATION_CREDENTIALS`
    3. `~/.config/firebase/joshua-24f46-adminsdk.json` (저장소 공통 관례 파일)
    4. `<워크스페이스>/.config/firebase/joshua-24f46-adminsdk.json` (ROOT.parent 상대 폴백)
    5. 없으면 gcloud ADC(`gcloud auth application-default login`) 로 진행
    → 어느 경로도 없으면 무엇을 설정해야 하는지 안내하고 단계 시작 전에 중단한다.
"""

from __future__ import annotations

import argparse
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
FLIP_BOOK = "audio/flip-book.mp3"
# 관례 파일 이름(비밀값 아님) — 경로는 Path.home() · ROOT.parent 상대 계산만 사용한다.
KEY_FILENAME = "joshua-24f46-adminsdk.json"
ADC_FILENAME = "application_default_credentials.json"


class CredentialResolutionError(RuntimeError):
    """Firebase 인증 경로를 찾지 못했거나 지정한 경로가 없을 때의 안내 오류."""


def find_credentials(explicit: str | None) -> Path | None:
    """서비스 계정 JSON 경로를 찾는다(없으면 ADC 로 넘길 수 있게 None).

    탐색 순서 — 1) `--credentials` 2) `GOOGLE_APPLICATION_CREDENTIALS`
    3) `~/.config/firebase/<KEY_FILENAME>` 4) `ROOT.parent/.config/firebase/<KEY_FILENAME>`.
    1·2 는 사용자가 명시한 경로라 존재하지 않으면 조용히 넘기지 않고 안내 오류를 낸다.
    """
    if explicit is not None and str(explicit).strip():
        p = Path(str(explicit).strip()).expanduser()
        if not p.is_file():
            raise CredentialResolutionError(
                f"--credentials 경로를 찾을 수 없습니다: {p}\n"
                "  올바른 서비스 계정 JSON 경로를 넘기거나 이 인자를 생략하세요 "
                f"(생략 시 GOOGLE_APPLICATION_CREDENTIALS → ~/.config/firebase/{KEY_FILENAME} → gcloud ADC 순 탐색)."
            )
        return p
    env = os.environ.get("GOOGLE_APPLICATION_CREDENTIALS", "").strip()
    if env:
        p = Path(env).expanduser()
        if not p.is_file():
            raise CredentialResolutionError(
                f"GOOGLE_APPLICATION_CREDENTIALS 경로를 찾을 수 없습니다: {p}\n"
                "  환경변수를 올바른 서비스 계정 JSON 경로로 고치거나 비운 뒤 다시 실행하세요."
            )
        return p
    for candidate in (
        Path.home() / ".config" / "firebase" / KEY_FILENAME,
        ROOT.parent / ".config" / "firebase" / KEY_FILENAME,
    ):
        if candidate.is_file():
            return candidate
    return None


def has_adc_credentials() -> bool:
    """`gcloud auth application-default login` 이 만든 ADC 파일 존재 여부(파일 내용은 읽지 않는다)."""
    candidates: list[Path] = []
    cloudsdk = os.environ.get("CLOUDSDK_CONFIG", "").strip()
    if cloudsdk:
        candidates.append(Path(cloudsdk).expanduser() / ADC_FILENAME)
    candidates.append(Path.home() / ".config" / "gcloud" / ADC_FILENAME)
    return any(p.is_file() for p in candidates)


def resolve_credentials(explicit: str | None) -> str | None:
    """CLI 인증 해석 — 서비스 계정 경로(문자열) 또는 ADC 사용 시 None.

    어느 경로도 없으면 다음에 무엇을 하면 되는지 안내하고 CredentialResolutionError 를 낸다.
    """
    key_path = find_credentials(explicit)
    if key_path is not None:
        return str(key_path)
    if has_adc_credentials():
        print("  · 서비스 계정 키 없음 → gcloud ADC(application-default) 로 인증합니다.")
        return None
    raise CredentialResolutionError(
        "Firebase 인증 정보를 찾지 못했습니다.\n"
        "  다음 중 하나로 설정한 뒤 다시 실행하세요:\n"
        "  1) python3 scripts/sync_after_add.py --credentials <service-account.json>\n"
        "  2) 환경변수 GOOGLE_APPLICATION_CREDENTIALS=<service-account.json>\n"
        f"  3) 관례 경로에 키 두기: ~/.config/firebase/{KEY_FILENAME}\n"
        "  4) gcloud auth application-default login"
    )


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


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        description="Daily Express 신규 자료 추가 후 필수 일괄 파이프라인 (cosSimilarity · MP3 · 검증 · Firebase 동기화)"
    )
    parser.add_argument(
        "--credentials",
        default=None,
        help=(
            "서비스 계정 JSON 경로(생략 시 GOOGLE_APPLICATION_CREDENTIALS → "
            f"~/.config/firebase/{KEY_FILENAME} → gcloud ADC 순으로 자동 탐색)"
        ),
    )
    args = parser.parse_args(argv)
    py = sys.executable

    if not git_guard():
        print("\nSTOPPED: Git 가드 실패 — 학습 MP3 는 Git 추적 금지(Firebase Storage 전용).")
        return 1

    # 인증 해석은 단계 시작 전에 끝낸다 — MP3 합성까지 갔다가 업로드에서 멈추는 낭비를 막는다.
    try:
        credentials = resolve_credentials(args.credentials)
    except CredentialResolutionError as exc:
        print(f"\nSTOPPED: {exc}")
        return 1
    cred_args = ["--credentials", credentials] if credentials else []
    if credentials:
        print(f"  · Firebase 인증: 서비스 계정 {Path(credentials).name}")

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
        rc = subprocess.run([py, script, *cred_args], cwd=ROOT).returncode
        if rc != 0:
            failures.append((label, script, rc))
    if failures:
        for label, script, rc in failures:
            print(
                f"  · 오류: {label} 동기화 실패(rc={rc}) — 인증(`gcloud auth application-default login` 또는 "
                f"`--credentials <service-account.json>`)·패키지(`pip install google-cloud-storage google-cloud-firestore`)를 "
                f"확인한 뒤 `python3 {script}` 또는 `python3 scripts/sync_after_add.py --credentials <service-account.json>` 를 다시 실행하세요."
            )
        print(
            "\nINCOMPLETE: 신규 MP3 는 Firebase Storage(daily-express/audio/**) 업로드가 필수(must)입니다 — "
            "업로드 전에는 완료가 아니며 Git 에 커밋하지 않습니다."
        )
        return 1
    print("  · Firebase 동기화 완료 (Firestore expressions + Storage daily-express/audio/**)")
    run_step("5/5 업로드 후 Storage MP3 검증", [py, "scripts/validate_deck.py", *cred_args])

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
