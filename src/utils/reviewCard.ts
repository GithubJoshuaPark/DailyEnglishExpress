import {
  getReviewMonthLabels,
  getReviewTargetMonth,
  type I18nTFn,
  type ReviewYearOverview,
} from './review';

/**
 * 연간 회고 카드(1080×1350 PNG) Canvas 생성 — 라이브 `js/daily-express-app.js` 의
 * `getAppFontFamilyForCanvas()` · `roundRectPath()` · `fitCanvasText()` · `drawReviewCardCanvas()` ·
 * `dataUrlToBlob()` · `generateReviewCard()` · `downloadReviewCardPng()` 를 그대로 옮긴 것.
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
  ctx2: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const rr = Math.min(r, w / 2, h / 2);
  ctx2.beginPath();
  ctx2.moveTo(x + rr, y);
  ctx2.arcTo(x + w, y, x + w, y + h, rr);
  ctx2.arcTo(x + w, y + h, x, y + h, rr);
  ctx2.arcTo(x, y + h, x, y, rr);
  ctx2.arcTo(x, y, x + w, y, rr);
  ctx2.closePath();
}

export function fitCanvasText(
  ctx2: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  startSize: number,
  minSize: number,
  weight: string,
  family: string,
): number {
  let size = startSize;
  while (size > minSize) {
    ctx2.font = `${weight} ${size}px ${family}`;
    if (ctx2.measureText(text).width <= maxWidth) break;
    size -= 2;
  }
  return size;
}

export function drawReviewCardCanvas(
  canvas: HTMLCanvasElement,
  year: number,
  yearData: ReviewYearOverview,
  lang: string,
  t: I18nTFn,
  reviewMonth: number | null = null,
): void {
  const W = 1080;
  const H = 1350;
  const ctx2 = canvas.getContext('2d');
  if (!ctx2) return;
  const family = getAppFontFamilyForCanvas();
  const langKey = lang === 'en' || lang === 'ja' ? lang : 'ko';
  const labels = getReviewMonthLabels(langKey);
  const cx = W / 2;
  const white = '#f4fffc';
  const muted = 'rgba(244, 255, 252, 0.76)';
  const glassFill = 'rgba(255, 255, 255, 0.13)';
  const glassStroke = 'rgba(255, 255, 255, 0.36)';

  // Emerald glass gradient background
  const bg = ctx2.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#13a98e');
  bg.addColorStop(0.52, '#0b8f7a');
  bg.addColorStop(1, '#075c56');
  ctx2.fillStyle = bg;
  ctx2.fillRect(0, 0, W, H);

  // Pastel glow blobs
  const blobs = [
    { x: 150, y: 110, r: 430, c0: 'rgba(167, 243, 208, 0.44)', c1: 'rgba(167, 243, 208, 0)' },
    { x: 980, y: 310, r: 390, c0: 'rgba(186, 230, 253, 0.32)', c1: 'rgba(186, 230, 253, 0)' },
    { x: 910, y: 1250, r: 470, c0: 'rgba(253, 230, 210, 0.28)', c1: 'rgba(253, 230, 210, 0)' },
    { x: 130, y: 1190, r: 390, c0: 'rgba(224, 231, 255, 0.26)', c1: 'rgba(224, 231, 255, 0)' },
  ];
  blobs.forEach((b) => {
    const g = ctx2.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
    g.addColorStop(0, b.c0);
    g.addColorStop(1, b.c1);
    ctx2.fillStyle = g;
    ctx2.fillRect(0, 0, W, H);
  });

  // Soft diagonal sheen
  const sheen = ctx2.createLinearGradient(0, 0, W, H * 0.62);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.16)');
  sheen.addColorStop(0.34, 'rgba(255, 255, 255, 0.02)');
  sheen.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx2.fillStyle = sheen;
  ctx2.fillRect(0, 0, W, H);

  // Top badge pill
  ctx2.save();
  ctx2.font = `800 30px ${family}`;
  const badgeText = t('reviewCardBadge');
  const bw = ctx2.measureText(badgeText).width + 68;
  roundRectPath(ctx2, cx - bw / 2, 66, bw, 60, 30);
  ctx2.fillStyle = 'rgba(255, 255, 255, 0.18)';
  ctx2.fill();
  ctx2.lineWidth = 2;
  ctx2.strokeStyle = 'rgba(255, 255, 255, 0.44)';
  ctx2.stroke();
  ctx2.fillStyle = white;
  ctx2.textAlign = 'center';
  ctx2.textBaseline = 'middle';
  ctx2.fillText(badgeText, cx, 97);
  ctx2.restore();

  // Big year
  ctx2.save();
  ctx2.textAlign = 'center';
  ctx2.textBaseline = 'middle';
  ctx2.fillStyle = white;
  ctx2.font = `800 160px ${family}`;
  ctx2.shadowColor = 'rgba(4, 60, 54, 0.30)';
  ctx2.shadowBlur = 28;
  ctx2.shadowOffsetY = 10;
  ctx2.fillText(String(year), cx, 218);
  ctx2.restore();

  // Full title + subtitle
  ctx2.save();
  ctx2.textAlign = 'center';
  ctx2.textBaseline = 'middle';
  ctx2.fillStyle = white;
  const titleText = t('reviewCardTitle').replace('{year}', String(year));
  const titleSize = fitCanvasText(ctx2, titleText, W - 120, 54, 30, '800', family);
  ctx2.font = `800 ${titleSize}px ${family}`;
  ctx2.fillText(titleText, cx, 338);
  ctx2.fillStyle = muted;
  ctx2.font = `700 27px ${family}`;
  ctx2.fillText(t('reviewCardSub'), cx, 392);
  ctx2.restore();

  // Hero glass panel: total expressions studied
  const px = 72;
  const pw = W - 144;
  const heroY = 446;
  const heroH = 304;
  ctx2.save();
  roundRectPath(ctx2, px, heroY, pw, heroH, 44);
  ctx2.fillStyle = glassFill;
  ctx2.fill();
  ctx2.lineWidth = 2.5;
  ctx2.strokeStyle = glassStroke;
  ctx2.stroke();
  roundRectPath(ctx2, px + 10, heroY + 10, pw - 20, heroH - 20, 34);
  ctx2.strokeStyle = 'rgba(255, 255, 255, 0.12)';
  ctx2.lineWidth = 1.5;
  ctx2.stroke();
  ctx2.restore();

  ctx2.save();
  ctx2.textAlign = 'center';
  ctx2.textBaseline = 'middle';
  ctx2.fillStyle = muted;
  ctx2.font = `700 30px ${family}`;
  ctx2.fillText(t('reviewTotalStudied'), cx, heroY + 60);

  ctx2.fillStyle = white;
  ctx2.font = `800 144px ${family}`;
  ctx2.shadowColor = 'rgba(4, 60, 54, 0.28)';
  ctx2.shadowBlur = 22;
  ctx2.shadowOffsetY = 8;
  ctx2.fillText(String(yearData.totals.seen), cx, heroY + 156);
  ctx2.shadowColor = 'transparent';
  ctx2.shadowBlur = 0;
  ctx2.shadowOffsetY = 0;

  const chipY = heroY + 250;
  /* PR #49 — zhSeen 이 0 이면 기존 EN · JP 2칩 그대로, 있을 때만 ZH 칩을 가운데 정렬로 더한다 */
  const chipTexts = [`EN ${yearData.totals.enSeen}`, `JP ${yearData.totals.jaSeen}`];
  if (yearData.totals.zhSeen > 0) chipTexts.push(`ZH ${yearData.totals.zhSeen}`);
  ctx2.font = `800 30px ${family}`;
  const chipGap = 20;
  const chipWidths = chipTexts.map((txt) => ctx2.measureText(txt).width + 52);
  const chipsTotal = chipWidths.reduce((a, b) => a + b, 0) + chipGap * (chipTexts.length - 1);
  let chipX = cx - chipsTotal / 2;
  const drawChip = (x: number, w: number, text: string) => {
    roundRectPath(ctx2, x, chipY - 27, w, 54, 27);
    ctx2.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx2.fill();
    ctx2.strokeStyle = 'rgba(255, 255, 255, 0.36)';
    ctx2.lineWidth = 2;
    ctx2.stroke();
    ctx2.fillStyle = white;
    ctx2.textAlign = 'center';
    ctx2.textBaseline = 'middle';
    ctx2.fillText(text, x + w / 2, chipY + 1);
  };
  chipTexts.forEach((txt, i) => {
    drawChip(chipX, chipWidths[i], txt);
    chipX += chipWidths[i] + chipGap;
  });
  ctx2.restore();

  // 2×2 glass stat tiles
  const ms = yearData.mastered;
  const tiles = [
    {
      label: t('reviewMastered'),
      value: String(ms.mastered),
      sub: t('reviewMasteredSub').replace('{box}', String(ms.box3Plus)).replace('{known}', String(ms.known)),
    },
    {
      label: t('reviewLongestStreak'),
      value: `🔥 ${t('reviewDayValue').replace('{n}', String(yearData.longestStreak))}`,
      sub: `${t('reviewCurrentStreak')} ${t('reviewDayValue').replace('{n}', String(yearData.currentStreak))}`,
    },
    {
      label: t('reviewQuizCount'),
      value: t('reviewTimesValue').replace('{n}', String(yearData.totals.quiz)),
      sub: '',
    },
    {
      label: t('reviewActiveDays'),
      value: t('reviewDayValue').replace('{n}', String(yearData.totals.activeDays)),
      sub: '',
    },
  ];
  const gridY = 780;
  const tileGap = 22;
  const tileW = (pw - tileGap) / 2;
  const tileH = 150;
  tiles.forEach((tile, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const tx = px + col * (tileW + tileGap);
    const ty = gridY + row * (tileH + tileGap);
    ctx2.save();
    roundRectPath(ctx2, tx, ty, tileW, tileH, 36);
    ctx2.fillStyle = glassFill;
    ctx2.fill();
    ctx2.lineWidth = 2.5;
    ctx2.strokeStyle = glassStroke;
    ctx2.stroke();
    ctx2.textAlign = 'left';
    ctx2.textBaseline = 'middle';
    ctx2.fillStyle = muted;
    ctx2.font = `700 27px ${family}`;
    ctx2.fillText(tile.label, tx + 34, ty + 40);
    ctx2.fillStyle = white;
    const valSize = fitCanvasText(ctx2, tile.value, tileW - 68, 52, 30, '800', family);
    ctx2.font = `800 ${valSize}px ${family}`;
    ctx2.fillText(tile.value, tx + 34, ty + 88);
    if (tile.sub) {
      ctx2.fillStyle = 'rgba(244, 255, 252, 0.66)';
      const subSize = fitCanvasText(ctx2, tile.sub, tileW - 68, 22, 15, '700', family);
      ctx2.font = `700 ${subSize}px ${family}`;
      ctx2.fillText(tile.sub, tx + 34, ty + 124);
    }
    ctx2.restore();
  });

  // 12-month mini bars
  const chartTop = 1150;
  const chartBottom = 1244;
  const chartLabelY = 1118;
  ctx2.save();
  ctx2.fillStyle = muted;
  ctx2.font = `700 24px ${family}`;
  ctx2.textAlign = 'left';
  ctx2.textBaseline = 'top';
  ctx2.fillText(t('reviewChartTitle'), px, chartLabelY);
  const maxTotal = Math.max(1, ...yearData.months.map((m) => m.total));
  const targetMonth = getReviewTargetMonth(year, reviewMonth);
  const slotW = pw / 12;
  const barW = Math.min(34, slotW * 0.52);
  yearData.months.forEach((mo, idx) => {
    const bx = px + idx * slotW + (slotW - barW) / 2;
    const h = mo.total > 0 ? Math.max(10, Math.round((mo.total / maxTotal) * (chartBottom - chartTop))) : 4;
    const isT = idx + 1 === targetMonth;
    ctx2.fillStyle = isT ? '#ffffff' : mo.total > 0 ? 'rgba(255, 255, 255, 0.55)' : 'rgba(255, 255, 255, 0.22)';
    roundRectPath(ctx2, bx, chartBottom - h, barW, h, 8);
    ctx2.fill();
    ctx2.fillStyle = isT ? '#ffffff' : 'rgba(255, 255, 255, 0.56)';
    ctx2.font = `${isT ? '800' : '700'} 18px ${family}`;
    ctx2.textAlign = 'center';
    ctx2.textBaseline = 'top';
    ctx2.fillText(labels[idx], bx + barW / 2, chartBottom + 10);
  });
  ctx2.restore();

  // Subtle humble footer
  ctx2.save();
  ctx2.textAlign = 'center';
  ctx2.textBaseline = 'middle';
  ctx2.fillStyle = 'rgba(244, 255, 252, 0.72)';
  ctx2.font = `700 26px ${family}`;
  ctx2.fillText(t('reviewCardFooter'), cx, 1312);
  ctx2.restore();
}

export function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const parts = dataUrl.split(',');
    const mimeMatch = parts[0].match(/:(.*?);/);
    const mime = mimeMatch ? mimeMatch[1] : 'image/png';
    const bin = atob(parts[1]);
    const arr = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i += 1) arr[i] = bin.charCodeAt(i);
    return new Blob([arr], { type: mime });
  } catch {
    return null;
  }
}

export interface ReviewCardImage {
  dataUrl: string;
  blob: Blob | null;
}

/** 라이브 `generateReviewCard()` — 웹폰트 로드 대기 후 1080×1350 PNG 생성. */
export async function generateReviewCardImage(
  year: number,
  yearData: ReviewYearOverview,
  lang: string,
  t: I18nTFn,
  reviewMonth: number | null = null,
): Promise<ReviewCardImage> {
  const family = getAppFontFamilyForCanvas();
  try {
    if (document.fonts && document.fonts.load) {
      const sample = '2026 Daily Express Study Review 0123456789 · EN JP';
      const loads = ['400', '700', '800'].map((w) =>
        document.fonts.load(`${w} 64px ${family}`, sample).catch(() => null),
      );
      await Promise.all(loads);
      if (document.fonts.ready) {
        try {
          await document.fonts.ready;
        } catch {
          /* 무시 */
        }
      }
    }
  } catch {
    /* 폰트 API 미지원 → 기본 폰트로 그린다 */
  }
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  drawReviewCardCanvas(canvas, year, yearData, lang, t, reviewMonth);
  const dataUrl = canvas.toDataURL('image/png');
  return { dataUrl, blob: dataUrlToBlob(dataUrl) };
}

/** 라이브 `downloadReviewCardPng()` — `daily-express-review-{year}.png` 다운로드. */
export function downloadReviewCardPng(dataUrl: string, year: number): void {
  if (!dataUrl) return;
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `daily-express-review-${year}.png`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    if (a.parentNode) a.parentNode.removeChild(a);
  }, 120);
}
