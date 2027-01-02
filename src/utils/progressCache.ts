import type {
  DailyLogBucket,
  DailyLogField,
  DailyLogMap,
  LeitnerMap,
  ListenCountMap,
  QuizRecord,
  TrackId,
} from '../types/express';

/**
 * 학습 진도 IndexedDB 저장소 (PR #40)
 *
 *   · 전용 IndexedDB `de_progress_v1` — 카탈로그 `de_catalog_cache_v1` · 오디오 `de_audio_cache_v2` ·
 *     세션 `de_session_state_v1` 과 분리된 DB. object store `progress` (out-of-line key).
 *   · 레코드 키 — 학습 진도 논리 슬라이스와 1:1
 *       `deck:en` · `deck:ja` · `deck:zh` → `{ seen: string[]; known: string[]; likes: string[]; leitner: LeitnerMap;
 *                                  quizHistory: QuizRecord[]; listenCounts: ListenCountMap; updatedAt: number }`
 *       `dailyLog`           → `{ log: DailyLogMap; updatedAt: number }`
 *   · 권위(durable) 저장소는 IndexedDB `de_progress_v1` 이다. 기존 `localStorage` 키
 *     (`english-expressions-practice:*` · `de_daily_log_v1`)는 ① 첫 프레임 동기 렌더(깜빡임 0)
 *     ② IDB 사용 불가(프라이빗 브라우징·차단·타임아웃) 시 폴백 ③ 기존 스크립트·롤백 호환을 위해
 *     미러로 계속 유지한다(지우지 않는다).
 *   · 쓰기는 100ms 디바운스로 슬라이스별 최신 값 하나만 모아 한 트랜잭션으로 기록하고,
 *     `pagehide` · `visibilitychange(hidden)` 에서 즉시 flush 한다.
 *   · P1-9 — ① 모든 IDB 읽기·쓰기를 단일 프로미스 큐(`serializeIdbOp`)로 직렬화해 flush·하이드레이션 읽기 경합을 막고,
 *     ② 쓰기 큐에 넣는 순간 localStorage 미러의 `updatedAt` 지문(`de_progress_mirror_ts_v1`)을 동기로 남겨
 *     강제 종료로 flush 되지 못한 변경을 다음 로드의 하이드레이션이 IDB 구레코드로 되돌리지 않게 한다
 *     (`readMirrorStamp(key) > rec.updatedAt` 이면 더티로 보고 합집합·최댓값 병합 후 다시 기록).
 *   · 어떤 실패(손상된 값 · 저장소 차단 · 용량 초과)에서도 예외를 던지지 않는다
 *     (읽기 null · 쓰기 false → 호출자 `useProgress` 는 localStorage 미러로 계속 동작).
 */

export const PROGRESS_DB_NAME = 'de_progress_v1';
export const PROGRESS_STORE_NAME = 'progress';
export const PROGRESS_KEY_DECK_EN = 'deck:en';
export const PROGRESS_KEY_DECK_JA = 'deck:ja';
/** PR #48 — 3트랙 코어 확장: 중국어 덱 진도 슬라이스 */
export const PROGRESS_KEY_DECK_ZH = 'deck:zh';
export const PROGRESS_KEY_DAILY_LOG = 'dailyLog';
/** P1-9 — localStorage 미러(동기 쓰기)가 IDB 보다 새것인지 판단하는 슬라이스별 updatedAt 지문 키. */
export const PROGRESS_MIRROR_STAMP_KEY = 'de_progress_mirror_ts_v1';

const IDB_OPEN_TIMEOUT_MS = 1500;
const WRITE_DEBOUNCE_MS = 100;

const DECK_KEYS: Record<TrackId, string> = {
  en: PROGRESS_KEY_DECK_EN,
  ja: PROGRESS_KEY_DECK_JA,
  zh: PROGRESS_KEY_DECK_ZH,
};

/** P1-9 — 덱 슬라이스 IDB 키(`deck:en`·`deck:ja`·`deck:zh`) — 미러 지문 조회에 같은 키를 쓴다. */
export function deckProgressKey(deck: TrackId): string {
  return DECK_KEYS[deck];
}

export interface DeckProgressRecord {
  seen: string[];
  known: string[];
  likes: string[];
  leitner: LeitnerMap;
  quizHistory: QuizRecord[];
  listenCounts: ListenCountMap;
  updatedAt: number;
}

export interface DailyLogRecord {
  log: DailyLogMap;
  updatedAt: number;
}

export interface ProgressSnapshot {
  decks: Partial<Record<TrackId, DeckProgressRecord>>;
  dailyLog: DailyLogRecord | null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toUpdatedAt(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function sanitizeIdList(raw: unknown): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  if (!Array.isArray(raw)) return out;
  for (const value of raw) {
    if (typeof value !== 'string') continue;
    const trimmed = value.trim();
    if (trimmed && !seen.has(trimmed)) {
      seen.add(trimmed);
      out.push(trimmed);
    }
  }
  return out;
}

function sanitizeLeitner(raw: unknown): LeitnerMap {
  const out: LeitnerMap = {};
  if (!isRecord(raw)) return out;
  for (const [id, value] of Object.entries(raw)) {
    if (!isRecord(value)) continue;
    const box = Number(value.box);
    const nextDue = Number(value.nextDue);
    out[id] = {
      box: Number.isFinite(box) ? Math.max(0, Math.min(4, Math.floor(box))) : 0,
      nextDue: Number.isFinite(nextDue) ? nextDue : 0,
    };
  }
  return out;
}

function sanitizeQuizHistory(raw: unknown): QuizRecord[] {
  if (!Array.isArray(raw)) return [];
  const out: QuizRecord[] = [];
  for (const entry of raw) {
    if (!isRecord(entry) || typeof entry.date !== 'string') continue;
    const score = Number(entry.score);
    const total = Number(entry.total);
    const mistakes = Array.isArray(entry.mistakes)
      ? entry.mistakes.filter(isRecord).map((m) => ({
          id: typeof m.id === 'string' ? m.id : String(m.id ?? ''),
          e: typeof m.e === 'string' ? m.e : String(m.e ?? ''),
          k: typeof m.k === 'string' ? m.k : String(m.k ?? ''),
        }))
      : [];
    out.push({
      date: entry.date,
      score: Number.isFinite(score) ? score : 0,
      total: Number.isFinite(total) ? total : 10,
      mistakes,
    });
    if (out.length >= 10) break;
  }
  return out;
}

function sanitizeListenCounts(raw: unknown): ListenCountMap {
  const out: ListenCountMap = {};
  if (!isRecord(raw)) return out;
  for (const [id, value] of Object.entries(raw)) {
    const n = Number(value);
    if (id && Number.isFinite(n) && n > 0) out[id] = Math.floor(n);
  }
  return out;
}

function sanitizeDailyBucket(raw: unknown): DailyLogBucket {
  const out: DailyLogBucket = { enSeen: 0, jaSeen: 0, known: 0, quiz: 0 };
  if (!isRecord(raw)) return out;
  (['enSeen', 'jaSeen', 'known', 'quiz'] as DailyLogField[]).forEach((field) => {
    const n = Number(raw[field]);
    out[field] = Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  });
  /* PR #48 — zhSeen 은 선택 필드: 값이 있을 때만 유지해 기존 기록 모양을 보존한다 */
  const zh = Number(raw.zhSeen);
  if (Number.isFinite(zh) && zh > 0) out.zhSeen = Math.floor(zh);
  return out;
}

/** 알 수 없는 값을 안전한 덱 진도 레코드로 정규화한다(손상된 값은 조용히 기본값으로). */
export function sanitizeDeckProgressRecord(raw: unknown): DeckProgressRecord | null {
  if (!isRecord(raw)) return null;
  return {
    seen: sanitizeIdList(raw.seen),
    known: sanitizeIdList(raw.known),
    likes: sanitizeIdList(raw.likes),
    leitner: sanitizeLeitner(raw.leitner),
    quizHistory: sanitizeQuizHistory(raw.quizHistory),
    listenCounts: sanitizeListenCounts(raw.listenCounts),
    updatedAt: toUpdatedAt(raw.updatedAt),
  };
}

/** 알 수 없는 값을 안전한 일일 로그 레코드로 정규화한다. */
export function sanitizeDailyLogRecord(raw: unknown): DailyLogRecord | null {
  if (!isRecord(raw) || !isRecord(raw.log)) return null;
  const log: DailyLogMap = {};
  for (const [key, value] of Object.entries(raw.log)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) continue;
    log[key] = sanitizeDailyBucket(value);
  }
  return { log, updatedAt: toUpdatedAt(raw.updatedAt) };
}

/** 레코드에 의미 있는 학습 기록이 하나라도 들어 있는지. */
export function hasDeckRecordData(rec: DeckProgressRecord | null | undefined): boolean {
  if (!rec) return false;
  return (
    rec.seen.length > 0 ||
    rec.known.length > 0 ||
    rec.likes.length > 0 ||
    Object.keys(rec.leitner).length > 0 ||
    rec.quizHistory.length > 0 ||
    Object.keys(rec.listenCounts).length > 0
  );
}

/** 일일 로그에 의미 있는 버킷이 하나라도 있는지. */
export function hasDailyLogData(log: DailyLogMap | null | undefined): boolean {
  if (!log) return false;
  return Object.values(log).some(
    (b) => (b.enSeen || 0) + (b.jaSeen || 0) + (b.zhSeen || 0) + (b.known || 0) + (b.quiz || 0) > 0,
  );
}

function hasIndexedDb(): boolean {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  } catch {
    return false;
  }
}

function openProgressDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (!hasIndexedDb()) {
      resolve(null);
      return;
    }
    let settled = false;
    let db: IDBDatabase | null = null;
    const finish = (value: IDBDatabase | null) => {
      if (settled) {
        if (value) {
          try {
            value.close();
          } catch {
            /* 이미 닫힘 */
          }
        }
        return;
      }
      settled = true;
      window.clearTimeout(timer);
      resolve(value);
    };
    const timer = window.setTimeout(() => finish(null), IDB_OPEN_TIMEOUT_MS);
    try {
      const req = indexedDB.open(PROGRESS_DB_NAME, 1);
      req.onupgradeneeded = () => {
        try {
          const database = req.result;
          if (!database.objectStoreNames.contains(PROGRESS_STORE_NAME)) {
            database.createObjectStore(PROGRESS_STORE_NAME);
          }
        } catch {
          /* 업그레이드 실패 → open 핸들러에서 null 처리 */
        }
      };
      req.onsuccess = () => {
        db = req.result;
        if (settled) {
          try {
            db.close();
          } catch {
            /* 무시 */
          }
          return;
        }
        try {
          db.onversionchange = () => {
            try {
              db?.close();
            } catch {
              /* 무시 */
            }
          };
        } catch {
          /* 무시 */
        }
        finish(db);
      };
      req.onerror = () => finish(null);
      req.onblocked = () => finish(null);
    } catch {
      finish(null);
    }
  });
}

/**
 * 권위 저장소(IndexedDB `de_progress_v1`)에서 진도 스냅샷을 읽는다.
 *   · IDB 사용 가능 → `{ decks, dailyLog }` (레코드가 없는 슬라이스는 생략 · 손상된 레코드는 버린다)
 *   · IDB 불가(open 실패·차단·타임아웃·트랜잭션 오류) → null (호출자는 localStorage 미러 유지)
 */
async function readProgressSnapshotInternal(): Promise<ProgressSnapshot | null> {
  let db: IDBDatabase | null = null;
  try {
    db = await openProgressDb();
    if (!db) return null;
    const database = db;
    return await new Promise<ProgressSnapshot | null>((resolve) => {
      let done = false;
      const settle = (value: ProgressSnapshot | null) => {
        if (done) return;
        done = true;
        try {
          database.close();
        } catch {
          /* 무시 */
        }
        resolve(value);
      };
      try {
        const tx = database.transaction(PROGRESS_STORE_NAME, 'readonly');
        const store = tx.objectStore(PROGRESS_STORE_NAME);
        const enReq = store.get(PROGRESS_KEY_DECK_EN);
        const jaReq = store.get(PROGRESS_KEY_DECK_JA);
        const zhReq = store.get(PROGRESS_KEY_DECK_ZH);
        const logReq = store.get(PROGRESS_KEY_DAILY_LOG);
        tx.oncomplete = () => {
          const decks: Partial<Record<TrackId, DeckProgressRecord>> = {};
          const en = sanitizeDeckProgressRecord(enReq.result);
          const ja = sanitizeDeckProgressRecord(jaReq.result);
          const zh = sanitizeDeckProgressRecord(zhReq.result);
          if (en) decks.en = en;
          if (ja) decks.ja = ja;
          if (zh) decks.zh = zh;
          settle({ decks, dailyLog: sanitizeDailyLogRecord(logReq.result) });
        };
        tx.onerror = () => settle(null);
        tx.onabort = () => settle(null);
      } catch {
        settle(null);
      }
    });
  } catch {
    if (db) {
      try {
        db.close();
      } catch {
        /* 무시 */
      }
    }
    return null;
  }
}

async function writeEntries(entries: Map<string, unknown>): Promise<boolean> {
  let db: IDBDatabase | null = null;
  try {
    db = await openProgressDb();
    if (!db) return false;
    const database = db;
    return await new Promise<boolean>((resolve) => {
      let done = false;
      const settle = (ok: boolean) => {
        if (done) return;
        done = true;
        try {
          database.close();
        } catch {
          /* 무시 */
        }
        resolve(ok);
      };
      try {
        const tx = database.transaction(PROGRESS_STORE_NAME, 'readwrite');
        const store = tx.objectStore(PROGRESS_STORE_NAME);
        entries.forEach((value, key) => {
          store.put(value, key);
        });
        tx.oncomplete = () => settle(true);
        tx.onerror = () => settle(false);
        tx.onabort = () => settle(false);
      } catch {
        settle(false);
      }
    });
  } catch {
    if (db) {
      try {
        db.close();
      } catch {
        /* 무시 */
      }
    }
    return false;
  }
}

/* ── 쓰기 큐 — 슬라이스별 최신 값 1개로 합쳐 100ms 디바운스 · pagehide/visibilitychange flush ── */

let pendingWrites = new Map<string, unknown>();
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let flushChain: Promise<boolean> = Promise.resolve(true);
let flushHooksInstalled = false;

/** P1-9 — 진행 IDB 작업(읽기·쓰기)을 한 줄로 직렬화하는 프로미스 큐. */
let idbOpChain: Promise<unknown> = Promise.resolve();

function serializeIdbOp<T>(task: () => Promise<T>): Promise<T> {
  const run = idbOpChain.then(task, task);
  idbOpChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

/* P1-9 — localStorage 미러 지문(슬라이스별 updatedAt) — 강제 종료로 flush 되지 못한 변경을 다음 로드가 알아본다. */

function readStampMap(): Record<string, number> {
  try {
    const raw = localStorage.getItem(PROGRESS_MIRROR_STAMP_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (!isRecord(parsed)) return {};
    const out: Record<string, number> = {};
    for (const [key, value] of Object.entries(parsed)) {
      const n = Number(value);
      if (Number.isFinite(n) && n > 0) out[key] = Math.floor(n);
    }
    return out;
  } catch {
    return {};
  }
}

function writeMirrorStamp(key: string, updatedAt: unknown): void {
  const n = Number(updatedAt);
  if (!Number.isFinite(n) || n <= 0) return;
  try {
    const map = readStampMap();
    map[key] = Math.max(map[key] || 0, Math.floor(n));
    localStorage.setItem(PROGRESS_MIRROR_STAMP_KEY, JSON.stringify(map));
  } catch {
    /* 무시 — 지문 저장 불가 시에도 진행 기록은 그대로 동작한다 */
  }
}

/** P1-9 — 슬라이스 키(`deck:en`·`deck:ja`·`deck:zh`·`dailyLog`)의 localStorage 미러 마지막 기록 시각(ms). 없으면 0. */
export function readMirrorStamp(key: string): number {
  return readStampMap()[key] || 0;
}

/**
 * P1-9 — 권위 저장소(IndexedDB) 스냅샷 읽기.
 * 대기 중인 쓰기를 먼저 flush 하고(직렬화 큐) 그 뒤 읽기를 같은 큐에 넣어
 * flush·write 경합으로 오래된 레코드를 읽는 일을 막는다.
 */
export function readProgressSnapshot(): Promise<ProgressSnapshot | null> {
  return flushProgressWrites()
    .catch(() => false)
    .then(() => serializeIdbOp(readProgressSnapshotInternal));
}

function scheduleFlush(): void {
  if (typeof window === 'undefined') {
    void flushProgressWrites();
    return;
  }
  if (flushTimer !== null) return;
  flushTimer = window.setTimeout(() => {
    flushTimer = null;
    void flushProgressWrites();
  }, WRITE_DEBOUNCE_MS);
}

function installFlushHooks(): void {
  if (flushHooksInstalled || typeof window === 'undefined' || typeof document === 'undefined') return;
  flushHooksInstalled = true;
  try {
    window.addEventListener('pagehide', () => {
      void flushProgressWrites();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') void flushProgressWrites();
    });
  } catch {
    /* 무시 */
  }
}

installFlushHooks();

function enqueue(key: string, value: unknown): void {
  pendingWrites.set(key, value);
  scheduleFlush();
}

/** 덱 진도 슬라이스(`deck:en` / `deck:ja` / `deck:zh`)를 IDB 쓰기 큐에 넣는다(100ms 디바운스). */
export function queueDeckProgressRecord(deck: TrackId, record: DeckProgressRecord): void {
  enqueue(DECK_KEYS[deck], record);
  writeMirrorStamp(DECK_KEYS[deck], record.updatedAt);
}

/** 일일 로그 슬라이스(`dailyLog`)를 IDB 쓰기 큐에 넣는다(100ms 디바운스). */
export function queueDailyLogRecord(record: DailyLogRecord): void {
  enqueue(PROGRESS_KEY_DAILY_LOG, record);
  writeMirrorStamp(PROGRESS_KEY_DAILY_LOG, record.updatedAt);
}

/**
 * 대기 중인 진도 쓰기를 지금 즉시 IndexedDB 에 기록한다(예약된 디바운스 타이머는 취소).
 *   · 성공 true · IDB 불가/실패 false (localStorage 미러가 폴백 — 예외 없음).
 */
export function flushProgressWrites(): Promise<boolean> {
  if (flushTimer !== null && typeof window !== 'undefined') {
    window.clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (pendingWrites.size === 0) return flushChain;
  const batch = pendingWrites;
  pendingWrites = new Map();
  flushChain = flushChain
    .then(() => serializeIdbOp(() => writeEntries(batch)))
    .catch(() => false);
  return flushChain;
}

/** 테스트·디버그용 — 대기 중인 슬라이스 키 목록. */
export function pendingProgressWriteKeys(): string[] {
  return Array.from(pendingWrites.keys());
}
