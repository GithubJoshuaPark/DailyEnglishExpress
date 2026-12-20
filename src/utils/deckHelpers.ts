import { DECK_META } from '../config/decks';
import type { ExpressionItem, LeitnerMap, TrackId } from '../types/express';

/** 라이브 `getItemId()` — 비어 있으면 1-기반 2자리 제로패딩 인덱스. */
export function getItemId(item: ExpressionItem | null | undefined, fallbackIdx: number): string {
  if (item && item.id != null && String(item.id).trim() !== '') {
    return String(item.id).trim();
  }
  return String(fallbackIdx + 1).padStart(2, '0');
}

/**
 * 라이브 `priorityOrder()` 이식.
 * 복습 예정(Leitner nextDue <= now) → 미학습 → 학습한 카드 순. due 도 없고 미학습/학습 중 하나가 비면 자연 순서.
 */
export function priorityOrder(
  items: ExpressionItem[],
  seenIds: Iterable<string>,
  leitner: LeitnerMap,
): number[] {
  const now = Date.now();
  const seenSet = new Set<string>();
  for (const id of seenIds) seenSet.add(String(id));

  const dueList: Array<{ idx: number; due: number }> = [];
  const unseen: number[] = [];
  const seen: number[] = [];

  for (let i = 0; i < items.length; i++) {
    const id = getItemId(items[i], i);
    const entry = leitner[id];
    if (entry && typeof entry.nextDue === 'number' && entry.nextDue <= now) {
      dueList.push({ idx: i, due: entry.nextDue });
    } else if (seenSet.has(id)) {
      seen.push(i);
    } else {
      unseen.push(i);
    }
  }
  dueList.sort((a, b) => a.due - b.due);
  const due = dueList.map((d) => d.idx);
  if (!due.length && (unseen.length === 0 || seen.length === 0)) {
    return Array.from({ length: items.length }, (_, i) => i);
  }
  return due.concat(unseen, seen);
}

/** Fisher-Yates 셔플 (원본 불변). */
export function shuffleArray<T>(input: readonly T[]): T[] {
  const copy = [...input];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function readStringArray(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((v) => String(v));
  } catch {
    return [];
  }
}

/** 다른 덱의 본 기록(`seen`)을 localStorage 에서 읽는다(현재 덱도 저장소 값과 동기). */
export function readDeckSeenIds(deck: TrackId): string[] {
  return readStringArray(DECK_META[deck].seenKey);
}

/** 다른 덱의 좋아요(`likes`)를 localStorage 에서 읽는다. */
export function readDeckLikedIds(deck: TrackId): string[] {
  return readStringArray(DECK_META[deck].likesKey);
}
