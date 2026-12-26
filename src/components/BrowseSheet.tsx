import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { playTap } from '../utils/sound';
import { DECK_ORDER, normalizeTrackId } from '../config/decks';
import { readDeckLikedIds } from '../utils/deckHelpers';
import { buildIndexForDeck, runBrowseSearch } from '../utils/search';
import type { BrowseFilter, BrowseScope } from '../utils/search';
import type { ExpressionItem, I18nVars, TrackId, UiLang } from '../types/express';

/**
 * 찾아보기(단어장) 바텀시트 — 라이브 `#browseSheetOverlay` · `renderBrowseInto()` · `searchBrowseInSheet()` 이식.
 *
 *   · 실시간 검색: 표현·읽기·뜻(한/영)·설명·예문·keywords 토큰 + 초성 검색(ㄱ-ㅎ)
 *   · 필터: 조회 언어 순환(`🌐 ALL → 🇺🇸 EN → 🇯🇵 JP → 🇨🇳 ZH`) · ❤️ 좋아요(전체 덱 좋아요 기준)
 *   · 결과 카드 클릭 → 해당 덱/카드로 점프(카드 앞면)
 *
 *   PR #48 — 3트랙 코어 확장: 범위 순환에 `zh`를 추가하고, 인덱스·좋아요 조회를 DECK_ORDER 기반으로 일반화했다.
 *            아직 중국어 시드가 없어 ZH 범위는 0건으로 정상 표시된다(PR #50 에서 시드 추가).
 */

const SCOPE_ORDER: BrowseScope[] = ['all', 'en', 'ja', 'zh'];
const SCOPE_LABELS: Record<BrowseScope, string> = {
  all: '🌐 ALL',
  en: '🇺🇸 EN',
  ja: '🇯🇵 JP',
  zh: '🇨🇳 ZH',
};

/** PR #29 (P0-6): 초기 렌더 100건 상한 · `더 보기 (+N)` 페이지 단위. */
const BROWSE_PAGE_SIZE = 100;
/** PR #29 (P0-6): 검색어 입력 디바운스(ms). 빈 입력은 즉시 반영. */
const BROWSE_SEARCH_DEBOUNCE_MS = 120;

export interface BrowseSheetProps {
  open: boolean;
  onClose: () => void;
  lang: UiLang;
  t: (key: string, vars?: I18nVars) => string;
  allItems: ExpressionItem[];
  currentDeck: TrackId;
  filter: BrowseFilter;
  onFilterChange: (next: BrowseFilter) => void;
  likedIds: Set<string>;
  onSelectResult: (deck: TrackId, itemId: string) => void;
}

function sheetTitle(lang: UiLang): string {
  if (lang === 'en') return 'Browse';
  if (lang === 'ja') return '検索';
  return '찾아보기';
}

function searchPlaceholder(lang: UiLang): string {
  if (lang === 'en') return 'Search by keyword · Search';
  if (lang === 'ja') return 'キーワードで検索';
  return '연관 단어로 검색 · Search';
}

export function BrowseSheet({
  open,
  onClose,
  lang,
  t,
  allItems,
  currentDeck,
  filter,
  onFilterChange,
  likedIds,
  onSelectResult,
}: BrowseSheetProps) {
  const [closing, setClosing] = useState(false);
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [scope, setScope] = useState<BrowseScope>('all');
  const [hasOpened, setHasOpened] = useState(false);
  const [visibleLimit, setVisibleLimit] = useState(BROWSE_PAGE_SIZE);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const focusTimerRef = useRef<number | null>(null);
  const hasOpenedRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    setClosing(false);
    setQuery('');
    // PR #29 (P0-6): 시트가 처음 열린 순간을 기록 — 이후에만 검색 인덱스를 빌드한다.
    if (!hasOpenedRef.current) {
      hasOpenedRef.current = true;
      setHasOpened(true);
    }
    if (focusTimerRef.current) window.clearTimeout(focusTimerRef.current);
    focusTimerRef.current = window.setTimeout(() => {
      try {
        inputRef.current?.focus({ preventScroll: true });
      } catch {
        inputRef.current?.focus();
      }
    }, 280);
    return () => {
      if (focusTimerRef.current) window.clearTimeout(focusTimerRef.current);
    };
  }, [open]);

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
      if (focusTimerRef.current) window.clearTimeout(focusTimerRef.current);
    };
  }, []);

  const requestClose = () => {
    if (closing) return;
    setClosing(true);
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current);
    closeTimerRef.current = window.setTimeout(() => {
      setClosing(false);
      onClose();
    }, 210);
  };

  // PR #29 (P0-6): 지연 인덱스(Lazy Index) — 시트가 한 번도 열리기 전에는 buildIndexForDeck 를 호출하지 않는다.
  // 처음 열릴 때 1회만 빌드하고, allItems 가 바뀌면 이미 열린 뒤에만 다시 빌드한다.
  const indexReady = hasOpened || open;
  const allIndex = useMemo(() => {
    if (!indexReady) return [];
    return DECK_ORDER.flatMap((deck) =>
      buildIndexForDeck(
        deck,
        allItems.filter((it) => normalizeTrackId(it.trackId) === deck),
      ),
    );
  }, [allItems, indexReady]);

  // PR #29 (P0-6): 입력값은 즉시 <input> 에 반영하고, 검색 실행용 debouncedQuery 만 120ms 디바운스한다.
  // 빈 입력으로 지우면 즉시 비운다.
  useEffect(() => {
    if (query === '') {
      setDebouncedQuery('');
      return;
    }
    const timer = window.setTimeout(() => setDebouncedQuery(query), BROWSE_SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [query]);

  // PR #29 (P0-6): 검색어·범위·필터·재오픈이 바뀌면 초기 100건으로 리셋한다.
  // useLayoutEffect — 새 결과가 페인트되기 전에 리셋해 이전 visibleLimit(예: 467건)이 한 프레임 보이지 않게 한다.
  useLayoutEffect(() => {
    setVisibleLimit(BROWSE_PAGE_SIZE);
  }, [debouncedQuery, scope, filter, open]);

  const { searchResult, likesOf } = useMemo(() => {
    const storedLikes: Record<TrackId, Set<string>> = {
      en: new Set(readDeckLikedIds('en')),
      ja: new Set(readDeckLikedIds('ja')),
      zh: new Set(readDeckLikedIds('zh')),
    };
    const likesOfFn = (deck: TrackId): Set<string> => {
      if (deck === currentDeck) return likedIds;
      return storedLikes[deck] || storedLikes.en;
    };
    const result = runBrowseSearch({
      query: debouncedQuery,
      allIndex,
      scope,
      filter,
      likesOf: likesOfFn,
      lang,
      emptyListText: t('emptyList'),
      noLikedResultsText: t('noLikedResults'),
      noResultsText: t('noResults'),
    });
    return { searchResult: result, likesOf: likesOfFn };
  }, [debouncedQuery, allIndex, scope, filter, currentDeck, likedIds, lang, t]);

  const hasMoreResults = !searchResult.emptyMessage && searchResult.results.length > visibleLimit;
  const nextPageCount = Math.min(BROWSE_PAGE_SIZE, searchResult.results.length - visibleLimit);

  const handleScopeCycle = () => {
    const next = SCOPE_ORDER[(SCOPE_ORDER.indexOf(scope) + 1) % SCOPE_ORDER.length];
    setScope(next);
  };

  const handleLikedToggle = () => {
    onFilterChange(filter === 'liked' ? 'all' : 'liked');
  };

  const handleCardSelect = (deck: TrackId, itemId: string) => {
    playTap();
    requestClose();
    onSelectResult(deck, itemId);
  };

  const overlayClass = closing ? ' closing' : open ? ' open' : '';

  return (
    <div
      className={`sheet-overlay${overlayClass}`}
      id="browseSheetOverlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) requestClose();
      }}
    >
      <div className="sheet" role="dialog" aria-modal="true" aria-labelledby="browseSheetTitle">
        <div className="sheet-header">
          <div className="sheet-title" id="browseSheetTitle">
            {sheetTitle(lang)}
          </div>
          <button type="button" className="btn-close" id="browseSheetCloseBtn" onClick={requestClose}>
            ✕
          </button>
        </div>
        <div className="search-box-wrap" style={{ marginTop: 0 }}>
          <input
            type="text"
            className="search-input-roomy"
            id="sheetBrowseInput"
            ref={inputRef}
            placeholder={searchPlaceholder(lang)}
            autoComplete="off"
            autoCapitalize="none"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button
            type="button"
            className="wc-search-clear browse-search-clear"
            id="sheetBrowseClear"
            aria-label={t('wcSearchClearAria')}
            style={{ display: query.length > 0 ? 'inline-flex' : 'none' }}
            onClick={() => {
              setQuery('');
              setDebouncedQuery('');
              inputRef.current?.focus();
            }}
          >
            ✕
          </button>
        </div>
        <div className="browse-filter-row" id="sheetBrowseFilterRow">
          <button
            type="button"
            className="browse-filter-chip active"
            id="sheetDeckCycleBtn"
            title="조회 언어 순환"
            onClick={handleScopeCycle}
          >
            {SCOPE_LABELS[scope]}
          </button>
          <button
            type="button"
            className={`browse-filter-chip${filter === 'liked' ? ' active' : ''}`}
            id="sheetFilterLikedBtn"
            data-filter="liked"
            onClick={handleLikedToggle}
          >
            {t('browseFilterLiked', { n: likedIds.size })}
          </button>
        </div>
        <div className="browse-count-label" id="sheetBrowseCountLabel">
          {searchResult.countText}
        </div>
        <div className="sheet-body" style={{ padding: '0 2px' }}>
          <div className="browse-card-list" id="sheetBrowseResults">
            {searchResult.emptyMessage ? (
              <div
                style={{
                  padding: searchResult.emptyMessage === t('emptyList') ? '48px 20px' : '32px 20px',
                  textAlign: 'center',
                  color: 'var(--muted)',
                  fontWeight: 600,
                }}
              >
                {searchResult.emptyMessage}
              </div>
            ) : (
              <>
              {searchResult.results.slice(0, visibleLimit).map((res) => {
                const liked = likesOf(res.deck).has(res.id);
                return (
                  <div
                    key={`${res.deck}:${res.id}`}
                    className="browse-card"
                    data-idx={res.idx}
                    data-deck={res.deck}
                    onClick={() => handleCardSelect(res.deck, res.id)}
                  >
                    <div className="bc-title">
                      {scope === 'all' ? (
                        <span style={{ fontSize: '12px', marginRight: '4px' }}>{res.deckFlag}</span>
                      ) : null}
                      <span className="bc-num">{res.idx + 1}</span>
                      <span className="bc-expr">{res.item.e}</span>
                      {liked ? (
                        <span className="bc-like" aria-label="Liked">
                          ❤️
                        </span>
                      ) : null}
                    </div>
                    {res.item.r ? (
                      <div
                        style={{
                          fontSize: '12px',
                          fontWeight: 600,
                          color: 'var(--accent)',
                          marginBottom: '2px',
                        }}
                      >
                        {res.item.r}
                      </div>
                    ) : null}
                    <div className="bc-mean kr">{res.item.k}</div>
                  </div>
                );
              })}
              {hasMoreResults ? (
                <button
                  type="button"
                  className="browse-load-more"
                  id="browseLoadMoreBtn"
                  onClick={() => setVisibleLimit((v) => v + BROWSE_PAGE_SIZE)}
                >
                  {t('browseLoadMore', { n: nextPageCount })}
                </button>
              ) : null}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
