import type { ReactNode } from 'react';
import { FLIP_SOUND_KIND_INDEX, type FlipSoundKind } from '../utils/flipSound';

/**
 * FlipSoundRow — 카드 넘김 소리 3종 순환 행 (독립 컴포넌트)
 *
 * 《세 줄 일기》 MoreSheet 의 `🃏 카드 넘김 소리` 1줄 순환 행(PR #31 · PR #32)을
 * props 만으로 동작하는 컴포넌트로 분리한 것이다. `../utils/flipSound` 외 프로젝트 모듈에
 * 의존하지 않으므로 다른 React 프로젝트에 파일째 복사해 쓸 수 있다.
 *
 *  - 탭할 때마다 `onCycle` 호출 (기본 → 책 넘김 → 빗자루 → 기본 순환 + 미리 듣기는 부모가 처리)
 *  - 오른쪽 배지: 현재 값 라벨(`valueLabel`) + 단계 `N/3`(`stepText`, 생략 시 kind 로 계산)
 *  - `enabled={false}` 면 아무것도 렌더하지 않는다 — Page sound OFF 시 숨김
 *  - 글자 크기 연동 호환: 라벨·설명 텍스트는 부모 앱의 글자 크기 스케일을 그대로 따르고,
 *    아이콘(`🃏`)과 배지는 `data-fs-lock="1"` 으로 고정해 +6px 에서도 겹침·가로 넘침이 없다.
 *  - `data-testid="flip-sound-cycle"` · `data-kind` · `data-step` · `flip-sound-name`/`flip-sound-state`
 */

export interface FlipSoundRowProps {
  /** 현재 선택된 카드 넘김 소리 종류 */
  kind: FlipSoundKind;
  /** false 면 렌더하지 않는다 (기본 true). 사운드 OFF 시 숨김용 */
  enabled?: boolean;
  /** 행 제목 (예: 카드 넘김 소리) */
  label: string;
  /** 보조 설명 (예: 탭해 변경 · 바로 미리 듣기) */
  desc: string;
  /** 현재 값 라벨 (예: 기본 · 책 넘김 · 빗자루) */
  valueLabel: string;
  /** 단계 배지 문구 — 생략하면 `1/3` · `2/3` · `3/3` */
  stepText?: string;
  /** 탭했을 때 다음 종류로 순환 + 미리 듣기 */
  onCycle: () => void;
  /** 버튼 aria-label — 생략하면 `${label} — ${desc}` */
  ariaLabel?: string;
  /** 왼쪽 아이콘 (기본 🃏) */
  icon?: ReactNode;
  /** 추가 클래스 */
  className?: string;
  /** data-testid (기본 flip-sound-cycle) */
  testId?: string;
}

export function FlipSoundRow({
  kind,
  enabled = true,
  label,
  desc,
  valueLabel,
  stepText,
  onCycle,
  ariaLabel,
  icon,
  className,
  testId = 'flip-sound-cycle',
}: FlipSoundRowProps) {
  if (!enabled) return null;
  const step = FLIP_SOUND_KIND_INDEX[kind];
  const stepLabel = stepText ?? `${step}/3`;

  return (
    <button
      type="button"
      className={`menu-item flip-sound-row${className ? ` ${className}` : ''}`}
      data-testid={testId}
      data-kind={kind}
      data-step={step}
      aria-label={ariaLabel ?? `${label} — ${desc}`}
      title={desc}
      onClick={onCycle}
    >
      <span className="flip-sound-main">
        <span className="flip-sound-label">
          <span className="flip-sound-icon" aria-hidden="true" data-fs-lock="1">
            {icon ?? '🃏'}
          </span>
          <span className="flip-sound-title">{label}</span>
        </span>
        <span className="flip-sound-desc">{desc}</span>
      </span>
      <span className="flip-sound-badge" data-fs-lock="1" data-testid="flip-sound-state">
        <span className="flip-sound-name" data-testid="flip-sound-name">
          {valueLabel}
        </span>
        <span className="flip-sound-step" aria-hidden="true">
          {stepLabel}
        </span>
      </span>
    </button>
  );
}

export default FlipSoundRow;
