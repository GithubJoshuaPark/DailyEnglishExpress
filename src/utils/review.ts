import { DECK_ORDER } from '../config/decks';
import type {
  DailyLogBucket,
  DailyLogMap,
  I18nVars,
  LeitnerMap,
  TrackId,
  UiLang,
} from '../types/express';

/**
 * 학습 회고 헬퍼 — 라이브 `js/daily-express-app.js` 의
 * `getMonthMetrics()` · `computeLongestStreak()` · `computeCurrentStreak()` ·
 * `getMasteredStats()` · `getReviewYearOverview()` · `getReviewYearBounds()` · `getReviewTargetMonth()`
 * 를 옮긴 순수 함수 모음.
 *
 * P1-8 — 회고도 `localStorage` 를 직접 읽지 않는다. 일일 로그(`dailyLog`)와 덱별 알아요·Leitner 는
 * `useProgress`(권위 IDB 스토어 `de_progress_v1` + 반응형 상태)가 공급하는 값을 인자로 받는다.
 */

export const REVIEW_MONTH_LABELS: Record<UiLang, string[]> = {
  ko: ['1월', '2월', '3월', '4월', '5월', '6월', '7월', '8월', '9월', '10월', '11월', '12월'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  ja: ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月'],
};

export interface ReviewMonthMetrics {
  enSeen: number;
  jaSeen: number;
  /** PR #49 — 중국어(zh) 일일 로그 합산. 기록에 없으면 0 (하위 호환) */
  zhSeen: number;
  seen: number;
  known: number;
  quiz: number;
  activeDays: number;
  total: number;
}

export interface MasteredStats {
  known: number;
  box3Plus: number;
  mastered: number;
}

export interface ReviewYearOverview {
  year: number;
  months: ReviewMonthMetrics[];
  totals: ReviewMonthMetrics;
  activeDates: string[];
  longestStreak: number;
  currentStreak: number;
  mastered: MasteredStats;
}

export type I18nTFn = (key: string, vars?: I18nVars) => string;

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

export function getLocalDateKey(date: Date = new Date()): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function emptyDailyBucket(): DailyLogBucket {
  return { enSeen: 0, jaSeen: 0, zhSeen: 0, known: 0, quiz: 0 };
}

export function sanitizeDailyBucket(bucket: unknown): DailyLogBucket {
  const out = emptyDailyBucket();
  if (bucket && typeof bucket === 'object' && !Array.isArray(bucket)) {
    const rec = bucket as Record<string, unknown>;
    (['enSeen', 'jaSeen', 'known', 'quiz'] as const).forEach((field) => {
      const v = Number(rec[field]);
      out[field] = Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
    });
    /* PR #49 — zhSeen 은 선택 필드: 없는 예전 기록은 0 으로 읽힌다(100% 하위 호환) */
    const zh = Number(rec.zhSeen);
    if (Number.isFinite(zh) && zh > 0) out.zhSeen = Math.floor(zh);
  }
  return out;
}

export function bucketTotal(bucket: DailyLogBucket | undefined): number {
  if (!bucket) return 0;
  return (
    (bucket.enSeen || 0) +
    (bucket.jaSeen || 0) +
    (bucket.zhSeen || 0) +
    (bucket.known || 0) +
    (bucket.quiz || 0)
  );
}

export function getReviewMonthLabels(lang: UiLang): string[] {
  return REVIEW_MONTH_LABELS[lang] || REVIEW_MONTH_LABELS.ko;
}

export function formatReviewYearMonth(t: I18nTFn, lang: UiLang, year: number, month: number): string {
  const labels = getReviewMonthLabels(lang);
  return t('reviewYearMonth')
    .replace('{y}', String(year))
    .replace('{m}', labels[month - 1] || String(month));
}

export function getMonthMetrics(dailyLog: DailyLogMap, year: number, month: number): ReviewMonthMetrics {
  const prefix = `${String(year)}-${pad2(month)}-`;
  const out: ReviewMonthMetrics = {
    enSeen: 0,
    jaSeen: 0,
    zhSeen: 0,
    seen: 0,
    known: 0,
    quiz: 0,
    activeDays: 0,
    total: 0,
  };
  Object.keys(dailyLog).forEach((k) => {
    if (!k.startsWith(prefix)) return;
    const b = sanitizeDailyBucket(dailyLog[k]);
    const tot = bucketTotal(b);
    if (tot <= 0) return;
    out.enSeen += b.enSeen;
    out.jaSeen += b.jaSeen;
    out.zhSeen += b.zhSeen || 0;
    out.known += b.known;
    out.quiz += b.quiz;
    out.total += tot;
    out.activeDays += 1;
  });
  out.seen = out.enSeen + out.jaSeen + out.zhSeen;
  return out;
}

export function computeLongestStreak(dateKeys: string[]): number {
  if (!dateKeys || !dateKeys.length) return 0;
  const sorted = Array.from(new Set(dateKeys)).sort();
  let longest = 0;
  let cur = 0;
  let prevTime: number | null = null;
  sorted.forEach((k) => {
    const parts = k.split('-').map(Number);
    const time = new Date(parts[0], parts[1] - 1, parts[2]).getTime();
    if (prevTime !== null) {
      const diffDays = Math.round((time - prevTime) / 86400000);
      cur = diffDays === 1 ? cur + 1 : 1;
    } else {
      cur = 1;
    }
    if (cur > longest) longest = cur;
    prevTime = time;
  });
  return longest;
}

export function computeCurrentStreak(dailyLog: DailyLogMap): number {
  const active = new Set<string>();
  Object.keys(dailyLog).forEach((k) => {
    if (bucketTotal(dailyLog[k]) > 0) active.add(k);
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

/**
 * P1-8 — '암기 완료' 통계(순수 함수 · localStorage 직접 읽기 없음).
 *   · `useProgress.knownByDeck` · `useProgress.leitnerByDeck`(단일 스토어)을 그대로 받는다.
 *   · `validKeys`(`track:id` 집합 — 정본 expressions.json 의 현존 id)를 넘기면 정본에 없는 id 는 집계하지 않는다(P1-7).
 */
export function getMasteredStats(
  knownByDeck: Partial<Record<TrackId, Iterable<string>>>,
  leitnerByDeck: Partial<Record<TrackId, LeitnerMap>>,
  validKeys?: Set<string>,
): MasteredStats {
  let knownCount = 0;
  let box3Plus = 0;
  const union = new Set<string>();
  for (const deck of DECK_ORDER) {
    const knownArr = Array.from(knownByDeck?.[deck] ?? []);
    const map = leitnerByDeck?.[deck] ?? {};
    for (const id of knownArr) {
      const key = `${deck}:${String(id)}`;
      if (validKeys && !validKeys.has(key)) continue;
      knownCount += 1;
      union.add(key);
    }
    Object.keys(map).forEach((id) => {
      const box = map[id] && typeof map[id].box === 'number' ? map[id].box : 0;
      if (box >= 3) {
        const key = `${deck}:${String(id)}`;
        if (validKeys && !validKeys.has(key)) return;
        box3Plus += 1;
        union.add(key);
      }
    });
  }
  return { known: knownCount, box3Plus, mastered: union.size };
}

export function getReviewYearOverview(
  dailyLog: DailyLogMap,
  year: number,
  mastered: MasteredStats = { known: 0, box3Plus: 0, mastered: 0 },
): ReviewYearOverview {
  const months: ReviewMonthMetrics[] = [];
  for (let m = 1; m <= 12; m += 1) months.push(getMonthMetrics(dailyLog, year, m));
  const totals: ReviewMonthMetrics = {
    enSeen: 0,
    jaSeen: 0,
    zhSeen: 0,
    seen: 0,
    known: 0,
    quiz: 0,
    activeDays: 0,
    total: 0,
  };
  months.forEach((mo) => {
    totals.enSeen += mo.enSeen;
    totals.jaSeen += mo.jaSeen;
    totals.zhSeen += mo.zhSeen;
    totals.seen += mo.seen;
    totals.known += mo.known;
    totals.quiz += mo.quiz;
    totals.activeDays += mo.activeDays;
    totals.total += mo.total;
  });
  const activeDates = Object.keys(dailyLog)
    .filter((k) => k.startsWith(`${String(year)}-`) && bucketTotal(dailyLog[k]) > 0)
    .sort();
  return {
    year,
    months,
    totals,
    activeDates,
    longestStreak: computeLongestStreak(activeDates),
    currentStreak: computeCurrentStreak(dailyLog),
    mastered,
  };
}

export function getReviewYearBounds(dailyLog: DailyLogMap): { min: number; max: number } {
  const cur = new Date().getFullYear();
  let min = cur - 1;
  Object.keys(dailyLog).forEach((k) => {
    const y = parseInt(k.slice(0, 4), 10);
    if (y && y < min) min = y;
  });
  return { min, max: cur };
}

export function getReviewTargetMonth(year: number, reviewMonth: number | null): number {
  if (reviewMonth && reviewMonth >= 1 && reviewMonth <= 12) return reviewMonth;
  const now = new Date();
  return year === now.getFullYear() ? now.getMonth() + 1 : 12;
}
