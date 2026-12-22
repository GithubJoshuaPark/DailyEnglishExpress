import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import appIconUrl from '../../icon-192.png';
import { FlipSoundRow } from './FlipSoundRow';
import { LANG_META } from '../hooks/useLangCycle';
import type {
  CardOrderMode,
  I18nVars,
  StudyStats,
  TrackId,
  UiLang,
} from '../types/express';
import {
  cycleFlipSound,
  getFlipSound,
  playFlipSound,
  preloadBookFlipAudio,
  type FlipSoundKind,
} from '../utils/flipSound';
import { playTap } from '../utils/sound';

/**
 * 더보기 메뉴 — 라이브 `index.html` `#moreMenu` 드롭다운 · `setLanguage()` · `loadSoundSetting()` 이식.
 *   · 학습 언어(Deck) 전환(TrackBar fill) · 퀴즈 · 지식맵 · 학습 회고(ReviewSheet)
 *   · 글씨체(FontSelectModal) · 글자 크기(FontSizeToggle 슬롯) · 테마 · 카드 순서 순환 · UI 언어 한/En/日 · 공유
 *   · 📲 앱 설치 안내(`#menuPwaInstall` · `data-testid="more-pwa-install"` → PwaInstallSheet · PR #11)
 *   · 종이 소리 + 🃏 카드 넘김 소리(`FlipSoundRow` · `data-testid="flip-sound-cycle"` · 기본 → 책 넘김 → 빗자루 · PR #15)
 *   · PDF 내보내기 · 본 기록 초기화 · 로컬캐시 초기화 · 학습 통계
 */

export interface MoreSheetProps {
  open: boolean;
  onClose: () => void;
  lang: UiLang;
  t: (key: string, vars?: I18nVars) => string;
  isDark: boolean;
  toggleTheme: () => void;
  setLang: (next: UiLang, persist?: boolean) => void;
  deck: TrackId;
  itemCount: number;
  stats: StudyStats;
  /** 카드 노출 순서 모드 (`latest` | `legacy` | `unseen`) */
  cardOrderMode: CardOrderMode;
  /** 카드 순서 순환토글 — 최신 → 래거시 → 미열람 → 최신 */
  onCycleCardOrder: () => void;
  /** TrackBar(fill) — 학습 언어 전환 */
  trackToggle: ReactNode;
  soundEnabled: boolean;
  onToggleSound: () => void;
  /** 토스트 표시 — 카드 넘김 소리 순환 피드백(PR #15) */
  onToast: (message: string) => void;
  onOpenQuiz: () => void;
  onOpenKnowledgeMap: () => void;
  onOpenReview: () => void;
  /** 📲 앱 설치 안내(PwaInstallSheet) 열기 — 더보기 메뉴를 닫고 공용 시트를 띄운다 (PR #11) */
  onOpenPwaInstall: () => void;
  /** 현재 선택된 글씨체 표시 이름 (`#menuFontCurrent`) */
  fontName: string;
  onOpenFontSelect: () => void;
  /** 현재 적용된 글자 크기 delta(0/2/4/6px) — 라벨 옆 ` · +2` 표시용 */
  fontSizeDelta: number;
  /** `#menuFontSizeSlot` 에 들어가는 글자 크기 토글(FontSizeToggle) */
  fontSizeToggle: ReactNode;
  onShare: () => void;
  onResetSeen: () => void;
  onClearCache: () => void;
  onDownloadPdf: () => void;
}

const UI_LANGS: UiLang[] = ['ko', 'en', 'ja'];

function deckSelectLabel(lang: UiLang): string {
  if (lang === 'en') return 'Learning Deck';
  return '학습 언어 · Deck';
}

function cardOrderModeLabel(t: (key: string) => string, mode: CardOrderMode): string {
  if (mode === 'legacy') return t('cardOrderLegacy');
  if (mode === 'unseen') return t('cardOrderUnseen');
  return t('cardOrderLatest');
}

function soundLabel(lang: UiLang, enabled: boolean): string {
  if (enabled) {
    if (lang === 'en') return '♪ Page sound on';
    if (lang === 'ja') return '♪ ページ音 オン';
    return '♪ 종이 소리 켜짐 · Page sound on';
  }
  if (lang === 'en') return '♪ Page sound off';
  if (lang === 'ja') return '♪ ページ音 オフ';
  return '♪ 종이 소리 꺼짐 · Page sound off';
}

export function MoreSheet({
  open,
  onClose,
  lang,
  t,
  isDark,
  toggleTheme,
  setLang,
  deck,
  itemCount,
  stats,
  cardOrderMode,
  onCycleCardOrder,
  trackToggle,
  soundEnabled,
  onToggleSound,
  onToast,
  onOpenQuiz,
  onOpenKnowledgeMap,
  onOpenReview,
  onOpenPwaInstall,
  fontName,
  onOpenFontSelect,
  fontSizeDelta,
  fontSizeToggle,
  onShare,
  onResetSeen,
  onClearCache,
  onDownloadPdf,
}: MoreSheetProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Element | null;
      if (!target) return;
      if (rootRef.current && rootRef.current.contains(target)) return;
      if (typeof target.closest === 'function' && target.closest('#moreBtn')) return;
      onClose();
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, [open, onClose]);

  /* ── PR #15 — 🃏 카드 넘김 소리: 저장된 종류(기본 'default') · 탭 시 순환 + 바로 미리 듣기 ── */
  const [flipKind, setFlipKind] = useState<FlipSoundKind>(() => getFlipSound());
  const flipLabelOf = (kind: FlipSoundKind): string => {
    if (kind === 'book') return t('flipSoundBook');
    if (kind === 'broom') return t('flipSoundBroom');
    return t('flipSoundDefault');
  };
  const handleCycleFlipSound = () => {
    const next = cycleFlipSound();
    setFlipKind(next);
    // 미리 듣기 — 카드 넘김/뒤집기와 같은 함수에 방금 고른 종류를 넘긴다
    playFlipSound(next);
    const name = flipLabelOf(next);
    const raw = t('flipSoundToast', { name });
    onToast(raw && raw !== 'flipSoundToast' ? raw : `넘김 소리 · ${name}`);
  };

  // PR #15 — 더보기 메뉴를 여는 순간 책 넘김 녹음 파일(약 12KB)을 미리 받아 디코드해 두어 0ms 재생
  useEffect(() => {
    if (!open || !soundEnabled) return;
    preloadBookFlipAudio();
  }, [open, soundEnabled]);

  const cardOrderText = cardOrderModeLabel(t, cardOrderMode);
  const cardOrderAria = t('cardOrderCycleAria', { mode: cardOrderText });

  const quizText =
    stats.lastQuizScore !== null
      ? `${t('quizLabel')}: ${stats.lastQuizScore} / ${stats.lastQuizTotal ?? 10}`
      : t('quizNotStarted');

  const closeThen = (fn: () => void) => () => {
    onClose();
    fn();
  };

  return (
    <div className={`more-menu${open ? ' open' : ''}`} id="moreMenu" role="menu" ref={rootRef}>
      {/* Deck Selector (SelectStudyLangToggleBtn: fill) */}
      <div className="menu-deck-box" id="menuDeckBox">
        <div className="menu-deck-title">
          <span id="deckSelectLabel">{deckSelectLabel(lang)}</span>
          <span
            id="deckActiveBadge"
            data-fs-lock="1"
            style={{
              fontSize: '10px',
              padding: '1px 6px',
              borderRadius: '6px',
              background: 'var(--accent-soft)',
              color: 'var(--accent)',
              fontWeight: 800,
            }}
          >
            {deck === 'ja' ? 'JA' : 'EN'}
          </span>
        </div>
        <div id="menuStudyLangSlot">{trackToggle}</div>
      </div>

      <button type="button" className="menu-item" id="menuQuiz" onClick={closeThen(onOpenQuiz)}>
        <span>{t('menuQuiz')}</span>
      </button>
      <button type="button" className="menu-item" id="menuWordCloud" onClick={closeThen(onOpenKnowledgeMap)}>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
          <img
            src={appIconUrl}
            alt=""
            width={18}
            height={18}
            style={{ borderRadius: '5px', flexShrink: 0 }}
          />
          지식맵 · Knowledge Map
        </span>
      </button>
      <button
        type="button"
        className="menu-item"
        id="menuReview"
        onClick={closeThen(onOpenReview)}
      >
        <span id="menuReviewLabel">{t('menuReview')}</span>
      </button>
      <button
        type="button"
        className="menu-item"
        id="menuFontSelect"
        onClick={onOpenFontSelect}
      >
        <span>
          ✍️ 글씨체 ·{' '}
          <strong id="menuFontCurrent" style={{ color: 'var(--accent)' }}>
            {fontName}
          </strong>
        </span>
      </button>

      <div className="menu-divider" />

      <button
        type="button"
        className="menu-item"
        id="menuThemeBtn"
        aria-pressed={isDark}
        onClick={() => {
          toggleTheme();
          playTap();
        }}
      >
        <span id="menuThemeLabel">{t('menuThemeLabel')}</span>
        <span className="menu-ctl-chip" id="menuThemeState">
          {t(isDark ? 'menuThemeDark' : 'menuThemeLight')}
        </span>
      </button>

      <div className="menu-ctl-row" id="menuCardOrderRow">
        <span className="menu-ctl-label" id="menuCardOrderLabel">
          {t('menuCardOrderLabel')}
        </span>
        <button
          type="button"
          className="prj-btn card-order-toggle"
          id="menuCardOrderBtn"
          data-order={cardOrderMode}
          title={cardOrderAria}
          aria-label={cardOrderAria}
          onClick={onCycleCardOrder}
        >
          <span id="menuCardOrderState">{cardOrderText}</span>
          <span className="cot-cycle" aria-hidden="true">
            ⇄
          </span>
        </button>
      </div>

      <div className="menu-ctl-row" id="menuFontSizeRow">
        <span className="menu-ctl-label" id="menuFontSizeLabel">
          {t('menuFontSizeLabel')}{' '}
          <strong id="menuFontSizeValue" style={{ color: 'var(--accent)' }}>
            · +{fontSizeDelta}
          </strong>
        </span>
        <div className="menu-ctl-slot" id="menuFontSizeSlot">
          {fontSizeToggle}
        </div>
      </div>

      <div className="menu-ctl-row">
        <span className="menu-ctl-label" id="menuLangLabel">
          {t('menuLangLabel')}
        </span>
        {/* PR #14 — 한/En/日 작은 알약 칩은 글자 크기 스케일에서 고정 ([data-fs-lock]) */}
        <div className="menu-lang-pills" id="menuLangPills" role="group" aria-label="UI Language" data-fs-lock="1">
          {UI_LANGS.map((code) => {
            const on = code === lang;
            return (
              <button
                key={code}
                type="button"
                className={`menu-lang-pill${on ? ' active' : ''}`}
                data-lang={code}
                aria-pressed={on}
                onClick={() => {
                  if (code !== lang) {
                    playTap();
                    setLang(code, true);
                  }
                }}
              >
                {LANG_META[code].short}
              </button>
            );
          })}
        </div>
      </div>

      <button
        type="button"
        className="menu-item"
        id="menuShareBtn"
        title={t('shareTitle')}
        aria-label={t('shareAria')}
        onClick={onShare}
      >
        <span id="menuShareLabel">{t('menuShareLabel')}</span>
      </button>

      {/* PR #11 — 📲 앱 설치 안내(홈 화면에 바로가기 아이콘 추가) — iOS·Android 주요 브라우저별 안내 시트 */}
      <button
        type="button"
        className="menu-item"
        id="menuPwaInstall"
        data-testid="more-pwa-install"
        title={t('morePwaInstallDesc')}
        onClick={closeThen(onOpenPwaInstall)}
      >
        <span id="menuPwaInstallLabel">{t('morePwaInstall')}</span>
      </button>

      <div className="menu-divider" />

      <button
        type="button"
        className={`menu-item${soundEnabled ? ' on' : ''}`}
        id="soundToggle"
        aria-pressed={soundEnabled}
        onClick={onToggleSound}
      >
        <span id="soundLabel">{soundLabel(lang, soundEnabled)}</span>
      </button>
      {/* PR #15 — 🃏 카드 넘김 소리: 종이 소리가 켜져 있을 때만 바로 아래에 보이는 컴팩트 1줄 순환 행 */}
      <FlipSoundRow
        kind={flipKind}
        enabled={soundEnabled}
        label={t('flipSoundTitle')}
        desc={t('flipSoundDesc')}
        valueLabel={flipLabelOf(flipKind)}
        onCycle={handleCycleFlipSound}
        ariaLabel={`${t('flipSoundTitle')} — ${t('flipSoundDesc')}`}
      />
      <button
        type="button"
        className="menu-item"
        id="downloadPdf"
        onClick={closeThen(onDownloadPdf)}
      >
        <span>{t('downloadPdf')}</span>
      </button>
      <button type="button" className="menu-item" id="resetSeen" onClick={closeThen(onResetSeen)}>
        <span id="resetSeenLabel">{t('resetSeen')}</span>
      </button>
      <button type="button" className="menu-item" id="menuClearCache" onClick={closeThen(onClearCache)}>
        <span id="menuClearCacheLabel">{t('menuClearCache')}</span>
      </button>

      <div className="menu-divider" />

      <div className="menu-stat" id="menuStats">
        <span id="statSeen">
          {stats.seen} / {itemCount} {t('seenUnit')}
        </span>{' '}
        ·{' '}
        <span id="statKnow">
          {stats.known} {t('knownUnit')}
          {stats.due > 0 ? ` · ${t('dueUnit')} ${stats.due}` : ''}
        </span>
        <br />
        <span id="statQuiz">{quizText}</span>
      </div>
    </div>
  );
}
