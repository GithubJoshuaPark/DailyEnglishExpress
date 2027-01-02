import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DECK_META, DECK_ORDER, LEITNER_DAYS, STORAGE_KEYS, isTrackId } from '../config/decks';
import type {
  DailyLogBucket,
  DailyLogField,
  DailyLogMap,
  ExpressionItem,
  LeitnerEntry,
  LeitnerMap,
  ListenCompleteResult,
  ListenCountMap,
  QuizMistake,
  QuizRecord,
  StudyStats,
  TrackId,
} from '../types/express';
import {
  PROGRESS_KEY_DAILY_LOG,
  deckProgressKey,
  hasDailyLogData,
  hasDeckRecordData,
  queueDailyLogRecord,
  queueDeckProgressRecord,
  readMirrorStamp,
  readProgressSnapshot,
} from '../utils/progressCache';
import type { DeckProgressRecord } from '../utils/progressCache';

/**
 * 학습 기록 훅 — 라이브 `js/daily-express-app.js` 의 localStorage 키·값과 100% 호환.
 *
 *   덱별 키 (`DECK_META[deck]`):
 *     · seen     `english-expressions-practice:seen`        / `…:ja:seen`
 *     · known    `english-expressions-practice:known`       / `…:ja:known`
 *     · likes    `english-expressions-practice:en:likes`    / `…:ja:likes`
 *     · quiz     `english-expressions-practice:quiz-history`/ `…:ja:quiz-history`
 *     · leitner  `english-expressions-practice:en:leitner`  / `…:ja:leitner`
 *     · listenCounts `english-expressions-practice:listen-counts` / `…:ja:listen-counts` (PR #23)
 *   일일 활동 로그: `de_daily_log_v1` (`{ "YYYY-MM-DD": { enSeen, jaSeen, known, quiz, zhSeen? } }`)
 *
 *   값 모양:
 *     · seen·known·likes — item.id 문자열 배열 (과거 숫자 인덱스는 item.id 로 이관)
 *     · quiz-history    — 최신순 최대 10개 `{ date, score, total, mistakes:[{id,e,k}] }` (total = 실제 출제 문항 수 · 기본 10)
 *     · leitner         — `{ [item.id]: { box: 1..4, nextDue: epoch ms } }`
 *     · listen-counts   — `{ [item.id]: number }` 듣기 정상 완료 누적 횟수 (PR #23)
 *
 *   PR #23 — 듣기 완료 기반 3단계 학습 상태:
 *     · 1회 완료 → seen(본 것) 자동 등록 · 5회 이상 완료 → known(알아요) 자동 등록 + Leitner 갱신
 *     · 카드 뒤집기 seen 등록 · 수동 toggleKnown 은 기존대로 유지
 *
 *   PR #40 — 학습 진도 전체 IndexedDB 이관(`de_progress_v1`, `src/utils/progressCache.ts`):
 *     · 권위(durable) 저장소는 IndexedDB `de_progress_v1` > store `progress` 의 `deck:en` · `deck:ja` · `dailyLog` 슬라이스.
 *     · localStorage 키는 ① 첫 프레임 동기 렌더(깜빡임 0) ② IDB 불가(프라이빗·차단·타임아웃) 폴백 ③ 기존 스크립트·롤백 호환용
 *       미러로 계속 유지한다(지우지 않음).
 *     · 마운트(덱 전환 포함) 시 IDB 를 비동기로 읽어 하이드레이션 — IDB 에 레코드가 없으면 기존 localStorage 기록을
 *       1회 자동 이전한다. 읽기 완료 전에 들어온 로컬 변경(더티)은 덮어쓰지 않고 합집합·최댓값으로 병합한다.
 *     · 모든 변경은 localStorage 미러 + IDB 쓰기 큐(100ms 디바운스 · pagehide/visibilitychange flush)에 함께 기록한다.
 *     · 공개 API(`UseProgressResult`)는 100% 동일 — 호출부 변경 0.
 */

export const DAILY_LOG_KEY = STORAGE_KEYS.dailyLog;

/** 듣기 정상 완료 5회에 도달하면 `알아요(known)` 자동 등록 (PR #23) */
export const LISTEN_KNOWN_THRESHOLD = 5;

/** P1-12 — 기본 퀴즈 문항 수. 출제 문항이 이보다 적으면 recordQuiz 가 실제 출제 수를 인자로 받아 저장한다. */
export const DEFAULT_QUIZ_TOTAL = 10;

/** PR #48 — 트랙별 `de_daily_log_v1` 의 '본 것' 필드 (zhSeen 은 선택 필드 · 값이 생길 때만 기록) */
export const TRACK_SEEN_FIELD: Record<TrackId, DailyLogField> = {
  en: 'enSeen',
  ja: 'jaSeen',
  zh: 'zhSeen',
};

function readJson(key: string): unknown {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as unknown) : null;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* 저장소 사용 불가·용량 초과 → 메모리 상태만 유지 */
  }
}

function removeKey(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* 무시 */
  }
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function getLocalDateKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function emptyDailyBucket(): DailyLogBucket {
  return { enSeen: 0, jaSeen: 0, known: 0, quiz: 0 };
}

export function sanitizeDailyBucket(bucket: unknown): DailyLogBucket {
  const out = emptyDailyBucket();
  if (bucket && typeof bucket === 'object' && !Array.isArray(bucket)) {
    const rec = bucket as Record<string, unknown>;
    (['enSeen', 'jaSeen', 'known', 'quiz'] as DailyLogField[]).forEach((field) => {
      const v = Number(rec[field]);
      out[field] = Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
    });
    /* PR #48 — zhSeen 은 선택 필드: 값이 있을 때만 채워 기존 `{ enSeen, jaSeen, known, quiz }` 모양을 유지한다 */
    const zh = Number(rec.zhSeen);
    if (Number.isFinite(zh) && zh > 0) out.zhSeen = Math.floor(zh);
  }
  return out;
}

function bucketTotal(bucket: DailyLogBucket | undefined): number {
  if (!bucket) return 0;
  return (bucket.enSeen || 0) + (bucket.jaSeen || 0) + (bucket.zhSeen || 0) + (bucket.known || 0) + (bucket.quiz || 0);
}

function loadDailyLog(): DailyLogMap {
  const out: DailyLogMap = {};
  const parsed = readJson(DAILY_LOG_KEY);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return out;
  Object.entries(parsed as Record<string, unknown>).forEach(([key, value]) => {
    if (/^\d{4}-\d{2}-\d{2}$/.test(key)) out[key] = sanitizeDailyBucket(value);
  });
  return out;
}

/** 라이브 `normalizeIdList()` — 숫자 인덱스는 현재 덱의 item.id 로 이관하고, 문자열은 유효한 id 만 남긴다. */
export function normalizeIdList(
  parsed: unknown,
  items: ExpressionItem[],
): { list: string[]; migrated: boolean } {
  const list: string[] = [];
  const seen = new Set<string>();
  let migrated = false;
  if (!Array.isArray(parsed)) return { list, migrated };
  const validIds = new Set(items.map((it) => it.id));
  for (const value of parsed) {
    let id: string | null = null;
    if (typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < items.length) {
      id = items[value].id;
      migrated = true;
    } else if (typeof value === 'string') {
      const trimmed = value.trim();
      if (trimmed && (items.length === 0 || validIds.has(trimmed))) id = trimmed;
    }
    if (id && !seen.has(id)) {
      seen.add(id);
      list.push(id);
    }
  }
  return { list, migrated };
}

function loadIdList(key: string, items: ExpressionItem[]): string[] {
  const parsed = readJson(key);
  if (!Array.isArray(parsed)) return [];
  const res = normalizeIdList(parsed, items);
  if (res.migrated) writeJson(key, res.list);
  return res.list;
}

function loadLeitner(key: string): LeitnerMap {
  const parsed = readJson(key);
  const out: LeitnerMap = {};
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return out;
  Object.entries(parsed as Record<string, unknown>).forEach(([id, value]) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return;
    const rec = value as Record<string, unknown>;
    const box = Number(rec.box);
    const nextDue = Number(rec.nextDue);
    out[id] = {
      box: Number.isFinite(box) ? Math.max(0, Math.min(4, Math.floor(box))) : 0,
      nextDue: Number.isFinite(nextDue) ? nextDue : 0,
    };
  });
  return out;
}

/** 듣기 완료 횟수 저장소 — `{ [item.id]: number }` 만 남긴다 (PR #23). */
function loadListenCounts(key: string): ListenCountMap {
  const parsed = readJson(key);
  const out: ListenCountMap = {};
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return out;
  Object.entries(parsed as Record<string, unknown>).forEach(([id, value]) => {
    const n = Number(value);
    if (id && Number.isFinite(n) && n > 0) out[id] = Math.floor(n);
  });
  return out;
}

function loadQuizHistory(key: string): QuizRecord[] {
  const parsed = readJson(key);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter((entry): entry is QuizRecord => {
    return !!entry && typeof entry === 'object' && typeof (entry as QuizRecord).date === 'string';
  });
}

function computeCurrentStreak(dailyLog: DailyLogMap): number {
  const active = new Set<string>();
  Object.entries(dailyLog).forEach(([key, bucket]) => {
    if (bucketTotal(bucket) > 0) active.add(key);
  });
  const cursor = new Date();
  cursor.setHours(12, 0, 0, 0);
  if (!active.has(getLocalDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!active.has(getLocalDateKey(cursor))) return 0;
  }
  let streak = 0;
  while (active.has(getLocalDateKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

/** 다른 트랙(지식맵에서 재생 등)을 위한 문자열 id 배열 읽기 — 기존 문자열 id 는 그대로 보존. */
function loadRawIdList(key: string): string[] {
  const parsed = readJson(key);
  const out: string[] = [];
  const seen = new Set<string>();
  if (!Array.isArray(parsed)) return out;
  for (const value of parsed) {
    if (typeof value !== 'string') continue;
    const trimmed = value.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      out.push(trimmed);
    }
  }
  return out;
}

interface DeckProgress {
  deck: TrackId;
  seen: string[];
  known: Set<string>;
  liked: Set<string>;
  leitner: LeitnerMap;
  quizHistory: QuizRecord[];
  listenCounts: ListenCountMap;
  /** 마지막 변경 시각(ms) — IDB 레코드의 updatedAt. localStorage 에서 갓 읽은 값은 0(미상). */
  updatedAt: number;
}

function loadDeckProgress(deck: TrackId, items: ExpressionItem[]): DeckProgress {
  const meta = DECK_META[deck];
  return {
    deck,
    seen: loadIdList(meta.seenKey, items),
    known: new Set(loadIdList(meta.knownKey, items)),
    liked: new Set(loadIdList(meta.likesKey, items)),
    leitner: loadLeitner(meta.leitnerKey),
    quizHistory: loadQuizHistory(meta.quizKey),
    listenCounts: loadListenCounts(meta.listenCountsKey),
    updatedAt: 0,
  };
}

/** P1-4 — 모든 덱의 좋아요 집합을 저장소(localStorage 미러)에서 동기로 읽는다(첫 렌더 0ms). */
function loadAllDeckLikes(): Record<TrackId, Set<string>> {
  const out = {} as Record<TrackId, Set<string>>;
  for (const d of DECK_ORDER) out[d] = new Set(loadIdList(DECK_META[d].likesKey, []));
  return out;
}

/** P1-8 — 모든 덱의 알아요 집합·Leitner 를 localStorage 미러에서 동기로 읽는다(회고 mastered 통계용 단일 스토어). */
function loadAllDeckKnown(): Record<TrackId, Set<string>> {
  const out = {} as Record<TrackId, Set<string>>;
  for (const d of DECK_ORDER) out[d] = new Set(loadIdList(DECK_META[d].knownKey, []));
  return out;
}

function loadAllDeckLeitner(): Record<TrackId, LeitnerMap> {
  const out = {} as Record<TrackId, LeitnerMap>;
  for (const d of DECK_ORDER) out[d] = loadLeitner(DECK_META[d].leitnerKey);
  return out;
}

/** 메모리 진도 → IDB `deck:en` / `deck:ja` 레코드 */
function toDeckRecord(p: DeckProgress): DeckProgressRecord {
  return {
    seen: [...p.seen],
    known: Array.from(p.known),
    likes: Array.from(p.liked),
    leitner: p.leitner,
    quizHistory: p.quizHistory,
    listenCounts: p.listenCounts,
    updatedAt: p.updatedAt,
  };
}

/** IDB 레코드 → 메모리 진도 (현재 덱 items 로 id 정규화 · 다른 덱은 빈 items 로 문자열 id 보존) */
function fromDeckRecord(deck: TrackId, rec: DeckProgressRecord, items: ExpressionItem[]): DeckProgress {
  return {
    deck,
    seen: normalizeIdList(rec.seen, items).list,
    known: new Set(normalizeIdList(rec.known, items).list),
    liked: new Set(normalizeIdList(rec.likes, items).list),
    leitner: rec.leitner,
    quizHistory: rec.quizHistory,
    listenCounts: rec.listenCounts,
    updatedAt: rec.updatedAt,
  };
}

function unionIdLists(a: string[], b: string[]): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const id of [...a, ...b]) {
    if (id && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

function mergeQuizHistories(a: QuizRecord[], b: QuizRecord[]): QuizRecord[] {
  const map = new Map<string, QuizRecord>();
  for (const rec of [...a, ...b]) {
    if (!rec || typeof rec.date !== 'string') continue;
    const key = `${rec.date}|${rec.score}`;
    if (!map.has(key)) map.set(key, rec);
  }
  return Array.from(map.values())
    .sort((x, y) => (x.date < y.date ? 1 : x.date > y.date ? -1 : 0))
    .slice(0, 10);
}

/** 읽기 완료 전에 들어온 로컬 변경(더티)과 IDB 레코드를 데이터 손실 없이 합친다(합집합 · 항목별 최댓값). */
function mergeDeckProgress(mem: DeckProgress, rec: DeckProgressRecord, items: ExpressionItem[]): DeckProgress {
  const remote = fromDeckRecord(mem.deck, rec, items);
  const known = new Set<string>([...mem.known, ...remote.known]);
  const liked = new Set<string>([...mem.liked, ...remote.liked]);
  const leitner: LeitnerMap = { ...remote.leitner, ...mem.leitner };
  const listenCounts: ListenCountMap = { ...remote.listenCounts };
  Object.entries(mem.listenCounts).forEach(([id, n]) => {
    listenCounts[id] = Math.max(listenCounts[id] || 0, n || 0);
  });
  return {
    deck: mem.deck,
    seen: unionIdLists(mem.seen, remote.seen),
    known,
    liked,
    leitner,
    quizHistory: mergeQuizHistories(mem.quizHistory, remote.quizHistory),
    listenCounts,
    updatedAt: Math.max(mem.updatedAt, remote.updatedAt, Date.now()),
  };
}

function mergeDailyLogMaps(mem: DailyLogMap, remote: DailyLogMap): DailyLogMap {
  const out: DailyLogMap = {};
  Object.entries(remote).forEach(([k, b]) => {
    out[k] = { ...b };
  });
  Object.entries(mem).forEach(([k, b]) => {
    const rb = out[k];
    if (!rb) {
      out[k] = { ...b };
      return;
    }
    const merged: DailyLogBucket = {
      enSeen: Math.max(rb.enSeen || 0, b.enSeen || 0),
      jaSeen: Math.max(rb.jaSeen || 0, b.jaSeen || 0),
      known: Math.max(rb.known || 0, b.known || 0),
      quiz: Math.max(rb.quiz || 0, b.quiz || 0),
    };
    /* PR #48 — zhSeen 은 선택 필드: 병합 값이 있을 때만 유지 */
    const zhSeen = Math.max(rb.zhSeen || 0, b.zhSeen || 0);
    if (zhSeen > 0) merged.zhSeen = zhSeen;
    out[k] = merged;
  });
  return out;
}

/** 하이드레이션 결과를 기존 localStorage 미러 키들에 그대로 반영한다(0-flash 첫 렌더 · 폴백 · 레거시 호환). */
function mirrorDeckProgressToLocalStorage(p: DeckProgress): void {
  const meta = DECK_META[p.deck];
  writeJson(meta.seenKey, p.seen);
  writeJson(meta.knownKey, Array.from(p.known));
  writeJson(meta.likesKey, Array.from(p.liked));
  writeJson(meta.leitnerKey, p.leitner);
  writeJson(meta.quizKey, p.quizHistory);
  writeJson(meta.listenCountsKey, p.listenCounts);
}

/** 라이브 `backfillDailyLogIfNeeded()` — 로그가 없는 기기에만 과거 퀴즈·오늘 기준선을 채운다. */
function backfillDailyLogIfNeeded(): void {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem(DAILY_LOG_KEY);
  } catch {
    raw = null;
  }
  if (raw !== null) return;

  const log: DailyLogMap = {};
  const readArray = (key: string): unknown[] => {
    const parsed = readJson(key);
    return Array.isArray(parsed) ? parsed : [];
  };

  // 1) 모든 트랙의 퀴즈 기록 날짜 → quiz += 1
  DECK_ORDER.map((deck) => DECK_META[deck].quizKey).forEach((key) => {
    readArray(key).forEach((entry) => {
      if (!entry || typeof entry !== 'object') return;
      const dateStr = (entry as { date?: unknown }).date;
      if (typeof dateStr !== 'string') return;
      const d = new Date(dateStr);
      if (Number.isNaN(d.getTime())) return;
      const dateKey = getLocalDateKey(d);
      const bucket = sanitizeDailyBucket(log[dateKey]);
      bucket.quiz += 1;
      log[dateKey] = bucket;
    });
  });

  // 2) 오늘 기준선을 기존 seen/known 배열에서 채운다 (en + ja + zh)
  const todayKey = getLocalDateKey();
  const today = sanitizeDailyBucket(log[todayKey]);
  const enSeen = readArray(DECK_META.en.seenKey).length;
  const jaSeen = readArray(DECK_META.ja.seenKey).length;
  const zhSeen = readArray(DECK_META.zh.seenKey).length;
  const enKnown = readArray(DECK_META.en.knownKey).length;
  const jaKnown = readArray(DECK_META.ja.knownKey).length;
  const zhKnown = readArray(DECK_META.zh.knownKey).length;
  const todaySeen = today.enSeen + today.jaSeen + (today.zhSeen || 0);
  if (enSeen + jaSeen + zhSeen + enKnown + jaKnown + zhKnown > 0 && todaySeen + today.known === 0) {
    today.enSeen = enSeen;
    today.jaSeen = jaSeen;
    /* PR #48 — zhSeen 은 값이 있을 때만 기록(하위 호환 기록 모양 유지) */
    if (zhSeen > 0) today.zhSeen = zhSeen;
    today.known = enKnown + jaKnown + zhKnown;
    log[todayKey] = today;
  }
  writeJson(DAILY_LOG_KEY, log);
}

function nextLeitnerEntry(prev: LeitnerEntry | undefined, isKnown: boolean, now: number): LeitnerEntry {
  const curBox = prev && typeof prev.box === 'number' ? prev.box : 0;
  if (isKnown) {
    const nextBox = curBox === 0 ? 1 : Math.min(4, curBox + 1);
    const days = LEITNER_DAYS[nextBox] ?? 1;
    return { box: nextBox, nextDue: now + days * 86400000 };
  }
  return { box: 1, nextDue: now };
}

export interface UseProgressResult {
  deck: TrackId;
  seenIds: string[];
  knownIds: Set<string>;
  likedIds: Set<string>;
  /** P1-4 — 덱별 좋아요 집합(현재 덱은 effective.liked · 타 덱은 하이드레이션/토글 파생) — 찾아보기 라벨·필터·하트 표시 공용 */
  likesByDeck: Record<TrackId, Set<string>>;
  /** P1-8 — 덱별 알아요 집합(현재 덱은 effective.known · 타 덱은 하이드레이션/듣기 파생) — 회고 mastered 통계가 단일 스토어로 읽는다 */
  knownByDeck: Record<TrackId, Set<string>>;
  /** P1-8 — 덱별 Leitner 맵(현재 덱은 effective.leitner · 타 덱은 하이드레이션/듣기 파생) — 회고 mastered 통계 공용 */
  leitnerByDeck: Record<TrackId, LeitnerMap>;
  leitner: LeitnerMap;
  quizHistory: QuizRecord[];
  listenCounts: ListenCountMap;
  dailyLog: DailyLogMap;
  stats: StudyStats;
  isSeen: (id: string) => boolean;
  isKnown: (id: string) => boolean;
  isLiked: (id: string) => boolean;
  /** 본 기록 추가 (이미 있으면 아무 일도 하지 않는다) → 새로 추가했는지 */
  markSeen: (id: string) => boolean;
  /** 알아요 토글 → 토글 후 값(true=알아요). 알아요로 바뀌면 known +1 · Leitner 갱신 */
  toggleKnown: (id: string) => boolean;
  /** 좋아요 토글 → 토글 후 값 */
  toggleLike: (id: string) => boolean;
  /** Leitner 복습 상태 갱신 (라이브 recordLeitner 와 동일) */
  recordLeitner: (id: string, isKnown: boolean) => void;
  /** 퀴즈 결과 저장 — 최신순 최대 10개 · quiz +1 · total 은 실제 출제 문항 수(P1-12 · 생략 시 10) */
  recordQuiz: (score: number, mistakes?: QuizMistake[], total?: number) => void;
  /** 일일 활동 로그 증감 */
  bumpDailyLog: (field: DailyLogField, delta?: number) => void;
  /** 현재 덱의 본 기록 초기화 (라이브 resetSeen 과 동일: 키 삭제) */
  resetSeen: () => void;
  /** 듣기 완료 횟수 조회 (trackId 미지정 시 현재 덱) — PR #23 */
  getListenCount: (id: string, trackId?: TrackId) => number;
  /** 듣기 정상 완료 1회 기록 — counts+1 → 미등록이면 seen · 5회 이상이면 known+Leitner (PR #23) */
  recordListenComplete: (id: string, trackId?: TrackId) => ListenCompleteResult;
}

export function useProgress(deck: TrackId, items: ExpressionItem[]): UseProgressResult {
  const [progress, setProgress] = useState<DeckProgress>(() => loadDeckProgress(deck, items));
  const [dailyLog, setDailyLog] = useState<DailyLogMap>(() => loadDailyLog());
  const dailyLogRef = useRef(dailyLog);
  dailyLogRef.current = dailyLog;
  /** P1-4 — 타 덱 좋아요 파생 상태(localStorage 스냅샷이 아닌 반응형 상태로 찾아보기에 공급). */
  const [deckLikes, setDeckLikes] = useState<Record<TrackId, Set<string>>>(() => loadAllDeckLikes());
  /** P1-8 — 타 덱 알아요·Leitner 파생 상태(회고 mastered 통계를 반응형 단일 스토어로 공급). */
  const [deckKnown, setDeckKnown] = useState<Record<TrackId, Set<string>>>(() => loadAllDeckKnown());
  const [deckLeitner, setDeckLeitner] = useState<Record<TrackId, LeitnerMap>>(() => loadAllDeckLeitner());
  const backfilledRef = useRef(false);
  const deckRef = useRef(deck);
  deckRef.current = deck;
  /** 읽기 완료 전에 로컬 변경된 덱 — IDB 레코드를 덮어쓰지 않고 병합한다. */
  const dirtyDecksRef = useRef<Set<TrackId>>(new Set());
  const dailyLogDirtyRef = useRef(false);
  const hydrateSeqRef = useRef(0);
  const dailyHydrateSeqRef = useRef(0);

  // 덱·표현 목록이 바뀌면 라이브 applyExpressionsItems() 처럼 저장소에서 다시 읽는다.
  useEffect(() => {
    setProgress(loadDeckProgress(deck, items));
  }, [deck, items]);

  // 덱 전환 직후 한 프레임도 이전 덱 기록을 보여 주지 않는다.
  const effective = useMemo(
    () => (progress.deck === deck ? progress : loadDeckProgress(deck, items)),
    [progress, deck, items],
  );
  const progressRef = useRef(effective);
  progressRef.current = effective;

  // PR #40 — IndexedDB `de_progress_v1` 하이드레이션(+ 기존 localStorage 기록 1회 자동 이전).
  //  · IDB 에 슬라이스 레코드가 있으면 채택하고 localStorage 미러를 맞춘다(첫 프레임은 동기 localStorage 라 깜빡임 0).
  //  · IDB 가 비어 있으면 지금 메모리(=localStorage) 상태를 IDB 로 1회 이전 기록한다.
  //  · 읽기가 끝나기 전에 들어온 로컬 변경(더티)은 덮어쓰지 않고 합집합·최댓값으로 병합한다.
  //  · 다른 덱 슬라이스도 함께 맞춘다 — 지식맵 듣기(getListenCount · recordListenComplete 의 다른 트랙)가 localStorage 미러를 읽는다.
  useEffect(() => {
    const seq = ++hydrateSeqRef.current;
    const targetDeck = deck;
    const targetItems = items;
    void (async () => {
      const snap = await readProgressSnapshot();
      if (seq !== hydrateSeqRef.current || !snap) return;
      const now = Date.now();
      const nextDeckLikes: Record<TrackId, Set<string>> = {} as Record<TrackId, Set<string>>;
      const nextDeckKnown: Record<TrackId, Set<string>> = {} as Record<TrackId, Set<string>>;
      const nextDeckLeitner: Record<TrackId, LeitnerMap> = {} as Record<TrackId, LeitnerMap>;
      (DECK_ORDER as readonly TrackId[]).forEach((d) => {
        const isCurrent = d === targetDeck;
        const rec = snap.decks[d] ?? null;
        const normItems = isCurrent ? targetItems : [];
        const mem =
          isCurrent && progressRef.current.deck === d
            ? progressRef.current
            : loadDeckProgress(d, normItems);
        /* P1-9 — 이번 세션의 미변경 로컬 변경(dirty) 또는 강제 종료로 flush 되지 못한 미러(지문 > IDB updatedAt)도 dirty 로 본다 */
        const dirty =
          dirtyDecksRef.current.has(d) || readMirrorStamp(deckProgressKey(d)) > (rec?.updatedAt ?? 0);
        let next: DeckProgress;
        let persist = false;
        if (hasDeckRecordData(rec)) {
          if (dirty) {
            next = mergeDeckProgress(mem, rec as DeckProgressRecord, normItems);
            persist = true;
          } else {
            next = fromDeckRecord(d, rec as DeckProgressRecord, normItems);
          }
        } else if (hasDeckRecordData(toDeckRecord(mem))) {
          // IDB 비어 있음 → 기존 localStorage 기록 1회 자동 이전
          next = { ...mem, updatedAt: now };
          persist = true;
        } else {
          // 양쪽 모두 빈 슬라이스 — 레코드가 아예 없으면 빈 레코드로 이전 완료 표시만 남긴다.
          next = { ...mem, updatedAt: mem.updatedAt || now };
          persist = rec === null;
        }
        mirrorDeckProgressToLocalStorage(next);
        nextDeckLikes[d] = next.liked;
        nextDeckKnown[d] = next.known;
        nextDeckLeitner[d] = next.leitner;
        dirtyDecksRef.current.delete(d);
        if (persist) queueDeckProgressRecord(d, toDeckRecord(next));
        if (isCurrent && seq === hydrateSeqRef.current && deckRef.current === d) {
          progressRef.current = next;
          setProgress(next);
        }
      });
      /* P1-4 — 하이드레이션으로 갱신된 모든 덱의 좋아요를 파생 상태에 반영 */
      setDeckLikes(nextDeckLikes);
      /* P1-8 — 같은 하이드레이션 결과로 알아요·Leitner 파생 상태도 함께 갱신 */
      setDeckKnown(nextDeckKnown);
      setDeckLeitner(nextDeckLeitner);
    })();
  }, [deck, items]);


  // 최초 1회 일일 로그 백필 (라이브 initApp → backfillDailyLogIfNeeded)
  useEffect(() => {
    if (backfilledRef.current) return;
    backfilledRef.current = true;
    backfillDailyLogIfNeeded();
    const loaded = loadDailyLog();
    dailyLogRef.current = loaded;
    setDailyLog(loaded);
  }, []);

  // PR #40 — 일일 로그 슬라이스(`dailyLog`) IndexedDB 하이드레이션(+ 1회 자동 이전).
  useEffect(() => {
    const seq = ++dailyHydrateSeqRef.current;
    void (async () => {
      const snap = await readProgressSnapshot();
      if (seq !== dailyHydrateSeqRef.current || !snap) return;
      const rec = snap.dailyLog;
      const mem = dailyLogRef.current;
      const now = Date.now();
      /* P1-9 — 미러(로컬 변경)가 IDB 레코드보다 새로우면 채택하지 않고 병합한다 */
      const mirrorNewer = readMirrorStamp(PROGRESS_KEY_DAILY_LOG) > (rec?.updatedAt ?? 0);
      if (rec && hasDailyLogData(rec.log)) {
        if (dailyLogDirtyRef.current || mirrorNewer) {
          const merged = mergeDailyLogMaps(mem, rec.log);
          dailyLogRef.current = merged;
          writeJson(DAILY_LOG_KEY, merged);
          queueDailyLogRecord({ log: merged, updatedAt: Math.max(rec.updatedAt, now) });
          setDailyLog(merged);
        } else {
          dailyLogRef.current = rec.log;
          writeJson(DAILY_LOG_KEY, rec.log);
          setDailyLog(rec.log);
        }
      } else if (hasDailyLogData(mem) || !rec) {
        // IDB 가 비어 있음 → 기존 localStorage 로그 1회 자동 이전(빈 로그면 이전 완료 표시)
        queueDailyLogRecord({ log: mem, updatedAt: now });
      }
      dailyLogDirtyRef.current = false;
    })();
  }, []);

  const bumpDailyLog = useCallback((field: DailyLogField, delta = 1): void => {
    const key = getLocalDateKey();
    const prev = dailyLogRef.current;
    const bucket = sanitizeDailyBucket(prev[key]);
    bucket[field] = Math.max(0, (bucket[field] || 0) + delta);
    const next: DailyLogMap = { ...prev, [key]: bucket };
    dailyLogRef.current = next;
    writeJson(DAILY_LOG_KEY, next);
    dailyLogDirtyRef.current = true;
    queueDailyLogRecord({ log: next, updatedAt: Date.now() });
    setDailyLog(next);
  }, []);

  /** 모든 덱 변경을 localStorage 미러 + IndexedDB `de_progress_v1`(100ms 디바운스)에 함께 기록한다. */
  const commitProgress = useCallback((next: DeckProgress): void => {
    const stamped: DeckProgress = { ...next, updatedAt: Date.now() };
    dirtyDecksRef.current.add(stamped.deck);
    queueDeckProgressRecord(stamped.deck, toDeckRecord(stamped));
    progressRef.current = stamped;
    setProgress(stamped);
  }, []);

  const markSeen = useCallback(
    (id: string): boolean => {
      if (!id) return false;
      const cur = progressRef.current;
      if (cur.seen.includes(id)) return false;
      const next: DeckProgress = { ...cur, seen: [...cur.seen, id] };
      writeJson(DECK_META[cur.deck].seenKey, next.seen);
      commitProgress(next);
      bumpDailyLog(TRACK_SEEN_FIELD[cur.deck], 1);
      return true;
    },
    [bumpDailyLog, commitProgress],
  );

  const recordLeitner = useCallback(
    (id: string, isKnown: boolean): void => {
      if (!id) return;
      const cur = progressRef.current;
      const now = Date.now();
      const nextMap: LeitnerMap = {
        ...cur.leitner,
        [id]: nextLeitnerEntry(cur.leitner[id], isKnown, now),
      };
      writeJson(DECK_META[cur.deck].leitnerKey, nextMap);
      commitProgress({ ...cur, leitner: nextMap });
    },
    [commitProgress],
  );

  const toggleKnown = useCallback(
    (id: string): boolean => {
      if (!id) return false;
      const cur = progressRef.current;
      const willKnow = !cur.known.has(id);
      const nextKnown = new Set(cur.known);
      if (willKnow) nextKnown.add(id);
      else nextKnown.delete(id);

      const now = Date.now();
      const nextLeitnerMap: LeitnerMap = {
        ...cur.leitner,
        [id]: nextLeitnerEntry(cur.leitner[id], willKnow, now),
      };
      const next: DeckProgress = { ...cur, known: nextKnown, leitner: nextLeitnerMap };
      const deckMeta = DECK_META[cur.deck];
      writeJson(deckMeta.knownKey, Array.from(nextKnown));
      writeJson(deckMeta.leitnerKey, nextLeitnerMap);
      commitProgress(next);
      if (willKnow) bumpDailyLog('known', 1);
      return willKnow;
    },
    [bumpDailyLog, commitProgress],
  );

  const toggleLike = useCallback(
    (id: string): boolean => {
      if (!id) return false;
      const cur = progressRef.current;
      const willLike = !cur.liked.has(id);
      const nextLiked = new Set(cur.liked);
      if (willLike) nextLiked.add(id);
      else nextLiked.delete(id);
      writeJson(DECK_META[cur.deck].likesKey, Array.from(nextLiked));
      setDeckLikes((prev) => ({ ...prev, [cur.deck]: nextLiked }));
      commitProgress({ ...cur, liked: nextLiked });
      return willLike;
    },
    [commitProgress],
  );

  const recordQuiz = useCallback(
    (score: number, mistakes: QuizMistake[] = [], total: number = DEFAULT_QUIZ_TOTAL): void => {
      const cur = progressRef.current;
      /* P1-12 — QUIZ_TOTAL=10 하드코딩 대신 실제 출제 문항 수(quiz.indices.length)를 저장한다. */
      const safeTotal =
        Number.isFinite(Number(total)) && Number(total) > 0 ? Math.floor(Number(total)) : DEFAULT_QUIZ_TOTAL;
      const entry: QuizRecord = {
        date: new Date().toISOString(),
        score,
        total: safeTotal,
        mistakes: (mistakes || []).map((m) => ({ id: m.id || '', e: m.e, k: m.k })),
      };
      const nextHistory = [entry, ...cur.quizHistory].slice(0, 10);
      writeJson(DECK_META[cur.deck].quizKey, nextHistory);
      commitProgress({ ...cur, quizHistory: nextHistory });
      bumpDailyLog('quiz', 1);
    },
    [bumpDailyLog, commitProgress],
  );

  const resetSeen = useCallback((): void => {
    const cur = progressRef.current;
    removeKey(DECK_META[cur.deck].seenKey);
    commitProgress({ ...cur, seen: [] });
  }, [commitProgress]);

  /* ── PR #23 — 듣기 완료 기반 3단계 학습 상태 ──
   * 1) listen-counts[id] += 1 저장
   * 2) 아직 seen 이 아니면 markSeen — 본 것 등록 + 일일 로그 enSeen/jaSeen/zhSeen +1
   * 3) count >= 5 이고 아직 known 이 아니면 known 자동 등록 + Leitner 갱신 + 일일 로그 known +1
   * 기존 seen/known 데이터와 수동 toggleKnown 은 그대로 보존·동작한다.
   * trackId 가 현재 덱과 다르면(지식맵에서 다른 트랙 재생) 그 트랙의 저장소에 직접 기록한다. */
  const recordListenComplete = useCallback(
    (id: string, trackId?: TrackId): ListenCompleteResult => {
      if (!id) return { count: 0, becameSeen: false, becameKnown: false };
      const cur = progressRef.current;
      const target: TrackId = isTrackId(trackId) ? trackId : cur.deck;
      const meta = DECK_META[target];
      const isCurrent = target === cur.deck;

      const counts: ListenCountMap = isCurrent ? { ...cur.listenCounts } : loadListenCounts(meta.listenCountsKey);
      const count = Math.max(0, Math.floor(Number(counts[id]) || 0)) + 1;
      counts[id] = count;
      writeJson(meta.listenCountsKey, counts);
      if (isCurrent) commitProgress({ ...cur, listenCounts: counts });

      let becameSeen = false;
      if (isCurrent) {
        if (!progressRef.current.seen.includes(id)) becameSeen = markSeen(id);
      } else {
        const seenList = loadRawIdList(meta.seenKey);
        if (!seenList.includes(id)) {
          writeJson(meta.seenKey, [...seenList, id]);
          bumpDailyLog(TRACK_SEEN_FIELD[target], 1);
          becameSeen = true;
        }
      }

      let becameKnown = false;
      if (count >= LISTEN_KNOWN_THRESHOLD) {
        if (isCurrent) {
          if (!progressRef.current.known.has(id)) becameKnown = toggleKnown(id);
        } else {
          const knownList = loadRawIdList(meta.knownKey);
          if (!knownList.includes(id)) {
            writeJson(meta.knownKey, [...knownList, id]);
            const now = Date.now();
            const nextLeitnerMap: LeitnerMap = loadLeitner(meta.leitnerKey);
            nextLeitnerMap[id] = nextLeitnerEntry(nextLeitnerMap[id], true, now);
            writeJson(meta.leitnerKey, nextLeitnerMap);
            bumpDailyLog('known', 1);
            becameKnown = true;
          }
        }
      }

      /* PR #40 — 다른 트랙 저장소에 직접 쓴 경우에도 그 트랙의 IDB 슬라이스를 미러(localStorage) 전체 기준으로 갱신한다. */
      if (!isCurrent) {
        const synced: DeckProgress = { ...loadDeckProgress(target, []), updatedAt: Date.now() };
        dirtyDecksRef.current.add(target);
        queueDeckProgressRecord(target, toDeckRecord(synced));
        /* P1-8 — 타 트랙 듣기 완료로 바뀐 좋아요·알아요·Leitner 를 파생 상태에도 즉시 반영 */
        setDeckLikes((prev) => ({ ...prev, [target]: synced.liked }));
        setDeckKnown((prev) => ({ ...prev, [target]: synced.known }));
        setDeckLeitner((prev) => ({ ...prev, [target]: synced.leitner }));
      }

      return { count, becameSeen, becameKnown };
    },
    [bumpDailyLog, commitProgress, markSeen, toggleKnown],
  );

  const getListenCount = useCallback((id: string, trackId?: TrackId): number => {
    if (!id) return 0;
    const cur = progressRef.current;
    const target: TrackId = isTrackId(trackId) ? trackId : cur.deck;
    if (target === cur.deck) return Math.max(0, Math.floor(Number(cur.listenCounts[id]) || 0));
    const map = loadListenCounts(DECK_META[target].listenCountsKey);
    return Math.max(0, Math.floor(Number(map[id]) || 0));
  }, []);

  // 리렌더마다 Set 참조가 바뀌지 않도록 effective 기준으로 메모한다.
  const seenSet = useMemo(() => new Set(effective.seen), [effective.seen]);

  const stats = useMemo<StudyStats>(() => {
    const now = Date.now();
    let due = 0;
    for (const item of items) {
      const entry = effective.leitner[item.id];
      if (entry && typeof entry.nextDue === 'number' && entry.nextDue <= now) due += 1;
    }
    const lastQuiz = effective.quizHistory[0] ?? null;
    return {
      total: items.length,
      seen: effective.seen.length,
      known: effective.known.size,
      liked: effective.liked.size,
      due,
      quizCount: effective.quizHistory.length,
      lastQuizScore: lastQuiz && typeof lastQuiz.score === 'number' ? lastQuiz.score : null,
      lastQuizTotal: lastQuiz && typeof lastQuiz.total === 'number' ? lastQuiz.total : DEFAULT_QUIZ_TOTAL,
      today: sanitizeDailyBucket(dailyLog[getLocalDateKey()]),
      currentStreak: computeCurrentStreak(dailyLog),
    };
  }, [effective, items, dailyLog]);

  const isSeen = useCallback((id: string) => seenSet.has(id), [seenSet]);
  const isKnown = useCallback((id: string) => effective.known.has(id), [effective.known]);
  const isLiked = useCallback((id: string) => effective.liked.has(id), [effective.liked]);

  /* P1-4 — 현재 덱은 authoritative effective.liked, 다른 덱은 하이드레이션/토글 상태에서 파생 */
  const likesByDeck = useMemo<Record<TrackId, Set<string>>>(
    () => ({ ...deckLikes, [effective.deck]: effective.liked }),
    [deckLikes, effective.deck, effective.liked],
  );

  /* P1-8 — 알아요·Leitner 도 같은 규칙(현재 덱 authoritative effective · 타 덱 하이드레이션 파생) */
  const knownByDeck = useMemo<Record<TrackId, Set<string>>>(
    () => ({ ...deckKnown, [effective.deck]: effective.known }),
    [deckKnown, effective.deck, effective.known],
  );
  const leitnerByDeck = useMemo<Record<TrackId, LeitnerMap>>(
    () => ({ ...deckLeitner, [effective.deck]: effective.leitner }),
    [deckLeitner, effective.deck, effective.leitner],
  );

  return {
    deck: effective.deck,
    seenIds: effective.seen,
    knownIds: effective.known,
    likedIds: effective.liked,
    likesByDeck,
    knownByDeck,
    leitnerByDeck,
    leitner: effective.leitner,
    quizHistory: effective.quizHistory,
    listenCounts: effective.listenCounts,
    dailyLog,
    stats,
    isSeen,
    isKnown,
    isLiked,
    markSeen,
    toggleKnown,
    toggleLike,
    recordLeitner,
    recordQuiz,
    bumpDailyLog,
    resetSeen,
    getListenCount,
    recordListenComplete,
  };
}
