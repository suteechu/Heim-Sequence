import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export interface PdfPageThumbnail {
  pageNum: number;
  thumbUrl: string;
  hint?: '1F' | '2F';
}

export interface PdfExtractResult {
  image1F?: string;
  image2F?: string;
  page1FUsed?: number;
  page2FUsed?: number;
  matchedPages: string[];
  totalPages: number;
  detectedHouseCode?: string;
  thumbnails: PdfPageThumbnail[];
}

export interface PdfManualPages {
  page1F?: number | null;
  page2F?: number | null;
}

async function renderPageToJpeg(page: pdfjsLib.PDFPageProxy, scale = 2.0): Promise<string> {
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);

  await page.render({
    canvas,
    canvasContext: ctx,
    viewport,
  }).promise;

  return canvas.toDataURL('image/jpeg', 0.9);
}

/**
 * Renders a single PDF page at high resolution (2.0x) as JPEG.
 */
export async function renderSinglePdfPage(file: File, pageNum: number): Promise<string> {
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
  if (pageNum < 1 || pageNum > pdf.numPages) {
    throw new Error(`ไม่พบหน้า ${pageNum} (PDF มี ${pdf.numPages} หน้า)`);
  }
  const page = await pdf.getPage(pageNum);
  return renderPageToJpeg(page, 2.0);
}

/**
 * Scans a multi-page architectural PDF, generates page thumbnails so the user can visually
 * confirm/pick exact pages, and auto-detects AR1 (`1st FLOOR PLAN` / `2nd FLOOR PLAN`).
 */
export async function extractAr1FloorPlansFromPdf(
  file: File,
  manualPages?: PdfManualPages
): Promise<PdfExtractResult> {
  const buffer = await file.arrayBuffer();
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise;
  const totalPages = pdf.numPages;

  let page1FNum: number | null = null;
  let page2FNum: number | null = null;
  let detectedHouseCode: string | undefined;
  const thumbnails: PdfPageThumbnail[] = [];

  const maxThumbPages = Math.min(totalPages, 24);

  // Pass 1: Scan text of all pages (fast) — prefer strict match:
  // AR1-01_1 + 1st FLOOR PLAN => 1F, AR1-01_2 + 2nd FLOOR PLAN => 2F
  let fallback1F: number | null = null;
  let fallback2F: number | null = null;

  for (let p = 1; p <= totalPages; p++) {
    const page = await pdf.getPage(p);
    const content = await page.getTextContent();
    const text = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .replace(/\s+/g, ' ');
    const upper = text.toUpperCase();
    const compact = upper.replace(/\s+/g, '');

    if (!detectedHouseCode) {
      // Try reading full "PROJECT: S23I04A - APIWAT P. #1" line first
      const projMatch = text.match(
        /PROJECT\s*:\s*([A-Z]\d{2}[A-Z]\d{2}[A-Z]?\s*[-–]\s*[^\n]+?)(?=\s+[A-Z]\d{2}[A-Z]\d{2}[A-Z]?\b|\s+FOR INTERNAL|\s+TYPE\s*:|$)/i
      );
      if (projMatch && projMatch[1]) {
        detectedHouseCode = projMatch[1].trim().replace(/\s+/g, ' ');
      } else {
        const codeMatch = upper.match(/\b(S\d{2}[A-Z]\d{2}[A-Z]?)\b/);
        if (codeMatch) detectedHouseCode = codeMatch[1];
      }
    }

    const isSummarySheet =
      upper.includes('CHANGE REQUEST') ||
      upper.includes('REVISION HISTORY') ||
      upper.includes('DRAWING LIST');

    const hasAr1_1 = compact.includes('AR1-01_1') || compact.includes('AR1-01-1');
    const has1stFloor = compact.includes('1STFLOORPLAN');
    const hasAr1_2 = compact.includes('AR1-01_2') || compact.includes('AR1-01-2');
    const has2ndFloor = compact.includes('2NDFLOORPLAN');

    // Strict match: BOTH AR1-01_1 + 1st FLOOR PLAN (or AR1-01_2 + 2nd FLOOR PLAN)
    if (hasAr1_1 && has1stFloor && !page1FNum) {
      page1FNum = p;
    } else if (hasAr1_2 && has2ndFloor && !page2FNum) {
      page2FNum = p;
    }

    // Secondary fallback (excluding summary sheets)
    if (!isSummarySheet) {
      if ((hasAr1_1 || has1stFloor) && !fallback1F) fallback1F = p;
      if ((hasAr1_2 || has2ndFloor) && !fallback2F) fallback2F = p;
    }

    if (p <= maxThumbPages) {
      const hint: '1F' | '2F' | undefined =
        page1FNum === p ? '1F' : page2FNum === p ? '2F' : undefined;
      const thumbUrl = await renderPageToJpeg(page, 0.35);
      thumbnails.push({ pageNum: p, thumbUrl, hint });
    }
  }

  if (!page1FNum && fallback1F) page1FNum = fallback1F;
  if (!page2FNum && fallback2F) page2FNum = fallback2F;

  if (manualPages) {
    if (manualPages.page1F != null && manualPages.page1F >= 1 && manualPages.page1F <= totalPages) {
      page1FNum = manualPages.page1F;
    }
    if (manualPages.page2F != null && manualPages.page2F >= 1 && manualPages.page2F <= totalPages) {
      page2FNum = manualPages.page2F;
    }
  }

  const matchedPages: string[] = [];
  let image1F: string | undefined;
  let image2F: string | undefined;

  if (page1FNum) {
    const p1 = await pdf.getPage(page1FNum);
    image1F = await renderPageToJpeg(p1, 2.0);
    matchedPages.push(`1F (หน้า ${page1FNum})`);
  }
  if (page2FNum) {
    const p2 = await pdf.getPage(page2FNum);
    image2F = await renderPageToJpeg(p2, 2.0);
    matchedPages.push(`2F (หน้า ${page2FNum})`);
  }

  return {
    image1F,
    image2F,
    page1FUsed: page1FNum ?? undefined,
    page2FUsed: page2FNum ?? undefined,
    matchedPages,
    totalPages,
    detectedHouseCode,
    thumbnails,
  };
}
