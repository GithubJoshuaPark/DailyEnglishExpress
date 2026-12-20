import { useEffect, useMemo, useRef, useState } from 'react';
import { playTap } from '../utils/sound';
import { readDeckLikedIds } from '../utils/deckHelpers';
import { buildIndexForDeck, runBrowseSearch } from '../utils/search';
import type { BrowseFilter, BrowseScope } from '../utils/search';
import type { ExpressionItem, I18nVars, TrackId, UiLang } from '../types/express';

/**
 * 찾아보기(단어장) 바텀시트 — 라이브 `#browseSheetOverlay` · `renderBrowseInto()` · `searchBrowseInSheet()` 이식.
 *
 *   · 실시간 검색: 표현·읽기·뜻(한/영)·설명·예문·keywords 토큰 + 초성 검색(ㄱ-ㅎ)
 *   · 필터: 조회 언어 순환(`🌐 ALL → 🇺🇸 EN → 🇯🇵 JP`) · ❤️ 좋아요(전체 덱 좋아요 기준)
 *   · 결과 카드 클릭 → 해당 덱/카드로 점프(카드 앞면)
 */

const SCOPE_ORDER: BrowseScope[] = ['all', 'en', 'ja'];
const SCOPE_LABELS: Record<BrowseScope, string> = { all: '🌐 ALL', en: '🇺🇸 EN', ja: '🇯🇵 JP' };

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
  const [scope, setScope] = useState<BrowseScope>('all');
  const inputRef = useRef<HTMLInputElement | null>(null);
  const closeTimerRef = useRef<number | null>(null);
  const focusTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!open) return;
    setClosing(false);
    setQuery('');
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

  const allIndex = useMemo(() => {
    const enItems = allItems.filter((it) => (it.trackId === 'ja' ? 'ja' : 'en') === 'en');
    const jaItems = allItems.filter((it) => it.trackId === 'ja');
    return [...buildIndexForDeck('en', enItems), ...buildIndexForDeck('ja', jaItems)];
  }, [allItems]);

  const { searchResult, likesOf } = useMemo(() => {
    const storedEn = new Set(readDeckLikedIds('en'));
    const storedJa = new Set(readDeckLikedIds('ja'));
    const likesOfFn = (deck: TrackId): Set<string> => {
      if (deck === currentDeck) return likedIds;
      return deck === 'ja' ? storedJa : storedEn;
    };
    const result = runBrowseSearch({
      query,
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
  }, [query, allIndex, scope, filter, currentDeck, likedIds, lang, t]);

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
              searchResult.results.map((res) => {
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
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
