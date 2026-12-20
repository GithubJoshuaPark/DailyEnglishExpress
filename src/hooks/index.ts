export { useTheme, THEME_STORAGE_KEY, readStoredTheme } from './useTheme';
export type { UseThemeResult } from './useTheme';

export { useLangCycle, LANG_STORAGE_KEY, CYCLE_LANGS, LANG_META, resolveInitialLang, nextLangOf } from './useLangCycle';
export type { UseLangCycleResult } from './useLangCycle';

export { useRtdbI18n, I18N_CACHE_KEY, I18N_STATIC_URL, normalizeI18nPayload } from './useRtdbI18n';
export type { UseRtdbI18nResult, I18nStatus } from './useRtdbI18n';

export {
  useDeckData,
  EXPRESSIONS_CACHE_KEY,
  EXPRESSIONS_LEGACY_CACHE_KEY,
  SELECTED_DECK_KEY,
  EXPRESSIONS_STATIC_URL,
  normalizeItems,
  normalizeExpressionsPayload,
  parseFirestoreMeta,
  saveCachedExpressions,
  resolveInitialDeck,
} from './useDeckData';
export type { UseDeckDataResult } from './useDeckData';

export { useAudioPlayer, resolveAudio, storageUrlFor, AUDIO_DB_NAME, AUDIO_STORE_NAME } from './useAudioPlayer';
export type { UseAudioPlayerResult } from './useAudioPlayer';

export {
  useProgress,
  DAILY_LOG_KEY,
  getLocalDateKey,
  emptyDailyBucket,
  sanitizeDailyBucket,
  normalizeIdList,
} from './useProgress';
export type { UseProgressResult } from './useProgress';
