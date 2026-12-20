import { useCallback, useRef, useState } from 'react';
import type { CardOrderMode } from '../types/express';
import {
  isCardOrderMode,
  nextCardOrderMode,
  readCardOrderMode,
  writeCardOrderMode,
} from '../utils/deckHelpers';

/**
 * 카드 노출 순서 순환 토글 훅 — localStorage `de_card_order` (`latest` | `legacy` | `unseen`).
 *
 *   · 순환: 최신(`latest`) → 래거시(`legacy`) → 미열람(`unseen`) → 최신
 *   · 기본값 `latest`, 손상·미지 값은 `latest` 로 방어한다.
 *   · 덱(EN/JA)과 무관하게 하나의 선택을 두 덱에 동일하게 적용한다.
 */

export interface UseCardOrderResult {
  orderMode: CardOrderMode;
  /** 다음 모드로 순환·저장하고 새 모드를 돌려준다. */
  cycleOrderMode: () => CardOrderMode;
  setOrderMode: (next: CardOrderMode) => void;
}

export function useCardOrder(): UseCardOrderResult {
  const [orderMode, setOrderModeState] = useState<CardOrderMode>(readCardOrderMode);
  const modeRef = useRef<CardOrderMode>(orderMode);
  modeRef.current = orderMode;

  const setOrderMode = useCallback((next: CardOrderMode) => {
    const normalized: CardOrderMode = isCardOrderMode(next) ? next : 'latest';
    modeRef.current = normalized;
    setOrderModeState(normalized);
    writeCardOrderMode(normalized);
  }, []);

  const cycleOrderMode = useCallback((): CardOrderMode => {
    const next = nextCardOrderMode(modeRef.current);
    setOrderMode(next);
    return next;
  }, [setOrderMode]);

  return { orderMode, cycleOrderMode, setOrderMode };
}
