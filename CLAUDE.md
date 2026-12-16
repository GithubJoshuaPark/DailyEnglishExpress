# CLAUDE.md

이 저장소에서 작업할 때는 루트의 **`AGENTS.md`**를 정본 지침서로 읽고 그대로 따르세요.

- 전역규칙(단계적 원자적 검토, 390×844 모바일 우선 검증, UI 단순화, 다국어/CJK/명사형 토큰화, GitHub Pages 배포 절차)과 《Daily Express》 특화 규칙(통합 `data/expressions.json` 스키마, `scripts/cosSimilarityCalcAndApply.py`, `scripts/sync_after_add.py`, `build.py` 빌드 규칙, 3D 지식맵·휠 피커 규격)이 모두 `AGENTS.md`에 정의되어 있습니다.
- `index.html`을 직접 수정하지 말고 항상 `build.py`를 수정한 뒤 `python3 build.py`로 재생성하세요.
