import type { DeckMeta, TrackId } from '../types/express';

/**
 * 학습 덱 설정 — 라이브 `js/daily-express-app.js` `getDeckConfig()` 와 100% 동일한 값.
 * localStorage 키(특히 영어 seen/known/quiz 는 `:en:` 접두가 없다)를 그대로 유지한다.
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
};

/** 트랙 순환 순서 (EN → JA → EN) */
export const DECK_ORDER: readonly TrackId[] = ['en', 'ja'] as const;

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
