import type { DeckMeta, TrackId } from '../types/express';

/** PR #48 — 3트랙 코어(en · ja · zh) 판별 가드. UI 언어(`UiLang`)에는 쓰지 않는다. */
export function isTrackId(value: unknown): value is TrackId {
  return value === 'en' || value === 'ja' || value === 'zh';
}

/** 알 수 없는 트랙 값은 레거시와 동일하게 `en` 으로 방어한다(zh 는 그대로 유지). */
export function normalizeTrackId(value: unknown): TrackId {
  return isTrackId(value) ? value : 'en';
}

/**
 * 학습 덱 설정 — 라이브 `js/daily-express-app.js` `getDeckConfig()` 와 100% 동일한 값.
 * localStorage 키(특히 영어 seen/known/quiz 는 `:en:` 접두가 없다)를 그대로 유지한다.
 * PR #48 — `zh`(중국어 표현) 트랙을 코어에 추가한다. 아직 시드 표현은 없고(#50),
 *          덱 전환 · 빈 상태 · 저장 키 · 오디오 prefix(`audio/zh/`) · TTS(`zh-CN`)만 먼저 연결한다.
 */
export const DECK_META: Record<TrackId, DeckMeta> = {
  en: {
    id: 'en',
    flag: '🇺🇸',
    name: 'Eng',
    fullNameKo: '영어 이디엄',
    fullNameEn: 'Everyday English Idioms',
    badge: 'EN',
    dataFile: 'data/eng_expressions.json',
    cacheKey: 'english-expressions-practice:expressions-cache-v1',
    seenKey: 'english-expressions-practice:seen',
    knownKey: 'english-expressions-practice:known',
    quizKey: 'english-expressions-practice:quiz-history',
    leitnerKey: 'english-expressions-practice:en:leitner',
    likesKey: 'english-expressions-practice:en:likes',
    listenCountsKey: 'english-expressions-practice:listen-counts',
    audioPrefix: 'audio/',
    idbKeyPrefix: '',
    ttsLang: 'en-US',
    emptyTitleKo: '등록된 표현이 없습니다',
    emptyTitleEn: 'No Expressions Available',
    emptyTitleJa: '登録された表現がありません',
    emptyDescKo: '표현 데이터를 불러오지 못했습니다.',
    emptyDescEn: 'Could not load expressions.',
    emptyDescJa: '表現データを読み込めませんでした。',
  },
  ja: {
    id: 'ja',
    flag: '🇯🇵',
    name: 'Jpn',
    fullNameKo: '일본어 표현',
    fullNameEn: 'Japanese Expressions',
    badge: 'JA',
    dataFile: 'data/jap_expressions.json',
    cacheKey: 'english-expressions-practice:ja:expressions-cache-v1',
    seenKey: 'english-expressions-practice:ja:seen',
    knownKey: 'english-expressions-practice:ja:known',
    quizKey: 'english-expressions-practice:ja:quiz-history',
    leitnerKey: 'english-expressions-practice:ja:leitner',
    likesKey: 'english-expressions-practice:ja:likes',
    listenCountsKey: 'english-expressions-practice:ja:listen-counts',
    audioPrefix: 'audio/ja/',
    idbKeyPrefix: 'ja:',
    ttsLang: 'ja-JP',
    emptyTitleKo: '🇯🇵 준비 중인 일본어 덱이에요',
    emptyTitleEn: '🇯🇵 Japanese Deck Coming Soon',
    emptyTitleJa: '🇯🇵 準備中の日本語デッキです',
    emptyDescKo: '곧 일본어 일상 표현이 업데이트될 예정이에요.',
    emptyDescEn: 'Japanese everyday expressions will be added soon.',
    emptyDescJa: 'まもなく日本語の日常表現が追加されます。',
  },
  zh: {
    id: 'zh',
    flag: '🇨🇳',
    name: 'Chn',
    fullNameKo: '중국어 표현',
    fullNameEn: 'Chinese Expressions',
    badge: 'ZH',
    dataFile: 'data/zho_expressions.json',
    cacheKey: 'english-expressions-practice:zh:expressions-cache-v1',
    seenKey: 'english-expressions-practice:zh:seen',
    knownKey: 'english-expressions-practice:zh:known',
    quizKey: 'english-expressions-practice:zh:quiz-history',
    leitnerKey: 'english-expressions-practice:zh:leitner',
    likesKey: 'english-expressions-practice:zh:likes',
    listenCountsKey: 'english-expressions-practice:zh:listen-counts',
    audioPrefix: 'audio/zh/',
    idbKeyPrefix: 'zh:',
    ttsLang: 'zh-CN',
    emptyTitleKo: '🇨🇳 준비 중인 중국어 덱이에요',
    emptyTitleEn: '🇨🇳 Chinese Deck Coming Soon',
    emptyTitleJa: '🇨🇳 準備中の中国語デッキです',
    emptyDescKo: '덱 준비를 마쳤어요. 곧 중국어 일상 표현이 업데이트될 예정이에요.',
    emptyDescEn: 'The Chinese deck is ready. Chinese everyday expressions will be added soon.',
    emptyDescJa: 'デッキの準備ができました。まもなく中国語の日常表現が追加されます。',
  },
};

/** 트랙 순환 순서 (EN → JA → ZH → EN) — PR #48 3트랙 확장 */
export const DECK_ORDER: readonly TrackId[] = ['en', 'ja', 'zh'] as const;

/** 공용 localStorage 키 (js/daily-express-app.js 와 동일) */
export const STORAGE_KEYS = {
  theme: 'english-expressions-practice:theme',
  legacyTheme: 'de_theme',
  lang: 'english-expressions-practice:lang',
  sound: 'english-expressions-practice:page-sound',
  selectedDeck: 'daily-express:selected-deck',
  expressionsCache: 'de_expressions_cache_v1',
  legacyUnifiedCache: 'daily-express:expressions-unified-v2',
  dailyLog: 'de_daily_log_v1',
  i18nCache: 'daily-english-express_i18n_v1',
  cardOrder: 'de_card_order',
  flipSound: 'dee_flip_sound_v1',
} as const;

/** Leitner 간격(일) — box 0..4 */
export const LEITNER_DAYS = [0, 1, 3, 7, 14] as const;
