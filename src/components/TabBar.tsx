import { useCallback, useRef } from 'react';
import type { KeyboardEvent } from 'react';

/**
 * 공용 TabBar — 유리 알약 세그먼트 탭 (`role="tablist"` · `role="tab"` · `aria-selected`).
 *
 *   · 라이트 · 다크(`html[data-theme="dark"]` + `prefers-color-scheme`) 대응
 *   · 키보드 ← / → / Home / End 로 탭 이동(roving tabindex)
 *   · 버튼은 앱의 공통 `PrjBtnStyle`(`.prj-btn`)을 그대로 따르고, 알약 세그먼트 배경·활성 상태만
 *     `daily-express.css` 의 `.pk-tabbar` 규칙으로 덮는다.
 *   · 지식맵(Sphere ↔ NN diagram) 외 다른 화면에서도 재사용할 수 있도록 상태를 갖지 않는다(controlled).
 */

export interface TabBarItem {
  /** 탭 식별자 — `onChange` 로 돌려주는 값 */
  id: string;
  /** 탭에 보이는 라벨 */
  label: string;
  /** 스크린리더용 상세 라벨(없으면 label 사용) */
  ariaLabel?: string;
  /** 선택 시 연결할 탭 패널 DOM id (`aria-controls`) */
  controls?: string;
}

export interface TabBarProps {
  items: TabBarItem[];
  /** 현재 활성 탭 id */
  value: string;
  onChange: (id: string) => void;
  /** tablist 의 접근성 이름 */
  ariaLabel?: string;
  /** 탭 버튼 id 접두어 — `${idPrefix}-tab-${id}` */
  idPrefix?: string;
  className?: string;
  'data-testid'?: string;
}

export function TabBar({
  items,
  value,
  onChange,
  ariaLabel,
  idPrefix = 'pk-tabbar',
  className = '',
  'data-testid': testId,
}: TabBarProps) {
  const btnRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const focusTab = useCallback((id: string) => {
    const el = btnRefs.current[id];
    if (el) el.focus();
  }, []);

  const handleKeyDown = useCallback(
    (ev: KeyboardEvent<HTMLButtonElement>, idx: number) => {
      let next = idx;
      if (ev.key === 'ArrowRight') next = (idx + 1) % items.length;
      else if (ev.key === 'ArrowLeft') next = (idx - 1 + items.length) % items.length;
      else if (ev.key === 'Home') next = 0;
      else if (ev.key === 'End') next = items.length - 1;
      else return;
      ev.preventDefault();
      const target = items[next];
      if (!target) return;
      if (target.id !== value) onChange(target.id);
      focusTab(target.id);
    },
    [items, value, onChange, focusTab],
  );

  return (
    <div
      className={`pk-tabbar${className ? ` ${className}` : ''}`}
      role="tablist"
      aria-label={ariaLabel}
      data-testid={testId}
    >
      {items.map((item, idx) => {
        const active = item.id === value;
        return (
          <button
            key={item.id}
            ref={(el) => {
              btnRefs.current[item.id] = el;
            }}
            type="button"
            role="tab"
            id={`${idPrefix}-tab-${item.id}`}
            className={`pk-tab${active ? ' is-active' : ''}`}
            data-tab-id={item.id}
            aria-selected={active}
            aria-label={item.ariaLabel}
            aria-controls={item.controls}
            tabIndex={active ? 0 : -1}
            onClick={() => {
              if (!active) onChange(item.id);
            }}
            onKeyDown={(ev) => handleKeyDown(ev, idx)}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

export default TabBar;
