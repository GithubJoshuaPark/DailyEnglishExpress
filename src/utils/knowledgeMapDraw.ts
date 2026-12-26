import type { TrackId } from '../types/express';

/**
 * 지식맵 캔버스 공용 드로잉 유틸 (PR #26 에서 `KnowledgeMap3D.tsx` 로부터 분리).
 *   · `getAppFontFamilyForCanvas` — 캔버스 라벨에 앱 글씨체(`--app-font`) 적용
 *   · `roundRectPath` — 둥근 라벨 알약 경로
 *   · `drawSphereNodeGlyph` — 노드 글리프(미학습 🌸/🌹/🌺 · 본 것 🍊/🍎/🍑) 원본 그리기
 * Sphere 탭과 NN diagram 탭이 같은 글리프·글씨체를 그대로 공유한다.
 * PR #49 — 중국어(zh) 글리프: 꽃=미학습 🌺 히비스커스 · 열매=본 것 🍑 복숭아(EN 🌹/🍎 · JA 🌸/🍊 와 구분).
 */

export function getAppFontFamilyForCanvas(): string {
  try {
    const ff = getComputedStyle(document.body).fontFamily;
    if (ff && ff.trim()) return ff;
  } catch {
    /* 무시 */
  }
  return '"Plus Jakarta Sans", "Noto Sans KR", "Noto Sans JP", "Noto Sans SC", sans-serif';
}

export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

/** 노드 글리프 — 라이브 `drawSphereNodeGlyph` 이식 (미학습 🌸/🌹/🌺 · 본 것 🍊/🍎/🍑). */
export function drawSphereNodeGlyph(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  r: number,
  trackId: TrackId,
  isSeen: boolean,
  alpha: number,
): void {
  ctx.save();
  ctx.globalAlpha = Math.max(0.12, Math.min(1, alpha));
  ctx.translate(x, y);
  if (!isSeen) {
    if (trackId === 'ja') {
      // 🌸 Sakura: 5 soft pink petals + golden center
      for (let p = 0; p < 5; p++) {
        ctx.save();
        ctx.rotate((p * Math.PI * 2) / 5 - Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.bezierCurveTo(-r * 0.55, -r * 0.45, -r * 0.42, -r * 1.05, 0, -r * 0.88);
        ctx.bezierCurveTo(r * 0.42, -r * 1.05, r * 0.55, -r * 0.45, 0, 0);
        ctx.fillStyle = p % 2 === 0 ? '#f9a8d4' : '#fbcfe8';
        ctx.fill();
        ctx.strokeStyle = 'rgba(219, 39, 119, 0.35)';
        ctx.lineWidth = 0.7;
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.24, 0, Math.PI * 2);
      ctx.fillStyle = '#fbbf24';
      ctx.fill();
    } else if (trackId === 'zh') {
      // 🌺 Hibiscus: 5 broad magenta petals + golden stamen column
      for (let p = 0; p < 5; p++) {
        ctx.save();
        ctx.rotate((p * Math.PI * 2) / 5 - Math.PI / 2);
        ctx.beginPath();
        ctx.moveTo(0, -r * 0.08);
        ctx.bezierCurveTo(-r * 0.70, -r * 0.30, -r * 0.62, -r * 1.04, 0, -r * 0.96);
        ctx.bezierCurveTo(r * 0.62, -r * 1.04, r * 0.70, -r * 0.30, 0, -r * 0.08);
        ctx.fillStyle = p % 2 === 0 ? '#ec4899' : '#f472b6';
        ctx.fill();
        ctx.strokeStyle = 'rgba(190, 24, 93, 0.38)';
        ctx.lineWidth = 0.7;
        ctx.stroke();
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.22, 0, Math.PI * 2);
      ctx.fillStyle = '#fde68a';
      ctx.fill();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = Math.max(0.9, r * 0.12);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(r * 0.34, -r * 0.62);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(r * 0.34, -r * 0.62, r * 0.14, 0, Math.PI * 2);
      ctx.fillStyle = '#f59e0b';
      ctx.fill();
    } else {
      // 🌹 Rose: layered crimson petals + emerald sepal leaves
      ctx.fillStyle = '#10b981';
      ctx.beginPath();
      ctx.ellipse(-r * 0.48, r * 0.46, r * 0.36, r * 0.16, -0.5, 0, Math.PI * 2);
      ctx.ellipse(r * 0.48, r * 0.46, r * 0.36, r * 0.16, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.78, 0, Math.PI * 2);
      ctx.fillStyle = '#e11d48';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(-r * 0.12, -r * 0.08, r * 0.54, 0, Math.PI * 2);
      ctx.fillStyle = '#fb7185';
      ctx.fill();
      ctx.beginPath();
      ctx.arc(r * 0.06, r * 0.04, r * 0.30, 0, Math.PI * 2);
      ctx.fillStyle = '#be123c';
      ctx.fill();
    }
  } else {
    if (trackId === 'ja') {
      // 🍊 Persimmon: warm orange-red rounded fruit + 4-leaf green calyx
      const grad = ctx.createRadialGradient(-r * 0.25, -r * 0.25, r * 0.1, 0, 0, r * 0.88);
      grad.addColorStop(0, '#fdba74');
      grad.addColorStop(0.45, '#f97316');
      grad.addColorStop(1, '#c2410c');
      ctx.beginPath();
      ctx.ellipse(0, r * 0.08, r * 0.84, r * 0.74, 0, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.fillStyle = '#15803d';
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.52);
      ctx.lineTo(-r * 0.44, -r * 0.72);
      ctx.lineTo(-r * 0.14, -r * 0.42);
      ctx.lineTo(0, -r * 0.84);
      ctx.lineTo(r * 0.14, -r * 0.42);
      ctx.lineTo(r * 0.44, -r * 0.72);
      ctx.closePath();
      ctx.fill();
    } else if (trackId === 'zh') {
      // 🍑 Peach: rosy peach with soft cleft + two green leaves
      const grad = ctx.createRadialGradient(-r * 0.26, -r * 0.22, r * 0.1, 0, r * 0.06, r * 0.92);
      grad.addColorStop(0, '#fef3c7');
      grad.addColorStop(0.42, '#fda4af');
      grad.addColorStop(1, '#e11d48');
      ctx.beginPath();
      ctx.ellipse(0, r * 0.12, r * 0.80, r * 0.76, 0, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = 'rgba(190, 18, 60, 0.42)';
      ctx.lineWidth = Math.max(0.8, r * 0.12);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.62);
      ctx.quadraticCurveTo(r * 0.16, 0, 0, r * 0.84);
      ctx.stroke();
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.ellipse(-r * 0.34, -r * 0.66, r * 0.34, r * 0.16, 0.5, 0, Math.PI * 2);
      ctx.ellipse(r * 0.34, -r * 0.66, r * 0.34, r * 0.16, -0.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // 🍎 Apple: glossy red apple + stem + green leaf
      const grad = ctx.createRadialGradient(-r * 0.28, -r * 0.22, r * 0.1, 0, 0, r * 0.88);
      grad.addColorStop(0, '#fca5a5');
      grad.addColorStop(0.35, '#ef4444');
      grad.addColorStop(1, '#b91c1c');
      ctx.beginPath();
      ctx.arc(-r * 0.22, r * 0.08, r * 0.62, 0, Math.PI * 2);
      ctx.arc(r * 0.22, r * 0.08, r * 0.62, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = Math.max(1.2, r * 0.16);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.42);
      ctx.lineTo(r * 0.08, -r * 0.86);
      ctx.stroke();
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.ellipse(r * 0.34, -r * 0.66, r * 0.32, r * 0.16, -0.45, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}
