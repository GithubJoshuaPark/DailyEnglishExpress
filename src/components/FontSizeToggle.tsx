import type { FontSizeBadgeState } from '../hooks/useFontSize';

export interface FontSizeToggleProps {
  step: number;
  label: string;
  onCycle: () => void;
}

/**
 * 글자 크기 4단계 순환토글 버튼 — 라이브 `PickleFontSize.mount('#menuFontSizeSlot', { compact: true, … })`
 * 가 `#menuFontSizeSlot` 안에 만들던 DOM(`.pkl-fs-btn.pkl-fs-compact > .pkl-fs-label + .pkl-fs-dots`)과 같다.
 */
export function FontSizeToggle({ step, label, onCycle }: FontSizeToggleProps) {
  return (
    <button
      type="button"
      className="pkl-fs-btn pkl-fs-compact"
      data-fs-lock="1"
      aria-label={label}
      title={label}
      onClick={onCycle}
    >
      <span className="pkl-fs-label">
        A<span className="pkl-fs-sub">a</span>
      </span>
      <span className="pkl-fs-dots" aria-hidden="true">
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`pkl-fs-dot${i <= step ? ' active' : ''}`}></span>
        ))}
      </span>
    </button>
  );
}

export interface FontSizeBadgeProps {
  badge: FontSizeBadgeState;
}

/** 클릭 시 하단 중앙에 잠깐 뜨는 크기 안내 배지 — 라이브 `.pkl-fs-badge` */
export function FontSizeBadge({ badge }: FontSizeBadgeProps) {
  return (
    <div className={`pkl-fs-badge${badge.visible ? ' show' : ''}`} data-fs-lock="1">
      {badge.text}
    </div>
  );
}
