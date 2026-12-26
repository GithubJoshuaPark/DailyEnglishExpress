import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import appIconUrl from '../../icon-192.png';
import type {
  ExpressionItem,
  I18nVars,
  TrackId,
  UiLang,
} from '../types/express';
import { DECK_META, normalizeTrackId } from '../config/decks';
import { readDeckSeenIds } from '../utils/deckHelpers';
import { drawSphereNodeGlyph, getAppFontFamilyForCanvas, roundRectPath } from '../utils/knowledgeMapDraw';
import { normalizeCosSimilarity } from '../utils/similarityHelpers';
import type { NormalizedSimEntry } from '../utils/similarityHelpers';
import { playTap } from '../utils/sound';
import { KnowledgeMapNN } from './KnowledgeMapNN';
import type { NNApi } from './KnowledgeMapNN';
import { TabBar } from './TabBar';
import { WheelPicker } from './WheelPicker';
import type { WheelRow } from './WheelPicker';

/**
 * 3D 지식맵(Knowledge Map) — 라이브 `js/daily-express-app.js` 의
 * `#wordCloudView` · `buildWordCloudScene` · `rotateSphereToNode` · `projectSpherePoint` ·
 * `drawWordCloudFrame` · `showWordCloudPopover` · `syncWcStatusUI` · 캔버스 인터랙션을 그대로 이식했다.
 *
 *   · 전체 445표현(EN 143 · JA 302)을 Fibonacci Sphere 로 균등 배치해 Canvas 에 투영
 *   · 드래그 회전 · 휠/핀치/버튼 줌 · 노드 탭 → 팝오버(읽기·뜻·영문 뜻·유사 표현 휠·듣기·카드로 가기)
 *   · 상단 범위 🌐 ALL → 🇺🇸 EN → 🇯🇵 JA · 검색 시 해당 노드로 회전 + 선택 · 시점 초기화
 *   · 하단 범례: 🌹🌸 미학습 / 🍎🍊 본 것 순환 필터(전체 → 일어 → 영어 → 전체)
 *   · 미학습 JA 🌸 · JA 본 것 🍊 · EN 미학습 🌹 · EN 본 것 🍎 노드 글리프
 */

type WcScope = 'all' | 'en' | 'ja' | 'zh';
type WcStatus =
  | 'all'
  | 'unseen'
  | 'unseen:ja'
  | 'unseen:en'
  | 'unseen:zh'
  | 'seen'
  | 'seen:ja'
  | 'seen:en'
  | 'seen:zh';
type KmapView = 'sphere' | 'nn';

interface WcNode {
  key: string;
  trackId: TrackId;
  item: ExpressionItem;
  seen: boolean;
  label: string;
  sx: number;
  sy: number;
  sz: number;
  px: number;
  py: number;
  pz: number;
  scale: number;
  hitR: number;
}

export interface KnowledgeMap3DProps {
  onClose: () => void;
  onJump: (trackId: TrackId, itemId: string) => void;
  onPlayItem: (item: ExpressionItem) => void;
  allItems: ExpressionItem[];
  currentDeck: TrackId;
  seenIdsCurrent: string[];
  /** 다른 트랙 듣기 완료 등으로 본 것 기록이 바뀔 때마다 증가하는 값 (PR #23) */
  seenTick?: number;
  lang: UiLang;
  t: (key: string, vars?: I18nVars) => string;
}

const STATUS_VALID: WcStatus[] = [
  'all',
  'unseen',
  'unseen:ja',
  'unseen:en',
  'unseen:zh',
  'seen',
  'seen:ja',
  'seen:en',
  'seen:zh',
];

/* PR #49 — 범례 필터(WcStatus)가 3트랙(en · ja · zh)을 모두 가진다. */
function parseWcStatus(st: WcStatus): { kind: 'all' | 'unseen' | 'seen'; track: 'all' | TrackId } {
  if (st === 'unseen' || st === 'seen') return { kind: st, track: 'all' };
  const idx = st.indexOf(':');
  if (idx !== -1) {
    const kind = st.slice(0, idx) as 'unseen' | 'seen';
    const track = st.slice(idx + 1);
    if (track === 'en' || track === 'ja' || track === 'zh') return { kind, track };
  }
  return { kind: 'all', track: 'all' };
}

function wcStatusValue(kind: 'all' | 'unseen' | 'seen', scope: WcScope): WcStatus {
  if (kind !== 'unseen' && kind !== 'seen') return 'all';
  return scope === 'en' || scope === 'ja' || scope === 'zh' ? (`${kind}:${scope}` as WcStatus) : kind;
}

function nextLegendStatus(current: WcStatus, kind: 'seen' | 'unseen'): WcStatus {
  const cyc: WcStatus[] =
    kind === 'seen'
      ? ['seen', 'seen:ja', 'seen:en', 'seen:zh']
      : ['unseen', 'unseen:ja', 'unseen:en', 'unseen:zh'];
  const idx = cyc.indexOf(current);
  if (idx === -1) return cyc[0];
  return idx + 1 < cyc.length ? cyc[idx + 1] : 'all';
}

/** 지식맵 검색어 매칭 — 표현·한국어 뜻·영문 뜻(기존 검색과 동일 필드) */
function wcMatchesQuery(item: ExpressionItem, q: string): boolean {
  if (!q) return true;
  const e = (item.e || '').toLowerCase();
  const k = (item.k || '').toLowerCase();
  const m = (item.m || '').toLowerCase();
  return e.includes(q) || k.includes(q) || m.includes(q);
}

/** 지식맵 장면에 배치되는 노드 풀 — 범위·범례 상태·검색어를 모두 반영한 단일 필터.
 *  `buildScene` 과 헤더 숫자 배지(#wcFilterCount)가 같은 필터를 쓰도록 한 곳에 둔다 (PR #23). */
function wcFilterPool(
  allItems: ExpressionItem[],
  scope: WcScope,
  status: WcStatus,
  query: string,
  enSeen: Set<string>,
  jaSeen: Set<string>,
  zhSeen: Set<string> = new Set(),
): ExpressionItem[] {
  const stInfo = parseWcStatus(status);
  const q = String(query ?? '').trim().toLowerCase();
  return allItems.filter((it) => {
    /* PR #48 — 3트랙 코어: zh 를 en 으로 접지 않고 normalizeTrackId 로 그대로 보존한다.
     * PR #49 — zh 범위·범례(unseen:zh / seen:zh)·글리프·NN 3번째 밴드까지 확장했다. */
    const tid: TrackId = normalizeTrackId(it.trackId);
    if (scope !== 'all' && tid !== scope) return false;
    if (stInfo.track !== 'all' && tid !== stInfo.track) return false;
    const seen =
      tid === 'ja' ? jaSeen.has(String(it.id)) : tid === 'zh' ? zhSeen.has(String(it.id)) : enSeen.has(String(it.id));
    if (stInfo.kind === 'seen' && !seen) return false;
    if (stInfo.kind === 'unseen' && seen) return false;
    return wcMatchesQuery(it, q);
  });
}

export function KnowledgeMap3D({
  onClose,
  onJump,
  onPlayItem,
  allItems,
  currentDeck,
  seenIdsCurrent,
  seenTick,
  lang,
  t,
}: KnowledgeMap3DProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const nodesRef = useRef<WcNode[]>([]);

  // 3D camera & physics
  const yawRef = useRef(0.35);
  const pitchRef = useRef(-0.18);
  const velYawRef = useRef(0.0022);
  const velPitchRef = useRef(0);
  const zoomRef = useRef(1.0);
  const targetZoomRef = useRef(1.0);
  const targetYawRef = useRef<number | null>(null);
  const targetPitchRef = useRef<number | null>(null);
  const draggingRef = useRef(false);
  const movedRef = useRef(false);
  const lastXRef = useRef(0);
  const lastYRef = useRef(0);
  const pinchDistRef = useRef(0);
  const touchStartZoomRef = useRef(1.0);
  const rafRef = useRef<number | null>(null);
  const selectedKeyRef = useRef<string | null>(null);
  const scopeRef = useRef<WcScope>('all');
  const statusRef = useRef<WcStatus>('all');
  const searchQueryRef = useRef('');
  const drawFrameRef = useRef<() => void>(() => {});
  /* PR #26 — 탭 전환: 기존 Sphere 는 그대로, NN diagram 은 별도 캔버스(정적·on-demand) */
  const viewRef = useRef<KmapView>('sphere');
  const nnApiRef = useRef<NNApi | null>(null);

  const [scope, setScope] = useState<WcScope>('all');
  const [status, setStatus] = useState<WcStatus>('all');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [searchValue, setSearchValue] = useState('');
  const [view, setView] = useState<KmapView>('sphere');

  scopeRef.current = scope;
  statusRef.current = status;
  selectedKeyRef.current = selectedKey;
  viewRef.current = view;

  const getSeenSetForTrack = useCallback(
    (trackId: TrackId): Set<string> => {
      if (trackId === currentDeck) return new Set(seenIdsCurrent.map(String));
      return new Set(readDeckSeenIds(trackId));
    },
    // seenTick — 다른 트랙 듣기 완료로 localStorage 가 바뀌어도 새로 읽게 한다 (PR #23)
    [currentDeck, seenIdsCurrent, seenTick],
  );

  /* ── 카메라가 노드를 정면 중앙으로 향하도록 회전 ── */
  const rotateSphereToNode = useCallback((node: WcNode, zoomIn = true) => {
    if (!node) return;
    const targetYaw = Math.atan2(-node.sx, node.sz);
    const zAfterYaw = -node.sx * Math.sin(targetYaw) + node.sz * Math.cos(targetYaw);
    const targetPitch = Math.atan2(node.sy, zAfterYaw);
    targetYawRef.current = targetYaw;
    targetPitchRef.current = Math.max(-1.25, Math.min(1.25, targetPitch));
    velYawRef.current = 0;
    velPitchRef.current = 0;
    if (zoomIn) targetZoomRef.current = Math.max(zoomRef.current, 1.32);
  }, []);

  /* ── Fibonacci Sphere 장면 구성 ── */
  const buildScene = useCallback(
    (
      nextScope: WcScope = scopeRef.current,
      nextStatus: WcStatus = statusRef.current,
      focusItem: ExpressionItem | null = null,
      query: string = searchQueryRef.current,
    ) => {
      const canvas = canvasRef.current;
      const stage = stageRef.current;
      if (!canvas || !stage) return;
      const w = stage.clientWidth || 390;
      const h = stage.clientHeight || 640;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);

      const enSeen = getSeenSetForTrack('en');
      const jaSeen = getSeenSetForTrack('ja');
      const zhSeen = getSeenSetForTrack('zh');
      const pool = wcFilterPool(allItems, nextScope, nextStatus, query, enSeen, jaSeen, zhSeen);
      if (!pool.length) {
        nodesRef.current = [];
        return;
      }

      const n = pool.length;
      const goldenAngle = Math.PI * (3 - Math.sqrt(5));
      const nodes: WcNode[] = pool.map((it, idx) => {
        const tid: TrackId = normalizeTrackId(it.trackId);
        const key = `${tid}:${it.id}`;
        const seen =
          tid === 'ja' ? jaSeen.has(String(it.id)) : tid === 'zh' ? zhSeen.has(String(it.id)) : enSeen.has(String(it.id));
        const y = n === 1 ? 0 : 1 - (idx / (n - 1)) * 2;
        const radiusAtY = Math.sqrt(Math.max(0, 1 - y * y));
        const theta = goldenAngle * idx;
        const x = Math.cos(theta) * radiusAtY;
        const z = Math.sin(theta) * radiusAtY;
        const raw = it.e || '';
        const label = raw.length > 20 ? raw.slice(0, 18) + '…' : raw;
        return {
          key,
          trackId: tid,
          item: it,
          seen,
          label,
          sx: x,
          sy: y,
          sz: z,
          px: 0,
          py: 0,
          pz: 0,
          scale: 1,
          hitR: 22,
        };
      });
      nodesRef.current = nodes;

      if (focusItem) {
        const fk = `${normalizeTrackId(focusItem.trackId)}:${focusItem.id}`;
        const fNode = nodes.find((nd) => nd.key === fk);
        if (fNode) rotateSphereToNode(fNode, true);
      }
    },
    [allItems, getSeenSetForTrack, rotateSphereToNode],
  );

  const buildSceneRef = useRef(buildScene);
  buildSceneRef.current = buildScene;

  /* ── 원근 투영 ── */
  const projectPoint = useCallback((x: number, y: number, z: number, cx: number, cy: number, R: number) => {
    const yaw = yawRef.current;
    const pitch = pitchRef.current;
    const cyaw = Math.cos(yaw);
    const syaw = Math.sin(yaw);
    const cpitch = Math.cos(pitch);
    const spitch = Math.sin(pitch);
    const x1 = x * cyaw + z * syaw;
    const z1 = -x * syaw + z * cyaw;
    const y2 = y * cpitch - z1 * spitch;
    const z2 = y * spitch + z1 * cpitch;
    const persp = 2.6 / (2.6 - z2 * 0.55);
    return {
      px: cx + x1 * R * persp,
      py: cy + y2 * R * persp,
      pz: z2,
      persp,
    };
  }, []);

  /* ── 한 프레임 그리기 ── */
  const drawFrame = useCallback(() => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = stage.clientWidth || 390;
    const h = stage.clientHeight || 640;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Update camera physics
    if (targetYawRef.current !== null && targetPitchRef.current !== null) {
      let dyaw = targetYawRef.current - yawRef.current;
      while (dyaw > Math.PI) dyaw -= Math.PI * 2;
      while (dyaw < -Math.PI) dyaw += Math.PI * 2;
      const dpitch = targetPitchRef.current - pitchRef.current;
      yawRef.current += dyaw * 0.14;
      pitchRef.current += dpitch * 0.14;
      if (Math.abs(dyaw) < 0.004 && Math.abs(dpitch) < 0.004) {
        yawRef.current = targetYawRef.current;
        pitchRef.current = targetPitchRef.current;
        targetYawRef.current = null;
        targetPitchRef.current = null;
      }
    } else if (!draggingRef.current) {
      yawRef.current += velYawRef.current;
      pitchRef.current = Math.max(-1.25, Math.min(1.25, pitchRef.current + velPitchRef.current));
      velYawRef.current *= 0.94;
      velPitchRef.current *= 0.92;
      if (!selectedKeyRef.current && Math.abs(velYawRef.current) < 0.0012) {
        yawRef.current += 0.0014;
      }
    }
    zoomRef.current += (targetZoomRef.current - zoomRef.current) * 0.16;

    const isDark =
      document.documentElement.getAttribute('data-theme') === 'dark' ||
      (!document.documentElement.getAttribute('data-theme') &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches);

    const cx = w * 0.5;
    const cy = selectedKeyRef.current ? h * 0.36 : h * 0.47;
    const baseR = Math.min(w, h) * 0.40 * zoomRef.current;

    // 1. Translucent 3D Glass Sphere Backdrop
    ctx.save();
    const sphereGrad = ctx.createRadialGradient(
      cx - baseR * 0.32,
      cy - baseR * 0.32,
      baseR * 0.08,
      cx,
      cy,
      baseR * 1.04,
    );
    if (isDark) {
      sphereGrad.addColorStop(0, 'rgba(45, 212, 191, 0.18)');
      sphereGrad.addColorStop(0.55, 'rgba(15, 118, 110, 0.09)');
      sphereGrad.addColorStop(1, 'rgba(15, 23, 42, 0.34)');
    } else {
      sphereGrad.addColorStop(0, 'rgba(255, 255, 255, 0.68)');
      sphereGrad.addColorStop(0.55, 'rgba(15, 118, 110, 0.08)');
      sphereGrad.addColorStop(1, 'rgba(15, 118, 110, 0.16)');
    }
    ctx.beginPath();
    ctx.arc(cx, cy, baseR, 0, Math.PI * 2);
    ctx.fillStyle = sphereGrad;
    ctx.fill();
    ctx.strokeStyle = isDark ? 'rgba(94, 234, 212, 0.24)' : 'rgba(15, 118, 110, 0.22)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Subtle latitude / longitude grid rings
    ctx.strokeStyle = isDark ? 'rgba(94, 234, 212, 0.08)' : 'rgba(15, 118, 110, 0.08)';
    ctx.lineWidth = 0.8;
    for (let m = 0; m < 3; m++) {
      const ang = (m * Math.PI) / 3;
      ctx.beginPath();
      for (let s = 0; s <= 40; s++) {
        const tt = (s / 40) * Math.PI * 2;
        const pt = projectPoint(
          Math.cos(tt) * Math.cos(ang),
          Math.sin(tt),
          Math.cos(tt) * Math.sin(ang),
          cx,
          cy,
          baseR * 0.99,
        );
        if (s === 0) ctx.moveTo(pt.px, pt.py);
        else ctx.lineTo(pt.px, pt.py);
      }
      ctx.stroke();
    }
    ctx.restore();

    // 2. Project all sphere nodes
    const nodes = nodesRef.current;
    const selKey = selectedKeyRef.current;
    const selNode = selKey ? nodes.find((n) => n.key === selKey) : null;
    // PR #47 — 객체·압축 배열 포맷을 모두 읽는 공용 파서(Top-5)
    const selSims = selNode ? normalizeCosSimilarity(selNode.item.cosSimilarity).slice(0, 5) : [];
    const connectedKeys = new Set<string>();
    selSims.forEach((s) => connectedKeys.add(s.key));

    nodes.forEach((nd) => {
      const p = projectPoint(nd.sx, nd.sy, nd.sz, cx, cy, baseR * 0.90);
      nd.px = p.px;
      nd.py = p.py;
      nd.pz = p.pz;
      nd.scale = p.persp;
    });

    // 3. Curved glowing connection arcs between selected node & Top-5 neighbors
    if (selNode) {
      selSims.forEach((sim) => {
        const nb = nodes.find((n) => n.key === sim.key);
        if (!nb) return;
        ctx.save();
        const mx = (selNode.sx + nb.sx) * 0.5;
        const my = (selNode.sy + nb.sy) * 0.5;
        const mz = (selNode.sz + nb.sz) * 0.5;
        const mLen = Math.hypot(mx, my, mz) || 1;
        const arcMid = projectPoint(
          (mx / mLen) * 1.16,
          (my / mLen) * 1.16,
          (mz / mLen) * 1.16,
          cx,
          cy,
          baseR * 0.90,
        );
        ctx.beginPath();
        ctx.moveTo(selNode.px, selNode.py);
        ctx.quadraticCurveTo(arcMid.px, arcMid.py, nb.px, nb.py);
        ctx.strokeStyle = isDark ? 'rgba(94, 234, 212, 0.78)' : 'rgba(11, 143, 122, 0.78)';
        ctx.lineWidth = 2.1;
        ctx.setLineDash([5, 4]);
        ctx.stroke();
        ctx.restore();
      });
    }

    // 4. Painter's algorithm z-sort (back to front)
    const sortedNodes = [...nodes].sort((a, b) => a.pz - b.pz);
    const placedLabels: Array<{ x: number; y: number; w: number; h: number }> = [];
    const maxLabels = Math.min(34, Math.round(18 * zoomRef.current));

    sortedNodes.forEach((nd) => {
      const isSel = nd.key === selKey;
      const isConn = connectedKeys.has(nd.key);
      const depthAlpha = 0.20 + ((nd.pz + 1) * 0.5) * 0.80;
      const alpha = selKey && !isSel && !isConn ? depthAlpha * 0.34 : depthAlpha;
      const glyphR = (isSel ? 13 : isConn ? 10.5 : 8.2) * Math.max(0.75, Math.min(1.25, nd.scale * 0.92));
      nd.hitR = Math.max(18, glyphR + 10);

      if (isSel || isConn) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(nd.px, nd.py, glyphR + (isSel ? 5 : 3), 0, Math.PI * 2);
        ctx.fillStyle = isSel
          ? isDark
            ? 'rgba(45, 212, 191, 0.32)'
            : 'rgba(11, 143, 122, 0.22)'
          : isDark
            ? 'rgba(94, 234, 212, 0.16)'
            : 'rgba(11, 143, 122, 0.12)';
        ctx.fill();
        ctx.strokeStyle = isDark ? '#5eead4' : '#0b8f7a';
        ctx.lineWidth = isSel ? 2.0 : 1.2;
        ctx.stroke();
        ctx.restore();
      }

      drawSphereNodeGlyph(ctx, nd.px, nd.py, glyphR, nd.trackId, nd.seen, alpha);

      const showCandidate = isSel || isConn || (nd.pz > 0.18 && placedLabels.length < maxLabels);
      if (showCandidate) {
        ctx.save();
        const fontSize = isSel ? 12 : isConn ? 11 : 10;
        ctx.font = `${isSel ? 700 : 600} ${fontSize}px ${getAppFontFamilyForCanvas()}`;
        const tw = ctx.measureText(nd.label).width;
        const pw = tw + 14;
        const ph = fontSize + 8;
        const lx = Math.max(pw * 0.5 + 8, Math.min(w - pw * 0.5 - 8, nd.px));
        const ly = nd.py + glyphR + ph * 0.5 + 3;
        const overlaps =
          !isSel &&
          !isConn &&
          placedLabels.some(
            (b) => Math.abs(lx - b.x) < (pw + b.w) * 0.52 && Math.abs(ly - b.y) < (ph + b.h) * 0.56,
          );
        if (!overlaps) {
          placedLabels.push({ x: lx, y: ly, w: pw, h: ph });
          ctx.globalAlpha = isSel || isConn ? 1 : Math.min(0.92, depthAlpha);
          roundRectPath(ctx, lx - pw * 0.5, ly - ph * 0.5, pw, ph, ph * 0.5);
          if (isSel) {
            ctx.fillStyle = '#0b8f7a';
          } else if (isDark) {
            ctx.fillStyle = isConn ? 'rgba(13, 148, 136, 0.42)' : 'rgba(22, 30, 40, 0.76)';
          } else {
            ctx.fillStyle = isConn ? 'rgba(231, 244, 241, 0.95)' : 'rgba(255, 255, 255, 0.84)';
          }
          ctx.fill();
          ctx.strokeStyle = isSel
            ? '#0b8f7a'
            : isConn
              ? 'rgba(11, 143, 122, 0.65)'
              : isDark
                ? 'rgba(255,255,255,0.14)'
                : 'rgba(15,23,42,0.10)';
          ctx.lineWidth = isSel ? 1.4 : 0.8;
          ctx.stroke();
          ctx.fillStyle = isSel ? '#ffffff' : isDark ? '#f1f5f9' : '#111827';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(nd.label, lx, ly + 0.5);
        }
        ctx.restore();
      }
    });

    rafRef.current = viewRef.current === 'sphere' ? requestAnimationFrame(drawFrameRef.current) : null;
  }, [projectPoint]);

  drawFrameRef.current = drawFrame;

  /* ── 노드 선택 / 해제 ── */
  const selectNode = useCallback(
    (node: WcNode) => {
      selectedKeyRef.current = node.key;
      setSelectedKey(node.key);
      rotateSphereToNode(node, true);
      playTap();
    },
    [rotateSphereToNode],
  );

  const clearSelection = useCallback(() => {
    selectedKeyRef.current = null;
    setSelectedKey(null);
    targetZoomRef.current = 1.0;
  }, []);

  const selectNodeRef = useRef(selectNode);
  selectNodeRef.current = selectNode;
  const clearSelectionRef = useRef(clearSelection);
  clearSelectionRef.current = clearSelection;

  /* ── 마운트: 장면 구성 + RAF 시작 + 리사이즈 ── */
  useEffect(() => {
    buildSceneRef.current();
    const onResize = () => buildSceneRef.current();
    window.addEventListener('resize', onResize);
    rafRef.current = requestAnimationFrame(drawFrameRef.current);
    return () => {
      window.removeEventListener('resize', onResize);
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, []);

  /* ── Sphere ↔ NN diagram 탭 전환: Sphere RAF 는 Sphere 탭이 활성일 때만 돈다 ── */
  useEffect(() => {
    if (view === 'sphere') {
      buildSceneRef.current();
      if (rafRef.current === null) rafRef.current = requestAnimationFrame(drawFrameRef.current);
    } else if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, [view]);

  /* ── allItems / 본 기록이 바뀌면 장면 재구성 (선택은 해제) ── */
  useEffect(() => {
    selectedKeyRef.current = null;
    setSelectedKey(null);
    buildSceneRef.current();
  }, [allItems, getSeenSetForTrack]);

  /* ── 캔버스 인터랙션 (포인터 드래그·탭 선택·핀치/휠 줌) ── */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const onPointerDown = (ev: PointerEvent) => {
      draggingRef.current = true;
      movedRef.current = false;
      targetYawRef.current = null;
      targetPitchRef.current = null;
      lastXRef.current = ev.clientX;
      lastYRef.current = ev.clientY;
      try {
        canvas.setPointerCapture(ev.pointerId);
      } catch {
        /* 캡처 불가 무시 */
      }
    };
    const onPointerMove = (ev: PointerEvent) => {
      if (!draggingRef.current) return;
      const dx = ev.clientX - lastXRef.current;
      const dy = ev.clientY - lastYRef.current;
      if (Math.abs(dx) > 3 || Math.abs(dy) > 3) movedRef.current = true;
      lastXRef.current = ev.clientX;
      lastYRef.current = ev.clientY;
      velYawRef.current = dx * 0.008;
      velPitchRef.current = dy * 0.008;
      yawRef.current += velYawRef.current;
      pitchRef.current = Math.max(-1.25, Math.min(1.25, pitchRef.current + velPitchRef.current));
    };
    const onPointerUp = (ev: PointerEvent) => {
      draggingRef.current = false;
      if (movedRef.current) return;
      const rect = canvas.getBoundingClientRect();
      const x = ev.clientX - rect.left;
      const y = ev.clientY - rect.top;
      const frontToBack = [...nodesRef.current].sort((a, b) => b.pz - a.pz);
      let hit: WcNode | null = null;
      for (const nd of frontToBack) {
        if (nd.pz < -0.25) continue;
        const dist = Math.hypot(x - nd.px, y - nd.py);
        if (dist <= nd.hitR) {
          hit = nd;
          break;
        }
      }
      if (hit) {
        selectNodeRef.current(hit);
      } else {
        clearSelectionRef.current();
      }
    };
    const onTouchStart = (ev: TouchEvent) => {
      if (ev.touches.length === 2) {
        pinchDistRef.current = Math.hypot(
          ev.touches[0].clientX - ev.touches[1].clientX,
          ev.touches[0].clientY - ev.touches[1].clientY,
        );
        touchStartZoomRef.current = targetZoomRef.current;
        movedRef.current = true;
      }
    };
    const onTouchMove = (ev: TouchEvent) => {
      if (ev.touches.length === 2 && pinchDistRef.current > 0) {
        const d = Math.hypot(
          ev.touches[0].clientX - ev.touches[1].clientX,
          ev.touches[0].clientY - ev.touches[1].clientY,
        );
        targetZoomRef.current = Math.max(0.75, Math.min(2.4, touchStartZoomRef.current * (d / pinchDistRef.current)));
      }
    };
    const onWheel = (ev: WheelEvent) => {
      ev.preventDefault();
      targetZoomRef.current = Math.max(0.75, Math.min(2.4, targetZoomRef.current - ev.deltaY * 0.0012));
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('touchstart', onTouchStart, { passive: true });
    canvas.addEventListener('touchmove', onTouchMove, { passive: true });
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('touchstart', onTouchStart);
      canvas.removeEventListener('touchmove', onTouchMove);
      canvas.removeEventListener('wheel', onWheel);
    };
  }, []);

  /* ── 범위·범례·줌·초기화 ── */
  const applyScene = useCallback(
    (nextScope: WcScope, nextStatus: WcStatus, focusItem: ExpressionItem | null = null) => {
      scopeRef.current = nextScope;
      statusRef.current = nextStatus;
      setScope(nextScope);
      setStatus(nextStatus);
      selectedKeyRef.current = null;
      setSelectedKey(null);
      buildScene(nextScope, nextStatus, focusItem);
    },
    [buildScene],
  );

  const setWcStatusState = useCallback(
    (next: WcStatus) => {
      const valid = STATUS_VALID.includes(next) ? next : 'all';
      const info = parseWcStatus(valid);
      const nextScope: WcScope = info.kind === 'all' ? 'all' : info.track;
      applyScene(nextScope, valid);
    },
    [applyScene],
  );

  const handleScopeBtn = () => {
    const orderScopes: WcScope[] = ['all', 'en', 'ja', 'zh'];
    const curInfo = parseWcStatus(statusRef.current);
    const nextScope = orderScopes[(orderScopes.indexOf(scopeRef.current) + 1) % orderScopes.length];
    const nextStatus = wcStatusValue(curInfo.kind, nextScope);
    applyScene(nextScope, nextStatus);
  };

  const handleLegend = (kind: 'unseen' | 'seen') => {
    const next = nextLegendStatus(statusRef.current, kind);
    setWcStatusState(next);
  };

  const handleRefresh = () => {
    selectedKeyRef.current = null;
    setSelectedKey(null);
    targetZoomRef.current = 1.0;
    targetYawRef.current = null;
    targetPitchRef.current = null;
    yawRef.current = 0.35;
    pitchRef.current = -0.18;
    if (viewRef.current === 'nn') nnApiRef.current?.resetView();
  };

  const handleSearchChange = (value: string) => {
    setSearchValue(value);
    const q = value.trim().toLowerCase();
    searchQueryRef.current = q;
    selectedKeyRef.current = null;
    setSelectedKey(null);
    /* PR #23 — 검색어가 장면 노드 풀에도 반영되어 #wcFilterCount 와 실제 노드 수가 일치한다 */
    buildScene(scopeRef.current, statusRef.current, null, q);
    if (!q) return;
    /* 필터링된 풀에서 첫 일치 노드를 정면으로 회전·선택(기존 검색 동작 유지) */
    const best: WcNode | null = nodesRef.current[0] ?? null;
    if (best) {
      selectNode(best);
      if (viewRef.current === 'nn') nnApiRef.current?.focusKey(best.key);
    }
  };

  const handleSearchClear = () => {
    setSearchValue('');
    searchQueryRef.current = '';
    selectedKeyRef.current = null;
    setSelectedKey(null);
    buildScene(scopeRef.current, statusRef.current, null, '');
  };

  /* ── 파생 UI ── */
  const enSeenSet = useMemo(() => getSeenSetForTrack('en'), [getSeenSetForTrack]);
  const jaSeenSet = useMemo(() => getSeenSetForTrack('ja'), [getSeenSetForTrack]);
  const zhSeenSet = useMemo(() => getSeenSetForTrack('zh'), [getSeenSetForTrack]);
  /* PR #23 — 헤더 필터 숫자 · PR #26 — NN diagram 노드 풀도 같은 단일 필터를 공유한다.
     범위·범례 필터·검색어는 탭을 바꿔도 이 컴포넌트 상태에 그대로 남는다. */
  const mapPool = useMemo(
    () => wcFilterPool(allItems, scope, status, searchValue, enSeenSet, jaSeenSet, zhSeenSet),
    [allItems, scope, status, searchValue, enSeenSet, jaSeenSet, zhSeenSet],
  );
  const filteredCount = mapPool.length;
  /* PR #49 — NN diagram 3트랙(en · ja · zh) 레이아웃. Sphere 와 같은 wcFilterPool 풀을 그대로 쓴다
     → #wcFilterCount == NN 노드 수 (all · en · ja · zh). */
  const nnPool = mapPool;

  const stInfo = parseWcStatus(status);
  let unseenLabel = t('wcLegendUnseen');
  let seenLabel = t('wcLegendSeen');
  let unseenSel = false;
  let seenSel = false;
  let unseenMute = false;
  let seenMute = false;
  if (stInfo.kind === 'unseen') {
    unseenSel = true;
    seenMute = true;
    unseenLabel =
      stInfo.track === 'ja'
        ? t('wcLegendUnseenJa')
        : stInfo.track === 'en'
          ? t('wcLegendUnseenEn')
          : stInfo.track === 'zh'
            ? t('wcLegendUnseenZh')
            : t('wcLegendUnseen');
    seenLabel = t('wcLegendSeenMuted');
  } else if (stInfo.kind === 'seen') {
    seenSel = true;
    unseenMute = true;
    seenLabel =
      stInfo.track === 'ja'
        ? t('wcLegendSeenJa')
        : stInfo.track === 'en'
          ? t('wcLegendSeenEn')
          : stInfo.track === 'zh'
            ? t('wcLegendSeenZh')
            : t('wcLegendSeen');
    unseenLabel = t('wcLegendUnseenMuted');
  }

  const scopeEmoji = scope === 'en' ? '🇺🇸' : scope === 'ja' ? '🇯🇵' : scope === 'zh' ? '🇨🇳' : '🌐';
  const scopeLabel =
    scope === 'en'
      ? t('wcScopeAriaEn')
      : scope === 'ja'
        ? t('wcScopeAriaJa')
        : scope === 'zh'
          ? t('wcScopeAriaZh')
          : t('wcScopeAriaAll');

  /* Sphere(nodesRef) · NN diagram 공통 선택 노드 — 필터 풀에 있으면 그대로, 없으면 allItems 에서 복원 */
  const selectedNode: WcNode | null = (() => {
    if (!selectedKey) return null;
    const fromSphere = nodesRef.current.find((n) => n.key === selectedKey);
    if (fromSphere) return fromSphere;
    const [tidRaw, idRaw] = selectedKey.split(':');
    const tid: TrackId = normalizeTrackId(tidRaw);
    const item = allItems.find(
      (it) => normalizeTrackId(it.trackId) === tid && String(it.id) === String(idRaw),
    );
    if (!item) return null;
    const seen =
      tid === 'ja'
        ? jaSeenSet.has(String(item.id))
        : tid === 'zh'
          ? zhSeenSet.has(String(item.id))
          : enSeenSet.has(String(item.id));
    return {
      key: selectedKey,
      trackId: tid,
      item,
      seen,
      label: item.e || '',
      sx: 0,
      sy: 0,
      sz: 0,
      px: 0,
      py: 0,
      pz: 0,
      scale: 1,
      hitR: 22,
    };
  })();

  const popRows: WheelRow<{ sim: NormalizedSimEntry; target: ExpressionItem }>[] = [];
  if (selectedNode) {
    // PR #47 — 객체·압축 배열 포맷을 모두 읽는 공용 파서(Top-5)
    normalizeCosSimilarity(selectedNode.item.cosSimilarity).slice(0, 5).forEach((sim) => {
      const tId: TrackId = sim.trackId;
      const target = allItems.find(
        (it) => normalizeTrackId(it.trackId) === tId && String(it.id) === String(sim.id),
      );
      if (!target) return;
      const f = DECK_META[tId].flag;
      const pct = Math.max(1, Math.min(99, Math.round((Number(sim.score) || 0) * 100)));
      popRows.push({ key: sim.key, flag: f, label: target.e, pct, data: { sim, target } });
    });
  }

  const handlePopSelect = (row: WheelRow<{ sim: NormalizedSimEntry; target: ExpressionItem }>) => {
    const { sim, target } = row.data;
    let existing = nodesRef.current.find((n) => n.key === sim.key);
    if (!existing) {
      let nextScope = scopeRef.current;
      let nextStatus = statusRef.current;
      if (nextScope !== 'all' && sim.trackId !== nextScope) {
        nextScope = 'all';
        scopeRef.current = 'all';
        setScope('all');
      }
      if (nextStatus !== 'all') {
        nextStatus = 'all';
        statusRef.current = 'all';
        setStatus('all');
      }
      buildScene(nextScope, nextStatus, target);
      existing = nodesRef.current.find((n) => n.key === sim.key);
    }
    if (existing) {
      selectNode(existing);
      if (viewRef.current === 'nn') nnApiRef.current?.focusKey(sim.key);
    }
  };

  /* ── NN diagram 선택 (같은 팝오버·같은 selectedKey 상태를 공유) ── */
  const handleNnSelectKey = useCallback((key: string) => {
    selectedKeyRef.current = key;
    setSelectedKey(key);
    playTap();
  }, []);

  const handleNnClearSelection = useCallback(() => {
    selectedKeyRef.current = null;
    setSelectedKey(null);
  }, []);

  /* 탭 라벨 — i18n 키가 아직 RTDB 에 없을 때(임시 브랜치 미배포) 원문 라벨로 안전 폴백 */
  const rawSphereTab = t('kmapTabSphere');
  const sphereTabLabel = rawSphereTab && rawSphereTab !== 'kmapTabSphere' ? rawSphereTab : 'Sphere';
  const rawNnTab = t('kmapTabNn');
  const nnTabLabel = rawNnTab && rawNnTab !== 'kmapTabNn' ? rawNnTab : 'NN diagram';
  const kmapTabs = useMemo(
    () => [
      { id: 'sphere', label: sphereTabLabel, controls: 'wcStage' },
      { id: 'nn', label: nnTabLabel, controls: 'wcStage' },
    ],
    [sphereTabLabel, nnTabLabel],
  );

  const popFlag = selectedNode ? DECK_META[selectedNode.trackId].flag : '🇺🇸';
  const popStatusBadge = selectedNode
    ? selectedNode.seen
      ? selectedNode.trackId === 'ja'
        ? t('wcBadgeSeenJa')
        : selectedNode.trackId === 'zh'
          ? t('wcBadgeSeenZh')
          : t('wcBadgeSeenEn')
      : selectedNode.trackId === 'ja'
        ? t('wcBadgeUnseenJa')
        : selectedNode.trackId === 'zh'
          ? t('wcBadgeUnseenZh')
          : t('wcBadgeUnseenEn')
    : '';

  return (
    <div
      id="wordCloudView"
      role="dialog"
      aria-modal="true"
      aria-label={lang === 'ko' ? '지식맵 Knowledge Map' : 'Knowledge Map'}
      style={{ display: 'flex' }}
    >
      <div className="wc-topbar">
        <button
          type="button"
          className="prj-btn wc-top-icon-btn"
          id="wcBackBtn"
          aria-label={t('wcBack')}
          title={t('wcBack')}
          onClick={onClose}
        >
          ←
        </button>
        <div className="wc-title" id="wcTitle" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
          <img
            src={appIconUrl}
            alt=""
            width={20}
            height={20}
            style={{
              borderRadius: '6px',
              flexShrink: 0,
              boxShadow: '0 2px 6px rgba(11,143,122,0.18)',
            }}
          />
          <span>{t('wcTitle')}</span>
          <span
            className="wc-filter-count"
            id="wcFilterCount"
            data-fs-lock="1"
            data-count={filteredCount}
            aria-label={`${t('wcTitle')} ${filteredCount}`}
          >
            {filteredCount}
          </span>
        </div>
        <div className="wc-actions">
          <button
            type="button"
            className="prj-btn wc-top-icon-btn"
            id="wcScopeBtn"
            aria-label={scopeLabel}
            title={scopeLabel}
            onClick={handleScopeBtn}
          >
            {scopeEmoji}
          </button>
          <button
            type="button"
            className="prj-btn wc-top-icon-btn"
            id="wcRefreshBtn"
            aria-label={t('wcRefreshTitle')}
            title={t('wcRefreshTitle')}
            onClick={handleRefresh}
          >
            ⟲
          </button>
        </div>
      </div>
      <div className="wc-filterbar">
        <div className="wc-search-box">
          <span aria-hidden="true" style={{ fontSize: '12px', opacity: 0.7 }}>
            🔍
          </span>
          <input
            type="text"
            className="wc-search-input"
            id="wcSearchInput"
            placeholder={t('wcSearchPlaceholder')}
            autoComplete="off"
            autoCapitalize="none"
            value={searchValue}
            onChange={(e) => handleSearchChange(e.target.value)}
          />
          <button
            type="button"
            className="wc-search-clear"
            id="wcSearchClear"
            aria-label={t('wcSearchClearAria')}
            style={{ display: searchValue.trim() ? 'inline-block' : 'none' }}
            onClick={handleSearchClear}
          >
            ✕
          </button>
        </div>
      </div>
      <div className="wc-tabbar-row">
        <TabBar
          items={kmapTabs}
          value={view}
          onChange={(id) => setView(id === 'nn' ? 'nn' : 'sphere')}
          ariaLabel={t('wcTitle')}
          idPrefix="wcView"
          className="wc-tabbar"
          data-testid="kmap-tabbar"
        />
      </div>
      <div className="wc-stage" id="wcStage" ref={stageRef} role="tabpanel" aria-labelledby={`wcView-tab-${view}`}>
        <canvas
          id="wordCloudCanvas"
          ref={canvasRef}
          style={view === 'sphere' ? undefined : { display: 'none' }}
        />
        {view === 'nn' ? (
          <KnowledgeMapNN
            pool={nnPool}
            enSeen={enSeenSet}
            jaSeen={jaSeenSet}
            zhSeen={zhSeenSet}
            status={status}
            selectedKey={selectedKey}
            onSelectKey={handleNnSelectKey}
            onClearSelection={handleNnClearSelection}
            apiRef={nnApiRef}
            t={t}
          />
        ) : null}
        <div className="wc-zoom-pad">
          <button
            type="button"
            className="prj-btn wc-zoom-btn"
            id="wcZoomInBtn"
            aria-label={t('wcZoomInAria')}
            onClick={() => {
              if (viewRef.current === 'nn') nnApiRef.current?.zoomBy(1);
              else targetZoomRef.current = Math.min(2.4, targetZoomRef.current + 0.25);
            }}
          >
            +
          </button>
          <button
            type="button"
            className="prj-btn wc-zoom-btn"
            id="wcZoomOutBtn"
            aria-label={t('wcZoomOutAria')}
            onClick={() => {
              if (viewRef.current === 'nn') nnApiRef.current?.zoomBy(-1);
              else targetZoomRef.current = Math.max(0.75, targetZoomRef.current - 0.25);
            }}
          >
            −
          </button>
        </div>
        <div className={`wc-popover${selectedNode ? ' open' : ''}`} id="wcPopover">
          {selectedNode ? (
            <>
              <div className="wc-pop-head">
                <div className="wc-pop-expr" id="wcPopExpr">
                  {popFlag} {selectedNode.item.e} · {popStatusBadge}
                </div>
                <button
                  type="button"
                  className="btn-close"
                  id="wcPopCloseBtn"
                  aria-label={t('wcCloseAria')}
                  style={{ width: '26px', height: '26px', fontSize: '13px' }}
                  onClick={clearSelection}
                >
                  ✕
                </button>
              </div>
              <div
                className="wc-pop-reading"
                id="wcPopReading"
                style={{ display: selectedNode.item.r ? 'block' : 'none' }}
              >
                {selectedNode.item.r || ''}
              </div>
              <div className="wc-pop-ko" id="wcPopKo">
                {selectedNode.item.k || ''}
              </div>
              <div className="wc-pop-en" id="wcPopEn">
                {selectedNode.item.m || ''}
              </div>
              <div className="wc-pop-links" id="wcPopLinks">
                {popRows.length > 0 ? <WheelPicker rows={popRows} onSelect={handlePopSelect} /> : null}
              </div>
              <div className="wc-pop-actions">
                <button
                  type="button"
                  className="prj-btn"
                  id="wcPopListenBtn"
                  style={{ padding: '7px 12px', fontSize: '12.5px', borderRadius: '999px' }}
                  onClick={() => onPlayItem(selectedNode.item)}
                >
                  {t('wcPopListen')}
                </button>
                <button
                  type="button"
                  className="prj-btn prj-btn-primary"
                  id="wcPopGoBtn"
                  style={{ padding: '7px 14px', fontSize: '12.5px', borderRadius: '999px' }}
                  onClick={() => onJump(selectedNode.trackId, String(selectedNode.item.id))}
                >
                  {t('wcPopGo')}
                </button>
              </div>
            </>
          ) : null}
        </div>
        <div className="wc-hint-bar">
          <div className="wc-hint-pill" id="wcHintPill" role="group" aria-label={t('wcLegendGroupAria')}>
            <button
              type="button"
              className={`prj-btn wc-legend-btn${unseenSel ? ' is-selected' : ''}${unseenMute ? ' is-muted' : ''}`}
              id="wcLegendUnseenBtn"
              aria-pressed={unseenSel}
              title={t('wcLegendUnseenTitle')}
              onClick={() => handleLegend('unseen')}
            >
              {unseenLabel}
            </button>
            <button
              type="button"
              className={`prj-btn wc-legend-btn${seenSel ? ' is-selected' : ''}${seenMute ? ' is-muted' : ''}`}
              id="wcLegendSeenBtn"
              aria-pressed={seenSel}
              title={t('wcLegendSeenTitle')}
              onClick={() => handleLegend('seen')}
            >
              {seenLabel}
            </button>
            <span className="wc-hint-drag" id="wcHintDrag">
              {t('wcHintDrag')}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
