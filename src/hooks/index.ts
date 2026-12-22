export { useTheme, THEME_STORAGE_KEY, readStoredTheme } from './useTheme';
export type { UseThemeResult } from './useTheme';

export { useLangCycle, LANG_STORAGE_KEY, CYCLE_LANGS, LANG_META, resolveInitialLang, nextLangOf } from './useLangCycle';
export type { UseLangCycleResult } from './useLangCycle';

export { useCardOrder } from './useCardOrder';
export type { UseCardOrderResult } from './useCardOrder';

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
export type { UseAudioPlayerOptions, UseAudioPlayerResult } from './useAudioPlayer';

export {
  useProgress,
  DAILY_LOG_KEY,
  LISTEN_KNOWN_THRESHOLD,
  getLocalDateKey,
  emptyDailyBucket,
  sanitizeDailyBucket,
  normalizeIdList,
} from './useProgress';
export type { UseProgressResult } from './useProgress';

export {
  useFontSelect,
  FONT_SELECT_STORAGE_KEY,
  FONT_SELECT_DEFAULT_ID,
  FONT_SELECT_CSS_VAR,
  FONT_SELECT_SCALE_VAR,
  FONT_SELECT_GOOGLE_FONTS_URL,
  FONT_SELECT_FONTS,
  findFont,
  fontDisplayName,
  fontDisplayDesc,
  injectFontSelectAssets,
} from './useFontSelect';
export type { FontOption, UseFontSelectOptions, UseFontSelectResult } from './useFontSelect';

export {
  useFontSize,
  applyFontSizeToSubtree,
  fontSizeLabel,
  fontSizeBadgeText,
  FONT_SIZE_STEPS,
  FONT_SIZE_STORAGE_KEY,
  FONT_SIZE_BASE_EXCLUDE,
  FONT_SIZE_EXPRESS_EXCLUDE,
  FONT_SIZE_REINCLUDE,
} from './useFontSize';
export type { UseFontSizeOptions, UseFontSizeResult, FontSizeBadgeState } from './useFontSize';

export {
  usePrjBtnStyle,
  initPrjBtnStyle,
  playSolTone,
  spawnWaterSkip,
  PRJ_BTN_DEFAULT_OPTIONS,
} from './usePrjBtnStyle';
export type { PrjBtnStyleOptions } from './usePrjBtnStyle';

export { usePwaInstall } from './usePwaInstall';
export type { BeforeInstallPromptEvent, PwaInstallOutcome, UsePwaInstallResult } from './usePwaInstall';
