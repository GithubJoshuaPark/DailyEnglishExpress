import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import appIconUrl from '../../icon-192.png';
import { FlipSoundRow } from './FlipSoundRow';
import type { ToastType } from './ShareToast';
import { LANG_META } from '../hooks/useLangCycle';
import { DECK_META } from '../config/decks';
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
 * 더보기 메뉴 — PR #16 iOS 설정 스타일 4그룹 카드 + 1줄 슬림 개편.
 *   · 학습 · 이동: 학습 언어(Deck) · 🧠 퀴즈 · 지식맵 · 학습 회고 · 🔀 셔플(PR #58 — 카드 우상단에서 이동)
 *   · 화면 · 감각: 글씨체 · 글자 크기(FontSizeToggle 슬롯) · 테마 · 카드 순서 순환 · UI 언어 한/En/日
 *     (PR #17 — 이 그룹 5행 왼쪽 이모지 제거 · 오른쪽 상태 칩 `☀️ 라이트`/`🌙 다크` 등은 유지)
 *   · 소리 · 효과: ♪ 종이 소리 + 🃏 카드 넘김 소리(`FlipSoundRow` · `data-testid="flip-sound-cycle"` · PR #15)
 *   · 공유 · 앱: 📤 공유 · PDF 내보내기 · 📲 앱 설치 안내(PR #11) · 본 기록 초기화 · 🧹 로컬캐시 초기화
 *   · 하단 요약: 학습 통계(`#menuStats`)
 * 기존 DOM ID · `data-testid` · `data-fs-lock="1"` 은 모두 그대로 보존한다.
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
  onToast: (message: string, type?: ToastType) => void;
  onOpenQuiz: () => void;
  onOpenKnowledgeMap: () => void;
  onOpenReview: () => void;
  /** PR #58 — 🔀 셔플: 카드를 3그룹(안 본 것 → 봤지만 안 외운 것 → 외운 것)으로 섞고 첫 카드로 이동 + 메뉴 닫기 */
  onShuffle: () => void;
  /** 📲 앱 설치 안내(PwaInstallSheet) 열기 — 더보기 메뉴를 닫고 공용 시트를 띄운다 (PR #11) */
  onOpenPwaInstall: () => void;
  /** 현재 선택된 글씨체 표시 이름 (`#menuFontCurrent`) — UI 언어로 현지화된 값 (PR #17) */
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

function cardOrderModeLabel(t: (key: string) => string, mode: CardOrderMode): string {
  if (mode === 'legacy') return t('cardOrderLegacy');
  if (mode === 'unseen') return t('cardOrderUnseen');
  return t('cardOrderLatest');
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
  onShuffle,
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
      {/* ── 1. 학습 · 이동 ── */}
      <div className="menu-group" role="group" aria-labelledby="menuGroupLearn">
        <div className="menu-group-title" id="menuGroupLearn">
          {t('menuGroupLearn')}
        </div>
        <div className="menu-card">
          {/* Deck Selector (SelectStudyLangToggleBtn: fill) */}
          <div className="menu-deck-box" id="menuDeckBox">
            <div className="menu-deck-title">
              <span id="deckSelectLabel">{t('menuDeckLabel')}</span>
              <span
                id="deckActiveBadge"
                data-fs-lock="1"
                style={{
                  fontSize: '10px',
                  padding: '1px 6px',
                  borderRadius: '6px',
                  background: 'var(--accent-soft)',
                  color: 'var(--accent)',
                  /* PR #20 — 굵기는 #moreMenu 규칙(700 · 합성 굵게 포함)을 따른다 */
                }}
              >
                {DECK_META[deck].badge}
              </span>
            </div>
            <div id="menuStudyLangSlot">{trackToggle}</div>
          </div>

          <button type="button" className="menu-item" id="menuQuiz" onClick={closeThen(onOpenQuiz)}>
            <span className="menu-item-main">
              <span className="menu-item-icon" aria-hidden="true" data-fs-lock="1">
                🧠
              </span>
              <span className="menu-item-text">{t('menuQuiz')}</span>
            </span>
          </button>
          <button
            type="button"
            className="menu-item"
            id="menuWordCloud"
            onClick={closeThen(onOpenKnowledgeMap)}
          >
            <span className="menu-item-main">
              <img
                className="menu-item-icon-img"
                src={appIconUrl}
                alt=""
                width={18}
                height={18}
              />
              <span className="menu-item-text">{t('menuWordCloud')}</span>
            </span>
          </button>
          <button
            type="button"
            className="menu-item"
            id="menuReview"
            onClick={closeThen(onOpenReview)}
          >
            <span className="menu-item-main">
              <span className="menu-item-icon" aria-hidden="true" data-fs-lock="1">
                📊
              </span>
              <span className="menu-item-text" id="menuReviewLabel">
                {t('menuReview')}
              </span>
            </span>
          </button>
          {/* PR #58 — 🔀 셔플: 카드 우상단에서 더보기 ‘학습 · 이동’ 그룹으로 이동. 클릭 시 셔플 실행 + 메뉴 닫기 + shuffledToast */}
          <button
            type="button"
            className="menu-item"
            id="menuShuffleBtn"
            aria-label={t('menuShuffle')}
            onClick={closeThen(onShuffle)}
          >
            <span className="menu-item-main">
              <span className="menu-item-icon" aria-hidden="true" data-fs-lock="1">
                🔀
              </span>
              <span className="menu-item-text" id="menuShuffleLabel">
                {t('menuShuffle')}
              </span>
            </span>
          </button>
        </div>
      </div>

      {/* ── 2. 화면 · 감각 ── */}
      <div className="menu-group" role="group" aria-labelledby="menuGroupDisplay">
        <div className="menu-group-title" id="menuGroupDisplay">
          {t('menuGroupDisplay')}
        </div>
        <div className="menu-card">
          <button
            type="button"
            className="menu-item"
            id="menuFontSelect"
            onClick={onOpenFontSelect}
          >
            <span className="menu-item-main">
              <span className="menu-item-text">{t('menuFontLabel')}</span>
            </span>
            <strong id="menuFontCurrent" className="menu-item-value">
              {fontName}
            </strong>
          </button>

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
            <span className="menu-item-main">
              <span className="menu-item-text" id="menuThemeLabel">
                {t('menuThemeLabel')}
              </span>
            </span>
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

          <div className="menu-ctl-row">
            <span className="menu-ctl-label" id="menuLangLabel">
              {t('menuLangLabel')}
            </span>
            {/* PR #14 — 한/En/日 작은 알약 칩은 글자 크기 스케일에서 고정 ([data-fs-lock]) */}
            <div
              className="menu-lang-pills"
              id="menuLangPills"
              role="group"
              aria-label="UI Language"
              data-fs-lock="1"
            >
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
        </div>
      </div>

      {/* ── 3. 소리 · 효과 ── */}
      <div className="menu-group" role="group" aria-labelledby="menuGroupSound">
        <div className="menu-group-title" id="menuGroupSound">
          {t('menuGroupSound')}
        </div>
        <div className="menu-card">
          <button
            type="button"
            className={`menu-item${soundEnabled ? ' on' : ''}`}
            id="soundToggle"
            aria-pressed={soundEnabled}
            onClick={onToggleSound}
          >
            <span className="menu-item-main">
              <span className="menu-item-text" id="soundLabel">
                {t(soundEnabled ? 'menuSoundOn' : 'menuSoundOff')}
              </span>
            </span>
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
        </div>
      </div>

      {/* ── 4. 공유 · 앱 ── */}
      <div className="menu-group" role="group" aria-labelledby="menuGroupShare">
        <div className="menu-group-title" id="menuGroupShare">
          {t('menuGroupShare')}
        </div>
        <div className="menu-card">
          <button
            type="button"
            className="menu-item"
            id="menuShareBtn"
            title={t('shareTitle')}
            aria-label={t('shareAria')}
            onClick={onShare}
          >
            <span className="menu-item-text" id="menuShareLabel">
              {t('menuShareLabel')}
            </span>
          </button>
          <button
            type="button"
            className="menu-item"
            id="downloadPdf"
            onClick={closeThen(onDownloadPdf)}
          >
            <span className="menu-item-text">{t('downloadPdf')}</span>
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
            <span className="menu-item-text" id="menuPwaInstallLabel">
              {t('morePwaInstall')}
            </span>
          </button>
          <button type="button" className="menu-item" id="resetSeen" onClick={closeThen(onResetSeen)}>
            <span className="menu-item-text" id="resetSeenLabel">
              {t('resetSeen')}
            </span>
          </button>
          <button
            type="button"
            className="menu-item"
            id="menuClearCache"
            onClick={closeThen(onClearCache)}
          >
            <span className="menu-item-text" id="menuClearCacheLabel">
              {t('menuClearCache')}
            </span>
          </button>
        </div>
      </div>

      {/* ── 하단 요약: 학습 통계 ── */}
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
