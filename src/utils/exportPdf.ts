import type { ExpressionItem, TrackId, UiLang } from '../types/express';
import { DECK_META } from '../config/decks';
import type { I18nTFn } from './review';

/**
 * A4 PDF 내보내기 (외부 라이브러리 없음) — 라이브 `js/daily-express-app.js` 의
 * `downloadPdf` 클릭 핸들러(표지 · 2단 목차 · 카드 페이지 Canvas → 최소 PDF 1.4)와
 * `wrapText()` · `createPdfFromJpegDataUrls()` 를 그대로 옮긴 것.
 */

export function wrapText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 0,
): number {
  const src = String(text || '').replace(/\r?\n/g, ' ').trim();
  if (!src) return 0;
  const tokens = src.split(/(\s+)/);
  const lines: string[] = [];
  let line = '';

  function pushWrappedChars(word: string): void {
    for (const ch of Array.from(word)) {
      const test = line + ch;
      if (ctx.measureText(test).width > maxWidth && line) {
        lines.push(line.trimEnd());
        line = ch;
      } else {
        line = test;
      }
    }
  }

  for (const tok of tokens) {
    if (!tok) continue;
    if (/^\s+$/.test(tok)) {
      if (line && ctx.measureText(`${line} `).width <= maxWidth) {
        line += ' ';
      }
      continue;
    }
    const testLine = line + tok;
    if (ctx.measureText(testLine).width <= maxWidth) {
      line = testLine;
    } else {
      if (line.trim()) {
        lines.push(line.trimEnd());
        line = '';
      }
      if (ctx.measureText(tok).width > maxWidth) {
        pushWrappedChars(tok);
      } else {
        line = tok;
      }
    }
  }
  if (line.trim()) lines.push(line.trimEnd());

  const limit = maxLines > 0 ? Math.min(lines.length, maxLines) : lines.length;
  for (let i = 0; i < limit; i += 1) {
    let out = lines[i];
    if (maxLines > 0 && i === limit - 1 && lines.length > maxLines) {
      while (out.length > 1 && ctx.measureText(`${out}…`).width > maxWidth) {
        out = out.slice(0, -1);
      }
      out += '…';
    }
    ctx.fillText(out, x, y + i * lineHeight);
  }
  return limit;
}

export function createPdfFromJpegDataUrls(dataUrls: string[], widthPt: number, heightPt: number): Blob {
  // Standard minimal PDF 1.4 structure
  let pdfStr = '%PDF-1.4\n';
  const offsets: number[] = [];

  function addObj(content: string): number {
    offsets.push(pdfStr.length);
    pdfStr += `${offsets.length} 0 obj\n${content}\nendobj\n`;
    return offsets.length;
  }

  offsets.push(pdfStr.length);
  pdfStr += '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n';

  offsets.push(pdfStr.length);
  pdfStr += `2 0 obj\n<< /Type /Pages /Count ${dataUrls.length} /Kids [`;
  for (let i = 0; i < dataUrls.length; i += 1) {
    pdfStr += `${5 + i * 3} 0 R `;
  }
  pdfStr += '] >>\nendobj\n';

  dataUrls.forEach((dUrl, idx) => {
    const base64Data = dUrl.split(',')[1];
    const binary = atob(base64Data);
    const imgLen = binary.length;

    // Image XObject
    const imgObjId = addObj(
      `<< /Type /XObject /Subtype /Image /Width ${widthPt} /Height ${heightPt} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${imgLen} >>\nstream\n` +
        binary +
        '\nendstream',
    );

    // Content stream to draw image full page
    const contentStream = `q ${widthPt} 0 0 ${heightPt} 0 0 cm /Im${idx + 1} Do Q`;
    const contentObjId = addObj(`<< /Length ${contentStream.length} >>\nstream\n${contentStream}\nendstream`);

    // Page Object
    addObj(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${widthPt} ${heightPt}] /Contents ${contentObjId} 0 R /Resources << /XObject << /Im${idx + 1} ${imgObjId} 0 R >> >> >>`,
    );
  });

  const xrefOffset = pdfStr.length;
  pdfStr += `xref\n0 ${offsets.length + 1}\n0000000000 65535 f \n`;
  offsets.forEach((off) => {
    pdfStr += `${String(off).padStart(10, '0')} 00000 n \n`;
  });
  pdfStr += `trailer\n<< /Size ${offsets.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  const len = pdfStr.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i += 1) {
    bytes[i] = pdfStr.charCodeAt(i) & 0xff;
  }
  return new Blob([bytes], { type: 'application/pdf' });
}

/** PR #31 (P0-5) — PDF 내보내기 안전 상한.
 * iOS(Safari) 에서 300페이지대 캔버스 PDF 를 한 번에 만들면 OOM 으로 탭이 죽으므로
 * 최신순/기존 정렬 앞쪽 200개(표지 1 + 목차 6 + 본문 67 = 최대 74p)만 생성한다.
 */
export const MAX_PDF_ITEMS = 200;

/** PR #49 — 3트랙(en · ja · zh) PDF 제목·표지 설명 i18n 키. `DECK_META[deck].id` 로 고른다. */
const PDF_DECK_TEXT_KEYS: Record<TrackId, { title: string; desc: string }> = {
  en: { title: 'pdfTitleEn', desc: 'pdfCoverDescEn' },
  ja: { title: 'pdfTitleJa', desc: 'pdfCoverDescJa' },
  zh: { title: 'pdfTitleZh', desc: 'pdfCoverDescZh' },
};

/** `buildDeckPdfBlob` 이 실제로 만든 PDF 의 메타 정보 (PR #31) */
export interface PdfBuildMeta {
  /** 상한(MAX_PDF_ITEMS)보다 많아 잘렸는지 여부 */
  truncated: boolean;
  /** 호출 시 넘어온 원래 항목 수 */
  originalCount: number;
  /** 실제로 PDF 에 포함된 항목 수 (최대 MAX_PDF_ITEMS) */
  includedCount: number;
  /** 생성된 총 페이지 수 (표지 + 목차 + 본문) */
  totalPages: number;
}

export interface BuildDeckPdfOptions {
  items: ExpressionItem[];
  deck: TrackId;
  lang: UiLang;
  t: I18nTFn;
  /** PR #31 — 생성이 끝난 뒤 실제 포함 수·잘림 여부를 호출부에 알려준다(기존 호출부는 생략 가능). */
  onMeta?: (meta: PdfBuildMeta) => void;
}

/** 라이브 `downloadPdf` 클릭 핸들러의 Canvas 생성 부분 — 완성된 PDF Blob 을 돌려준다. */
export async function buildDeckPdfBlob({ items, deck, t, onMeta }: BuildDeckPdfOptions): Promise<Blob> {
  if (document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      /* 무시 */
    }
  }

  const FONT_STACK =
    '"Plus Jakarta Sans", "Noto Sans KR", "Noto Sans JP", "Noto Sans SC", sans-serif';
  const canvas = document.createElement('canvas');
  canvas.width = 1240;
  canvas.height = 1754;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas-2d-unavailable');

  // PR #31 (P0-5) — 안전 상한: 200개 초과 시 기존 정렬 앞쪽 200개만 생성 (최대 74p).
  // 표지 제목·통계 박스·본문 머리글도 모두 "실제 포함된 수"로 정직하게 표시한다.
  const originalCount = items.length;
  const truncated = originalCount > MAX_PDF_ITEMS;
  const pdfItems = truncated ? items.slice(0, MAX_PDF_ITEMS) : items;
  const includedCount = pdfItems.length;

  const itemsPerPage = 3;
  const bodyPages = Math.ceil(includedCount / itemsPerPage);
  const tocPerPage = 36; // 2 columns x 18 rows
  const tocPages = Math.ceil(includedCount / tocPerPage);
  const totalPages = 1 + tocPages + bodyPages;
  const pageImages: string[] = [];
  /* PR #49 — 2트랙 분기 제거: DECK_META[deck] 기준 3트랙(en · ja · zh) 제목·표지 설명 */
  const deckMeta = DECK_META[deck];
  const pdfTextKeys = PDF_DECK_TEXT_KEYS[deckMeta.id];
  const deckTitleTpl = t(pdfTextKeys.title);
  const headerTitle = deckTitleTpl.replace('{n}', String(includedCount));
  const nowDate = new Date();
  const todayStr = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}-${String(nowDate.getDate()).padStart(2, '0')}`;

  // --- 1. Cover Page ---
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Top accent band
  ctx.fillStyle = '#0b8f7a';
  ctx.fillRect(0, 0, canvas.width, 28);

  // Soft background card
  ctx.fillStyle = '#f6faf9';
  ctx.strokeStyle = '#d7ebe6';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(80, 140, 1080, 1420, 32);
  ctx.fill();
  ctx.stroke();

  // Badge pill
  ctx.fillStyle = '#e0f3ee';
  ctx.beginPath();
  ctx.roundRect(140, 230, 510, 48, 24);
  ctx.fill();
  ctx.fillStyle = '#0b8f7a';
  ctx.font = `bold 18px ${FONT_STACK}`;
  ctx.fillText(t('pdfCoverBadge'), 168, 261);

  // Cover main title
  ctx.fillStyle = '#161a22';
  ctx.font = `bold 56px ${FONT_STACK}`;
  const coverTitleLines = wrapText(ctx, headerTitle, 140, 380, 960, 72, 3);

  const descY = 380 + coverTitleLines * 72 + 24;
  ctx.fillStyle = '#4b5563';
  ctx.font = `500 26px ${FONT_STACK}`;
  wrapText(ctx, t(pdfTextKeys.desc), 140, descY, 940, 38, 3);

  // Divider
  ctx.strokeStyle = '#d7ebe6';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(140, 1020);
  ctx.lineTo(1100, 1020);
  ctx.stroke();

  // 3 Summary stat boxes
  const stats = [
    { label: t('pdfCoverCount'), val: `${includedCount}` },
    { label: t('pdfCoverPages'), val: `${totalPages}p` },
    { label: t('pdfCoverDate'), val: todayStr },
  ];
  stats.forEach((st, idx) => {
    const bx = 140 + idx * 330;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#dce7e4';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(bx, 1080, 300, 150, 20);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#6a7280';
    ctx.font = `600 18px ${FONT_STACK}`;
    ctx.fillText(st.label, bx + 28, 1126);

    ctx.fillStyle = '#0b8f7a';
    ctx.font = `bold 36px ${FONT_STACK}`;
    ctx.fillText(st.val, bx + 28, 1184);
  });

  // Cover footer
  ctx.fillStyle = '#6a7280';
  ctx.font = `500 20px ${FONT_STACK}`;
  ctx.fillText(t('pdfSubtitle'), 140, 1480);

  pageImages.push(canvas.toDataURL('image/jpeg', 0.92));

  // --- 2. Table of Contents Pages ---
  for (let tp = 0; tp < tocPages; tp += 1) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#0b8f7a';
    ctx.font = `bold 34px ${FONT_STACK}`;
    ctx.fillText(t('pdfTocTitle'), 80, 96);

    ctx.fillStyle = '#6a7280';
    ctx.font = `500 20px ${FONT_STACK}`;
    ctx.fillText(t('pdfTocSub'), 80, 132);

    ctx.strokeStyle = '#e3e6eb';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(80, 158);
    ctx.lineTo(1160, 158);
    ctx.stroke();

    const tocStart = tp * tocPerPage;
    const tocSlice = pdfItems.slice(tocStart, tocStart + tocPerPage);
    const rowsPerCol = 18;

    tocSlice.forEach((item, idx) => {
      const globalIdx = tocStart + idx;
      const col = Math.floor(idx / rowsPerCol);
      const row = idx % rowsPerCol;
      const colX = col === 0 ? 80 : 640;
      const rowY = 216 + row * 78;
      const colW = 520;
      const targetPage = 1 + tocPages + Math.floor(globalIdx / itemsPerPage) + 1;

      // Subtle row divider
      ctx.strokeStyle = '#f1f5f9';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(colX, rowY + 18);
      ctx.lineTo(colX + colW, rowY + 18);
      ctx.stroke();

      // Page number badge on right
      const pgLabel = `p.${targetPage}`;
      ctx.fillStyle = '#0b8f7a';
      ctx.font = `bold 18px ${FONT_STACK}`;
      const pgW = ctx.measureText(pgLabel).width;
      ctx.fillText(pgLabel, colX + colW - pgW, rowY);

      // Number + title (ellipsis if long)
      ctx.fillStyle = '#161a22';
      ctx.font = `600 19px ${FONT_STACK}`;
      const maxLabelW = colW - pgW - 24;
      let label = `${globalIdx + 1}. ${item.e || ''}`;
      if (ctx.measureText(label).width > maxLabelW) {
        while (label.length > 2 && ctx.measureText(`${label}…`).width > maxLabelW) {
          label = label.slice(0, -1);
        }
        label += '…';
      }
      ctx.fillText(label, colX, rowY);
    });

    // Footer page number
    const curPageNo = 1 + tp + 1;
    ctx.fillStyle = '#9aa3b2';
    ctx.font = `500 18px ${FONT_STACK}`;
    const pageStr = t('pdfPageOf').replace('{p}', String(curPageNo)).replace('{total}', String(totalPages));
    const pageW = ctx.measureText(pageStr).width;
    ctx.fillText(pageStr, (canvas.width - pageW) / 2, 1706);

    pageImages.push(canvas.toDataURL('image/jpeg', 0.92));
  }

  // --- 3. Body Card Pages ---
  for (let p = 0; p < bodyPages; p += 1) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Header
    ctx.fillStyle = '#0b8f7a';
    ctx.font = `bold 34px ${FONT_STACK}`;
    ctx.fillText(headerTitle, 80, 96);

    ctx.fillStyle = '#6a7280';
    ctx.font = `500 20px ${FONT_STACK}`;
    ctx.fillText(t('pdfSubtitle'), 80, 132);

    ctx.strokeStyle = '#e3e6eb';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(80, 158);
    ctx.lineTo(1160, 158);
    ctx.stroke();

    const startIdx = p * itemsPerPage;
    const pageItems = pdfItems.slice(startIdx, startIdx + itemsPerPage);

    let y = 195;
    pageItems.forEach((item, i) => {
      const num = startIdx + i + 1;
      const cardH = 450;

      // Card container box
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(80, y, 1080, cardH, 20);
      ctx.fill();
      ctx.stroke();

      let curY = y + 48;

      // Expression title (wrapped for long words / CJK)
      ctx.fillStyle = '#161a22';
      ctx.font = `bold 27px ${FONT_STACK}`;
      const titleLines = wrapText(ctx, `${num}. ${item.e || ''}`, 110, curY, 1020, 34, 2);
      curY += titleLines * 34 + 2;

      // Optional reading (Japanese romaji / kana)
      if (item.r) {
        ctx.fillStyle = '#0b8f7a';
        ctx.font = `600 18px ${FONT_STACK}`;
        const rLines = wrapText(ctx, item.r, 110, curY, 1020, 24, 1);
        curY += rLines * 24 + 4;
      }

      // Korean meaning
      if (item.k) {
        ctx.fillStyle = '#0b8f7a';
        ctx.font = `bold 21px ${FONT_STACK}`;
        const kLines = wrapText(ctx, item.k, 110, curY, 1020, 27, 2);
        curY += kLines * 27 + 2;
      }

      // English meaning
      if (item.m) {
        ctx.fillStyle = '#3c4452';
        ctx.font = `600 18px ${FONT_STACK}`;
        const mLines = wrapText(ctx, `${t('pdfMeaningLabel')}: ${item.m}`, 110, curY, 1020, 24, 2);
        curY += mLines * 24 + 8;
      }

      // Why Box
      const whyH = 112;
      ctx.fillStyle = '#eef5f3';
      ctx.beginPath();
      ctx.roundRect(110, curY, 1020, whyH, 12);
      ctx.fill();

      ctx.fillStyle = '#0b8f7a';
      ctx.font = `bold 15px ${FONT_STACK}`;
      ctx.fillText(t('pdfWhyLabel'), 128, curY + 26);

      ctx.fillStyle = '#161a22';
      ctx.font = `18px ${FONT_STACK}`;
      wrapText(ctx, item.w || '', 128, curY + 54, 984, 25, 3);
      curY += whyH + 22;

      // Example (wrapped up to 3 lines for long EN/JA sentences)
      ctx.fillStyle = '#6a7280';
      ctx.font = `bold 15px ${FONT_STACK}`;
      ctx.fillText(t('pdfExampleLabel'), 110, curY);
      curY += 26;

      ctx.fillStyle = '#161a22';
      ctx.font = `italic 19px ${FONT_STACK}`;
      wrapText(ctx, item.x || '', 110, curY, 1020, 26, 3);

      y += cardH + 34;
    });

    // Footer & Page number
    const curBodyPageNo = 1 + tocPages + p + 1;
    ctx.fillStyle = '#9aa3b2';
    ctx.font = `500 18px ${FONT_STACK}`;
    const pageStr = t('pdfPageOf').replace('{p}', String(curBodyPageNo)).replace('{total}', String(totalPages));
    const pageW = ctx.measureText(pageStr).width;
    ctx.fillText(pageStr, (canvas.width - pageW) / 2, 1706);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    pageImages.push(dataUrl);
  }

  const meta: PdfBuildMeta = { truncated, originalCount, includedCount, totalPages };
  try {
    onMeta?.(meta);
  } catch {
    /* 콜백 오류가 PDF 생성을 막지 않는다 */
  }
  return createPdfFromJpegDataUrls(pageImages, 1240, 1754);
}

/** `<a download>` 로 Blob 내려받기 (라이브 다운로드 부분과 동일). */
export function downloadPdfBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
