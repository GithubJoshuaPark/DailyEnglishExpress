import type { TrackId, UiLang } from '../types/express';
import { DECK_ORDER } from '../config/decks';

/**
 * 학습 트랙 바 — 라이브 `SelectStudyLangToggleBtn()` (`js/daily-express-app.js`) 이식.
 *
 *   · `compact` — (PR #60 이전) 하단 독 `#dockStudyLangSlot` 의 전환 버튼. 지금은 상단 `EN · JP · CH`
 *                 세그먼트(`Header.tsx`)가 덱 전환을 맡아 하단 독에서 쓰지 않는다(컴포넌트 호환용으로 유지).
 *   · `fill`    — 더보기 메뉴 `#menuStudyLangSlot` 의 "🌐 학습 언어 · Deck" 전체 폭 버튼
 *
 *   PR #48 — 3트랙 코어 확장: 옵션 순서는 DECK_ORDER(`en → ja → zh → en`)를 따른다.
 *
 * 두 버튼 모두 라이브와 같은 클래스(`prj-btn study-lang-toggle is-*`)와 문구·aria 를 사용한다.
 * 진행률(`seenCount`)과 트랙별 건수(`counts`)는 `data-*` 속성으로 노출해 더보기 통계·진행 표시와 동기화한다.
 *
 * PR #19 — fill(더보기 메뉴) 버튼 안, 우측 `⇄` 바로 앞에 **현재 덱 등록 콘텐츠 수 배지**(`#menuStudyLangCount` ·
 * `data-fs-lock="1"`)를 표시한다. 상단 헤더 `{개수} Eng` / `{개수} Jpn` 과 같은 소스(`counts[deck]` = `deckItems.length`)라
 * 학습 언어를 바꾸면 헤더와 버튼 안 숫자가 즉시 함께 바뀐다. 하드코딩 없음 · i18n 문구 없음(순수 숫자).
 */

const STUDY_LANG_OPTIONS: Array<{
  deck: TrackId;
  flag: string;
  code: string;
  labels: Record<UiLang, string>;
}> = [
  { deck: 'en', flag: '🇺🇸', code: 'EN', labels: { ko: '영어', en: 'English', ja: '英語' } },
  { deck: 'ja', flag: '🇯🇵', code: 'JP', labels: { ko: '일본어', en: 'Japanese', ja: '日本語' } },
  { deck: 'zh', flag: '🇨🇳', code: 'ZH', labels: { ko: '중국어', en: 'Chinese', ja: '中国語' } },
];

export interface TrackBarProps {
  variant: 'compact' | 'fill';
  deck: TrackId;
  lang: UiLang;
  counts: Record<TrackId, number>;
  /** 현재 덱에서 본 기록(seen) 수 — 진행률 칩 표시용 */
  seenCount: number;
  onSwitchDeck: (next: TrackId) => void;
}

export function TrackBar({ variant, deck, lang, counts, seenCount, onSwitchDeck }: TrackBarProps) {
  const activeOpt = STUDY_LANG_OPTIONS.find((item) => item.deck === deck) || STUDY_LANG_OPTIONS[0];
  const langLabel = activeOpt.labels[lang] || activeOpt.labels.ko;
  const ariaSwitch =
    lang === 'en' ? 'Switch study language' : lang === 'ja' ? '学習言語を切り替え' : '학습 언어 전환';
  const nextIdx = (DECK_ORDER.indexOf(activeOpt.deck) + 1) % DECK_ORDER.length;
  const nextOpt: TrackId = DECK_ORDER[nextIdx];
  const total = counts[activeOpt.deck] || 0;
  const progress = `${seenCount} / ${total}`;

  return (
    <button
      type="button"
      id={variant === 'compact' ? 'dockStudyLangToggleBtn' : 'menuStudyLangToggleBtn'}
      className={`prj-btn study-lang-toggle is-${variant}`}
      data-display={variant}
      data-deck={deck}
      data-count={total}
      data-seen={seenCount}
      data-progress={progress}
      aria-label={`${ariaSwitch}: ${langLabel} (${progress})`}
      title={`${ariaSwitch} (${langLabel}) · ${progress}`}
      onClick={() => onSwitchDeck(nextOpt)}
    >
      {variant === 'compact' ? (
        <>
          <span className="slt-flag">{activeOpt.flag}</span>
          <span className="slt-code">{activeOpt.code}</span>
        </>
      ) : (
        <>
          <span className="slt-main">
            <span className="slt-flag">{activeOpt.flag}</span>
            <span className="slt-label">{langLabel}</span>
          </span>
          <span className="slt-meta">
            {/* PR #19 — 현재 덱 등록 콘텐츠 수(상단 헤더 `{개수} Eng` / `{개수} Jpn` 과 같은 counts[deck]) · 배지는 글자 크기 고정 */}
            <span className="slt-count" id="menuStudyLangCount" data-fs-lock="1">
              {total}
            </span>
            <span className="slt-cycle" aria-hidden="true">
              ⇄
            </span>
          </span>
        </>
      )}
    </button>
  );
}
