/**
 * Daily Express — 공용 데이터 타입 (Step 2 · 2026-12-20)
 *
 *  실제 라이브 파일과 1:1로 맞춘 정본 타입:
 *    - `data/expressions.json`                                → ExpressionsPayload · ExpressionItem
 *    - `data/daily-english-express_i18n.json` · RTDB /i18n    → I18nPayload
 *    - `js/daily-express-app.js` 의 localStorage 키·값         → ExpressionsCacheEnvelope · QuizRecord · LeitnerMap · DailyLogMap · StudyStats
 *    - `js/daily-express-app.js` 의 덱 설정                    → DeckMeta
 *    - `assets/firebase-data-cache.js` · `firebase-media-cache.js` · `rtdb-i18n.js` → Window 전역 API
 *
 *  필드 이름·문자열/배열 혼재·선택 필드는 라이브 데이터 전체를 확인해 옮겼다.
 *  (예: `keywords` 는 영어·일본어 모두 문자열이지만 검증기·과거 자료 호환을 위해 `string[]` 도 허용,
 *   `r` 은 일본어 등 CJK 트랙에만 존재, `source` 는 신규 항목 필수, `cosSimilarity` 는 자동 계산 필드.)
 */

/** 학습 덱 트랙 — ISO 639-1 소문자 2자리 (`trackId`) — PR #48 코어 3트랙(en · ja · zh) 확장 */
export type TrackId = 'en' | 'ja' | 'zh';

/** UI 언어 — `data/daily-english-express_i18n.json` 의 `langs` 와 일치 (PR #48 에서는 ko/en/ja 유지) */
export type UiLang = 'ko' | 'en' | 'ja';

/** 테마 — `english-expressions-practice:theme` · `html[data-theme]` 값 */
export type ThemeMode = 'light' | 'dark';

/** 카드 노출 순서 순환 모드 — `de_card_order` 저장값 (`최신 → 래거시 → 미열람 → 최신`) */
export type CardOrderMode = 'latest' | 'legacy' | 'unseen';

/** 오디오 종류 — 표현(`-e.mp3`) / 예문(`-ex.mp3`) */
export type AudioKind = 'e' | 'ex';

/* ────────────────────────────── data/expressions.json ────────────────────────────── */

export interface CosSimilarityEdge {
  /** `{trackId}:{id}` */
  key: string;
  trackId: TrackId;
  id: string;
  /** 0..1 교차 언어 TF-IDF 코사인 유사도 */
  score: number;
}

/**
 * 압축 배열 포맷 (PR #47 — 표현 수 N >= 2,000 이면 자동 전환): `["{trackId}:{id}", score]`
 * 예) `["en:02", 0.1913]`
 */
export type CosSimilarityTuple = [string, number];

/** `cosSimilarity` 원소 — 기존 객체 포맷 | 압축 배열 포맷 (양방향 호환) */
export type CosSimilarityEntry = CosSimilarityEdge | CosSimilarityTuple;

export interface ExpressionItem {
  /** 트랙 안에서 유일한 일련번호 — 2자리 제로패딩(`"01"`…`"99"`), 100 이상은 그대로 */
  id: string;
  trackId: TrackId;
  /** 원어 표현 */
  e: string;
  /** 읽기 표기 — 일본어(`ja`) 필수, 영어는 없음 */
  r?: string;
  /** 원어/영문 뜻풀이 */
  m: string;
  /** 한국어 뜻 */
  k: string;
  /** 왜 쓰는지/뉘앙스 */
  w: string;
  /** 실제 예문 */
  x: string;
  /** 예문의 읽기 표기 — 중국어(zh) 예문 병음 (선택 — PR #51: zh 52/52 채움) */
  xr?: string;
  /** 예문의 한국어 해석 (선택 — PR #51: zh 52/52 채움 · EN 165 / JA 314 는 PR #52·#53 예정) */
  xk?: string;
  /** 문법/어순/조사 핵심 설명 (1~2줄) — PR #54: zh 52/52, 이후 EN/JA */
  g?: string;
  /** 한자/한쯔 뜻 풀이 (CJK 전용) — 예: [{ c: "飛", m: "날 비 · 날다" }] */
  hj?: Array<{ c: string; m: string }>;
  /** 검색 토큰 — 현재는 공백 구분 문자열, 과거 자료는 배열 허용 */
  keywords: string | string[];
  /** 카드 하단 출처 (`"출처 · 세부"`) */
  source?: string;
  /** 교차 언어 Top-10 유사 표현 (자동 계산 · 객체 포맷 | 압축 배열 포맷, `normalizeCosSimilarity()` 로 읽는다) */
  cosSimilarity?: CosSimilarityEntry[];
}

export interface ExpressionsPayload {
  version: number;
  schema: string;
  items: ExpressionItem[];
}

/** 카탈로그 캐시 봉투(`de_catalog_cache_v1` IDB · 폴백 `de_expressions_cache_v1`)의 데이터 출처 */
export type ExpressionsCacheSource = 'firestore' | 'static' | 'cache';

export interface ExpressionsCacheEnvelope {
  version: number;
  schema: string;
  updatedAt: string | null;
  contentHash: string | null;
  metaKey: string | null;
  source: ExpressionsCacheSource;
  syncedAt: number;
  itemCount: number;
  items: ExpressionItem[];
}

/** 레거시 미러 `daily-express:expressions-unified-v2` */
export interface LegacyUnifiedCache {
  version: number;
  schema: string;
  items: ExpressionItem[];
}

/** Firestore `expressions/meta` 문서 (REST 파싱 후) */
export interface FirestoreExpressionsMeta {
  version: number;
  schema: string;
  updatedAt: string | null;
  contentHash: string | null;
  itemCount: number;
  tracks: Array<{ trackId: string; count: number; docs: string[] }>;
  metaKey: string;
}

/** `useDeckData` 가 반환하는 데이터 출처 — `none` = 첫 로딩 중(표시할 항목 없음) · `error` = 로드 실패 */
export type DeckDataSource = 'cache' | 'firestore' | 'static' | 'none' | 'error';

/* ────────────────────────────── UI i18n ────────────────────────────── */

export interface I18nStrings {
  [key: string]: string;
}

export interface I18nPayload {
  projectId: string;
  version: number;
  updatedAt: string | null;
  defaultLang: UiLang;
  langs: UiLang[];
  strings: Record<string, I18nStrings>;
  _source?: string;
  _syncedAt?: string;
}

export type I18nSource = 'cache' | 'rtdb' | 'static' | 'bundled' | 'none';

export type I18nVars = Record<string, string | number | null | undefined>;

/* ────────────────────────────── 덱 설정 (js getDeckConfig 와 동일) ────────────────────────────── */

export interface DeckMeta {
  id: TrackId;
  flag: string;
  name: string;
  fullNameKo: string;
  fullNameEn: string;
  badge: string;
  dataFile: string;
  cacheKey: string;
  seenKey: string;
  knownKey: string;
  quizKey: string;
  leitnerKey: string;
  likesKey: string;
  /** 듣기 완료 횟수 저장 키 (PR #23 — EN `…:listen-counts` · JA `…:ja:listen-counts`) */
  listenCountsKey: string;
  audioPrefix: string;
  idbKeyPrefix: string;
  ttsLang: string;
  emptyTitleKo: string;
  emptyTitleEn: string;
  emptyTitleJa: string;
  emptyDescKo: string;
  emptyDescEn: string;
  emptyDescJa: string;
}

/* ────────────────────────────── 학습 기록 (localStorage) ────────────────────────────── */

export interface QuizMistake {
  id: string;
  e: string;
  k: string;
}

/** `english-expressions-practice[:ja]:quiz-history` 배열의 한 항목 (최신이 앞, 최대 10개) */
export interface QuizRecord {
  date: string;
  score: number;
  total: number;
  mistakes: QuizMistake[];
}

export interface LeitnerEntry {
  /** 0..4 */
  box: number;
  /** epoch ms */
  nextDue: number;
}

export type LeitnerMap = Record<string, LeitnerEntry>;

/** 듣기 완료 횟수 — `{ [item.id]: number }` (PR #23) */
export type ListenCountMap = Record<string, number>;

/** `recordListenComplete()` 결과 — 완료 후 누적 횟수와 이번에 새로 생긴 상태 */
export interface ListenCompleteResult {
  count: number;
  becameSeen: boolean;
  becameKnown: boolean;
}

export interface DailyLogBucket {
  enSeen: number;
  jaSeen: number;
  known: number;
  quiz: number;
  /** PR #48 — 중국어 덱 '본 것' 누적(선택 필드 · 기존 `{ enSeen, jaSeen, known, quiz }` 기록은 그대로 읽힌다 · 값이 생길 때만 기록) */
  zhSeen?: number;
}

/** `de_daily_log_v1` — `{ "YYYY-MM-DD": { enSeen, jaSeen, known, quiz, zhSeen? } }` */
export type DailyLogMap = Record<string, DailyLogBucket>;

export type DailyLogField = keyof DailyLogBucket;

/** `useProgress` 가 계산하는 현재 덱 학습 통계 */
export interface StudyStats {
  /** 현재 덱 전체 표현 수 */
  total: number;
  /** 본 기록 수 */
  seen: number;
  /** 알아요 수 */
  known: number;
  /** 좋아요 수 */
  liked: number;
  /** 오늘 복습 예정(Leitner nextDue <= now) */
  due: number;
  /** 저장된 퀴즈 기록 수(최대 10) */
  quizCount: number;
  lastQuizScore: number | null;
  lastQuizTotal: number | null;
  /** 오늘의 일일 활동 버킷 */
  today: DailyLogBucket;
  /** 현재 연속 학습일 */
  currentStreak: number;
}

/* ────────────────────────────── 오디오 ────────────────────────────── */

export type AudioResolveSource = 'memory' | 'indexeddb' | 'storage' | 'github';

export interface ResolvedAudio {
  path: string;
  url: string;
  source: AudioResolveSource;
  size: number;
}

export type AudioStatus = 'idle' | 'loading' | 'playing' | 'tts' | 'error';

export type AudioPlaySource = AudioResolveSource | 'tts';

/** 듣기 재생 속도 — 《Daily Bible Touch 60》 ListenVerse 패턴 (`x0.7 · x1.0 · x1.2`) */
export type ListenPlaybackSpeed = 0.7 | 1 | 1.2;

/** 듣기 속도 선택 팝오버의 고정 옵션 순서 */
export const LISTEN_SPEED_OPTIONS: ReadonlyArray<{
  value: ListenPlaybackSpeed;
  label: string;
}> = [
  { value: 0.7, label: 'x0.7' },
  { value: 1, label: 'x1.0' },
  { value: 1.2, label: 'x1.2' },
];

/* ────────────────────────────── window 전역 (assets/*.js) ────────────────────────────── */

export interface DeFirebaseDataLoadResult {
  status: string;
  metaKey?: string;
  version?: number;
  schema?: string;
  updatedAt?: string | null;
  contentHash?: string | null;
  itemCount?: number;
  items?: ExpressionItem[];
  reads?: number;
}

export interface DeFirebaseDataApi {
  FIREBASE_CONFIG: Record<string, string>;
  COLLECTION: string;
  META_DOC: string;
  loadExpressions(opts?: { cachedMetaKey?: string }): Promise<DeFirebaseDataLoadResult>;
  metaKeyOf(meta: unknown): string;
  summary(): { status: string; reads: number };
}

export interface DeFirebaseMediaApi {
  FIREBASE_CONFIG: Record<string, string>;
  STORAGE_BUCKET: string;
  STORAGE_PREFIX: string;
  DB_NAME: string;
  STORE_NAME: string;
  storageUrl(path: string): string;
  resolve(path: string): Promise<ResolvedAudio | null>;
  prefetch(paths: string[]): Promise<Array<ResolvedAudio | null>>;
  summary(): Record<string, unknown>;
  cachedCount(): Promise<number>;
  resetMemoryCache(): void;
}

export interface RtdbI18nInstanceApi {
  projectId: string;
  cacheKey: string;
  staticUrl: string;
  rtdbBase: string;
  getData(): I18nPayload | null;
  getStrings(lang: UiLang): I18nStrings;
  getLangStrings(lang: UiLang): I18nStrings;
  getLangs(): UiLang[];
  getDefaultLang(): UiLang;
  getVersion(): number;
  getSource(): string;
  getStatus(): string;
  getMeta(): Record<string, unknown>;
  has(lang: UiLang, key: string): boolean;
  t(lang: UiLang, key: string, vars?: I18nVars): string;
  refresh(): Promise<Record<string, unknown>>;
  applyPayload(payload: unknown, from?: string): boolean;
  on(fn: (data: I18nPayload | null, meta: Record<string, unknown>) => void): () => void;
}

export interface RtdbI18nInitConfig {
  projectId: string;
  builtin?: unknown;
  cacheKey?: string;
  staticUrl?: string;
  rtdbBase?: string;
  timeoutMs?: number;
  autoRefresh?: boolean;
  onUpdate?: (data: I18nPayload | null, meta: Record<string, unknown>) => void;
}

export interface RtdbI18nStaticApi {
  VERSION: string;
  RTDB_BASE: string;
  init(config: RtdbI18nInitConfig): RtdbI18nInstanceApi;
  get(projectId: string): RtdbI18nInstanceApi | null;
  isValidPayload(payload: unknown): boolean;
  normalizePayload(payload: unknown, projectId: string): I18nPayload;
}

export interface PickleLangToggleCtrl {
  el: HTMLElement;
  getLang(): UiLang;
  setLang(next: UiLang, persist?: boolean): void;
}

export interface PickleLangToggleApi {
  mount(
    target: string | HTMLElement,
    options?: {
      langs?: UiLang[];
      storageKey?: string;
      initialLang?: UiLang;
      compact?: boolean;
      id?: string;
      syncHtmlLang?: boolean;
      insertBefore?: string | HTMLElement;
      onChange?: (next: UiLang, prev: UiLang) => void;
    },
  ): PickleLangToggleCtrl | null;
  DEFAULT_LANGS: UiLang[];
}

export interface PickleFontSizeApi {
  mount(target: string | HTMLElement, options?: Record<string, unknown>): unknown;
}

export interface PrjBtnStyleApi {
  init(options?: Record<string, unknown>): void;
}

export interface FontSelectApi {
  init(options?: Record<string, unknown>): void;
}
