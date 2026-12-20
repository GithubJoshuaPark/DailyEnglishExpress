import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { MouseEvent as ReactMouseEvent } from 'react';
import { playWheelTick } from '../utils/sound';

/**
 * 유사 표현 휠 피커 — 라이브 `js/daily-express-app.js` `buildWheelPicker()` 이식.
 * 카드 뒤 `#backSimilarChips` 와 3D 지식맵 팝오버 `#wcPopLinks` 가 함께 쓴다.
 * DOM 클래스(`wheel-picker-wrap` · `lens` · `track` · `item is-center/is-near-up/...`)를 그대로 유지한다.
 */

export interface WheelRow<T = unknown> {
  key: string;
  flag: string;
  label: string;
  pct: number;
  data: T;
}

export interface WheelPickerProps<T = unknown> {
  rows: WheelRow<T>[];
  onSelect: (row: WheelRow<T>, idx: number) => void;
}

const ITEM_HEIGHT = 30;

function slotClass(diff: number): string {
  if (diff === 0) return 'is-center';
  if (diff === -1) return 'is-near-up';
  if (diff === 1) return 'is-near-down';
  if (diff < -1) return 'is-far-up';
  return 'is-far-down';
}

export function WheelPicker<T = unknown>({ rows, onSelect }: WheelPickerProps<T>) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const userInteractedRef = useRef(false);
  const lastIdxRef = useRef(0);
  const [centerIdx, setCenterIdx] = useState(0);

  const rowsKey = useMemo(() => rows.map((r) => r.key).join('|'), [rows]);

  useEffect(() => {
    lastIdxRef.current = 0;
    userInteractedRef.current = false;
    setCenterIdx(0);
    if (trackRef.current) trackRef.current.scrollTop = 0;
  }, [rowsKey]);

  const handleScroll = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const max = Math.max(0, rows.length - 1);
    const idx = Math.max(0, Math.min(max, Math.round(track.scrollTop / ITEM_HEIGHT)));
    if (idx !== lastIdxRef.current) {
      lastIdxRef.current = idx;
      setCenterIdx(idx);
      if (userInteractedRef.current) playWheelTick();
    }
  }, [rows.length]);

  const handleClick = useCallback(
    (row: WheelRow<T>, idx: number, ev: ReactMouseEvent<HTMLButtonElement>) => {
      ev.stopPropagation();
      const track = trackRef.current;
      if (track) {
        try {
          track.scrollTo({ top: idx * ITEM_HEIGHT, behavior: 'smooth' });
        } catch {
          track.scrollTop = idx * ITEM_HEIGHT;
        }
      }
      lastIdxRef.current = idx;
      setCenterIdx(idx);
      onSelect(row, idx);
    },
    [onSelect],
  );

  if (!rows.length) return null;

  return (
    <div className="wheel-picker-wrap no-flip">
      <div className="wheel-picker-lens" />
      <div
        className="wheel-picker-track no-flip"
        ref={trackRef}
        onTouchStart={(e) => {
          e.stopPropagation();
          userInteractedRef.current = true;
        }}
        onWheel={() => {
          userInteractedRef.current = true;
        }}
        onScroll={handleScroll}
      >
        {rows.map((row, idx) => (
          <button
            key={`${row.key}-${idx}`}
            type="button"
            className={`wheel-picker-item no-flip ${slotClass(idx - centerIdx)}`}
            data-idx={idx}
            onClick={(ev) => handleClick(row, idx, ev)}
          >
            <span className="sim-flag" aria-hidden="true">
              {row.flag}
            </span>
            <span className="sim-expr">{row.label}</span>
            <span className="sim-score">{row.pct}%</span>
          </button>
        ))}
      </div>
    </div>
  );
}

