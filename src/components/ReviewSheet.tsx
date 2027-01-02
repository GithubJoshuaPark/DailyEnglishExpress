import { useLayoutEffect, useState } from 'react';
import type { DailyLogMap, I18nVars, UiLang } from '../types/express';
import type { ToastType } from './ShareToast';
import {
  formatReviewYearMonth,
  getMonthMetrics,
  getReviewMonthLabels,
  getReviewTargetMonth,
  getReviewYearBounds,
  getReviewYearOverview,
  type MasteredStats,
} from '../utils/review';
import {
  downloadReviewCardPng,
  generateReviewCardImage,
  type ReviewCardImage,
} from '../utils/reviewCard';

/**
 * 학습 회고 · 월간 비교 · 연간 회고 카드 — 라이브 `index.html` `#reviewModal` 마크업과
 * `js/daily-express-app.js` 의 `renderReview()` · `drawReviewCardCanvas()` · `generateReviewCard()` ·
 * `downloadReviewCardPng()` · `shareReviewCard()` 를 완전히 이식한 시트.
 *
 *   · 연도 탐색(‹ YYYY ›, 기록이 있는 가장 오래된 해 ~ 올해)
 *   · 이번 달 vs 지난 달 비교 카드 4지표(학습 표현 · 암기 · 퀴즈 · 활동 일수)
 *   · 12개월 막대 그래프(막대 탭/Enter·Space 로 비교 월 변경)
 *   · 연간 요약(총 학습 · 암기 완료 · 최장/현재 연속 · 퀴즈 · 활동 일수)
 *   · 연간 회고 카드(1080×1350 PNG) 미리보기 · 공유(navigator.share, 실패 시 PNG 저장) · PNG 저장
 *   데이터는 "단일 스토어"(useProgress: 권위 IDB `de_progress_v1` + 반응형 상태)가 공급하는
 *   `dailyLog` · `masteredStats` prop 을 그대로 쓴다(P1-8 — Review 가 localStorage 를 직접 읽지 않는다 ·
 *   열려 있는 동안에도 최신 상태를 반영한다).
 */

export interface ReviewSheetProps {
  open: boolean;
  onClose: () => void;
  lang: UiLang;
  t: (key: string, vars?: I18nVars) => string;
  onToast: (message: string, type?: ToastType) => void;
  /** useProgress.dailyLog — 권위 IDB 스토어에서 하이드레이션된 반응형 일일 로그 */
  dailyLog: DailyLogMap;
  /** useProgress.knownByDeck/leitnerByDeck 로 계산한 암기 완료 통계(P1-8 · 단일 스토어 파생) */
  masteredStats: MasteredStats;
}

export function ReviewSheet({ open, onClose, lang, t, onToast, dailyLog, masteredStats }: ReviewSheetProps) {
  const currentYear = new Date().getFullYear();
  const [reviewYear, setReviewYear] = useState<number>(currentYear);
  const [reviewMonth, setReviewMonth] = useState<number | null>(null);
  const [card, setCard] = useState<ReviewCardImage | null>(null);
  const [generating, setGenerating] = useState(false);

  // 라이브 openReview(): reviewMonth = null · reviewYear = 올해 → renderReview() (데이터는 useProgress prop)
  useLayoutEffect(() => {
    if (open) {
      setReviewMonth(null);
      setReviewYear(new Date().getFullYear());
    }
  }, [open]);

  const now = new Date();
  const curYear = now.getFullYear();
  const curMonth = now.getMonth() + 1;
  const bounds = getReviewYearBounds(dailyLog);
  const year = reviewYear >= bounds.min && reviewYear <= bounds.max ? reviewYear : curYear;
  const labels = getReviewMonthLabels(lang);
  const yearData = getReviewYearOverview(dailyLog, year, masteredStats);
  const targetMonth = getReviewTargetMonth(year, reviewMonth);
  const prevInfo = targetMonth === 1 ? { year: year - 1, month: 12 } : { year, month: targetMonth - 1 };
  const curM = yearData.months[targetMonth - 1];
  const prevM = getMonthMetrics(dailyLog, prevInfo.year, prevInfo.month);
  const isCurrent = year === curYear && targetMonth === curMonth;
  const empty = yearData.totals.total === 0;

  const compareTitle = isCurrent
    ? t('reviewCompareNow')
    : t('reviewComparePair')
        .replace('{a}', labels[targetMonth - 1])
        .replace('{b}', labels[prevInfo.month - 1]);
  const compareSub = `${formatReviewYearMonth(t, lang, year, targetMonth)} · ${formatReviewYearMonth(t, lang, prevInfo.year, prevInfo.month)}`;

  const metrics = [
    { key: 'seen', label: t('reviewMetricSeen'), cur: curM.seen, prev: prevM.seen },
    { key: 'known', label: t('reviewMetricKnown'), cur: curM.known, prev: prevM.known },
    { key: 'quiz', label: t('reviewMetricQuiz'), cur: curM.quiz, prev: prevM.quiz },
    { key: 'activeDays', label: t('reviewMetricDays'), cur: curM.activeDays, prev: prevM.activeDays },
  ];

  const months = yearData.months;
  const maxTotal = Math.max(1, ...months.map((m) => m.total));

  const ms = yearData.mastered;
  /* PR #49 — zhSeen 이 0 이면 기존 EN·JP 2트랙 문구 그대로(클러터 0 · 하위 호환) */
  const seenSub =
    yearData.totals.zhSeen > 0
      ? t('reviewSeenSubZh')
          .replace('{en}', String(yearData.totals.enSeen))
          .replace('{ja}', String(yearData.totals.jaSeen))
          .replace('{zh}', String(yearData.totals.zhSeen))
      : t('reviewSeenSub')
          .replace('{en}', String(yearData.totals.enSeen))
          .replace('{ja}', String(yearData.totals.jaSeen));
  const sumItems = [
    {
      label: t('reviewTotalStudied'),
      value: String(yearData.totals.seen),
      sub: seenSub,
      wide: false,
    },
    {
      label: t('reviewMastered'),
      value: String(ms.mastered),
      sub: t('reviewMasteredSub').replace('{box}', String(ms.box3Plus)).replace('{known}', String(ms.known)),
      wide: false,
    },
    {
      label: t('reviewLongestStreak'),
      value: `🔥 ${t('reviewDayValue').replace('{n}', String(yearData.longestStreak))}`,
      sub: `${t('reviewCurrentStreak')} ${t('reviewDayValue').replace('{n}', String(yearData.currentStreak))}`,
      wide: false,
    },
    {
      label: t('reviewQuizCount'),
      value: t('reviewTimesValue').replace('{n}', String(yearData.totals.quiz)),
      sub: '',
      wide: false,
    },
    {
      label: t('reviewActiveDays'),
      value: t('reviewDayValue').replace('{n}', String(yearData.totals.activeDays)),
      sub: '',
      wide: true,
    },
  ];

  const goPrevYear = () => {
    if (year <= bounds.min) return;
    setReviewMonth(null);
    setReviewYear(year - 1);
  };
  const goNextYear = () => {
    if (year >= bounds.max) return;
    setReviewMonth(null);
    setReviewYear(year + 1);
  };
  const selectMonth = (m: number) => {
    setReviewMonth(m);
  };

  const handleCreateCard = async () => {
    if (generating) return;
    setGenerating(true);
    try {
      /* P1-8 — localStorage 재읽기 없이 단일 스토어(useProgress) 최신 상태로 회고 카드를 만든다 */
      const freshData = getReviewYearOverview(dailyLog, reviewYear, masteredStats);
      const image = await generateReviewCardImage(reviewYear, freshData, lang, t, reviewMonth);
      setCard(image);
      onToast(t('reviewCardReady'), 'success');
    } catch {
      onToast(t('reviewShareFallback'), 'info');
    }
    setGenerating(false);
  };

  const handleSaveCard = () => {
    if (!card) return;
    downloadReviewCardPng(card.dataUrl, reviewYear);
    onToast(t('reviewCardSaved'), 'success');
  };

  const handleShareCard = async () => {
    if (!card) return;
    const shareYear = reviewYear;
    try {
      const nav = navigator as Navigator & {
        share?: (data: ShareData) => Promise<void>;
        canShare?: (data?: ShareData) => boolean;
      };
      if (card.blob && nav.share && nav.canShare) {
        const file = new File([card.blob], `daily-express-review-${shareYear}.png`, { type: 'image/png' });
        if (nav.canShare({ files: [file] })) {
          await nav.share({
            files: [file],
            title: t('reviewCardTitle').replace('{year}', String(shareYear)),
            text: t('reviewCardFooter'),
          });
          return;
        }
      }
    } catch (err) {
      const e = err as { name?: string } | null;
      if (e && (e.name === 'AbortError' || e.name === 'NotAllowedError')) return;
    }
    downloadReviewCardPng(card.dataUrl, shareYear);
    onToast(t('reviewShareFallback'), 'info');
  };

  return (
    <div
      className={`sheet-overlay${open ? ' open' : ''}`}
      id="reviewModal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sheet review-sheet" role="dialog" aria-modal="true" aria-labelledby="reviewTitle">
        <div className="sheet-header">
          <div className="sheet-title" id="reviewTitle">
            {t('reviewTitle')}
          </div>
          <button type="button" className="btn-close" id="reviewCloseBtn" onClick={onClose}>
            ✕
          </button>
        </div>
        <div className="sheet-body review-body" id="reviewBody">
          <div className="review-year-nav">
            <button
              type="button"
              className="prj-btn review-year-btn"
              id="reviewYearPrev"
              aria-label={t('reviewPrevYearAria')}
              disabled={year <= bounds.min}
              onClick={goPrevYear}
            >
              ‹
            </button>
            <div className="review-year-label" id="reviewYearLabel">
              {year}
            </div>
            <button
              type="button"
              className="prj-btn review-year-btn"
              id="reviewYearNext"
              aria-label={t('reviewNextYearAria')}
              disabled={year >= bounds.max}
              onClick={goNextYear}
            >
              ›
            </button>
          </div>

          <div className="review-empty" id="reviewEmpty" style={{ display: empty ? 'block' : 'none' }}>
            <div className="review-empty-emoji">🌱</div>
            <div className="review-empty-title" id="reviewEmptyTitle">
              {t('reviewEmptyTitle')}
            </div>
            <div className="review-empty-hint" id="reviewEmptyHint">
              {t('reviewEmptyHint')}
            </div>
          </div>

          <section className="review-card">
            <div className="review-card-head">
              <div className="review-card-title" id="reviewCompareTitle">
                {compareTitle}
              </div>
              <div className="review-card-sub" id="reviewCompareSub">
                {compareSub}
              </div>
            </div>
            <div className="review-compare-grid" id="reviewCompareGrid">
              {metrics.map((m) => {
                const diff = m.cur - m.prev;
                const prevLabel = t('reviewPrevValue').replace('{n}', String(m.prev));
                return (
                  <div key={m.key} className="review-metric" data-metric={m.key}>
                    <div className="review-metric-top">
                      <span className="review-metric-label">{m.label}</span>
                      {diff > 0 ? (
                        <span className="review-delta up">▲ +{diff}</span>
                      ) : diff < 0 ? (
                        <span className="review-delta down">▼ {diff}</span>
                      ) : (
                        <span className="review-delta" title={t('reviewNoChange')}>
                          —
                        </span>
                      )}
                    </div>
                    <div className="review-metric-main">
                      <span className="review-metric-cur">{m.cur}</span>
                    </div>
                    <div className="review-metric-prev">{prevLabel}</div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="review-card">
            <div className="review-card-head">
              <div className="review-card-title" id="reviewChartTitle">
                {t('reviewChartTitle')}
              </div>
              <div className="review-card-sub" id="reviewChartSub">
                {year}
              </div>
            </div>
            <div
              className="review-chart"
              id="reviewChart"
              role="group"
              aria-label={t('reviewChartAria')}
            >
              {months.map((mo, idx) => {
                const mNum = idx + 1;
                const pct = mo.total > 0 ? Math.max(8, Math.round((mo.total / maxTotal) * 100)) : 0;
                const isTarget = mNum === targetMonth;
                const hasVal = mo.total > 0;
                return (
                  <div
                    key={mNum}
                    className={`review-bar-col${isTarget ? ' is-target' : ''}`}
                    role="button"
                    tabIndex={0}
                    data-month={mNum}
                    aria-pressed={isTarget}
                    aria-label={`${labels[idx]} ${mo.total}`}
                    onClick={() => selectMonth(mNum)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        selectMonth(mNum);
                      }
                    }}
                  >
                    <span className="review-bar-val">{hasVal ? mo.total : ''}</span>
                    <span className="review-bar-track">
                      <span
                        className={`review-bar${hasVal ? ' has-val' : ''}`}
                        style={{ height: `${pct}%` }}
                      ></span>
                    </span>
                    <span className="review-bar-month">{labels[idx]}</span>
                  </div>
                );
              })}
            </div>
            <div className="review-chart-hint" id="reviewChartHint">
              {t('reviewChartTapHint')}
            </div>
          </section>

          <section className="review-card">
            <div className="review-card-head">
              <div className="review-card-title" id="reviewSummaryTitle">
                {t('reviewSummaryTitle')}
              </div>
              <div className="review-card-sub" id="reviewSummarySub">
                {year}
              </div>
            </div>
            <div className="review-summary-grid" id="reviewSummaryGrid">
              {sumItems.map((it) => (
                <div key={it.label} className={`review-sum-item${it.wide ? ' wide' : ''}`}>
                  <span className="review-sum-label">{it.label}</span>
                  <span className="review-sum-value">{it.value}</span>
                  {it.sub ? <span className="review-sum-sub">{it.sub}</span> : null}
                </div>
              ))}
            </div>
          </section>

          <section className="review-card">
            <div className="review-card-head">
              <div className="review-card-title" id="reviewShareTitle">
                {t('reviewShareSectionTitle')}
              </div>
            </div>
            <button
              type="button"
              className="prj-btn prj-btn-primary review-card-create"
              id="reviewCardCreate"
              disabled={generating}
              onClick={() => {
                void handleCreateCard();
              }}
            >
              {generating
                ? t('reviewGenerating')
                : card
                  ? t('reviewRegenerateCard')
                  : t('reviewCreateCard')}
            </button>
            <div className={`review-card-preview-wrap${card ? ' show' : ''}`} id="reviewCardPreviewWrap">
              <img
                className="review-card-preview"
                id="reviewCardPreview"
                alt={t('reviewPreviewAria')}
                src={card ? card.dataUrl : undefined}
              />
              <div className="review-card-actions">
                <button type="button" className="prj-btn prj-btn-primary" id="reviewCardShare" onClick={() => void handleShareCard()}>
                  {t('reviewShare')}
                </button>
                <button type="button" className="prj-btn" id="reviewCardSave" onClick={handleSaveCard}>
                  {t('reviewSavePng')}
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
