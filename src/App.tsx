import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BrowseSheet } from './components/BrowseSheet';
import { CatalogStateCard } from './components/CatalogStateCard';
import { FlashCard } from './components/FlashCard';
import { FontSelectModal } from './components/FontSelectModal';
import { FontSizeBadge, FontSizeToggle } from './components/FontSizeToggle';
import { Header } from './components/Header';
import { KnowledgeMap3D } from './components/KnowledgeMap3D';
import { MoreSheet } from './components/MoreSheet';
import PwaInstallSheet from './components/PwaInstallSheet';
import { PwaSplash } from './components/PwaSplash';
import { QuizSheet } from './components/QuizSheet';
import { ReviewSheet } from './components/ReviewSheet';
import { ShareToast } from './components/ShareToast';
import type { ToastType } from './components/ShareToast';
import { SimilarExpressions } from './components/SimilarExpressions';
import { TrackBar } from './components/TrackBar';
import { DECK_META, STORAGE_KEYS, normalizeTrackId } from './config/decks';
import {
  useAudioPlayer,
  useCardOrder,
  useDeckData,
  useFontSelect,
  useFontSize,
  useLangCycle,
  fontDisplayName,
  useProgress,
  usePrjBtnStyle,
  usePwaInstall,
  useRtdbI18n,
  useTheme,
} from './hooks';
import type { AudioKind, ExpressionItem, I18nVars, TrackId } from './types/express';
import { copyTextSafe } from './utils/clipboard';
import { buildCardOrder, buildGroupedShuffleOrder } from './utils/deckHelpers';
import { buildDeckPdfBlob, downloadPdfBlob, MAX_PDF_ITEMS } from './utils/exportPdf';
import type { PdfBuildMeta } from './utils/exportPdf';
import {
  configureFlipSound,
  playFlipSound,
  preloadBookFlipAudio,
} from './utils/flipSound';
import { getAudioContext, playTap, recoverAudio, unlockAudio } from './utils/sound';
import { celebrateGoalComplete } from './lib/celebrateFanfare';
import type { BrowseFilter } from './utils/search';
import {
  mergeSessionSnapshots,
  readSessionPointer,
  readSessionState,
  snapshotsEqual,
  writeSessionPointer,
  writeSessionState,
} from './utils/sessionCache';
import type { SessionSnapshot } from './utils/sessionCache';

/**
 * Daily Express — React + Vite 라이브 (2026-12-20 Step 5)
 *
 *  Step 3의 React 이관 위에 글씨체(FontSelect) · 글자 크기(PickleFontSize) · 유리 버튼(PrjBtnStyle) ·
 *  학습 회고/연간 회고 카드(ReviewSheet) · A4 PDF 내보내기 · PWA 2단 스플래시(PwaSplash)를 연결한 앱이다.
 *  Step 5(2026-12-20)에서 엔트리 index.html · public/sw.js 로 라이브 전환을 마쳤다.
 *
 *  컴포넌트: PwaSplash · Header(상단 바) · TrackBar(EN/JA 트랙 전환) · FlashCard(카드·하단 독·스와이프·키보드) ·
 *            SimilarExpressions(비슷한 표현 휠 피커 — PR #58: 카드 바깥 바로 아래 독립 슬롯) ·
 *            BrowseSheet(단어장 검색 바텀시트) · KnowledgeMap3D(3D 지식맵 Canvas) ·
 *            QuizSheet(4지선다 퀴즈) · MoreSheet(더보기 설정·통계) · ReviewSheet(학습 회고) ·
 *            FontSelectModal(글씨체 시트) · FontSizeToggle/FontSizeBadge(글자 크기) · ShareToast ·
 *            PwaInstallSheet(📲 앱 설치 안내 — 더보기 `📲 앱 설치 안내` 행 · beforeinstallprompt 원클릭 설치 · PR #11)
 */

const SOUND_KEY = STORAGE_KEYS.sound;

/* ── PR #15 — 카드 넘김 소리 3종(기본 · 책 넘김 · 빗자루): 독립 모듈 기본값을 이 앱에 맞춰 연결 ──
 *  · 저장 키 `dee_flip_sound_v1` · 책 넘김 파일 `${BASE_URL}audio/flip-book.mp3`
 *  · PR #18 — `default` 는 `defaultPlayer` 주입 없이 모듈 내장 《세 줄 일기》 2단 종이 넘김 합성음
 *    (~215ms · 1단 사각 2.4kHz + 2단 슥- 1.0k→3.2k→1.5kHz 스윕)을 그대로 쓴다. */
configureFlipSound({
  storageKey: STORAGE_KEYS.flipSound,
  audioUrl: `${import.meta.env.BASE_URL}audio/flip-book.mp3`,
  getContext: getAudioContext,
});

function readSoundEnabled(): boolean {
  try {
    const saved = localStorage.getItem(SOUND_KEY);
    if (saved !== null) return saved === 'on';
  } catch {
    /* 저장소 사용 불가 → 기본 켜짐 */
  }
  return true;
}

interface NavState {
  deck: TrackId;
  items: ExpressionItem[];
  order: number[];
  pos: number;
}

interface HistoryEntry {
  trackId: TrackId;
  id: string;
}

export default function App() {
  const { isDark, toggleTheme } = useTheme();
  const { lang, setLang } = useLangCycle();
  const { orderMode, cycleOrderMode } = useCardOrder();
  const { t } = useRtdbI18n(lang);
  const deckData = useDeckData();
  const { deck, meta, deckItems, allItems, counts, setDeck, loading, error, refresh } = deckData;
  const progress = useProgress(deck, deckItems);
  const { stats } = progress;
  /* ── 최신 progress ref (듣기 완료 콜백·플립 seen 등에서 최신 상태를 읽는다) ── */
  const progressRef = useRef(progress);
  progressRef.current = progress;

  /* ── 토스트 (PR #24 — 유리 알약 + info/success/warning/error 톤 · PR #25 — 2줄 서브 문구 `sub`) ── */
  const [toast, setToast] = useState<{ message: string; show: boolean; type: ToastType; sub?: string; wrap?: boolean }>({
    message: '',
    show: false,
    type: 'info',
    sub: undefined,
    wrap: false,
  });
  const toastTimerRef = useRef<number | null>(null);
  /** `showToast(message)` 기존 호출 100% 호환 · 두 번째 인자로 톤 문자열 또는 `{ type, sub, wrap }` 옵션을 받는다 */
  const showToast = useCallback((message: string, opts?: ToastType | { type?: ToastType; sub?: string; wrap?: boolean }) => {
    const type: ToastType = typeof opts === 'string' ? opts : opts?.type ?? 'info';
    const sub = typeof opts === 'string' ? undefined : opts?.sub;
    const wrap = typeof opts === 'string' ? false : Boolean(opts?.wrap);
    setToast({ message, show: true, type, sub, wrap });
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => ({ ...prev, show: false }));
    }, 2600);
  }, []);
  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  /* ── PR #37 — 앞면 듣기 완료 → 토스트 확인 후 450ms 뒤 자동 플립 ──
   *  · autoFlipTimerRef: 예약된 자동 플립 타이머 1개(예약 시 기존 타이머는 항상 취소).
   *  · 발화 조건 4가지는 예약 시점과 450ms 타이머 콜백 시점 모두에서 최신 ref 로 다시 확인한다:
   *    ① 앞면(!flipped) ② 표현 듣기(kind === 'e') ③ 같은 카드가 표시 중 ④ 모달·시트 없음(keyboardActive).
   *  · flipped · 표시 카드 id 변경, keyboardActive=false(모달/시트 열림), 언마운트 시 타이머를 취소한다. */
  const autoFlipTimerRef = useRef<number | null>(null);
  const clearAutoFlip = useCallback(() => {
    if (autoFlipTimerRef.current !== null) {
      window.clearTimeout(autoFlipTimerRef.current);
      autoFlipTimerRef.current = null;
    }
  }, []);
  const currentItemIdRef = useRef<string | null>(null);
  const keyboardActiveRef = useRef<boolean>(false);
  const handleFlipRef = useRef<() => void>(() => {});

  /* ── PR #23 — 듣기 정상 완료 시 학습 상태 반영 (지식맵에서 다른 트랙을 들어도 그 트랙 저장소에 기록) ──
   *  PR #24 — 1회 완료(본 것 자동 등록)는 info, 5회 완료(알아요 자동 등록)는 success 유리 알약 토스트.
   *  PR #25 — 1~4회 완료는 2줄 카운트다운 토스트(둘째 줄 `암기까지 -n 번 반복 ~ 화이팅 ~` · n = 5 - count),
   *          5회 완료(알아요 새 자동 등록)는 success 1줄 토스트 + 축하 팡파레·색종이 축포 1회 발화.
   *  PR #30 — 6회 이상(count ≥ 6) 정상 완료(이미 known 인 카드 포함)는 info 2줄 유리 토스트
   *          (`🎧 {count}회 듣기 완료` / `반복은 장기기억의 필수 ~ 화이팅`)만 표시하고 팡파레·색종이 축포는 절대 발화하지 않는다.
   *          이미 known 인 카드의 5회 재청취(count 5, becameKnown=false)는 기존처럼 조용히 횟수만 기록한다.
   *  PR #37 — 정상 완료 시 기존 토스트 로직은 그대로 두고, 앞면에서 표현 듣기(kind 'e')가 끝나면
   *          토스트를 먼저 띄운 뒤 450ms 뒤 자동으로 뒷면으로 뒤집는다(이미 known 인 카드 포함). ── */
  const [mapSeenTick, setMapSeenTick] = useState(0);
  const handlePlayComplete = useCallback(
    (item: ExpressionItem, kind: AudioKind) => {
      const tid: TrackId = normalizeTrackId(item.trackId);
      const res = progressRef.current.recordListenComplete(String(item.id), tid);
      /* 본 것/알아요 변화(특히 지식맵에서 다른 트랙을 들은 경우)를 지식맵 노드·필터 숫자에 바로 반영 */
      if (res.becameSeen || res.becameKnown) {
        setMapSeenTick((v) => v + 1);
      }
      /* PR #37 — 토스트 조건/문구는 그대로 두고, 자동 플립 예약은 모든 조기 return 경로보다 먼저 실행한다. */
      const canAutoFlip = (): boolean =>
        !flippedRef.current &&
        kind === 'e' &&
        currentItemIdRef.current !== null &&
        String(currentItemIdRef.current) === String(item.id) &&
        keyboardActiveRef.current === true;
      if (canAutoFlip()) {
        clearAutoFlip();
        autoFlipTimerRef.current = window.setTimeout(() => {
          autoFlipTimerRef.current = null;
          if (canAutoFlip()) handleFlipRef.current();
        }, 450);
      }
      if (res.becameKnown) {
        showToast(t('listenKnownToast'), 'success');
        /* 5회 듣기로 '알아요'(암기)가 새로 자동 마킹되는 바로 이 순간 1회만 발화 */
        celebrateGoalComplete({ sound: soundRef.current });
        return;
      }
      if (res.count >= 6) {
        /* PR #30 — 6회 이상 반복 완료: info 2줄 유리 토스트만. 팡파레·색종이 축포는 절대 발화하지 않는다. */
        showToast(t('listenProgressToast', { count: res.count }), { type: 'info', sub: t('listenRepeatBoostLine') });
        return;
      }
      if (res.count >= 5) return; /* 이미 known(5회) — 중복 발화·토스트 없음 */
      const remaining = Math.max(0, 5 - res.count);
      const countdown = t('listenCountdownLine', { n: remaining });
      if (res.becameSeen) {
        showToast(t('listenSeenToast'), { type: 'info', sub: countdown });
      } else if (res.count > 0) {
        showToast(t('listenProgressToast', { count: res.count }), { type: 'info', sub: countdown });
      }
    },
    [clearAutoFlip, showToast, t],
  );
  const audio = useAudioPlayer({ onPlayComplete: handlePlayComplete });
  const { stop: stopAudio, play: playAudio } = audio;

  /* ── UI 상태 ── */
  const [flipped, setFlipped] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [moreOpen, setMoreOpen] = useState(false);
  const [browseOpen, setBrowseOpen] = useState(false);
  const [browseFilter, setBrowseFilter] = useState<BrowseFilter>('all');
  const [quizOpen, setQuizOpen] = useState(false);
  const [mapOpen, setMapOpen] = useState(false);
  const [reviewOpen, setReviewOpen] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(readSoundEnabled);

  /* ── Step 4 공통 모듈: 글씨체 · 글자 크기 · 유리 버튼(PrjBtnStyle) ── */
  const fontSelect = useFontSelect();
  const fontSize = useFontSize({ lang });

  /* ── PR #11 — 📲 앱 설치(홈 화면 추가) 안내 시트 + beforeinstallprompt 캡처 ── */
  const { isPwaInstallOpen, openPwaInstall, closePwaInstall, canNativeInstall, promptNativeInstall } =
    usePwaInstall();

  /* ── 최신 값 ref (라이브 전역 변수와 동일한 역할) ── */
  const deckRef = useRef(deck);
  deckRef.current = deck;
  const itemsRef = useRef(deckItems);
  itemsRef.current = deckItems;
  const flippedRef = useRef(flipped);
  flippedRef.current = flipped;
  const soundRef = useRef(soundEnabled);
  soundRef.current = soundEnabled;
  const historyRef = useRef(history);
  historyRef.current = history;

  // PrjBtnStyle.init({ selector: 'button', primarySelector: '.btn-primary', soundEnabled }) 이식
  // 📲 앱 설치 안내 시트의 둥근 카드 버튼(.pwa-*)은 prj-btn 유리 사각형을 입히지 않는다 (PR #11).
  usePrjBtnStyle({
    selector:
      'button:not(.pwa-close):not(.pwa-tab):not(.pwa-native-btn):not(.pwa-copy-btn)',
    primarySelector: '.btn-primary',
    soundEnabled: () => soundRef.current,
  });

  /* ── 트랙/표현/카드 순서 모드가 바뀌면 카드 순서를 다시 만든다 ── */
  const baseOrder = useMemo(() => {
    const seen = progressRef.current.seenIds;
    const leitner = progressRef.current.leitner;
    return buildCardOrder(deckItems, orderMode, seen, leitner);
  }, [deck, deckItems, orderMode]);

  const [nav, setNav] = useState<NavState>(() => ({ deck, items: deckItems, order: baseOrder, pos: 0 }));
  const navRef = useRef(nav);
  navRef.current = nav;
  const pendingJumpRef = useRef<HistoryEntry | null>(null);

  /* ── PR #39 — 이어보기 세션 (IndexedDB `de_session_state_v1` · 덱별 마지막 카드·뒤집힘) ──
   *  · sessionRef: 마지막으로 알고 있는 덱별 세션. 첫 렌더 전에 작은 포인터 미러(de_last_card_ptr_v1)를
   *    동기로 읽어 두어 첫 프레임부터 저장된 카드로 복원한다(카드 1 깜빡임 0).
   *  · sessionReady: 권위 저장소(IDB) 수화 완료 전에는 기본 카드(pos 0)를 저장하지 않는다.
   *  · userTouchedSessionRef: 사용자가 직접 카드 이동·뒤집기·점프를 한 뒤에는 늦게 도착한 IDB 수화가
   *    현재 화면을 덮어쓰지 않는다. */
  const sessionRef = useRef<SessionSnapshot | null>(null);
  if (sessionRef.current === null) sessionRef.current = readSessionPointer();
  const [sessionReady, setSessionReady] = useState(false);
  const sessionTimerRef = useRef<number | null>(null);
  const sessionInitializedRef = useRef(false);
  const userTouchedSessionRef = useRef(false);

  /** 저장된 덱별 세션(itemId)을 현재 카드 순서에서 위치로 해석한다. 없거나 삭제된 id 면 pos 0. */
  const resolveRestoredDeck = useCallback(
    (targetDeck: TrackId, items: ExpressionItem[], order: number[]) => {
      const saved = sessionRef.current?.last[targetDeck];
      if (saved && items.length > 0 && order.length > 0) {
        const idx = items.findIndex((it) => String(it.id) === String(saved.itemId));
        if (idx >= 0) {
          const fp = order.indexOf(idx);
          if (fp >= 0) {
            return { pos: fp, flipped: saved.flipped === true, matched: true };
          }
        }
      }
      return { pos: 0, flipped: false, matched: false };
    },
    [],
  );

  /** 포인터 미러는 즉시 동기 저장 · IndexedDB 쓰기는 150ms 디바운스(flush 는 pagehide/visibilitychange). */
  const persistSession = useCallback((snapshot: SessionSnapshot) => {
    sessionRef.current = snapshot;
    writeSessionPointer(snapshot);
    if (sessionTimerRef.current !== null) window.clearTimeout(sessionTimerRef.current);
    sessionTimerRef.current = window.setTimeout(() => {
      sessionTimerRef.current = null;
      if (sessionRef.current) void writeSessionState(sessionRef.current);
    }, 150);
  }, []);

  useLayoutEffect(() => {
    const prev = navRef.current;
    const pending = pendingJumpRef.current;
    const firstRun = !sessionInitializedRef.current;
    sessionInitializedRef.current = true;
    let targetPos = 0;
    let restore: { flipped: boolean; matched: boolean } | null = null;
    let jumped = false;
    const prevItem =
      prev.order.length > 0 && prev.items.length > 0 ? prev.items[prev.order[prev.pos]] : undefined;
    if (pending && pending.trackId === deck) {
      pendingJumpRef.current = null;
      jumped = true;
      const idx = deckItems.findIndex((it) => String(it.id) === String(pending.id));
      const fp = idx >= 0 ? baseOrder.indexOf(idx) : -1;
      targetPos = fp >= 0 ? fp : 0;
    } else if (firstRun || prev.deck !== deck || !prevItem) {
      /* PR #39 — 첫 로드 · 트랙 전환 · 카탈로그 첫 도착: 덱별 저장 세션(마지막 카드·뒤집힘)을 복원한다.
       * (pendingJump 가 있으면 위 분기가 우선하므로 찾아보기 · 지식맵 · 이전 카드 점프를 덮지 않는다.) */
      const restored = resolveRestoredDeck(deck, deckItems, baseOrder);
      targetPos = restored.pos;
      restore = { flipped: restored.matched ? restored.flipped : false, matched: restored.matched };
    } else if (prev.deck === deck) {
      // 같은 덱의 표현 데이터·순서가 갱신되면 보고 있던 카드를 유지한다(라이브 preservePosition).
      const idx = deckItems.findIndex((it) => String(it.id) === String(prevItem.id));
      if (idx >= 0) {
        const fp = baseOrder.indexOf(idx);
        if (fp >= 0) targetPos = fp;
      }
    }
    /* PR #21 — 첫 로드 1초 내 비동기 동기화(같은 덱 데이터 갱신)가 도착해도, 보고 있던 카드가 그대로면
     * (동일 카드 id) 뒤집힘 상태와 재생 중인 오디오를 유지한다. 덱 변경 · 카드 id 변경 · pendingJump 일 때만 초기화. */
    const nextItem = baseOrder.length > 0 ? deckItems[baseOrder[targetPos]] : undefined;
    const keepCardView =
      restore === null &&
      !jumped &&
      prev.deck === deck &&
      prevItem != null &&
      nextItem != null &&
      String(prevItem.id) === String(nextItem.id);
    const nextNav: NavState = { deck, items: deckItems, order: baseOrder, pos: targetPos };
    navRef.current = nextNav;
    setNav(nextNav);
    if (restore !== null) {
      /* 복원 실행: 저장된 뒤집힘은 저장된 itemId 가 실제 카드로 확인된 경우에만 적용한다.
       * 소리·markSeen·자동 플립 없이 상태만 맞춘다(재방문으로 markSeen 중복 0). */
      const nextFlipped = restore.matched && nextItem != null ? restore.flipped : false;
      flippedRef.current = nextFlipped;
      setFlipped(nextFlipped);
      if (!keepCardView) stopAudio();
    } else if (!keepCardView) {
      flippedRef.current = false;
      setFlipped(false);
      stopAudio();
    }
  }, [baseOrder, deck, deckItems, resolveRestoredDeck, stopAudio]);

  /* ── 현재 표시 카드(덱 전환 직후 effect 이전 한 프레임도 올바른 카드로) ── */
  const navInSync = nav.deck === deck && nav.items === deckItems && nav.order.length === deckItems.length;
  let curOrder = nav.order;
  let curPos = nav.pos;
  if (!navInSync) {
    curOrder = baseOrder;
    const pending = pendingJumpRef.current;
    if (pending && pending.trackId === deck) {
      const idx = deckItems.findIndex((it) => String(it.id) === String(pending.id));
      const fp = idx >= 0 ? baseOrder.indexOf(idx) : -1;
      curPos = fp >= 0 ? fp : 0;
    } else if (nav.deck === deck && nav.items.length > 0 && nav.order.length > 0) {
      const prevItem = nav.items[nav.order[nav.pos]];
      if (prevItem) {
        const idx = deckItems.findIndex((it) => String(it.id) === String(prevItem.id));
        const fp = idx >= 0 ? baseOrder.indexOf(idx) : -1;
        curPos = fp >= 0 ? fp : 0;
      } else {
        curPos = 0;
      }
    } else {
      /* PR #39 — 카탈로그 첫 도착·트랙 전환 직후 첫 프레임도 저장 세션의 카드로 바로 그린다 */
      curPos = resolveRestoredDeck(deck, deckItems, baseOrder).pos;
    }
  }
  const safePos = curPos >= 0 && curPos < curOrder.length ? curPos : 0;
  const orderRef = useRef(curOrder);
  orderRef.current = curOrder;
  const posRef = useRef(safePos);
  posRef.current = safePos;
  const currentItem = curOrder.length > 0 ? deckItems[curOrder[safePos]] ?? null : null;
  /* ── PR #37 — 표시 카드 id 최신값 + 플립 상태·카드가 바뀌면 예약된 자동 플립 취소 ── */
  const currentItemId = currentItem ? String(currentItem.id) : null;
  currentItemIdRef.current = currentItemId;
  useEffect(() => {
    clearAutoFlip();
  }, [flipped, currentItemId, clearAutoFlip]);
  useEffect(() => () => clearAutoFlip(), [clearAutoFlip]);

  /* ── PR #39 — 이어보기 세션 저장: 현재 카드·뒤집힘·순서 모드를 덱별로 기록 ──
   *  · nav 가 덱/카탈로그와 동기된 뒤에만 저장한다(트랙 전환 직후의 과도기 프레임으로 저장 값이 덮이지 않게).
   *  · 포인터 미러는 즉시, IndexedDB 쓰기는 150ms 디바운스 + pagehide/visibilitychange 에서 즉시 flush. */
  useEffect(() => {
    if (!navInSync) return;
    if (!currentItemId) return;
    if (!sessionReady && !userTouchedSessionRef.current) return;
    const prevState = sessionRef.current;
    if (!prevState) return;
    const prevRec = prevState.last[deck];
    if (
      prevRec &&
      prevRec.itemId === currentItemId &&
      prevRec.orderMode === orderMode &&
      prevRec.flipped === flipped &&
      prevState.lastDeck === deck
    ) {
      return;
    }
    const now = Date.now();
    persistSession({
      last: { ...prevState.last, [deck]: { itemId: currentItemId, orderMode, flipped, updatedAt: now } },
      lastDeck: deck,
      updatedAt: now,
    });
  }, [navInSync, currentItemId, deck, flipped, orderMode, sessionReady, persistSession]);

  /** 수화된 권위 세션으로 현재 덱(보고 있는 카드·뒤집힘)을 다시 맞춘다. 사용자가 조작하기 전에만 호출한다. */
  const applyRestoredDeck = useCallback(() => {
    const d = deckRef.current;
    const items = itemsRef.current;
    const navNow = navRef.current;
    if (navNow.deck !== d || navNow.items !== items || items.length === 0) return false;
    const order = navNow.order.length === items.length ? navNow.order : orderRef.current;
    if (order.length !== items.length) return false;
    const restored = resolveRestoredDeck(d, items, order);
    if (navNow.pos === restored.pos && flippedRef.current === restored.flipped) return true;
    const nextNav: NavState = { deck: d, items, order, pos: restored.pos };
    navRef.current = nextNav;
    posRef.current = restored.pos;
    setNav(nextNav);
    flippedRef.current = restored.flipped;
    setFlipped(restored.flipped);
    return true;
  }, [resolveRestoredDeck]);

  /* ── PR #39 — 권위 저장소(IndexedDB) 수화: 포인터 힌트와 덱별 최신 updatedAt 으로 합치고,
   *    사용자가 아직 조작하지 않았고 점프 대기가 없으면 현재 덱을 권위 값으로 다시 맞춘다. ── */
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      let stored: SessionSnapshot | null = null;
      try {
        stored = await readSessionState();
      } catch {
        stored = null;
      }
      if (cancelled) return;
      const hintState = sessionRef.current ?? { last: {}, lastDeck: null, updatedAt: 0 };
      const merged = stored ? mergeSessionSnapshots(hintState, stored) : hintState;
      const changed = !snapshotsEqual(hintState, merged);
      if (changed) {
        sessionRef.current = merged;
        writeSessionPointer(merged);
        if (stored) void writeSessionState(merged);
      }
      setSessionReady(true);
      if (changed && !userTouchedSessionRef.current && !pendingJumpRef.current) {
        applyRestoredDeck();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [applyRestoredDeck]);

  /* ── PR #39 — 페이지 숨김·언로드 시 보류된 IndexedDB 쓰기를 즉시 flush ── */
  useEffect(() => {
    const flush = () => {
      if (sessionTimerRef.current === null) return;
      window.clearTimeout(sessionTimerRef.current);
      sessionTimerRef.current = null;
      if (sessionRef.current) void writeSessionState(sessionRef.current);
    };
    const onVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      flush();
    };
  }, []);

  /* ── html[data-deck] 동기화 (일본어 카드 타이포그래피 CSS) ── */
  useEffect(() => {
    document.documentElement.setAttribute('data-deck', deck);
  }, [deck]);

  /* ── PR #21 — Web Audio 잠금 해제 · 복구(iOS interrupted 포함) + 책 넘김 파일 프리로드 ──
   *  · iOS 터치의 pointerdown 은 user activation 이 아니다 → pointerup · touchend · mousedown · click · keydown 을
   *    capture 단계에서 지속 감시한다(`running` 이면 즉시 early return — 백그라운드 · 통화 복귀 후 다시 잠겨도 다음 제스처에서 복구).
   *  · 화면 복귀(visibilitychange visible · pageshow)와 컨텍스트 statechange 는 sound.ts 복구 핸들러가 함께 본다. */
  useEffect(() => {
    const unlock = () => {
      unlockAudio();
      if (soundRef.current) preloadBookFlipAudio();
    };
    const events: Array<'pointerup' | 'touchend' | 'mousedown' | 'click' | 'keydown'> = [
      'pointerup',
      'touchend',
      'mousedown',
      'click',
      'keydown',
    ];
    const listenOptions: AddEventListenerOptions = { capture: true, passive: true };
    events.forEach((ev) => document.addEventListener(ev, unlock, listenOptions));
    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible') recoverAudio();
    };
    const onPageShow = () => recoverAudio();
    document.addEventListener('visibilitychange', onVisibilityChange);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      const removeOptions: EventListenerOptions = { capture: true };
      events.forEach((ev) => document.removeEventListener(ev, unlock, removeOptions));
      document.removeEventListener('visibilitychange', onVisibilityChange);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, []);

  /* ── 카드 이력(뒤로 가기) ── */
  const pushHistory = useCallback(() => {
    const o = orderRef.current;
    const p = posRef.current;
    const cur = itemsRef.current[o[p]];
    if (!cur) return;
    const entry: HistoryEntry = { trackId: deckRef.current, id: String(cur.id) };
    setHistory((prev) => {
      const last = prev[prev.length - 1];
      if (last && last.trackId === entry.trackId && last.id === entry.id) return prev;
      const next = [...prev, entry];
      if (next.length > 40) next.shift();
      return next;
    });
  }, []);

  /* ── 카드 이동(← → / 스와이프 / ‹ ›) ── */
  const navigate = useCallback(
    (delta: number) => {
      const o = orderRef.current;
      if (!o.length) return;
      userTouchedSessionRef.current = true;
      stopAudio();
      pushHistory();
      const len = o.length;
      const nextPos = (posRef.current + delta + len) % len;
      const nextNav: NavState = { deck: deckRef.current, items: itemsRef.current, order: o, pos: nextPos };
      navRef.current = nextNav;
      posRef.current = nextPos;
      setNav(nextNav);
      flippedRef.current = false;
      setFlipped(false);
      // PR #15 — 카드 넘김 소리 3종(기본 · 책 넘김 · 빗자루) 선택값으로 재생 · Page sound OFF 면 무음
      if (soundRef.current) playFlipSound(undefined, { direction: delta });
    },
    [pushHistory, stopAudio],
  );

  /* ── 카드 뒤집기: 뒤집어 뜻을 보면 '본 기록'(seen) ── */
  const handleFlip = useCallback(() => {
    if (!orderRef.current.length) return;
    userTouchedSessionRef.current = true;
    stopAudio();
    const next = !flippedRef.current;
    flippedRef.current = next;
    setFlipped(next);
    if (soundRef.current) playFlipSound(undefined, { direction: next ? 1 : -1 });
    if (next) {
      const cur = itemsRef.current[orderRef.current[posRef.current]];
      if (cur) {
        const id = String(cur.id);
        if (!progressRef.current.isSeen(id)) progressRef.current.markSeen(id);
      }
    }
  }, [stopAudio]);
  /* PR #37 — 자동 플립 타이머 콜백이 수동 뒤집기와 같은 경로(소리·seen·상태)를 타도록 최신 핸들러를 참조한다. */
  handleFlipRef.current = handleFlip;

  /* ── 섞기 (PR #46 — 안 본 것 → 봤지만 안 외운 것 → 외운 것 3그룹 셔플) ── */
  const handleShuffle = useCallback(() => {
    const o = orderRef.current;
    if (!o.length) return;
    userTouchedSessionRef.current = true;
    const newOrder = buildGroupedShuffleOrder(
      itemsRef.current,
      o,
      (id) => progressRef.current.isSeen(id),
      (id) => progressRef.current.isKnown(id),
    );
    const nextNav: NavState = { deck: deckRef.current, items: itemsRef.current, order: newOrder, pos: 0 };
    navRef.current = nextNav;
    orderRef.current = newOrder;
    posRef.current = 0;
    setNav(nextNav);
    flippedRef.current = false;
    setFlipped(false);
    playTap();
    showToast(t('shuffledToast'));
  }, [showToast, t]);

  /* ── 카드 순서 순환(최신 → 래거시 → 미열람 → 최신) — 바뀐 첫 카드(인덱스 0)를 바로 보여준다 ── */
  const handleCycleCardOrder = useCallback(() => {
    userTouchedSessionRef.current = true;
    const nextMode = cycleOrderMode();
    const items = itemsRef.current;
    const newOrder = buildCardOrder(items, nextMode, progressRef.current.seenIds, progressRef.current.leitner);
    const nextNav: NavState = { deck: deckRef.current, items, order: newOrder, pos: 0 };
    navRef.current = nextNav;
    orderRef.current = newOrder;
    posRef.current = 0;
    setNav(nextNav);
    flippedRef.current = false;
    setFlipped(false);
    stopAudio();
  }, [cycleOrderMode, stopAudio]);

  /* ── 특정 표현으로 점프(연관 표현 · 지식맵 · 찾아보기) ── */
  const jumpToExpression = useCallback(
    (trackId: string, itemId: string, recordHistory = true) => {
      userTouchedSessionRef.current = true;
      if (recordHistory) pushHistory();
      setMapOpen(false);
      setBrowseOpen(false);
      const tt: TrackId = normalizeTrackId(trackId);
      if (tt !== deckRef.current) {
        pendingJumpRef.current = { trackId: tt, id: String(itemId) };
        playTap();
        setDeck(tt);
        return;
      }
      const items = itemsRef.current;
      const idx = items.findIndex((it) => String(it.id) === String(itemId));
      if (idx >= 0) {
        const found = orderRef.current.indexOf(idx);
        const p = found >= 0 ? found : 0;
        const nextNav: NavState = { deck: deckRef.current, items, order: orderRef.current, pos: p };
        navRef.current = nextNav;
        posRef.current = p;
        setNav(nextNav);
        flippedRef.current = false;
        setFlipped(false);
      }
      playTap();
    },
    [pushHistory, setDeck],
  );

  const handleJump = useCallback(
    (trackId: TrackId, itemId: string) => {
      jumpToExpression(trackId, itemId, true);
    },
    [jumpToExpression],
  );

  const handleBrowseSelect = useCallback(
    (trackId: TrackId, itemId: string) => {
      jumpToExpression(trackId, itemId, false);
    },
    [jumpToExpression],
  );

  const handleBackHistory = useCallback(() => {
    const prev = historyRef.current;
    if (!prev.length) return;
    const entry = prev[prev.length - 1];
    const next = prev.slice(0, -1);
    historyRef.current = next;
    setHistory(next);
    jumpToExpression(entry.trackId, entry.id, false);
  }, [jumpToExpression]);

  /* ── 트랙 전환(EN → JA → ZH → EN · PR #48) ── */
  const handleSwitchDeck = useCallback(
    (next: TrackId) => {
      setMoreOpen(false);
      if (next === deckRef.current) return;
      stopAudio();
      playTap();
      setDeck(next);
    },
    [setDeck, stopAudio],
  );

  /* ── 더보기 메뉴 동작 ── */
  const closeMore = useCallback(() => setMoreOpen(false), []);
  const closeBrowse = useCallback(() => setBrowseOpen(false), []);
  const closeQuiz = useCallback(() => setQuizOpen(false), []);
  const closeMap = useCallback(() => setMapOpen(false), []);
  const closeReview = useCallback(() => setReviewOpen(false), []);

  const handleOpenSearch = useCallback(() => {
    setBrowseOpen(true);
  }, []);

  const handleToggleLikedFilter = useCallback(() => {
    setBrowseFilter((prev) => (prev === 'liked' ? 'all' : 'liked'));
    setBrowseOpen(true);
  }, []);

  const handleOpenQuiz = useCallback(() => {
    setMoreOpen(false);
    setQuizOpen(true);
  }, []);

  const handleOpenKnowledgeMap = useCallback(() => {
    setMoreOpen(false);
    stopAudio();
    setMapOpen(true);
  }, [stopAudio]);

  const handleOpenReview = useCallback(() => {
    setMoreOpen(false);
    setReviewOpen(true);
  }, []);

  // PR #11 — 더보기 `📲 앱 설치 안내` 행 → 시트를 닫고 PwaInstallSheet 를 연다
  const handleOpenPwaInstall = useCallback(() => {
    setMoreOpen(false);
    openPwaInstall();
  }, [openPwaInstall]);

  const handleOpenFontSelect = useCallback(() => {
    setMoreOpen(false);
    fontSelect.openPicker();
  }, [fontSelect.openPicker]);

  const handleDownloadPdf = useCallback(async () => {
    setMoreOpen(false);
    const items = itemsRef.current;
    const currentDeck = deckRef.current;
    if (!items.length) {
      showToast(t('pdfEmpty'), 'warning');
      return;
    }
    showToast(t('pdfGenerating'), 'info');
    try {
      /* PR #31 (P0-5) — 안전 상한 MAX_PDF_ITEMS(200)개 초과 시 앞쪽 200개만 PDF 로 만든다. */
      const metaHolder: { value: PdfBuildMeta | null } = { value: null };
      const blob = await buildDeckPdfBlob({
        items,
        deck: currentDeck,
        lang,
        t,
        onMeta: (m) => {
          metaHolder.value = m;
        },
      });
      const meta = metaHolder.value;
      const included = meta ? meta.includedCount : Math.min(items.length, MAX_PDF_ITEMS);
      downloadPdfBlob(blob, `daily-express-${DECK_META[currentDeck].id}-${included}-${lang}.pdf`);
      if (meta && meta.truncated) {
        showToast(t('pdfCappedToast', { n: meta.originalCount, max: meta.includedCount }), { type: 'warning', wrap: true });
      } else {
        showToast(t('pdfDone'), 'success');
      }
    } catch {
      /* 생성 실패 → 토스트만 멈춘다(라이브와 달리 미처리 예외 없음) */
    }
  }, [lang, showToast, t]);

  const handleShare = useCallback(async () => {
    setMoreOpen(false);
    const copied = await copyTextSafe(t('shareInvite'));
    showToast(t(copied ? 'shareCopied' : 'shareFailed'), copied ? 'success' : 'error');
  }, [showToast, t]);

  const handleToggleSound = useCallback(() => {
    const next = !soundRef.current;
    soundRef.current = next;
    setSoundEnabled(next);
    try {
      localStorage.setItem(SOUND_KEY, next ? 'on' : 'off');
    } catch {
      /* 저장소 불가 → 세션만 */
    }
  }, []);

  const handleResetSeen = useCallback(() => {
    setMoreOpen(false);
    userTouchedSessionRef.current = true;
    progressRef.current.resetSeen();
    const items = itemsRef.current;
    const resetOrder = buildCardOrder(items, orderMode, [], {});
    const nextNav: NavState = { deck: deckRef.current, items, order: resetOrder, pos: 0 };
    navRef.current = nextNav;
    orderRef.current = resetOrder;
    posRef.current = 0;
    setNav(nextNav);
    flippedRef.current = false;
    setFlipped(false);
    stopAudio();
  }, [orderMode, stopAudio]);

  const handleClearCache = useCallback(() => {
    setMoreOpen(false);
    showToast(t('cacheClearToast'));
    void (async () => {
      try {
        if (window.caches && typeof caches.keys === 'function') {
          const keys = await caches.keys();
          await Promise.all(keys.map((k) => caches.delete(k)));
        }
      } catch {
        /* Cache API 불가 무시 */
      }
      try {
        if ('serviceWorker' in navigator && navigator.serviceWorker.getRegistrations) {
          const regs = await navigator.serviceWorker.getRegistrations();
          await Promise.all(regs.map((r) => r.unregister()));
        }
      } catch {
        /* SW 불가 무시 */
      }
      let nextUrl = location.href;
      try {
        const u = new URL(location.href);
        u.searchParams.set('_cb', String(Date.now()));
        nextUrl = u.toString();
      } catch {
        /* URL 파싱 불가 무시 */
      }
      window.setTimeout(() => {
        location.replace(nextUrl);
      }, 700);
    })();
  }, [showToast, t]);

  const handlePlayFromMap = useCallback(
    (item: ExpressionItem) => {
      void playAudio(item, 'e');
    },
    [playAudio],
  );

  const keyboardActive =
    !moreOpen && !browseOpen && !quizOpen && !mapOpen && !reviewOpen && !fontSelect.open && !isPwaInstallOpen;
  /* ── PR #37 — 모달/시트가 하나라도 열리면(keyboardActive=false) 예약된 자동 플립 취소 ── */
  keyboardActiveRef.current = keyboardActive;
  useEffect(() => {
    if (!keyboardActive) clearAutoFlip();
  }, [keyboardActive, clearAutoFlip]);

  /* ── PR #27 — 첫 로드(항목 0) 상태: 가벼운 로딩 카드 / 실패 시 재시도 카드로 분기 (빈 FlashCard '준비 중' 방지) ── */
  const catalogStateMode: 'loading' | 'error' | null =
    allItems.length > 0 ? null : error && !loading ? 'error' : loading ? 'loading' : null;

  return (
    <>
      <PwaSplash />
      <div className="bg-thumb-layer" aria-hidden="true" />
      <div className="bg-glass-layer" aria-hidden="true" />
      <div className="wrap">
        <Header
          lang={lang}
          meta={meta}
          itemCount={deckItems.length}
          likedCount={stats.liked}
          filterLikedActive={browseFilter === 'liked'}
          onOpenSearch={handleOpenSearch}
          onToggleLikedFilter={handleToggleLikedFilter}
          moreOpen={moreOpen}
          onToggleMore={() => setMoreOpen((prev) => !prev)}
          moreMenu={
            <MoreSheet
              open={moreOpen}
              onClose={closeMore}
              lang={lang}
              t={t}
              isDark={isDark}
              toggleTheme={toggleTheme}
              setLang={setLang}
              deck={deck}
              itemCount={deckItems.length}
              stats={stats}
              cardOrderMode={orderMode}
              onCycleCardOrder={handleCycleCardOrder}
              trackToggle={
                <TrackBar
                  variant="fill"
                  deck={deck}
                  lang={lang}
                  counts={counts}
                  seenCount={stats.seen}
                  onSwitchDeck={handleSwitchDeck}
                />
              }
              soundEnabled={soundEnabled}
              onToggleSound={handleToggleSound}
              onToast={showToast}
              onOpenQuiz={handleOpenQuiz}
              onOpenKnowledgeMap={handleOpenKnowledgeMap}
              onOpenReview={handleOpenReview}
              onShuffle={handleShuffle}
              onOpenPwaInstall={handleOpenPwaInstall}
              fontName={fontDisplayName(fontSelect.currentFont, t)}
              onOpenFontSelect={handleOpenFontSelect}
              fontSizeDelta={fontSize.delta}
              fontSizeToggle={
                <FontSizeToggle step={fontSize.step} label={fontSize.label} onCycle={fontSize.cycle} />
              }
              onShare={() => {
                void handleShare();
              }}
              onResetSeen={handleResetSeen}
              onClearCache={handleClearCache}
              onDownloadPdf={() => {
                void handleDownloadPdf();
              }}
            />
          }
        />
        {catalogStateMode ? (
          <CatalogStateCard
            mode={catalogStateMode}
            t={t}
            onRetry={() => {
              void refresh();
            }}
          />
        ) : (
          <FlashCard
            lang={lang}
            t={t}
            deck={deck}
            meta={meta}
            items={deckItems}
            pos={safePos}
            item={currentItem}
            flipped={flipped}
            historyLen={history.length}
            onFlip={handleFlip}
            onNavigate={navigate}
            onBackHistory={handleBackHistory}
            onToast={showToast}
            progress={progress}
            audio={audio}
            keyboardActive={keyboardActive}
            seenCount={stats.seen}
            knownCount={stats.known}
            trackToggle={
              <TrackBar
                variant="compact"
                deck={deck}
                lang={lang}
                counts={counts}
                seenCount={stats.seen}
                onSwitchDeck={handleSwitchDeck}
              />
            }
            belowCard={
              /* PR #58 — 3D 플립 카드 바깥 바로 아래 독립 슬롯(앞·뒷면 공통 · 하단 독 위) */
              <SimilarExpressions
                lang={lang}
                item={currentItem}
                allItems={allItems}
                onJump={handleJump}
              />
            }
          />
        )}
      </div>

      <BrowseSheet
        open={browseOpen}
        onClose={closeBrowse}
        lang={lang}
        t={t}
        allItems={allItems}
        currentDeck={deck}
        filter={browseFilter}
        onFilterChange={setBrowseFilter}
        likedIds={progress.likedIds}
        onSelectResult={handleBrowseSelect}
      />

      {mapOpen ? (
        <KnowledgeMap3D
          onClose={closeMap}
          onJump={handleJump}
          onPlayItem={handlePlayFromMap}
          allItems={allItems}
          currentDeck={deck}
          seenIdsCurrent={progress.seenIds}
          seenTick={mapSeenTick}
          lang={lang}
          t={t}
        />
      ) : null}

      <QuizSheet
        open={quizOpen}
        onClose={closeQuiz}
        items={deckItems}
        lang={lang}
        t={t}
        isSeen={progress.isSeen}
        recordQuiz={progress.recordQuiz}
      />

      <ReviewSheet open={reviewOpen} onClose={closeReview} lang={lang} t={t} onToast={showToast} />

      <FontSelectModal
        open={fontSelect.open}
        fonts={fontSelect.fonts}
        currentId={fontSelect.fontId}
        onSelect={fontSelect.applyFont}
        onClose={fontSelect.closePicker}
        t={t}
      />

      <PwaInstallSheet
        open={isPwaInstallOpen}
        onClose={closePwaInstall}
        t={(key, vars) => t(key, vars as I18nVars)}
        lang={lang}
        canNativeInstall={canNativeInstall}
        onNativeInstall={async () => {
          const outcome = await promptNativeInstall();
          if (outcome === 'accepted') showToast(t('pwaNativeInstallAccepted'), 'success');
          return outcome;
        }}
        onToast={(text, type) => showToast(text, type ?? 'info')}
      />

      <FontSizeBadge badge={fontSize.badge} />
      <ShareToast message={toast.message} show={toast.show} type={toast.type} sub={toast.sub} wrap={toast.wrap} />
    </>
  );
}
