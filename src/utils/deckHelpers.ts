import { DECK_META, STORAGE_KEYS } from '../config/decks';
import type { CardOrderMode, ExpressionItem, LeitnerMap, TrackId } from '../types/express';

/** 카드 순서 순환 순서 — `최신 → 래거시 → 미열람 → 최신` */
export const CARD_ORDER_CYCLE: readonly CardOrderMode[] = ['latest', 'legacy', 'unseen'] as const;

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

export function isCardOrderMode(value: unknown): value is CardOrderMode {
  return value === 'latest' || value === 'legacy' || value === 'unseen';
}

/**
 * P1-3 — 재정렬된 `order` 안에서 보고 있던 카드 id 의 새 위치(pos)를 찾는다.
 * 카드가 현재 덱 항목에 없으면 -1.
 */
export function findOrderPosByItemId(
  items: ExpressionItem[],
  order: readonly number[],
  itemId: string,
): number {
  const idx = items.findIndex((it) => String(it.id) === String(itemId));
  if (idx < 0) return -1;
  return order.indexOf(idx);
}

/** `de_card_order` 저장값을 읽는다. 저장소 불가·손상·미지 값은 기본값 `latest` 로 방어한다. */
export function readCardOrderMode(): CardOrderMode {
  try {
    const saved = localStorage.getItem(STORAGE_KEYS.cardOrder);
    if (isCardOrderMode(saved)) return saved;
  } catch {
    /* 저장소 사용 불가 → 기본값 */
  }
  return 'latest';
}

/** `de_card_order` 에 현재 모드를 저장한다. */
export function writeCardOrderMode(mode: CardOrderMode): void {
  try {
    localStorage.setItem(STORAGE_KEYS.cardOrder, mode);
  } catch {
    /* 저장소 사용 불가 → 현재 세션만 적용 */
  }
}

/** 다음 모드 — `latest → legacy → unseen → latest` */
export function nextCardOrderMode(mode: CardOrderMode): CardOrderMode {
  const idx = CARD_ORDER_CYCLE.indexOf(mode);
  return CARD_ORDER_CYCLE[(idx + 1) % CARD_ORDER_CYCLE.length];
}

function numericItemId(item: ExpressionItem | undefined, index: number): number {
  const n = Number(getItemId(item, index));
  return Number.isFinite(n) ? n : index + 1;
}

/**
 * 카드 순서 모드별 인덱스 배열을 만든다.
 *   · `latest` — 숫자 ID 내림차순 (EN 143 → 142 → … · JA 302 → 301 → …)
 *   · `legacy` — 숫자 ID 오름차순 (1 → 2 → …)
 *   · `unseen` — 기존 `priorityOrder()` (복습 예정 → 아직 안 본 카드 → 본 카드)
 */
export function buildCardOrder(
  items: ExpressionItem[],
  mode: CardOrderMode,
  seenIds: Iterable<string>,
  leitner: LeitnerMap,
): number[] {
  if (mode === 'unseen') return priorityOrder(items, seenIds, leitner);
  const direction = mode === 'legacy' ? 1 : -1;
  const indices = Array.from({ length: items.length }, (_, i) => i);
  indices.sort((a, b) => {
    const diff = numericItemId(items[a], a) - numericItemId(items[b], b);
    if (diff !== 0) return diff * direction;
    return a - b;
  });
  return indices;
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

/**
 * 3그룹 셔플(PR #46) — 현재 카드 순서(`order`, `items` 인덱스 배열)를 학습 상태로 나눠 그룹마다 셔플한 뒤 이어 붙인다.
 *   · group1 — 아직 안 본 카드 (`!isSeen && !isKnown`)
 *   · group2 — 봤지만 안 외운 카드 (`isSeen && !isKnown`)
 *   · group3 — 외운 카드 (`isKnown` · `!seen && known` 엣지 케이스도 여기)
 * 반환은 `[...shuffle(group1), ...shuffle(group2), ...shuffle(group3)]` 이고 입력 배열은 바꾸지 않는다.
 */
export function buildGroupedShuffleOrder(
  items: ExpressionItem[],
  order: readonly number[],
  isSeen: (id: string) => boolean,
  isKnown: (id: string) => boolean,
): number[] {
  const group1: number[] = [];
  const group2: number[] = [];
  const group3: number[] = [];
  for (const index of order) {
    const id = getItemId(items[index], index);
    if (isKnown(id)) group3.push(index);
    else if (isSeen(id)) group2.push(index);
    else group1.push(index);
  }
  return [...shuffleArray(group1), ...shuffleArray(group2), ...shuffleArray(group3)];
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
