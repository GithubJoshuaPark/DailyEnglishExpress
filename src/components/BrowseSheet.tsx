import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { playTap } from '../utils/sound';
import { DECK_ORDER, normalizeTrackId } from '../config/decks';
import { readDeckLikedIds } from '../utils/deckHelpers';
import { buildIndexForDeck, countLikedInScope, createLikesLookup, runBrowseSearch } from '../utils/search';
import type { BrowseFilter, BrowseScope, LikesByDeck } from '../utils/search';
import type { ExpressionItem, I18nVars, TrackId, UiLang } from '../types/express';

/**
 * 찾아보기(단어 검색) 바텀시트 — 라이브 `#browseSheetOverlay` · `renderBrowseInto()` · `searchBrowseInSheet()` 이식.
 *
 *   · 실시간 검색: 표현·읽기·뜻(한/영)·설명·예문·keywords 토큰 + 초성 검색(ㄱ-ㅎ)
 *   · PR #64 — 헤더 `단어 검색` + 알약형 `카드로 돌아가기` 닫기 버튼 · 단일 보더 검색 입력창
 *              · 4단 알약 세그먼트(`전체 | English | 日本語 | 中文` · 활성 칩 = 덱 `--accent` 테마색)
 *              · `❤️ 좋아요` 토글은 개수 라벨 줄 오른쪽 알약 토글 · 병음 성조 무시·예문(xr·xk) 검색
 *   · 필터: 조회 언어 4단 세그먼트(전체·en·ja·zh) · ❤️ 좋아요(전체 덱 좋아요 기준)
 *   · 결과 카드 클릭 → 해당 덱/카드로 점프(카드 앞면)
 *
 *   PR #48 — 3트랙 코어 확장: 범위 순환에 `zh`를 추가하고, 인덱스·좋아요 조회를 DECK_ORDER 기반으로 일반화했다.
 *            아직 중국어 시드가 없어 ZH 범위는 0건으로 정상 표시된다(PR #50 에서 시드 추가).
 */

const SCOPE_ORDER: BrowseScope[] = ['all', 'en', 'ja', 'zh'];
/** 언어 이름은 각 언어 표기 그대로 둔다(PR #64 세그먼트: 전체 · English · 日本語 · 中文). `all` 만 UI 언어 i18n 키 사용. */
const SCOPE_FIXED_LABELS: Record<Exclude<BrowseScope, 'all'>, string> = {
  en: 'English',
  ja: '日本語',
  zh: '中文',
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
  /** P1-4 — useProgress 가 파생한 덱별 좋아요 집합(타 덱 좋아요도 최신 상태). 미지정 덱은 저장소 스냅샷 폴백 */
  likesByDeck?: Partial<LikesByDeck>;
  onSelectResult: (deck: TrackId, itemId: string) => void;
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
  likesByDeck,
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

  /* P1-4 — 덱별 좋아요 집합을 한 곳에서 만든다. 현재 덱은 likedIds(useProgress 최신 상태),
   * 타 덱은 App 이 넘긴 useProgress 파생 맵(likesByDeck)을 우선 쓰고, 없을 때만 저장소 스냅샷으로 폴백한다.
   * `❤️ 좋아요 (N)` 라벨 숫자 · 좋아요 필터 결과 · 하트 표시가 모두 이 단일 헬퍼(likesOf)를 공유한다. */
  const resolvedLikesByDeck = useMemo<LikesByDeck>(() => {
    const out = {} as LikesByDeck;
    for (const deck of DECK_ORDER) {
      if (deck === currentDeck) out[deck] = likedIds;
      else out[deck] = likesByDeck?.[deck] ?? new Set(readDeckLikedIds(deck));
    }
    return out;
  }, [likedIds, currentDeck, likesByDeck]);
  const likesOf = useMemo(() => createLikesLookup(resolvedLikesByDeck), [resolvedLikesByDeck]);

  const searchResult = useMemo(
    () =>
      runBrowseSearch({
        query: debouncedQuery,
        allIndex,
        scope,
        filter,
        likesOf,
        lang,
        emptyListText: t('emptyList'),
        noLikedResultsText: t('noLikedResults'),
        noResultsText: t('noResults'),
      }),
    [debouncedQuery, allIndex, scope, filter, likesOf, lang, t],
  );
  /* P1-4 — 라벨 숫자도 좋아요 필터와 같은 scope · 같은 집합(likedEntriesInScope)에서 센다. */
  const likedCountInScope = useMemo(
    () => countLikedInScope(allIndex, scope, likesOf),
    [allIndex, scope, likesOf],
  );

  const hasMoreResults = !searchResult.emptyMessage && searchResult.results.length > visibleLimit;
  const nextPageCount = Math.min(BROWSE_PAGE_SIZE, searchResult.results.length - visibleLimit);

  const handleLikedToggle = () => {
    onFilterChange(filter === 'liked' ? 'all' : 'liked');
  };

  const handleScopeKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const idx = SCOPE_ORDER.indexOf(scope);
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % SCOPE_ORDER.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + SCOPE_ORDER.length) % SCOPE_ORDER.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = SCOPE_ORDER.length - 1;
    if (nextIdx === null) return;
    e.preventDefault();
    const nextScope = SCOPE_ORDER[nextIdx];
    setScope(nextScope);
    const tab = document.getElementById(`browseScopeTab-${nextScope}`);
    if (tab) tab.focus();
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
            {t('browseTitle')}
          </div>
          <button
            type="button"
            className="browse-back-btn"
            id="browseSheetCloseBtn"
            onClick={requestClose}
          >
            {t('browseBackToCard')}
          </button>
        </div>
        <div className="search-box-wrap" style={{ marginTop: 0 }}>
          <input
            type="text"
            className="search-input-roomy"
            id="sheetBrowseInput"
            ref={inputRef}
            placeholder={t('browseSearchPlaceholder')}
            aria-label={t('browseSearchPlaceholder')}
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
        <div
          className="browse-scope-segment"
          id="sheetBrowseFilterRow"
          role="tablist"
          aria-label={t('browseScopeAria')}
          onKeyDown={handleScopeKeyDown}
        >
          {SCOPE_ORDER.map((s) => {
            const active = scope === s;
            return (
              <button
                key={s}
                type="button"
                role="tab"
                id={`browseScopeTab-${s}`}
                data-scope={s}
                aria-selected={active}
                tabIndex={active ? 0 : -1}
                className={`browse-scope-tab${active ? ' is-active' : ''}`}
                onClick={() => setScope(s)}
              >
                {s === 'all' ? t('browseFilterAll') : SCOPE_FIXED_LABELS[s]}
              </button>
            );
          })}
        </div>
        <div className="browse-count-row">
          <div className="browse-count-label" id="sheetBrowseCountLabel">
            {searchResult.countText}
          </div>
          <button
            type="button"
            className={`browse-liked-toggle${filter === 'liked' ? ' active' : ''}`}
            id="sheetFilterLikedBtn"
            data-filter="liked"
            aria-pressed={filter === 'liked'}
            onClick={handleLikedToggle}
          >
            {t('browseFilterLiked', { n: likedCountInScope })}
          </button>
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
