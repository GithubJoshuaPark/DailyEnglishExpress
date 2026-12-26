import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
  ReactNode,
} from 'react';
import type { UseAudioPlayerResult } from '../hooks/useAudioPlayer';
import type { UseProgressResult } from '../hooks/useProgress';
import { DECK_META, normalizeTrackId } from '../config/decks';
import type {
  AudioKind,
  DeckMeta,
  ExpressionItem,
  I18nVars,
  TrackId,
  UiLang,
} from '../types/express';
import { copyTextSafe } from '../utils/clipboard';
import { normalizeCosSimilarity } from '../utils/similarityHelpers';
import { ListenSpeedButton } from './ListenSpeedButton';
import type { ListenSpeedAnchor } from './ListenSpeedButton';
import type { ToastType } from './ShareToast';
import { WheelPicker } from './WheelPicker';
import type { WheelRow } from './WheelPicker';

/**
 * 플래시카드 + 하단 독 — 라이브 `index.html` `#flashcardView` · `js/daily-express-app.js` `renderCard()` 이식.
 *  · 앞/뒤 3D 플립(`.card-flipper.flipped`) · 읽기(`r`) · 뜻(`m`/`k`) · 와/왜(`w`) · 예문(`x`) · `source`
 *  · `cosSimilarity` 최대 10개 연관 표현 휠 피커 점프 · 표현/예문 MP3 (`useAudioPlayer`)
 *  · 3곳 듣기 버튼(`#btnSpeakFront` · `#btnSpeakExample` · `#dockListenBtn`)은 `ListenSpeedButton`
 *    (ListenVerse 패턴)으로 `x0.7 · x1.0 · x1.2` 속도 팝오버 · 배속 재생 · 비-1.0 배지를 제공한다(2026-12-21 PR #10).
 *  · 좋아요/알아요/섞기 · 이전 본 카드로 뒤로 가기 · 스와이프(포인터) · 키보드(← → Space/Enter)
 *  · 하단 독: ‹ / 트랙 전환(TrackBar) / 뜻 보기·다음 / 듣기 / › / 카운터·스와이프 힌트 (PR #43 복사 버튼 제거)
 */

export interface FlashCardProps {
  lang: UiLang;
  t: (key: string, vars?: I18nVars) => string;
  deck: TrackId;
  meta: DeckMeta;
  items: ExpressionItem[];
  allItems: ExpressionItem[];
  pos: number;
  item: ExpressionItem | null;
  flipped: boolean;
  historyLen: number;
  onFlip: () => void;
  onNavigate: (delta: number) => void;
  onShuffle: () => void;
  onBackHistory: () => void;
  onJump: (trackId: TrackId, itemId: string) => void;
  onToast: (msg: string, type?: ToastType) => void;
  progress: UseProgressResult;
  audio: UseAudioPlayerResult;
  keyboardActive: boolean;
  /** 덱 전체 기준 본(seen) 건수 — 카드 헤더 분홍 막대 (PR #41) */
  seenCount: number;
  /** 덱 전체 기준 암기(known) 건수 — 카드 헤더 파랑 막대 (PR #41) */
  knownCount: number;
  /** 하단 독 `#dockStudyLangSlot` 에 들어가는 트랙 전환 버튼(TrackBar compact) */
  trackToggle: ReactNode;
}

interface DragState {
  dragging: boolean;
  startX: number;
  startY: number;
  horizontal: boolean;
}

const SWIPE_THRESHOLD = 52;

function frontHintText(lang: UiLang): string {
  if (lang === 'en') return 'Tap to flip / Swipe ← →';
  if (lang === 'ja') return 'タップで意味表示 / 左右にスワイプ ← →';
  return '탭하면 뜻이 보여요 · Tap to flip / 좌우로 쓸어 넘기기 · Swipe ← →';
}

function backLabelText(lang: UiLang): string {
  if (lang === 'en') return 'Back';
  if (lang === 'ja') return '戻る';
  return '뒤로';
}

function primaryLabel(lang: UiLang, flipped: boolean): string {
  if (!flipped) {
    if (lang === 'ja') return '👀 意味を見る';
    if (lang === 'en') return '👀 Meaning';
    return '👀 뜻 보기';
  }
  if (lang === 'ja') return '次へ';
  if (lang === 'en') return 'Next';
  return '다음';
}

function emptyTitle(lang: UiLang, meta: DeckMeta): string {
  if (lang === 'en') return meta.emptyTitleEn;
  if (lang === 'ja') return meta.emptyTitleJa || meta.emptyTitleEn;
  return meta.emptyTitleKo;
}

function emptyDesc(lang: UiLang, meta: DeckMeta): string {
  if (lang === 'en') return meta.emptyDescEn;
  if (lang === 'ja') return meta.emptyDescJa || meta.emptyDescEn;
  return meta.emptyDescKo;
}

function similarLabel(lang: UiLang): string {
  if (lang === 'en') return '✨ Similar Expressions';
  if (lang === 'ja') return '✨ 似た表現 · Similar';
  return '✨ 비슷한 표현 · Similar';
}

/* ── 카드 헤더 진도 막대 (PR #41 · PR #44) — 앞·뒷면 공용 1개 컴포넌트 ──
 * 1행: 본(Red) `본 것` + 분홍 막대 + `{seen}/{total}`
 * 2행: 암송(Blue) `암송` + 파랑 막대 + `{known}/{total}`
 * 36px 헤더 밴드의 왼쪽 남는 공간에 2행으로 들어간다. items 0 이면 0% 로 안전 클램프.
 * 라벨은 i18n `progressSeen`/`progressKnown`(ko/en/ja) 이며 [라벨][막대][카운트] 그리드로
 * 두 막대의 시작 X 좌표를 정확히 맞춘다(PR #44). */
interface StudyProgressBarsProps {
  seen: number;
  known: number;
  total: number;
  t: (key: string, vars?: I18nVars) => string;
}

function StudyProgressBars({ seen, known, total, t }: StudyProgressBarsProps) {
  const maxTotal = Math.max(0, total);
  const clampCount = (n: number) => Math.max(0, Math.min(maxTotal, n));
  const pct = (n: number) => (maxTotal > 0 ? Math.max(0, Math.min(100, (n / maxTotal) * 100)) : 0);
  const rows = [
    {
      key: 'seen',
      cls: 'card-progress-row-seen',
      value: clampCount(seen),
      label: t('progressSeen'),
      ariaLabel: `${t('progressSeen')} ${clampCount(seen)}/${maxTotal}`,
    },
    {
      key: 'known',
      cls: 'card-progress-row-known',
      value: clampCount(known),
      label: t('progressKnown'),
      ariaLabel: `${t('progressKnown')} ${clampCount(known)}/${maxTotal}`,
    },
  ];
  return (
    <div className="card-progress">
      {rows.map((row) => (
        <div
          key={row.key}
          className={`card-progress-row ${row.cls}`}
          role="progressbar"
          aria-label={row.ariaLabel}
          aria-valuenow={row.value}
          aria-valuemin={0}
          aria-valuemax={maxTotal}
        >
          <span className="card-progress-label" data-fs-lock="1">
            {row.label}
          </span>
          <div className="card-progress-track">
            <div className="card-progress-fill" style={{ width: `${pct(row.value)}%` }} />
          </div>
          <span className="card-progress-count" data-fs-lock="1">
            {row.value}/{maxTotal}
          </span>
        </div>
      ))}
    </div>
  );
}

export function FlashCard({
  lang,
  t,
  deck,
  meta,
  items,
  allItems,
  pos,
  item,
  flipped,
  historyLen,
  onFlip,
  onNavigate,
  onShuffle,
  onBackHistory,
  onJump,
  onToast,
  progress,
  audio,
  keyboardActive,
  trackToggle,
  seenCount,
  knownCount,
}: FlashCardProps) {
  const cardSceneRef = useRef<HTMLElement | null>(null);
  const flipperRef = useRef<HTMLDivElement | null>(null);
  const backScrollRef = useRef<HTMLDivElement | null>(null);
  const cardBackRef = useRef<HTMLDivElement | null>(null);
  const primaryBtnRef = useRef<HTMLButtonElement | null>(null);
  const fitRef = useRef<HTMLSpanElement | null>(null);
  const dragRef = useRef<DragState>({ dragging: false, startX: 0, startY: 0, horizontal: false });

  const [copiedEx, setCopiedEx] = useState(false);
  const exCopyTimer = useRef<number | null>(null);
  /* 듣기 속도 팝오버는 3곳(front/ex/dock) 중 한 곳에만 열린다 — 바깥 포인터·Esc·카드 전환 시 닫힘 */
  const [speedAnchor, setSpeedAnchor] = useState<ListenSpeedAnchor | null>(null);

  const itemId = item ? String(item.id) : '';
  const isSeen = item ? progress.isSeen(itemId) : false;
  const isKnown = item ? progress.isKnown(itemId) : false;
  const isLiked = item ? progress.isLiked(itemId) : false;
  /* PR #45 — 현재 카드 학습 상태(우선순위 known > seen > new).
   * 카드 루트(`#cardFlipper`)의 data-study-status 로 노출해
   * 앞면 표현 제목(#frontExpr)과 뒷면 예문(#backExample)이 같은 색을 즉시 따라간다. */
  const studyStatus: 'known' | 'seen' | 'new' = !item ? 'new' : isKnown ? 'known' : isSeen ? 'seen' : 'new';

  const dockKind: AudioKind = flipped ? 'ex' : 'e';

  /* ── 듣기 속도 팝오버: 카드 플립·이동·덱/언어 변경 시 자동 닫힘 ── */
  useEffect(() => {
    setSpeedAnchor(null);
  }, [flipped, itemId, pos, deck, lang]);

  /* ── 듣기 속도 팝오버: 바깥 포인터 다운 / Escape 키로 닫힘 ── */
  useEffect(() => {
    if (!speedAnchor) return;
    const handlePointerDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (target && typeof target.closest === 'function' && target.closest('.listen-speed-anchor')) return;
      setSpeedAnchor(null);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSpeedAnchor(null);
    };
    document.addEventListener('pointerdown', handlePointerDown, true);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown, true);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [speedAnchor]);

  /* ── 연관 표현(cosSimilarity 최대 10개 · PR #46) → 휠 피커 행 ──
   *  PR #47 — 객체 포맷·압축 배열 포맷(["track:id", score])을 `normalizeCosSimilarity()` 로 통일해 읽는다. */
  const similarRows = useMemo<WheelRow<{ trackId: TrackId; itemId: string }>[]>(() => {
    if (!item) return [];
    const rows: WheelRow<{ trackId: TrackId; itemId: string }>[] = [];
    normalizeCosSimilarity(item.cosSimilarity).slice(0, 10).forEach((sim) => {
      const tId: TrackId = sim.trackId;
      const target = allItems.find(
        (it) => normalizeTrackId(it.trackId) === tId && String(it.id) === String(sim.id),
      );
      if (!target) return;
      /* PR #48 — 유사 항목 깃발은 DECK_META[tId].flag (🇺🇸/🇯🇵/🇨🇳) */
      const flag = DECK_META[tId].flag;
      const pct = Math.max(1, Math.min(99, Math.round((Number(sim.score) || 0) * 100)));
      rows.push({
        key: `${tId}:${target.id}`,
        flag,
        label: target.e,
        pct,
        data: { trackId: tId, itemId: String(target.id) },
      });
    });
    return rows;
  }, [item, allItems]);

  /* ── 뒤집을 때/카드가 바뀔 때 뒤판 스크롤 적응(fit-1/2/3) — 라이브 updateBackScrollHint ── */
  useEffect(() => {
    const bs = backScrollRef.current;
    const cb = cardBackRef.current;
    if (!bs || !cb) return;
    bs.scrollTop = 0;
    cb.classList.remove('fit-1', 'fit-2', 'fit-3');
    bs.classList.remove('is-scrollable');
    const over = () => bs.scrollHeight - bs.clientHeight > 2;
    for (const cls of ['fit-1', 'fit-2', 'fit-3']) {
      if (!over()) break;
      cb.classList.add(cls);
    }
    if (over()) bs.classList.add('is-scrollable');
  }, [flipped, itemId, lang, item]);

  /* ── 뒷면 예문 자동 스크롤(PR #38) — 3D 플립(0.42s)이 끝난 뒤 #exampleBox 가 잘렸을 때만 최소한으로 부드럽게 내린다 ── */
  useEffect(() => {
    if (!flipped) return;
    const bs = backScrollRef.current;
    if (!bs) return;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let cancelled = false;
    let timer: number | null = null;
    const startTop = bs.scrollTop;
    const cancel = () => {
      cancelled = true;
      if (timer !== null) {
        window.clearTimeout(timer);
        timer = null;
      }
    };
    const cancelEvents: (keyof HTMLElementEventMap)[] = ['touchstart', 'wheel', 'pointerdown'];
    const onScroll = () => {
      if (Math.abs(bs.scrollTop - startTop) > 1) cancel();
    };
    cancelEvents.forEach((ev) => bs.addEventListener(ev, cancel, { passive: true }));
    bs.addEventListener('scroll', onScroll, { passive: true });
    const unbind = () => {
      cancelEvents.forEach((ev) => bs.removeEventListener(ev, cancel));
      bs.removeEventListener('scroll', onScroll);
    };

    timer = window.setTimeout(() => {
      timer = null;
      if (cancelled) return;
      unbind();
      const ex = bs.querySelector<HTMLElement>('#exampleBox');
      if (!ex) return;
      const maxScroll = bs.scrollHeight - bs.clientHeight;
      if (maxScroll <= 0) return;
      const bsRect = bs.getBoundingClientRect();
      const exRect = ex.getBoundingClientRect();
      const exTop = exRect.top - bsRect.top - bs.clientTop + bs.scrollTop;
      const exBottom = exRect.bottom - bsRect.top - bs.clientTop + bs.scrollTop;
      if (exBottom <= bs.clientHeight + 4) return;
      let target = Math.min(maxScroll, Math.max(0, exBottom - bs.clientHeight + 16));
      if (exRect.height > bs.clientHeight) target = Math.min(target, Math.max(0, exTop - 12));
      bs.scrollTo({ top: target, behavior: reducedMotion ? 'auto' : 'smooth' });
    }, reducedMotion ? 0 : 460);

    return () => {
      cancel();
      unbind();
    };
  }, [flipped, itemId, lang]);

  /* ── 기본 버튼 라벨 자동 축소 — 라이브 fitPrimaryLabel ── */
  const fitPrimaryLabel = useCallback(() => {
    const fit = fitRef.current;
    const btn = primaryBtnRef.current;
    if (!fit || !btn) return;
    fit.style.transform = '';
    const avail = btn.clientWidth - 20;
    const need = fit.scrollWidth;
    if (!avail || !need) return;
    if (need > avail) {
      const s = Math.max(0.7, (avail / need) * 0.985);
      fit.style.transform = `scale(${s.toFixed(3)})`;
    }
  }, []);

  const primaryMain = item ? primaryLabel(lang, flipped) : t('comingSoonKr');

  useEffect(() => {
    fitPrimaryLabel();
  }, [fitPrimaryLabel, primaryMain, lang, itemId]);

  useEffect(() => {
    window.addEventListener('resize', fitPrimaryLabel);
    let observer: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      observer = new ResizeObserver(() => fitPrimaryLabel());
      if (primaryBtnRef.current) observer.observe(primaryBtnRef.current);
      if (fitRef.current) observer.observe(fitRef.current);
    }
    return () => {
      window.removeEventListener('resize', fitPrimaryLabel);
      if (observer) observer.disconnect();
    };
  }, [fitPrimaryLabel]);

  /* ── 키보드 ← → Space/Enter ── */
  useEffect(() => {
    if (!keyboardActive) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target?.isContentEditable) return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        onNavigate(1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        onNavigate(-1);
      } else if (e.key === ' ' || e.key === 'Enter') {
        if (tag === 'BUTTON' || tag === 'A') return; // 포커스된 버튼의 기본 클릭은 그대로 둔다
        e.preventDefault();
        onFlip();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [keyboardActive, onFlip, onNavigate]);

  /* ── 스와이프(포인터) — 라이브 cardScene pointer 이벤트 ── */
  const handlePointerDown = (e: ReactPointerEvent<HTMLElement>) => {
    if ((e.target as Element).closest('button')) return;
    dragRef.current = { dragging: true, startX: e.clientX, startY: e.clientY, horizontal: false };
  };

  const handlePointerMove = (e: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag.dragging) return;
    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (!drag.horizontal) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
        drag.horizontal = true;
      } else if (Math.abs(dy) > 10) {
        drag.dragging = false;
        return;
      }
    }
    if (drag.horizontal && flipperRef.current) {
      flipperRef.current.style.transform = flipped
        ? `rotateY(180deg) translate3d(${dx * 0.4}px, 0, 0)`
        : `translate3d(${dx * 0.4}px, 0, 0)`;
    }
  };

  const endDrag = (e: ReactPointerEvent<HTMLElement>) => {
    const drag = dragRef.current;
    if (!drag.dragging) return;
    drag.dragging = false;
    const dx = e.clientX - drag.startX;
    const flipper = flipperRef.current;
    if (drag.horizontal && Math.abs(dx) > SWIPE_THRESHOLD) {
      const dir = dx < 0 ? 1 : -1;
      if (flipper) flipper.style.transform = '';
      drag.horizontal = false;
      onNavigate(dir);
      return;
    }
    if (flipper) {
      try {
        const anim = flipper.animate(
          [
            { transform: flipper.style.transform || 'rotateY(0deg)' },
            { transform: flipped ? 'rotateY(180deg)' : 'rotateY(0deg)' },
          ],
          { duration: 180, easing: 'ease-out' },
        );
        anim.onfinish = () => {
          if (flipperRef.current) flipperRef.current.style.transform = '';
        };
      } catch {
        flipper.style.transform = '';
      }
    }
    drag.horizontal = false;
  };

  const handleFlipperClick = (e: ReactMouseEvent<HTMLDivElement>) => {
    if ((e.target as Element).closest('.no-flip')) return;
    if (Math.abs(e.clientX - dragRef.current.startX) < 8) onFlip();
  };

  /* ── 액션 핸들러 ── */
  const handleLike = (e: ReactMouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!item) return;
    const willLike = progress.toggleLike(itemId);
    onToast(t(willLike ? 'likeAdded' : 'likeRemoved'), willLike ? 'success' : 'info');
  };

  const handleKnow = (e: ReactMouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!item) return;
    const willKnow = progress.toggleKnown(itemId);
    onToast(t(willKnow ? 'knownAdded' : 'knownRemoved'), willKnow ? 'success' : 'info');
  };

  const handleShuffle = (e: ReactMouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    onShuffle();
  };

  /* 듣기 버튼 탭 동작(팝오버 열기 / 재생 중 재탭 시 정지 / 속도 선택 즉시 재생)은
     ListenSpeedButton 이 맡는다 — 여기서는 단일 팝오버 열림 상태만 관리한다. */
  const handleSpeedOpenChange = (anchor: ListenSpeedAnchor) => (nextOpen: boolean) => {
    setSpeedAnchor(nextOpen ? anchor : null);
  };

  const handleCopyExample = async (e: ReactMouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!item || !item.x) return;
    const cleanEx = String(item.x).replace(/^[“"]|[”"]$/g, '').trim();
    const ok = await copyTextSafe(cleanEx);
    if (ok) {
      setCopiedEx(true);
      if (exCopyTimer.current) window.clearTimeout(exCopyTimer.current);
      exCopyTimer.current = window.setTimeout(() => setCopiedEx(false), 1400);
      onToast(t('exampleCopied'), 'success');
    } else {
      onToast(t('shareFailed'), 'error');
    }
  };

  useEffect(() => {
    return () => {
      if (exCopyTimer.current) window.clearTimeout(exCopyTimer.current);
    };
  }, []);

  const handlePrimary = () => {
    if (!item) return;
    if (!flipped) onFlip();
    else onNavigate(1);
  };

  /* ── 표시 값 ── */
  const hasItem = item !== null;
  const expr = item?.e || '';
  /* PR #48 — CJK(일본어·중국어) 표현은 같은 CJK 타이포 클래스(.is-ja)와 길이별 스케일을 쓴다.
   *          읽기 `r`(일본어 히라가나·중국어 병음)은 항목의 `r` 이 있으면 그대로 표시된다. */
  const isCjkItem = deck === 'ja' || deck === 'zh' || /[぀-ヿ一-龯]/.test(expr);
  const exprLen = expr.length;
  const frontExprClass = [
    'expr-main',
    isCjkItem ? 'is-ja' : '',
    isCjkItem && exprLen >= 13 && exprLen < 22 ? 'len-md' : '',
    isCjkItem && exprLen >= 22 ? 'len-lg' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const titleText = hasItem ? expr : emptyTitle(lang, meta);
  const hintText = hasItem ? frontHintText(lang) : emptyDesc(lang, meta);
  const backExprText = hasItem ? expr : emptyTitle(lang, meta);
  const backMeanEn = hasItem ? item?.m || '' : meta.emptyDescEn;
  const backMeanKo = hasItem ? item?.k || '' : meta.emptyDescKo;
  const backWhy = hasItem ? item?.w || '' : '';
  const backExample = hasItem ? item?.x || '' : '';
  /* PR #51 — 예문 병음 `xr` · 예문 한국어 해석 `xk` (선택 필드). 비어 있으면 해당 요소를 렌더하지 않는다. */
  const backExampleReading = hasItem ? String(item?.xr || '').trim() : '';
  const backExampleKo = hasItem ? String(item?.xk || '').trim() : '';
  /* PR #54 — 문법 핵심 설명 `g` · 한자/한쯔 뜻 `hj` (선택 필드). 비어 있으면 #backGrammar·#backHanja 를 렌더하지 않는다(빈 간격 0). */
  const backGrammar = hasItem ? String(item?.g || '').trim() : '';
  const backHanja: Array<{ c: string; m: string }> =
    hasItem && item && Array.isArray(item.hj)
      ? item.hj
          .map((h) => ({ c: String(h?.c || '').trim(), m: String(h?.m || '').trim() }))
          .filter((h) => h.c.length > 0 && h.m.length > 0)
      : [];
  const reading = hasItem ? item?.r || '' : '';
  const srcText = (hasItem ? item?.source || '' : '').trim() || 'Daily Express · Core';
  const srcPrefix = lang === 'en' ? 'Source' : lang === 'ja' ? '出典' : '출처';
  const sourceText = hasItem ? `${srcPrefix} · ${srcText}` : '';

  const backLabel = backLabelText(lang);
  const counterText = hasItem ? `${pos + 1} / ${items.length}` : '0 / 0';
  const swipeHint =
    lang === 'en'
      ? 'Swipe left/right ← →'
      : lang === 'ja'
        ? '左右にスワイプ ← →'
        : '좌우로 쓸어 넘기기 · Swipe ← →';
  const listenLabel = lang === 'en' ? 'Listen' : lang === 'ja' ? '再生' : '듣기';
  const whyLabel =
    lang === 'en' ? 'Why it means that' : lang === 'ja' ? '意味・ニュアンス' : 'Why it means that · 왜?';
  const exampleLabel = lang === 'en' ? 'Example' : lang === 'ja' ? '例文' : 'Example · 예문';
  const copyExTitle = t('exampleCopyTitle');

  const backDisabled = historyLen === 0;

  return (
    <div id="flashcardView">
      <main
        className="card-scene stagger-in"
        id="cardScene"
        ref={cardSceneRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <div
          className={`card-flipper${flipped ? ' flipped' : ''}`}
          id="cardFlipper"
          ref={flipperRef}
          data-study-status={studyStatus}
          role="button"
          tabIndex={0}
          aria-label="Flashcard. Tap to flip"
          onClick={handleFlipperClick}
        >
          {/* ── Front ── */}
          <div className="face face-front" id="cardFront">
            <div className="card-top-header no-flip">
              <StudyProgressBars seen={seenCount} known={knownCount} total={items.length} t={t} />
              <div className="card-top-actions card-top-actions-front no-flip">
              <button
                type="button"
                className={`card-action-btn btn-like no-flip${isLiked ? ' liked' : ''}`}
                id="btnLikeFront"
                aria-label="좋아요"
                aria-pressed={isLiked}
                style={{ display: hasItem ? 'inline-flex' : 'none' }}
                onClick={handleLike}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                </svg>
              </button>
              <button
                type="button"
                className={`card-action-btn btn-know no-flip${isKnown ? ' known' : ''}`}
                id="btnKnowFront"
                aria-label="알아요"
                aria-pressed={isKnown}
                title="알아요 / 배우는 중"
                style={{ display: hasItem ? 'inline-flex' : 'none' }}
                onClick={handleKnow}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="9.5" />
                  <path d="m8.5 12.2 2.4 2.4 4.8-5" />
                </svg>
              </button>
              <button
                type="button"
                className="card-action-btn btn-shuffle no-flip"
                id="btnShuffleFront"
                aria-label="섞기"
                title="카드 섞기"
                style={{ display: hasItem ? 'inline-flex' : 'none' }}
                onClick={handleShuffle}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <polyline points="16 3 21 3 21 8" />
                  <line x1="4" y1="20" x2="21" y2="3" />
                  <polyline points="21 16 21 21 16 21" />
                  <line x1="15" y1="15" x2="21" y2="21" />
                  <line x1="4" y1="4" x2="9" y2="9" />
                </svg>
              </button>
              </div>
            </div>
            <div className={`expr-reading${reading ? ' visible' : ''}`} id="frontReading">
              {reading}
            </div>
            <div
              className={frontExprClass}
              id="frontExpr"
              style={hasItem ? undefined : { fontSize: '24px' }}
            >
              {titleText}
            </div>
            <div className="front-listen-wrap no-flip">
              <ListenSpeedButton
                anchor="front"
                id="btnSpeakFront"
                className="btn-listen no-flip"
                ariaLabel="Listen expression"
                item={item}
                kind="e"
                lang={lang}
                t={t}
                audio={audio}
                open={speedAnchor === 'front'}
                onOpenChange={handleSpeedOpenChange('front')}
                disabled={!hasItem}
                style={{ display: hasItem ? undefined : 'none' }}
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
                  <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                  <path className="wave-1" d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                  <path className="wave-2" d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                </svg>
                <span id="listenFrontLabel">{listenLabel}</span>
              </ListenSpeedButton>
            </div>
            <div className="hint" id="frontHint">
              {hintText}
            </div>
            <div className="card-bottom-bar card-bottom-bar-front no-flip">
              <button
                type="button"
                className={`prj-btn btn-card-back no-flip${backDisabled ? ' is-disabled' : ''}`}
                id="btnCardBackFront"
                aria-label="이전 본 카드로 뒤로 가기"
                disabled={backDisabled}
                onClick={(e) => {
                  e.stopPropagation();
                  onBackHistory();
                }}
              >
                ← <span className="card-back-label">{backLabel}</span>
              </button>
              <span
                className={`tag-seen${isSeen ? ' visible' : ''}`}
                id="tagSeen"
                data-fs-lock="1"
              >
                SEEN
              </span>
            </div>
          </div>

          {/* ── Back ── */}
          <div className="face face-back" id="cardBack" ref={cardBackRef}>
            <div className="card-top-header no-flip">
              <StudyProgressBars seen={seenCount} known={knownCount} total={items.length} t={t} />
              <div className="card-top-actions card-top-actions-back no-flip">
              <button
                type="button"
                className={`card-action-btn btn-like no-flip${isLiked ? ' liked' : ''}`}
                id="btnLikeBack"
                aria-label="좋아요"
                aria-pressed={isLiked}
                style={{ display: hasItem ? 'inline-flex' : 'none' }}
                onClick={handleLike}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                </svg>
              </button>
              <button
                type="button"
                className={`card-action-btn btn-know no-flip${isKnown ? ' known' : ''}`}
                id="btnKnowBack"
                aria-label="알아요"
                aria-pressed={isKnown}
                title="알아요 / 배우는 중"
                style={{ display: hasItem ? 'inline-flex' : 'none' }}
                onClick={handleKnow}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="12" r="9.5" />
                  <path d="m8.5 12.2 2.4 2.4 4.8-5" />
                </svg>
              </button>
              <button
                type="button"
                className="card-action-btn btn-shuffle no-flip"
                id="btnShuffleBack"
                aria-label="섞기"
                title="카드 섞기"
                style={{ display: hasItem ? 'inline-flex' : 'none' }}
                onClick={handleShuffle}
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <polyline points="16 3 21 3 21 8" />
                  <line x1="4" y1="20" x2="21" y2="3" />
                  <polyline points="21 16 21 21 16 21" />
                  <line x1="15" y1="15" x2="21" y2="21" />
                  <line x1="4" y1="4" x2="9" y2="9" />
                </svg>
              </button>
              </div>
            </div>
            <div className="back-scroll" id="backScroll" ref={backScrollRef}>
              <div>
                <div className="expr-title" id="backExpr">
                  {backExprText}
                </div>
                <div className={`expr-reading-back${reading ? ' visible' : ''}`} id="backReading">
                  {reading}
                </div>
                <div className="mean-en" id="backMeanEn">
                  {backMeanEn}
                </div>
                <div className="mean-ko kr" id="backMeanKo">
                  {backMeanKo}
                </div>
              </div>
              <div>
                <div className="sub-heading" id="backWhyLabel">
                  {whyLabel}
                </div>
                <div className="body-text" id="backWhy">
                  {backWhy}
                </div>
                {backGrammar ? (
                  <div className="grammar-box" id="backGrammar">
                    <div className="sub-heading" id="backGrammarLabel">
                      {t('grammarLabel')}
                    </div>
                    <div className="grammar-text kr" id="backGrammarText" lang="ko">
                      {backGrammar}
                    </div>
                  </div>
                ) : null}
                {backHanja.length > 0 ? (
                  <div className="hanja-box" id="backHanja">
                    <div className="sub-heading" id="backHanjaLabel">
                      {t('hanjaLabel')}
                    </div>
                    <ul className="hanja-list" id="backHanjaList">
                      {backHanja.map((h, i) => (
                        <li className="hanja-chip" key={`${h.c}-${i}`}>
                          <span className="hanja-char">{h.c}</span>
                          <span className="hanja-meaning kr" lang="ko">
                            {h.m}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                <div className="example-box no-flip" id="exampleBox">
                  <div className="example-header">
                    <div className="sub-heading" id="backExampleLabel">
                      {exampleLabel}
                    </div>
                    <ListenSpeedButton
                      anchor="ex"
                      id="btnSpeakExample"
                      className="btn-listen no-flip"
                      ariaLabel="Listen example"
                      item={item}
                      kind="ex"
                      lang={lang}
                      t={t}
                      audio={audio}
                      open={speedAnchor === 'ex'}
                      onOpenChange={handleSpeedOpenChange('ex')}
                      disabled={!hasItem}
                      style={{ display: hasItem ? undefined : 'none' }}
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
                        <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
                        <path className="wave-1" d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                        <path className="wave-2" d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                      </svg>
                      <span id="listenExLabel">{listenLabel}</span>
                    </ListenSpeedButton>
                  </div>
                  <div className="body-text" id="backExample">
                    {backExample}
                  </div>
                  {backExampleReading ? (
                    <div className="example-reading" id="backExampleReading" lang="zh-Latn-pinyin">
                      {backExampleReading}
                    </div>
                  ) : null}
                  {backExampleKo ? (
                    <div className="example-ko kr" id="backExampleKo" lang="ko">
                      {backExampleKo}
                    </div>
                  ) : null}
                  <div className="example-footer">
                    <button
                      type="button"
                      className={`btn-copy-ex no-flip${copiedEx ? ' copied' : ''}`}
                      id="btnCopyExample"
                      title={copyExTitle}
                      aria-label={copyExTitle}
                      onClick={handleCopyExample}
                    >
                      {copiedEx ? '✓' : '📋'}
                    </button>
                  </div>
                </div>
              </div>
            </div>
            <div
              className={`similar-box no-flip${similarRows.length > 0 ? ' visible' : ''}`}
              id="backSimilarBox"
            >
              <div className="sub-heading" id="backSimilarLabel">
                {similarLabel(lang)}
              </div>
              <div className="similar-chips" id="backSimilarChips">
                {similarRows.length > 0 ? (
                  <WheelPicker
                    rows={similarRows}
                    onSelect={(row) => onJump(row.data.trackId, row.data.itemId)}
                  />
                ) : null}
              </div>
            </div>
            <div className="card-bottom-bar card-bottom-bar-back no-flip">
              <button
                type="button"
                className={`prj-btn btn-card-back no-flip${backDisabled ? ' is-disabled' : ''}`}
                id="btnCardBackBack"
                aria-label="이전 본 카드로 뒤로 가기"
                disabled={backDisabled}
                onClick={(e) => {
                  e.stopPropagation();
                  onBackHistory();
                }}
              >
                ← <span className="card-back-label">{backLabel}</span>
              </button>
              <div className={`card-source-footer${hasItem ? ' visible' : ''}`} id="backSource">
                {sourceText}
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* ── Common Bottom Dock ── */}
      <footer className="bottom-dock stagger-in">
        <div className="dock-row">
          <button
            type="button"
            className="btn-arrow"
            id="btnPrev"
            aria-label="이전 카드 (Previous Card)"
            style={hasItem ? undefined : { opacity: 0.35 }}
            onClick={() => onNavigate(-1)}
          >
            ‹
          </button>
          <span id="dockStudyLangSlot" style={{ display: 'contents' }}>
            {trackToggle}
          </span>
          <button
            type="button"
            className="btn-primary"
            id="primaryBtn"
            ref={primaryBtnRef}
            disabled={!hasItem}
            style={hasItem ? undefined : { opacity: 0.45, pointerEvents: 'none' }}
            onClick={handlePrimary}
          >
            <span className="pb-fit" id="primaryBtnFit" ref={fitRef}>
              <span className="kr" id="primaryBtnKr">
                {primaryMain}
              </span>
              <span id="primaryBtnSep" aria-hidden="true">
                {hasItem ? '' : ' · '}
              </span>
              <span id="primaryBtnEn">{hasItem ? '' : t('comingSoonSub')}</span>
            </span>
          </button>
          <ListenSpeedButton
            anchor="dock"
            id="dockListenBtn"
            className="btn-dock-sub no-flip"
            ariaLabel={t('dockListen')}
            title={t('dockListen')}
            item={item}
            kind={dockKind}
            lang={lang}
            t={t}
            audio={audio}
            open={speedAnchor === 'dock'}
            onOpenChange={handleSpeedOpenChange('dock')}
            disabled={!hasItem}
            style={hasItem ? undefined : { opacity: 0.35, pointerEvents: 'none' }}
          >
            <svg
              className="speaker-svg"
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              <path className="wave-1" d="M15.54 8.46a5 5 0 0 1 0 7.07" />
              <path className="wave-2" d="M19.07 4.93a10 10 0 0 1 0 14.14" />
            </svg>
          </ListenSpeedButton>
          <button
            type="button"
            className="btn-arrow"
            id="btnNext"
            aria-label="다음 카드 (Next Card)"
            style={hasItem ? undefined : { opacity: 0.35 }}
            onClick={() => onNavigate(1)}
          >
            ›
          </button>
        </div>
        <div className="dock-meta">
          <span className="counter" id="cardPos">
            {counterText}
          </span>
          <span>·</span>
          <span className="swipe-hint" id="swipeHint">
            {swipeHint}
          </span>
        </div>
      </footer>
    </div>
  );
}
