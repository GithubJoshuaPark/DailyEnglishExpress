import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DECK_META, LEITNER_DAYS, STORAGE_KEYS } from '../config/decks';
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
 *   일일 활동 로그: `de_daily_log_v1` (`{ "YYYY-MM-DD": { enSeen, jaSeen, known, quiz } }`)
 *
 *   값 모양:
 *     · seen·known·likes — item.id 문자열 배열 (과거 숫자 인덱스는 item.id 로 이관)
 *     · quiz-history    — 최신순 최대 10개 `{ date, score, total:10, mistakes:[{id,e,k}] }`
 *     · leitner         — `{ [item.id]: { box: 1..4, nextDue: epoch ms } }`
 *     · listen-counts   — `{ [item.id]: number }` 듣기 정상 완료 누적 횟수 (PR #23)
 *
 *   PR #23 — 듣기 완료 기반 3단계 학습 상태:
 *     · 1회 완료 → seen(본 것) 자동 등록 · 5회 이상 완료 → known(알아요) 자동 등록 + Leitner 갱신
 *     · 카드 뒤집기 seen 등록 · 수동 toggleKnown 은 기존대로 유지
 */

export const DAILY_LOG_KEY = STORAGE_KEYS.dailyLog;

/** 듣기 정상 완료 5회에 도달하면 `알아요(known)` 자동 등록 (PR #23) */
export const LISTEN_KNOWN_THRESHOLD = 5;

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
  }
  return out;
}

function bucketTotal(bucket: DailyLogBucket | undefined): number {
  if (!bucket) return 0;
  return (bucket.enSeen || 0) + (bucket.jaSeen || 0) + (bucket.known || 0) + (bucket.quiz || 0);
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
  };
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

  // 1) 두 덱의 퀴즈 기록 날짜 → quiz += 1
  [DECK_META.en.quizKey, DECK_META.ja.quizKey].forEach((key) => {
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

  // 2) 오늘 기준선을 기존 seen/known 배열에서 채운다 (en + ja)
  const todayKey = getLocalDateKey();
  const today = sanitizeDailyBucket(log[todayKey]);
  const enSeen = readArray(DECK_META.en.seenKey).length;
  const jaSeen = readArray(DECK_META.ja.seenKey).length;
  const enKnown = readArray(DECK_META.en.knownKey).length;
  const jaKnown = readArray(DECK_META.ja.knownKey).length;
  if (enSeen + jaSeen + enKnown + jaKnown > 0 && today.enSeen + today.jaSeen + today.known === 0) {
    today.enSeen = enSeen;
    today.jaSeen = jaSeen;
    today.known = enKnown + jaKnown;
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
  /** 퀴즈 결과 저장 — 최신순 최대 10개 · quiz +1 */
  recordQuiz: (score: number, mistakes?: QuizMistake[]) => void;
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
  const backfilledRef = useRef(false);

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

  // 최초 1회 일일 로그 백필 (라이브 initApp → backfillDailyLogIfNeeded)
  useEffect(() => {
    if (backfilledRef.current) return;
    backfilledRef.current = true;
    backfillDailyLogIfNeeded();
    setDailyLog(loadDailyLog());
  }, []);

  const bumpDailyLog = useCallback((field: DailyLogField, delta = 1): void => {
    const key = getLocalDateKey();
    const prev = dailyLogRef.current;
    const bucket = sanitizeDailyBucket(prev[key]);
    bucket[field] = Math.max(0, (bucket[field] || 0) + delta);
    const next: DailyLogMap = { ...prev, [key]: bucket };
    dailyLogRef.current = next;
    writeJson(DAILY_LOG_KEY, next);
    setDailyLog(next);
  }, []);

  const commitProgress = useCallback((next: DeckProgress): void => {
    progressRef.current = next;
    setProgress(next);
  }, []);

  const markSeen = useCallback(
    (id: string): boolean => {
      if (!id) return false;
      const cur = progressRef.current;
      if (cur.seen.includes(id)) return false;
      const next: DeckProgress = { ...cur, seen: [...cur.seen, id] };
      writeJson(DECK_META[cur.deck].seenKey, next.seen);
      commitProgress(next);
      bumpDailyLog(cur.deck === 'ja' ? 'jaSeen' : 'enSeen', 1);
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
      commitProgress({ ...cur, liked: nextLiked });
      return willLike;
    },
    [commitProgress],
  );

  const recordQuiz = useCallback(
    (score: number, mistakes: QuizMistake[] = []): void => {
      const cur = progressRef.current;
      const entry: QuizRecord = {
        date: new Date().toISOString(),
        score,
        total: 10,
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
   * 2) 아직 seen 이 아니면 markSeen — 본 것 등록 + 일일 로그 enSeen/jaSeen +1
   * 3) count >= 5 이고 아직 known 이 아니면 known 자동 등록 + Leitner 갱신 + 일일 로그 known +1
   * 기존 seen/known 데이터와 수동 toggleKnown 은 그대로 보존·동작한다.
   * trackId 가 현재 덱과 다르면(지식맵에서 다른 트랙 재생) 그 트랙의 저장소에 직접 기록한다. */
  const recordListenComplete = useCallback(
    (id: string, trackId?: TrackId): ListenCompleteResult => {
      if (!id) return { count: 0, becameSeen: false, becameKnown: false };
      const cur = progressRef.current;
      const target: TrackId = trackId === 'ja' || trackId === 'en' ? trackId : cur.deck;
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
          bumpDailyLog(target === 'ja' ? 'jaSeen' : 'enSeen', 1);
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

      return { count, becameSeen, becameKnown };
    },
    [bumpDailyLog, commitProgress, markSeen, toggleKnown],
  );

  const getListenCount = useCallback((id: string, trackId?: TrackId): number => {
    if (!id) return 0;
    const cur = progressRef.current;
    const target: TrackId = trackId === 'ja' || trackId === 'en' ? trackId : cur.deck;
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
      lastQuizTotal: lastQuiz && typeof lastQuiz.total === 'number' ? lastQuiz.total : 10,
      today: sanitizeDailyBucket(dailyLog[getLocalDateKey()]),
      currentStreak: computeCurrentStreak(dailyLog),
    };
  }, [effective, items, dailyLog]);

  const isSeen = useCallback((id: string) => seenSet.has(id), [seenSet]);
  const isKnown = useCallback((id: string) => effective.known.has(id), [effective.known]);
  const isLiked = useCallback((id: string) => effective.liked.has(id), [effective.liked]);

  return {
    deck: effective.deck,
    seenIds: effective.seen,
    knownIds: effective.known,
    likedIds: effective.liked,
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
