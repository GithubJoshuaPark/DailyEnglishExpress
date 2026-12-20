import type { ReactNode } from 'react';
import type { DeckMeta, UiLang } from '../types/express';

/**
 * 상단 바 — 라이브 `index.html` 의 `header.topbar` 1:1 이식.
 *  · 좌측 브랜드: `{건수} {Eng|Jpn}`
 *  · 우측: 🔍 검색(찾아보기 바텀시트) · ❤️ 좋아요 필터 칩 · ··· 더보기 버튼(+ MoreSheet 드롭다운)
 * 테마·언어 순환(한/En/日)·트랙 전환은 더보기 메뉴(MoreSheet · TrackBar) 안에 있다.
 */
export interface HeaderProps {
  lang: UiLang;
  meta: DeckMeta;
  itemCount: number;
  likedCount: number;
  filterLikedActive: boolean;
  onOpenSearch: () => void;
  onToggleLikedFilter: () => void;
  moreOpen: boolean;
  onToggleMore: () => void;
  /** MoreSheet 드롭다운 (`.more-menu`) */
  moreMenu: ReactNode;
}

export function Header({
  lang,
  meta,
  itemCount,
  likedCount,
  filterLikedActive,
  onOpenSearch,
  onToggleLikedFilter,
  moreOpen,
  onToggleMore,
  moreMenu,
}: HeaderProps) {
  const brandLabel = itemCount > 0 ? `${itemCount} ${meta.name}` : `${meta.name} (0)`;
  const moreText = lang === 'en' ? 'More' : lang === 'ja' ? 'その他' : '더보기';

  return (
    <header className="topbar stagger-in">
      <div className="brand">
        <span id="brandLabel">{brandLabel}</span>
      </div>
      <div className="topbar-actions">
        <button
          type="button"
          className="hud-search-btn prj-btn-icon"
          id="hudSearchBtn"
          aria-label="검색"
          title="검색"
          onClick={onOpenSearch}
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.2-3.2" />
          </svg>
        </button>
        <button
          type="button"
          className={`hud-filter-chip${filterLikedActive ? ' active' : ''}`}
          id="hudFilterLiked"
          title="좋아요 필터"
          onClick={onToggleLikedFilter}
        >
          ❤️ {likedCount}
        </button>
        <button
          type="button"
          className="btn-more"
          id="moreBtn"
          aria-label="더보기 메뉴"
          aria-expanded={moreOpen}
          onClick={(e) => {
            e.stopPropagation();
            onToggleMore();
          }}
        >
          ··· <span id="moreText">{moreText}</span>
        </button>
        {moreMenu}
      </div>
    </header>
  );
}
