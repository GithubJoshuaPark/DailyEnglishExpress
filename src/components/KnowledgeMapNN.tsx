import { useCallback, useEffect, useRef } from 'react';
import type { MutableRefObject } from 'react';
import type { ExpressionItem, TrackId } from '../types/express';
import { normalizeTrackId } from '../config/decks';
import {
  drawSphereNodeGlyph,
  getAppFontFamilyForCanvas,
  roundRectPath,
} from '../utils/knowledgeMapDraw';
import { normalizeCosSimilarity } from '../utils/similarityHelpers';

/**
 * 지식맵 탭 2 · NN diagram (레이어형 NN, Canvas 2D) — PR #26 · 3트랙 확장 PR #49
 *
 *   · 왼쪽 열 = EN · 중앙 열 = 허브(연결도 높은 표현 / cosSimilarity 교차 연결 상위) · 오른쪽 열 = JA · 맨 오른쪽 = ZH(PR #49)
 *   · 노드 글리프는 Sphere 와 같은 `drawSphereNodeGlyph`(🌸 미학습 JA · 🌹 미학습 EN · 🌺 미학습 ZH · 🍊 본 것 JA · 🍎 본 것 EN · 🍑 본 것 ZH)
 *   · 리본 라인: 각 표현의 `cosSimilarity` 상위 5개를 가느다란 실선 베지어 곡선으로 연결
 *       - 기본: 회색 (라이트 rgba(100,116,139,0.22) / 다크 rgba(203,213,225,0.24))
 *       - 범례 필터 활성 시 유관 라인 색:
 *           unseen:ja #DC2626/#F87171 · unseen:en #2563EB/#60A5FA · unseen:zh #0891B2/#22D3EE
 *           seen:ja   #CA8A04/#FACC15 · seen:en   #7C3AED/#A78BFA · seen:zh   #DB2777/#F472B6
 *       - 특정 노드 선택 시 그 노드와 연결된 리본 라인 강조 + 나머지 흐리게
 *   · 인터랙션: 드래그 팬 · 휠/핀치 줌 · 버튼 줌(부모 `apiRef`) · 시점 초기화 · 노드 탭 → 팝오버(부모)
 *   · 479노드 모바일 최적화: 상시 60fps 루프 없음 — 상태·드래그·줌·선택·리사이즈·테마 변경 시에만
 *     requestAnimationFrame 1프레임 예약(코얼레싱)으로 다시 그린다. 글리프는 오프스크린 스프라이트 캐시.
 */

export type KmapStatus =
  | 'all'
  | 'unseen'
  | 'unseen:ja'
  | 'unseen:en'
  | 'unseen:zh'
  | 'seen'
  | 'seen:ja'
  | 'seen:en'
  | 'seen:zh';

type EdgeCat = 'unseen:ja' | 'unseen:en' | 'unseen:zh' | 'seen:ja' | 'seen:en' | 'seen:zh';

export interface NNApi {
  zoomBy: (delta: number) => void;
  resetView: () => void;
  focusKey: (key: string) => void;
  getZoom: () => number;
}

export interface KnowledgeMapNNProps {
  /** 현재 범위·범례 필터·검색어를 반영한 노드 풀 (Sphere 와 같은 `wcFilterPool`) */
  pool: ExpressionItem[];
  enSeen: Set<string>;
  jaSeen: Set<string>;
  /** PR #49 — 중국어(zh) 트랙 '본 것' 집합 */
  zhSeen: Set<string>;
  status: KmapStatus;
  selectedKey: string | null;
  onSelectKey: (key: string) => void;
  onClearSelection: () => void;
  apiRef: MutableRefObject<NNApi | null>;
  t: (key: string) => string;
}

interface NNNode {
  key: string;
  trackId: TrackId;
  item: ExpressionItem;
  seen: boolean;
  cat: EdgeCat;
  degree: number;
  cross: number;
  scoreSum: number;
  col: 'en' | 'hub' | 'ja' | 'zh';
  wx: number;
  wy: number;
  r: number;
  sx: number;
  sy: number;
  sr: number;
  label: string;
}

interface NNEdge {
  /** 왼쪽(또는 위) 끝점 */
  a: NNNode;
  b: NNNode;
  score: number;
  x1: number;
  y1: number;
  c1x: number;
  c1y: number;
  c2x: number;
  c2y: number;
  x2: number;
  y2: number;
}

interface NNLayout {
  nodes: NNNode[];
  edges: NNEdge[];
  adj: Map<string, Set<string>>;
  columns: {
    en: number;
    hub: number;
    ja: number;
    zh: number;
    xEn: number;
    xHub: number;
    xJa: number;
    xZh: number;
    capY: number;
  };
}

/** 범례 필터 색 (사용자 지정 정확히 준수 + PR #49 zh 두 색) */
const CAT_COLORS: Record<EdgeCat, { light: string; dark: string }> = {
  'unseen:ja': { light: '#DC2626', dark: '#F87171' },
  'unseen:en': { light: '#2563EB', dark: '#60A5FA' },
  'unseen:zh': { light: '#0891B2', dark: '#22D3EE' },
  'seen:ja': { light: '#CA8A04', dark: '#FACC15' },
  'seen:en': { light: '#7C3AED', dark: '#A78BFA' },
  'seen:zh': { light: '#DB2777', dark: '#F472B6' },
};
const EDGE_GRAY = { light: 'rgba(100,116,139,0.22)', dark: 'rgba(203,213,225,0.24)' };
const EDGE_ACCENT = { light: 'rgba(11,143,122,0.88)', dark: 'rgba(94,234,212,0.88)' };

const ZOOM_MIN = 1;
const ZOOM_MAX = 6;
const MAX_LANES = 6;
const LANE_STEP = 12;
const PAD_TOP = 32;
const PAD_BOTTOM = 64;
const SPRITE_SIZE = 64;
const SPRITE_R = 26;

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function splitStatus(st: KmapStatus): { kind: 'all' | 'unseen' | 'seen'; track: 'all' | TrackId } {
  if (st === 'unseen' || st === 'seen') return { kind: st, track: 'all' };
  const idx = st.indexOf(':');
  if (idx !== -1) {
    const kind = st.startsWith('unseen') ? 'unseen' : 'seen';
    const track = st.slice(idx + 1);
    if (track === 'en' || track === 'ja' || track === 'zh') return { kind, track };
  }
  return { kind: 'all', track: 'all' };
}

function truncLabel(raw: string, max = 14): string {
  const s = raw || '';
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}

function isDarkTheme(): boolean {
  return (
    document.documentElement.getAttribute('data-theme') === 'dark' ||
    (!document.documentElement.getAttribute('data-theme') &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-color-scheme: dark)').matches)
  );
}

/** 노드 풀 → 레이어형 NN 레이아웃 (그래프 · 허브 · 정렬 · 좌표 · 리본 베지어) */
function computeLayout(
  pool: ExpressionItem[],
  enSeen: Set<string>,
  jaSeen: Set<string>,
  zhSeen: Set<string>,
  W: number,
  H: number,
): NNLayout {
  const nodes: NNNode[] = pool.map((it) => {
    /* PR #49 — 3트랙(en · ja · zh) NN 레이아웃. 호출부(KM3D nnPool)는 Sphere 와 같은 wcFilterPool 풀을 그대로 넘긴다. */
    const trackId: TrackId = normalizeTrackId(it.trackId);
    const seen =
      trackId === 'ja' ? jaSeen.has(String(it.id)) : trackId === 'zh' ? zhSeen.has(String(it.id)) : enSeen.has(String(it.id));
    const cat = `${seen ? 'seen' : 'unseen'}:${trackId}` as EdgeCat;
    return {
      key: `${trackId}:${it.id}`,
      trackId,
      item: it,
      seen,
      cat,
      degree: 0,
      cross: 0,
      scoreSum: 0,
      col: trackId === 'ja' ? 'ja' : trackId === 'zh' ? 'zh' : 'en',
      wx: 0,
      wy: 0,
      r: 4,
      sx: 0,
      sy: 0,
      sr: 4,
      label: truncLabel(it.e || ''),
    };
  });
  const byKey = new Map(nodes.map((n) => [n.key, n]));

  /* 1) `cosSimilarity` 상위 5개 → 무방향 엣지(중복 제거) — PR #47 공용 양방향 파서 */
  const edgeMap = new Map<string, { a: NNNode; b: NNNode; score: number }>();
  for (const n of nodes) {
    const sims = normalizeCosSimilarity(n.item.cosSimilarity).slice(0, 5);
    for (const s of sims) {
      const other = byKey.get(s.key);
      if (!other || other === n) continue;
      const id = n.key < other.key ? `${n.key}|${other.key}` : `${other.key}|${n.key}`;
      const sc = Number(s.score) || 0;
      const prev = edgeMap.get(id);
      if (!prev) edgeMap.set(id, { a: n, b: other, score: sc });
      else if (sc > prev.score) {
        prev.a = n;
        prev.b = other;
        prev.score = sc;
      }
    }
  }
  const adj = new Map<string, Set<string>>();
  for (const n of nodes) adj.set(n.key, new Set());
  for (const e of edgeMap.values()) {
    e.a.degree += 1;
    e.b.degree += 1;
    e.a.scoreSum += e.score;
    e.b.scoreSum += e.score;
    if (e.a.trackId !== e.b.trackId) {
      e.a.cross += 1;
      e.b.cross += 1;
    }
    adj.get(e.a.key)!.add(e.b.key);
    adj.get(e.b.key)!.add(e.a.key);
  }

  /* 2) 허브 = 연결도(교차 연결 가중) 상위 표현 → 중앙 열 */
  const hubScore = (nd: NNNode) => nd.cross * 2.4 + nd.degree + nd.scoreSum * 0.35;
  const n = nodes.length;
  let hubCount = 0;
  if (n >= 24) hubCount = Math.min(28, Math.max(6, Math.round(n * 0.06)));
  const candidates = nodes.filter((nd) => nd.degree > 0);
  hubCount = Math.min(hubCount, candidates.length);
  const hubPicked = [...candidates]
    .sort((a, b) => hubScore(b) - hubScore(a) || a.key.localeCompare(b.key))
    .slice(0, hubCount);
  const hubSet = new Set(hubPicked.map((nd) => nd.key));

  let hubOrder = [...hubPicked].sort(
    (a, b) => (a.seen ? 1 : 0) - (b.seen ? 1 : 0) || hubScore(b) - hubScore(a) || a.key.localeCompare(b.key),
  );
  let enOrder = nodes.filter((nd) => !hubSet.has(nd.key) && nd.trackId === 'en');
  let jaOrder = nodes.filter((nd) => !hubSet.has(nd.key) && nd.trackId === 'ja');
  let zhOrder = nodes.filter((nd) => !hubSet.has(nd.key) && nd.trackId === 'zh');
  const groupOf = (nd: NNNode) => (nd.seen ? 1 : 0);
  enOrder.sort((a, b) => groupOf(a) - groupOf(b) || a.key.localeCompare(b.key));
  jaOrder.sort((a, b) => groupOf(a) - groupOf(b) || a.key.localeCompare(b.key));
  zhOrder.sort((a, b) => groupOf(a) - groupOf(b) || a.key.localeCompare(b.key));

  /* 3) 교차를 줄이는 barycenter 정렬 — 미학습(꽃) → 본 것(열매) 그룹은 유지 */
  if (n > 0) {
    let hubRank = new Map(hubOrder.map((d, i) => [d.key, i] as const));
    let enRank = new Map(enOrder.map((d, i) => [d.key, i] as const));
    let jaRank = new Map(jaOrder.map((d, i) => [d.key, i] as const));
    let zhRank = new Map(zhOrder.map((d, i) => [d.key, i] as const));
    const norm = (map: Map<string, number>, len: number) => (k: string): number | null => {
      const i = map.get(k);
      if (i === undefined) return null;
      return len <= 1 ? 0.5 : i / (len - 1);
    };
    /* 이웃이 여러 밴드에 있을 수 있다(3트랙) — 앞 밴드의 rank 부터 순서대로 찾는다. */
    const baryOf =
      (lookups: Array<(k: string) => number | null>) =>
      (nd: NNNode): number => {
        let sum = 0;
        let cnt = 0;
        const nb = adj.get(nd.key);
        if (nb) {
          for (const k of nb) {
            for (const fn of lookups) {
              const v = fn(k);
              if (v !== null) {
                sum += v;
                cnt += 1;
                break;
              }
            }
          }
        }
        return cnt ? sum / cnt : 1e6;
      };
    for (let iter = 0; iter < 2; iter++) {
      {
        const nh = norm(hubRank, hubOrder.length);
        const nj = norm(jaRank, jaOrder.length);
        const nz = norm(zhRank, zhOrder.length);
        const bary = baryOf([nh, nj, nz]);
        enOrder = [...enOrder].sort(
          (a, b) => groupOf(a) - groupOf(b) || bary(a) - bary(b) || a.key.localeCompare(b.key),
        );
        enRank = new Map(enOrder.map((d, i) => [d.key, i] as const));
      }
      {
        const nh = norm(hubRank, hubOrder.length);
        const ne = norm(enRank, enOrder.length);
        const nz = norm(zhRank, zhOrder.length);
        const bary = baryOf([nh, ne, nz]);
        jaOrder = [...jaOrder].sort(
          (a, b) => groupOf(a) - groupOf(b) || bary(a) - bary(b) || a.key.localeCompare(b.key),
        );
        jaRank = new Map(jaOrder.map((d, i) => [d.key, i] as const));
      }
      {
        const nh = norm(hubRank, hubOrder.length);
        const ne = norm(enRank, enOrder.length);
        const nj = norm(jaRank, jaOrder.length);
        const bary = baryOf([nh, ne, nj]);
        zhOrder = [...zhOrder].sort(
          (a, b) => groupOf(a) - groupOf(b) || bary(a) - bary(b) || a.key.localeCompare(b.key),
        );
        zhRank = new Map(zhOrder.map((d, i) => [d.key, i] as const));
      }
      if (hubOrder.length > 1) {
        const ne = norm(enRank, enOrder.length);
        const nj = norm(jaRank, jaOrder.length);
        const nz = norm(zhRank, zhOrder.length);
        const bary = baryOf([ne, nj, nz]);
        hubOrder = [...hubOrder].sort(
          (a, b) => groupOf(a) - groupOf(b) || bary(a) - bary(b) || hubScore(b) - hubScore(a),
        );
        hubRank = new Map(hubOrder.map((d, i) => [d.key, i] as const));
      }
    }
  }

  /* 4) 좌표 — 각 열은 화면 높이 안에서 레인(최대 6개)으로 나눠 촘촘한 레이어 밴드를 만든다 */
  const usable = Math.max(120, H - PAD_TOP - PAD_BOTTOM);
  const insetL = clamp(W * 0.14, 44, 56);
  /* 오른쪽 밴드는 우상단 +/− 줌 버튼(폭 30 + 여백 14)을 피해 조금 더 안쪽으로 */
  const insetR = insetL + 26;
  const hasEnSide = enOrder.length > 0;
  const hasJaSide = jaOrder.length > 0;
  const hasZhSide = zhOrder.length > 0;
  const hasHub = hubOrder.length > 0;
  const sideCount = (hasEnSide ? 1 : 0) + (hasJaSide ? 1 : 0) + (hasZhSide ? 1 : 0);
  let xEnBand = insetL;
  let xHub = W / 2;
  let xJaBand = W - insetR;
  let xZhBand = W - insetL;
  let laneStep = LANE_STEP;
  if (hasZhSide) {
    /* PR #49 — 3트랙(EN · JA · ZH) NN 레이아웃. 390px 폭에 4열(EN | HUB | JA | ZH)을 놓는다.
     * zh 가 없으면(현재 실데이터 zh 0건) 아래 2트랙 배치 그대로라 기존 화면과 동일하다. */
    if (!hasHub) {
      if (sideCount <= 1) {
        if (hasEnSide) xEnBand = W / 2;
        if (hasJaSide) xJaBand = W / 2;
        if (hasZhSide) xZhBand = W / 2;
      } else if (sideCount === 2) {
        const xs = [W * 0.28, W * 0.72];
        let slot = 0;
        if (hasEnSide) xEnBand = xs[slot++];
        if (hasJaSide) xJaBand = xs[slot++];
        if (hasZhSide) xZhBand = xs[slot++];
      } else {
        xEnBand = W * 0.17;
        xJaBand = W * 0.5;
        xZhBand = W * 0.83;
      }
    } else if (sideCount === 3) {
      xEnBand = W * 0.115;
      xHub = W * 0.385;
      xJaBand = W * 0.645;
      xZhBand = W * 0.885;
      laneStep = 8;
    } else if (sideCount === 2) {
      const leftX = W * 0.118;
      const rightX = W * 0.882;
      const first: TrackId = hasEnSide ? 'en' : hasJaSide ? 'ja' : 'zh';
      const second: TrackId = hasEnSide && hasJaSide ? 'ja' : 'zh';
      const setX = (tr: TrackId, x: number) => {
        if (tr === 'en') xEnBand = x;
        else if (tr === 'ja') xJaBand = x;
        else xZhBand = x;
      };
      setX(first, leftX);
      setX(second, rightX);
      laneStep = 9;
    } else {
      /* sideCount === 1 + hub (범위·범례 필터로 한 트랙만 남음) */
      if (hasEnSide) {
        xEnBand = W * 0.24;
        xHub = W * 0.55;
      } else if (hasJaSide) {
        xHub = W * 0.28;
        xJaBand = W * 0.64;
      } else {
        xHub = W * 0.32;
        xZhBand = W * 0.68;
      }
    }
  } else if (!hasEnSide && hasJaSide) {
    xHub = W * 0.28;
    xJaBand = W * 0.64;
  } else if (hasEnSide && !hasJaSide) {
    xEnBand = W * 0.24;
    xHub = W * 0.55;
  }

  const sideGeom = (count: number): { lanes: number; gap: number; perLane: number; y0: number } => {
    if (count <= 0) return { lanes: 1, gap: 0, perLane: 0, y0: PAD_TOP };
    const maxPerLane = Math.max(1, Math.floor(usable / 12));
    let lanes = Math.ceil(count / maxPerLane);
    lanes = clamp(lanes, 1, MAX_LANES);
    const perLane = Math.ceil(count / lanes);
    const gap = perLane <= 1 ? 0 : Math.min(24, usable / (perLane - 1));
    const total = (perLane - 1) * gap;
    const y0 = PAD_TOP + (usable - total) / 2;
    return { lanes, gap, perLane, y0 };
  };

  const placeSide = (list: NNNode[], bandX: number, col: 'en' | 'ja' | 'zh') => {
    const g = sideGeom(list.length);
    const r = clamp(Math.min(g.gap || 8, 14) * 0.34, 2.6, 7.5);
    list.forEach((nd, i) => {
      const lane = g.lanes > 1 ? i % g.lanes : 0;
      const row = g.lanes > 1 ? Math.floor(i / g.lanes) : i;
      nd.col = col;
      nd.wx = bandX + (g.lanes > 1 ? (lane - (g.lanes - 1) / 2) * laneStep : 0);
      nd.wy = g.gap > 0 ? g.y0 + row * g.gap : PAD_TOP + usable / 2;
      nd.r = r;
    });
  };
  placeSide(enOrder, xEnBand, 'en');
  placeSide(jaOrder, xJaBand, 'ja');
  placeSide(zhOrder, xZhBand, 'zh');

  {
    const h = hubOrder.length;
    const gap = h <= 1 ? 0 : Math.min(26, usable / (h - 1));
    const total = (h - 1) * gap;
    const y0 = PAD_TOP + (usable - total) / 2;
    const r = clamp((gap || 14) * 0.34, 4.5, 8);
    hubOrder.forEach((nd, i) => {
      nd.col = 'hub';
      nd.wx = xHub;
      nd.wy = gap > 0 ? y0 + i * gap : PAD_TOP + usable / 2;
      nd.r = r;
    });
  }

  /* 5) 리본 베지어 제어점 (world 좌표) — 왼쪽→오른쪽 수평 접선 S 곡선 */
  const edges: NNEdge[] = [];
  let sameIdx = 0;
  for (const e of edgeMap.values()) {
    let a = e.a;
    let b = e.b;
    const sameCol = Math.abs(a.wx - b.wx) < 1;
    if (sameCol) {
      if (a.wy > b.wy) {
        a = e.b;
        b = e.a;
      }
      const x1 = a.wx;
      const y1 = a.wy;
      const x2 = b.wx;
      const y2 = b.wy;
      const bulge = (sameIdx % 2 === 0 ? 1 : -1) * Math.min(20, 10 + Math.abs(y2 - y1) * 0.12);
      sameIdx += 1;
      edges.push({
        a,
        b,
        score: e.score,
        x1,
        y1,
        c1x: x1 + bulge,
        c1y: y1 + (y2 - y1) * 0.33,
        c2x: x2 + bulge,
        c2y: y1 + (y2 - y1) * 0.67,
        x2,
        y2,
      });
    } else {
      if (a.wx > b.wx) {
        a = e.b;
        b = e.a;
      }
      const x1 = a.wx;
      const y1 = a.wy;
      const x2 = b.wx;
      const y2 = b.wy;
      const dx = x2 - x1;
      edges.push({
        a,
        b,
        score: e.score,
        x1,
        y1,
        c1x: x1 + dx * 0.45,
        c1y: y1,
        c2x: x2 - dx * 0.45,
        c2y: y2,
        x2,
        y2,
      });
    }
  }

  return {
    nodes,
    edges,
    adj,
    columns: {
      en: enOrder.length,
      hub: hubOrder.length,
      ja: jaOrder.length,
      zh: zhOrder.length,
      xEn: xEnBand,
      xHub,
      xJa: xJaBand,
      xZh: xZhBand,
      capY: PAD_TOP - 16,
    },
  };
}

export function KnowledgeMapNN({
  pool,
  enSeen,
  jaSeen,
  zhSeen,
  status,
  selectedKey,
  onSelectKey,
  onClearSelection,
  apiRef,
  t,
}: KnowledgeMapNNProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const nodesRef = useRef<NNNode[]>([]);
  const edgesRef = useRef<NNEdge[]>([]);
  const adjRef = useRef<Map<string, Set<string>>>(new Map());
  const columnsRef = useRef<NNLayout['columns']>({
    en: 0,
    hub: 0,
    ja: 0,
    zh: 0,
    xEn: 54,
    xHub: 195,
    xJa: 336,
    xZh: 350,
    capY: 16,
  });
  const spritesRef = useRef<Record<string, HTMLCanvasElement | null>>({});
  const zoomRef = useRef(1);
  const panXRef = useRef(0);
  const panYRef = useRef(0);
  const selectedKeyRef = useRef<string | null>(selectedKey);
  const statusRef = useRef<KmapStatus>(status);
  const pendingFocusRef = useRef<string | null>(null);
  const rafRef = useRef<number | null>(null);
  const drawRef = useRef<() => void>(() => {});
  const debugEnabledRef = useRef(false);
  const debugNodesRef = useRef<
    | Array<{
        key: string;
        col: 'en' | 'hub' | 'ja' | 'zh';
        trackId: TrackId;
        seen: boolean;
        x: number;
        y: number;
        r: number;
        wx: number;
        wy: number;
        label: string;
      }>
    | null
  >(null);
  const onSelectRef = useRef(onSelectKey);
  onSelectRef.current = onSelectKey;
  const onClearRef = useRef(onClearSelection);
  onClearRef.current = onClearSelection;
  selectedKeyRef.current = selectedKey;
  statusRef.current = status;

  const getStageSize = useCallback(() => {
    const stage = canvasRef.current?.parentElement;
    return {
      W: stage?.clientWidth || 390,
      H: stage?.clientHeight || 640,
    };
  }, []);

  const clampPan = useCallback((zoom: number, px: number, py: number, W: number, H: number) => {
    const maxX = Math.max(0, (W * zoom - W) / 2);
    const maxY = Math.max(0, (H * zoom - H) / 2);
    return [clamp(px, -maxX, maxX), clamp(py, -maxY, maxY)] as const;
  }, []);

  const scheduleDraw = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = null;
      drawRef.current();
    });
  }, []);

  /* ── 노드 글리프 스프라이트 (Sphere 와 동일한 글리퍼 함수를 오프스크린 캔버스에 1회 렌더) ── */
  const getSprite = useCallback((trackId: TrackId, seen: boolean): HTMLCanvasElement | null => {
    const k = `${trackId}:${seen ? 'seen' : 'unseen'}`;
    const cached = spritesRef.current[k];
    if (cached) return cached;
    const c = document.createElement('canvas');
    c.width = SPRITE_SIZE;
    c.height = SPRITE_SIZE;
    const g = c.getContext('2d');
    if (!g) return null;
    drawSphereNodeGlyph(g, SPRITE_SIZE / 2, SPRITE_SIZE / 2, SPRITE_R, trackId, seen, 1);
    spritesRef.current[k] = c;
    return c;
  }, []);

  const applyFocus = useCallback(
    (key: string) => {
      const nd = nodesRef.current.find((n) => n.key === key);
      if (!nd) return false;
      const { W, H } = getStageSize();
      const z = Math.max(zoomRef.current, 2);
      /* 하단 팝오버에 가리지 않도록 선택 노드를 화면 위쪽 34% 높이에 둔다 (Sphere 선택 시 cy=0.36h 와 동일한 감각) */
      const targetSy = H * 0.34;
      let px = -(nd.wx - W / 2) * z;
      let py = targetSy - H / 2 - (nd.wy - H / 2) * z;
      [px, py] = clampPan(z, px, py, W, H);
      zoomRef.current = z;
      panXRef.current = px;
      panYRef.current = py;
      return true;
    },
    [clampPan, getStageSize],
  );

  /* ── 레이아웃 재구성 (풀·본 기록·크기 변경) ── */
  const rebuild = useCallback(
    (resetView: boolean) => {
      const { W, H } = getStageSize();
      const res = computeLayout(pool, enSeen, jaSeen, zhSeen, W, H);
      nodesRef.current = res.nodes;
      edgesRef.current = res.edges;
      adjRef.current = res.adj;
      columnsRef.current = res.columns;
      if (resetView) {
        zoomRef.current = 1;
        panXRef.current = 0;
        panYRef.current = 0;
      } else {
        const [px, py] = clampPan(zoomRef.current, panXRef.current, panYRef.current, W, H);
        panXRef.current = px;
        panYRef.current = py;
      }
      if (pendingFocusRef.current) {
        const k = pendingFocusRef.current;
        if (applyFocus(k)) pendingFocusRef.current = null;
      }
      scheduleDraw();
    },
    [pool, enSeen, jaSeen, zhSeen, getStageSize, clampPan, applyFocus, scheduleDraw],
  );

  /* ── 풀·본 기록이 바뀌면 레이아웃 + 시점 초기화 ── */
  useEffect(() => {
    rebuild(true);
  }, [rebuild]);

  /* ── 선택·상태 변경 → 다시 그리기 ── */
  useEffect(() => {
    scheduleDraw();
  }, [selectedKey, status, scheduleDraw]);

  /* ── 그리기 (정적 · on-demand) ── */
  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const stage = canvas?.parentElement;
    if (!canvas || !stage) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const W = stage.clientWidth || 390;
    const H = stage.clientHeight || 640;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const bw = Math.floor(W * dpr);
    const bh = Math.floor(H * dpr);
    if (canvas.width !== bw || canvas.height !== bh) {
      canvas.width = bw;
      canvas.height = bh;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);

    const zoom = zoomRef.current;
    const panX = panXRef.current;
    const panY = panYRef.current;
    const sx = (wx: number) => W / 2 + (wx - W / 2) * zoom + panX;
    const sy = (wy: number) => H / 2 + (wy - H / 2) * zoom + panY;

    const isDark = isDarkTheme();
    const nodes = nodesRef.current;
    const edges = edgesRef.current;
    for (const nd of nodes) {
      nd.sx = sx(nd.wx);
      nd.sy = sy(nd.wy);
      nd.sr = nd.r * zoom;
    }

    const stInfo = splitStatus(statusRef.current);
    const filterActive = stInfo.kind !== 'all';
    const colorForCat = (cat: EdgeCat) => (isDark ? CAT_COLORS[cat].dark : CAT_COLORS[cat].light);

    const selKey = selectedKeyRef.current;
    const selNode = selKey ? nodes.find((nd) => nd.key === selKey) || null : null;
    let incidentEdges: NNEdge[] = [];
    let otherEdges: NNEdge[] = edges;
    if (selNode) {
      incidentEdges = [];
      otherEdges = [];
      for (const e of edges) {
        if (e.a.key === selKey || e.b.key === selKey) incidentEdges.push(e);
        else otherEdges.push(e);
      }
    }

    const edgePath = (e: NNEdge) => {
      ctx.moveTo(sx(e.x1), sy(e.y1));
      ctx.bezierCurveTo(sx(e.c1x), sy(e.c1y), sx(e.c2x), sy(e.c2y), sx(e.x2), sy(e.y2));
    };

    const strokeBatch = (list: NNEdge[], style: string, width: number, alpha: number) => {
      if (!list.length) return;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.strokeStyle = style;
      ctx.lineWidth = width;
      ctx.beginPath();
      for (const e of list) edgePath(e);
      ctx.stroke();
      ctx.restore();
    };

    const drawBaseEdges = (list: NNEdge[], dim: number) => {
      if (!list.length) return;
      ctx.save();
      ctx.lineCap = 'round';
      if (!filterActive) {
        strokeBatch(list, isDark ? EDGE_GRAY.dark : EDGE_GRAY.light, 0.8, dim);
      } else if (stInfo.track !== 'all') {
        const cat = `${stInfo.kind}:${stInfo.track}` as EdgeCat;
        strokeBatch(list, colorForCat(cat), 0.85, 0.85 * dim);
      } else {
        const groups: Record<string, NNEdge[]> = {};
        const mixed: NNEdge[] = [];
        for (const e of list) {
          if (e.a.cat === e.b.cat) (groups[e.a.cat] ||= []).push(e);
          else mixed.push(e);
        }
        (Object.keys(groups) as EdgeCat[]).forEach((cat) => {
          strokeBatch(groups[cat], colorForCat(cat), 0.85, 0.85 * dim);
        });
        for (const e of mixed) {
          ctx.save();
          ctx.globalAlpha = 0.85 * dim;
          const g = ctx.createLinearGradient(sx(e.x1), sy(e.y1), sx(e.x2), sy(e.y2));
          g.addColorStop(0, colorForCat(e.a.cat));
          g.addColorStop(1, colorForCat(e.b.cat));
          ctx.strokeStyle = g;
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          edgePath(e);
          ctx.stroke();
          ctx.restore();
        }
      }
      ctx.restore();
    };

    /* 1) 리본 라인 (뒤) */
    if (selNode) {
      drawBaseEdges(otherEdges, 0.32);
      ctx.save();
      ctx.lineCap = 'round';
      if (filterActive && stInfo.track !== 'all') {
        const cat = `${stInfo.kind}:${stInfo.track}` as EdgeCat;
        strokeBatch(incidentEdges, colorForCat(cat), 2.0, 1);
      } else {
        strokeBatch(incidentEdges, isDark ? EDGE_ACCENT.dark : EDGE_ACCENT.light, 2.0, 0.95);
      }
      ctx.restore();
    } else {
      drawBaseEdges(edges, 1);
    }

    /* 2) 노드 글리프 */
    const connSet = new Set<string>();
    if (selKey) {
      const nb = adjRef.current.get(selKey);
      if (nb) nb.forEach((k) => connSet.add(k));
    }
    const drawGlyph = (nd: NNNode, mult: number, alpha: number) => {
      const sp = getSprite(nd.trackId, nd.seen);
      if (!sp) return;
      const R = nd.sr * mult;
      if (R <= 0) return;
      const size = R * (SPRITE_SIZE / SPRITE_R);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.drawImage(sp, nd.sx - size / 2, nd.sy - size / 2, size, size);
      ctx.restore();
    };
    const drawHalo = (nd: NNNode, isSel: boolean) => {
      const R = nd.sr * (isSel ? 1.5 : 1.18);
      ctx.save();
      ctx.beginPath();
      ctx.arc(nd.sx, nd.sy, R + (isSel ? 5 : 3), 0, Math.PI * 2);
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
    };

    ctx.save();
    for (const nd of nodes) {
      if (selKey && (nd.key === selKey || connSet.has(nd.key))) continue;
      drawGlyph(nd, 1, selKey ? 0.34 : 1);
    }
    if (selKey) {
      for (const nd of nodes) {
        if (!connSet.has(nd.key) || nd.key === selKey) continue;
        drawHalo(nd, false);
        drawGlyph(nd, 1.18, 1);
      }
      if (selNode) {
        drawHalo(selNode, true);
        drawGlyph(selNode, 1.5, 1);
      }
    }
    ctx.restore();

    /* 3) 라벨 — 선택 시 선택·연결 노드 / 기본 시 허브 */
    const placed: Array<{ x: number; y: number; w: number; h: number }> = [];
    const drawPill = (
      text: string,
      lx: number,
      ly: number,
      fontSize: number,
      kind: 'sel' | 'conn' | 'hub',
      anchor: 'center' | 'left',
      maxW?: number,
    ): boolean => {
      ctx.save();
      ctx.font = `${kind === 'hub' ? 700 : 800} ${fontSize}px ${getAppFontFamilyForCanvas()}`;
      let label = text;
      if (maxW && ctx.measureText(label).width > maxW) {
        let cut = label;
        while (cut.length > 1 && ctx.measureText(cut + '…').width > maxW) cut = cut.slice(0, -1);
        label = cut + '…';
      }
      const tw = ctx.measureText(label).width;
      const pw = tw + 12;
      const ph = fontSize + 7;
      const cx =
        anchor === 'left'
          ? Math.min(W - pw / 2 - 4, lx + pw / 2)
          : clamp(lx, pw / 2 + 6, W - pw / 2 - 6);
      const cyP = clamp(ly, ph / 2 + 4, H - ph / 2 - 4);
      if (
        kind !== 'sel' &&
        placed.some(
          (b) => Math.abs(cx - b.x) < (pw + b.w) * 0.5 && Math.abs(cyP - b.y) < (ph + b.h) * 0.52,
        )
      ) {
        ctx.restore();
        return false;
      }
      placed.push({ x: cx, y: cyP, w: pw, h: ph });
      roundRectPath(ctx, cx - pw / 2, cyP - ph / 2, pw, ph, ph / 2);
      if (kind === 'sel') {
        ctx.fillStyle = '#0b8f7a';
      } else if (kind === 'conn') {
        ctx.fillStyle = isDark ? 'rgba(13, 148, 136, 0.46)' : 'rgba(231, 244, 241, 0.95)';
      } else {
        ctx.fillStyle = isDark ? 'rgba(22, 30, 40, 0.80)' : 'rgba(255, 255, 255, 0.86)';
      }
      ctx.fill();
      ctx.strokeStyle =
        kind === 'sel'
          ? '#0b8f7a'
          : kind === 'conn'
            ? 'rgba(11, 143, 122, 0.65)'
            : isDark
              ? 'rgba(255,255,255,0.14)'
              : 'rgba(15,23,42,0.10)';
      ctx.lineWidth = kind === 'sel' ? 1.4 : 0.8;
      ctx.stroke();
      ctx.fillStyle = kind === 'sel' ? '#ffffff' : isDark ? '#f1f5f9' : '#111827';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, cx, cyP + 0.5);
      ctx.restore();
      return true;
    };

    if (selNode) {
      // PR #47 — 객체·압축 배열 포맷을 모두 읽는 공용 파서 순서로 정렬
      const selSims = normalizeCosSimilarity(selNode.item.cosSimilarity);
      const connNodes = nodes
        .filter((nd) => connSet.has(nd.key) && nd.key !== selNode.key)
        .sort((a, b) => (selSims.findIndex((s) => s.key === a.key) ?? 99) - (selSims.findIndex((s) => s.key === b.key) ?? 99));
      for (const nd of connNodes) {
        drawPill(nd.label, nd.sx, nd.sy + nd.sr * 1.18 + 12, 10, 'conn', 'center');
      }
      drawPill(selNode.label, selNode.sx, selNode.sy + selNode.sr * 1.5 + 14, 12, 'sel', 'center');
    } else {
      const colsNow = columnsRef.current;
      const rightXs: number[] = [];
      if (colsNow.ja > 0 && colsNow.xJa > colsNow.xHub) rightXs.push(colsNow.xJa);
      if (colsNow.zh > 0 && colsNow.xZh > colsNow.xHub) rightXs.push(colsNow.xZh);
      const rightLimit = rightXs.length ? Math.min(...rightXs) - 30 : W - 16;
      const hubLabelMaxW = clamp(rightLimit - (colsNow.xHub + 12) - 8, 40, 96);
      for (const nd of nodes) {
        if (nd.col !== 'hub') continue;
        drawPill(nd.label, nd.sx + nd.sr + 5, nd.sy, 9, 'hub', 'left', hubLabelMaxW);
      }
    }

    /* 4) 레이어 캡션 (EN · HUB · JA · ZH + 개수) */
    ctx.save();
    const cols = columnsRef.current;
    const caps: Array<[string, number, number]> = [];
    if (cols.en > 0) caps.push([`EN ${cols.en}`, cols.xEn, cols.capY]);
    if (cols.hub > 0) caps.push([`HUB ${cols.hub}`, cols.xHub, cols.capY]);
    if (cols.ja > 0) caps.push([`JA ${cols.ja}`, cols.xJa, cols.capY]);
    if (cols.zh > 0) caps.push([`ZH ${cols.zh}`, cols.xZh, cols.capY]);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `800 9px ${getAppFontFamilyForCanvas()}`;
    for (const [txt, wx, wy] of caps) {
      const cx = sx(wx);
      const cy = sy(wy);
      if (cy < 9 || cy > H - 9) continue;
      const tw = ctx.measureText(txt).width;
      /* PR #49 — 우상단 +/− 줌 패드(폭 30 · right 14)와 ZH 캡션 알약이 겹치지 않도록 오른쪽 한계를 안쪽으로 */
      const cxp = clamp(cx, 30, Math.max(30, W - 52 - tw / 2));
      roundRectPath(ctx, cxp - tw / 2 - 7, cy - 8, tw + 14, 16, 8);
      ctx.fillStyle = isDark ? 'rgba(24, 32, 42, 0.66)' : 'rgba(255, 255, 255, 0.72)';
      ctx.fill();
      ctx.fillStyle = isDark ? 'rgba(203, 213, 225, 0.90)' : 'rgba(51, 65, 85, 0.88)';
      ctx.fillText(txt, cxp, cy + 0.5);
    }
    ctx.restore();

    /* 디버그 훅(?nnDebug=1)용 좌표 갱신 */
    if (debugEnabledRef.current) {
      debugNodesRef.current = nodes.map((nd) => ({
        key: nd.key,
        col: nd.col,
        trackId: nd.trackId,
        seen: nd.seen,
        x: nd.sx,
        y: nd.sy,
        r: nd.sr,
        wx: nd.wx,
        wy: nd.wy,
        label: nd.label,
      }));
    }
  }, [getSprite]);

  drawRef.current = draw;

  /* ── 줌 API (부모 `.wc-zoom-pad` + `⟲` 초기화 버튼이 호출) ── */
  const zoomAround = useCallback(
    (screenX: number, screenY: number, nextZoom: number) => {
      const { W, H } = getStageSize();
      const z = zoomRef.current;
      const z2 = clamp(nextZoom, ZOOM_MIN, ZOOM_MAX);
      const wx = W / 2 + (screenX - W / 2 - panXRef.current) / z;
      const wy = H / 2 + (screenY - H / 2 - panYRef.current) / z;
      let px = screenX - W / 2 - (wx - W / 2) * z2;
      let py = screenY - H / 2 - (wy - H / 2) * z2;
      [px, py] = clampPan(z2, px, py, W, H);
      zoomRef.current = z2;
      panXRef.current = px;
      panYRef.current = py;
      scheduleDraw();
    },
    [clampPan, getStageSize, scheduleDraw],
  );

  useEffect(() => {
    apiRef.current = {
      zoomBy: (delta: number) => {
        const { W, H } = getStageSize();
        zoomAround(W / 2, H / 2, zoomRef.current * Math.pow(1.4, delta));
      },
      resetView: () => {
        pendingFocusRef.current = null;
        zoomRef.current = 1;
        panXRef.current = 0;
        panYRef.current = 0;
        scheduleDraw();
      },
      focusKey: (key: string) => {
        if (applyFocus(key)) {
          pendingFocusRef.current = null;
          scheduleDraw();
        } else {
          pendingFocusRef.current = key;
        }
      },
      getZoom: () => zoomRef.current,
    };
    return () => {
      apiRef.current = null;
    };
  }, [apiRef, applyFocus, getStageSize, scheduleDraw, zoomAround]);

  /* ── 캔버스 포인터 인터랙션: 드래그 팬 · 핀치 줌 · 탭 선택 · 휠 줌 ── */
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const pointers = new Map<number, { x: number; y: number }>();
    const drag = { active: false, moved: false, lastX: 0, lastY: 0, downX: 0, downY: 0 };
    const pinch = { dist: 0, zoom: 1, panX: 0, panY: 0, midX: 0, midY: 0 };

    const onPointerDown = (ev: PointerEvent) => {
      pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      try {
        canvas.setPointerCapture(ev.pointerId);
      } catch {
        /* 캡처 불가 무시 */
      }
      if (pointers.size === 1) {
        drag.active = true;
        drag.moved = false;
        drag.lastX = ev.clientX;
        drag.lastY = ev.clientY;
        drag.downX = ev.clientX;
        drag.downY = ev.clientY;
      } else if (pointers.size === 2) {
        const pts = [...pointers.values()];
        pinch.dist = Math.max(
          1,
          Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y),
        );
        pinch.zoom = zoomRef.current;
        pinch.panX = panXRef.current;
        pinch.panY = panYRef.current;
        pinch.midX = (pts[0].x + pts[1].x) / 2;
        pinch.midY = (pts[0].y + pts[1].y) / 2;
        drag.moved = true;
      }
    };

    const onPointerMove = (ev: PointerEvent) => {
      if (!pointers.has(ev.pointerId)) return;
      pointers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
      const { W, H } = getStageSize();
      if (pointers.size >= 2) {
        const pts = [...pointers.values()].slice(0, 2);
        const dist = Math.max(1, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y));
        const midX = (pts[0].x + pts[1].x) / 2;
        const midY = (pts[0].y + pts[1].y) / 2;
        const z2 = clamp(pinch.zoom * (dist / pinch.dist), ZOOM_MIN, ZOOM_MAX);
        const rect = canvas.getBoundingClientRect();
        const s0x = pinch.midX - rect.left;
        const s0y = pinch.midY - rect.top;
        const wx = W / 2 + (s0x - W / 2 - pinch.panX) / pinch.zoom;
        const wy = H / 2 + (s0y - H / 2 - pinch.panY) / pinch.zoom;
        let px = midX - rect.left - W / 2 - (wx - W / 2) * z2;
        let py = midY - rect.top - H / 2 - (wy - H / 2) * z2;
        [px, py] = clampPan(z2, px, py, W, H);
        zoomRef.current = z2;
        panXRef.current = px;
        panYRef.current = py;
        scheduleDraw();
        return;
      }
      if (!drag.active) return;
      const dx = ev.clientX - drag.lastX;
      const dy = ev.clientY - drag.lastY;
      drag.lastX = ev.clientX;
      drag.lastY = ev.clientY;
      if (Math.hypot(ev.clientX - drag.downX, ev.clientY - drag.downY) > 5) drag.moved = true;
      if (dx === 0 && dy === 0) return;
      let px = panXRef.current + dx;
      let py = panYRef.current + dy;
      [px, py] = clampPan(zoomRef.current, px, py, W, H);
      panXRef.current = px;
      panYRef.current = py;
      scheduleDraw();
    };

    const onPointerUp = (ev: PointerEvent) => {
      const had = pointers.get(ev.pointerId);
      pointers.delete(ev.pointerId);
      try {
        canvas.releasePointerCapture(ev.pointerId);
      } catch {
        /* 무시 */
      }
      if (pointers.size === 1) {
        const rest = [...pointers.values()][0];
        drag.active = true;
        drag.moved = true;
        drag.lastX = rest.x;
        drag.lastY = rest.y;
        drag.downX = rest.x;
        drag.downY = rest.y;
        return;
      }
      if (pointers.size > 0) return;
      const wasMoved = drag.moved;
      drag.active = false;
      if (wasMoved || ev.type === 'pointercancel' || !had) return;

      const rect = canvas.getBoundingClientRect();
      const x = ev.clientX - rect.left;
      const y = ev.clientY - rect.top;
      let hit: NNNode | null = null;
      let best = Infinity;
      for (const nd of nodesRef.current) {
        const d = Math.hypot(x - nd.sx, y - nd.sy);
        const reach = Math.max(14, nd.sr + 8);
        if (d <= reach && d < best) {
          best = d;
          hit = nd;
        }
      }
      if (hit) onSelectRef.current(hit.key);
      else onClearRef.current();
    };

    const onWheel = (ev: WheelEvent) => {
      ev.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const factor = Math.exp(-ev.deltaY * 0.0015);
      zoomAround(ev.clientX - rect.left, ev.clientY - rect.top, zoomRef.current * factor);
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    canvas.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('pointercancel', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
    };
  }, [clampPan, getStageSize, scheduleDraw, zoomAround]);

  /* ── 리사이즈 · 테마 변경 시 다시 그리기 ── */
  useEffect(() => {
    const onResize = () => rebuild(false);
    window.addEventListener('resize', onResize);
    const mo = new MutationObserver(() => scheduleDraw());
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    const mq = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-color-scheme: dark)') : null;
    const onMq = () => scheduleDraw();
    mq?.addEventListener?.('change', onMq);
    return () => {
      window.removeEventListener('resize', onResize);
      mo.disconnect();
      mq?.removeEventListener?.('change', onMq);
    };
  }, [rebuild, scheduleDraw]);

  /* ── 언마운트: 예약된 프레임 취소 ── */
  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, []);

  /* ── ?nnDebug=1 검증용 읽기 전용 좌표 훅 (일반 사용 시 미부착) ── */
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has('nnDebug')) return;
    debugEnabledRef.current = true;
    const w = window as unknown as Record<string, unknown>;
    w.__deeKmapNnDebug = {
      nodes: () => debugNodesRef.current ?? [],
      getZoom: () => zoomRef.current,
      getPan: () => ({ x: panXRef.current, y: panYRef.current }),
      getColumns: () => ({ ...columnsRef.current }),
      getNodeCount: () => nodesRef.current.length,
      getEdgeCount: () => edgesRef.current.length,
    };
    return () => {
      debugEnabledRef.current = false;
      delete w.__deeKmapNnDebug;
    };
  }, []);

  const label = t('kmapTabNn');

  return (
    <canvas
      id="nnDiagramCanvas"
      ref={canvasRef}
      className="wc-nn-canvas"
      data-testid="nn-diagram-canvas"
      role="img"
      aria-label={label}
    />
  );
}

export default KnowledgeMapNN;
