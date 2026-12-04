import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import JSZip from 'jszip';
import type { TemplateConfig } from '../types/student';

export function getA4DimensionsMm(orientation: 'portrait' | 'landscape') {
  return orientation === 'landscape'
    ? { widthMm: 297, heightMm: 210 }
    : { widthMm: 210, heightMm: 297 };
}

async function waitForFontsAndImages(node: HTMLElement): Promise<void> {
  if (document.fonts && document.fonts.ready) {
    await document.fonts.ready;
  }
  const images = Array.from(node.querySelectorAll('img'));
  await Promise.all(
    images.map(
      (img) =>
        new Promise<void>((resolve) => {
          if (img.complete && img.naturalWidth > 0) {
            resolve();
            return;
          }
          const done = () => resolve();
          img.addEventListener('load', done, { once: true });
          img.addEventListener('error', done, { once: true });
          setTimeout(done, 2000);
        })
    )
  );
}

export async function captureCardPng(
  node: HTMLElement,
  pixelRatio = 5
): Promise<string> {
  await waitForFontsAndImages(node);
  return toPng(node, {
    pixelRatio,
    cacheBust: true,
    backgroundColor: '#FFFFFF',
  });
}

export function triggerDownload(dataUrlOrBlob: string | Blob, filename: string): void {
  const link = document.createElement('a');
  if (typeof dataUrlOrBlob === 'string') {
    link.href = dataUrlOrBlob;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  } else {
    const url = URL.createObjectURL(dataUrlOrBlob);
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
}

export async function downloadSidePng(
  node: HTMLElement | null,
  studentId: string,
  side: 'front' | 'back'
): Promise<void> {
  if (!node) return;
  const safeId = (studentId || 'student').replace(/[^a-zA-Z0-9_-]/g, '_');
  const png = await captureCardPng(node, 5);
  triggerDownload(png, `${safeId}_${side}.png`);
}

function drawA4CardPairOnDoc(
  doc: jsPDF,
  frontPng: string,
  backPng: string,
  template: TemplateConfig
): void {
  const orientation = template.a4Orientation || 'portrait';
  const arrangement = template.a4Arrangement || 'side-by-side';
  const { widthMm: pageW, heightMm: pageH } = getA4DimensionsMm(orientation);

  const cardW = template.cardWidthMm > 0 ? template.cardWidthMm : 53.98;
  const cardH = template.cardHeightMm > 0 ? template.cardHeightMm : 85.6;
  const gap = template.a4CardGapMm >= 0 ? template.a4CardGapMm : 12;

  let frontX: number;
  let frontY: number;
  let backX: number;
  let backY: number;

  if (arrangement === 'stacked') {
    const totalH = cardH * 2 + gap;
    frontX = (pageW - cardW) / 2;
    backX = frontX;
    frontY = (pageH - totalH) / 2;
    backY = frontY + cardH + gap;
  } else {
    const totalW = cardW * 2 + gap;
    frontX = (pageW - totalW) / 2;
    backX = frontX + cardW + gap;
    frontY = (pageH - cardH) / 2;
    backY = frontY;
  }

  // Pure white A4 page background
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageW, pageH, 'F');

  // Front Side & Back Side rendered at identical physical dimensions
  doc.addImage(frontPng, 'PNG', frontX, frontY, cardW, cardH, undefined, 'FAST');
  doc.addImage(backPng, 'PNG', backX, backY, cardW, cardH, undefined, 'FAST');

  // Subtle hairline cut outline around each card
  if (template.showCutBorderOnA4) {
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.2);
    doc.roundedRect(frontX, frontY, cardW, cardH, 3.18, 3.18, 'S');
    doc.roundedRect(backX, backY, cardW, cardH, 3.18, 3.18, 'S');
  }
}

/**
 * Generates an exact single-page A4 PDF (Portrait 210x297mm by default, or Landscape 297x210mm)
 * with Front and Back cards centered together at exact physical CR80 dimensions.
 */
export async function downloadA4CardPdf(
  frontNode: HTMLElement | null,
  backNode: HTMLElement | null,
  studentId: string,
  template: TemplateConfig
): Promise<{
  pageCount: number;
  widthMm: number;
  heightMm: number;
  orientation: 'portrait' | 'landscape';
}> {
  if (!frontNode || !backNode) {
    throw new Error('Both front and back card nodes are required for A4 PDF export.');
  }

  const orientation = template.a4Orientation || 'portrait';
  const { widthMm, heightMm } = getA4DimensionsMm(orientation);
  const safeId = (studentId || 'student').replace(/[^a-zA-Z0-9_-]/g, '_');

  const [frontPng, backPng] = await Promise.all([
    captureCardPng(frontNode, 5),
    captureCardPng(backNode, 5),
  ]);

  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  drawA4CardPairOnDoc(doc, frontPng, backPng, template);

  const pageCount = doc.getNumberOfPages();
  if (pageCount !== 1) {
    throw new Error(`Expected 1 A4 page, got ${pageCount}`);
  }

  doc.save(`${safeId}_id_card_A4_${orientation}.pdf`);

  return {
    pageCount,
    widthMm,
    heightMm,
    orientation,
  };
}

export interface BulkCapturedCard {
  studentId: string;
  studentName: string;
  frontPng: string;
  backPng: string;
}

export async function downloadBulkZip(cards: BulkCapturedCard[]): Promise<void> {
  const zip = new JSZip();
  for (const card of cards) {
    const safeId = card.studentId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const frontBase64 = card.frontPng.split(',')[1];
    const backBase64 = card.backPng.split(',')[1];
    if (frontBase64) zip.file(`${safeId}_front.png`, frontBase64, { base64: true });
    if (backBase64) zip.file(`${safeId}_back.png`, backBase64, { base64: true });
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  triggerDownload(blob, `student_id_cards_batch_${cards.length}.zip`);
}

/**
 * Generates a combined A4 PDF containing exactly ONE A4 page per student.
 */
export async function downloadBulkCombinedPdf(
  cards: BulkCapturedCard[],
  template: TemplateConfig
): Promise<void> {
  const orientation = template.a4Orientation || 'portrait';
  const doc = new jsPDF({
    orientation,
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  cards.forEach((card, index) => {
    if (index > 0) {
      doc.addPage('a4', orientation);
    }
    drawA4CardPairOnDoc(doc, card.frontPng, card.backPng, template);
  });

  doc.save(`student_id_cards_A4_batch_${cards.length}.pdf`);
}
