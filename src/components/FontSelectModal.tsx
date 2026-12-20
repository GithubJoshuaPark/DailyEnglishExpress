import { useEffect } from 'react';
import type { FontOption } from '../hooks/useFontSelect';

export interface FontSelectModalProps {
  open: boolean;
  fonts: FontOption[];
  currentId: string;
  onSelect: (id: string) => void;
  onClose: () => void;
}

/**
 * 글씨체 선택 시트 — 라이브 `assets/font-select.js` 가 document.body 에 만들어 두던
 * `.fs-backdrop > .fs-sheet` DOM·동작(바깥 클릭 · Esc · 닫기 · 1개 선택)을 그대로 옮긴 컴포넌트.
 * 목록·CSS 변수·localStorage 는 `useFontSelect`, 스타일은 `src/styles/font-select.css`.
 */
export function FontSelectModal({ open, fonts, currentId, onSelect, onClose }: FontSelectModalProps) {
  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  return (
    <div
      className={`fs-backdrop${open ? ' open' : ''}`}
      role="dialog"
      aria-modal="true"
      aria-label="글씨체 선택"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="fs-sheet">
        <div className="fs-head">
          <h2 className="fs-title">글씨체 고르기</h2>
          <button type="button" className="fs-close" aria-label="닫기" onClick={onClose}>
            닫기
          </button>
        </div>
        <div className="fs-list">
          {fonts.map((f) => {
            const active = f.id === currentId;
            return (
              <button
                key={f.id}
                type="button"
                className={`fs-item${active ? ' active' : ''}`}
                data-font-id={f.id}
                onClick={() => onSelect(f.id)}
              >
                <span className="fs-item-main">
                  <span className="fs-sample" style={{ fontFamily: f.previewFamily }}>
                    {f.name}
                  </span>
                  <span className="fs-desc">{f.desc}</span>
                </span>
                <span className="fs-check">{active ? '✓' : ''}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
