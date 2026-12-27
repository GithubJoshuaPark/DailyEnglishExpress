import type { ReactNode } from 'react';
import { DECK_ORDER } from '../config/decks';
import type { TrackId, UiLang } from '../types/express';

/**
 * 상단 바 — 라이브 `index.html` 의 `header.topbar` 이식 + PR #60 세그먼트 덱 탭.
 *  · 좌측: `[ EN 167 | JP 316 | CH 54 ]` 3단 세그먼트 캡슐 탭(`#brandLabel` · role="tablist")
 *    — 활성 덱 탭은 해당 언어 포인트 컬러 필 + 고대비 글씨, 비활성 탭은 회색 톤.
 *    클릭하면 즉시 해당 덱(`en`/`ja`/`zh`)으로 전환한다(PR #60 — 하단 독의 덱 전환 버튼 제거).
 *  · 우측: 🔍 검색(찾아보기 바텀시트) · ··· 더보기 버튼(+ MoreSheet 드롭다운) — 2버튼
 *    (PR #59 — ❤️ 좋아요 필터 칩 제거: 좋아요 필터는 찾아보기 🔍 페이지 `#sheetFilterLikedBtn` 에서 토글한다)
 * 테마·언어 순환(한/En/日) 등은 더보기 메뉴(MoreSheet · TrackBar) 안에 있다.
 * 카운트는 하드코딩하지 않고 `counts[deck]`(= 덱별 `deckItems.length`)를 그대로 표시한다.
 */
export interface HeaderProps {
  lang: UiLang;
  deck: TrackId;
  counts: Record<TrackId, number>;
  onSwitchDeck: (next: TrackId) => void;
  onOpenSearch: () => void;
  moreOpen: boolean;
  onToggleMore: () => void;
  /** MoreSheet 드롭다운 (`.more-menu`) */
  moreMenu: ReactNode;
}

/** PR #60 — 상단 세그먼트 탭 라벨(EN · JP · CH). 순서는 DECK_ORDER(en → ja → zh) */
const DECK_TAB_LABELS: Record<TrackId, string> = { en: 'EN', ja: 'JP', zh: 'CH' };

export function Header({
  lang,
  deck,
  counts,
  onSwitchDeck,
  onOpenSearch,
  moreOpen,
  onToggleMore,
  moreMenu,
}: HeaderProps) {
  const moreText = lang === 'en' ? 'More' : lang === 'ja' ? 'その他' : '더보기';
  const deckAria =
    lang === 'en' ? 'Study deck' : lang === 'ja' ? '学習デッキ' : '학습 덱';

  return (
    <header className="topbar stagger-in">
      <div
        className="deck-segment"
        id="brandLabel"
        role="tablist"
        aria-label={deckAria}
      >
        {DECK_ORDER.map((tabDeck) => {
          const code = DECK_TAB_LABELS[tabDeck];
          const count = counts[tabDeck] ?? 0;
          const active = deck === tabDeck;
          return (
            <button
              key={tabDeck}
              type="button"
              role="tab"
              id={`deckTab-${tabDeck}`}
              className={`deck-tab is-${tabDeck}${active ? ' is-active' : ''}`}
              data-deck-tab={tabDeck}
              data-count={count}
              aria-selected={active}
              aria-label={`${code} ${count}`}
              title={`${code} ${count}`}
              onClick={() => onSwitchDeck(tabDeck)}
            >
              <span className="deck-tab-code">{code}</span>
              <span className="deck-tab-count">{count}</span>
            </button>
          );
        })}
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
