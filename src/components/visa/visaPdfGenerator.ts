import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from 'pdf-lib';
import { VISA_TEMPLATE_BASE64 } from './visaTemplateData';

export interface VisaOverlayPayload {
  applicantName: string;
  passportNo: string;
  nationality: string;
  dateOfBirthFormatted: string;
  address: string;
  purpose: string;
  returnCountry: string;
  placeAndDate: string;
}

function base64ToUint8Array(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function sanitizeForWinAnsi(input: string): string {
  return (input || '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function wrapTextToWidth(
  font: PDFFont,
  text: string,
  fontSize: number,
  maxWidth: number
): string[] {
  const words = text.split(' ').filter(Boolean);
  const lines: string[] = [];
  let current = '';

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, fontSize) <= maxWidth) {
      current = candidate;
      continue;
    }

    if (current) lines.push(current);

    if (font.widthOfTextAtSize(word, fontSize) <= maxWidth) {
      current = word;
    } else {
      let chunk = '';
      for (const ch of word) {
        if (font.widthOfTextAtSize(chunk + ch, fontSize) <= maxWidth) {
          chunk += ch;
        } else {
          if (chunk) lines.push(chunk);
          chunk = ch;
        }
      }
      current = chunk;
    }
  }

  if (current) lines.push(current);
  return lines;
}

function drawFittedSingleLine(
  page: PDFPage,
  font: PDFFont,
  rawText: string,
  opts: {
    x: number;
    maxWidth: number;
    y: number;
    maxSize?: number;
    minSize?: number;
    align?: 'left' | 'center';
  }
): void {
  const text = sanitizeForWinAnsi(rawText);
  if (!text) return;

  let size = opts.maxSize ?? 9.75;
  const minSize = opts.minSize ?? 6.25;
  while (size > minSize && font.widthOfTextAtSize(text, size) > opts.maxWidth) {
    size -= 0.25;
  }

  const width = font.widthOfTextAtSize(text, size);
  const drawX =
    opts.align === 'center' ? opts.x + Math.max(0, (opts.maxWidth - width) / 2) : opts.x;

  page.drawText(text, {
    x: drawX,
    y: opts.y,
    size,
    font,
    color: rgb(0, 0, 0),
  });
}

function drawFittedTableCell(
  page: PDFPage,
  font: PDFFont,
  rawText: string,
  opts: {
    x: number;
    maxWidth: number;
    singleY: number;
    rowBottom: number;
    rowTop: number;
  }
): void {
  const text = sanitizeForWinAnsi(rawText);
  if (!text) return;

  // 1. Prefer a clean single line, auto-shrinking from 9.75pt down to 7.25pt when text is long.
  for (let size = 9.75; size >= 7.25; size -= 0.25) {
    if (font.widthOfTextAtSize(text, size) <= opts.maxWidth) {
      page.drawText(text, {
        x: opts.x,
        y: opts.singleY,
        size,
        font,
        color: rgb(0, 0, 0),
      });
      return;
    }
  }

  // 2. For very long text (such as long addresses), shrink & wrap neatly inside the fixed row height.
  const cellHeight = opts.rowTop - opts.rowBottom;
  for (let size = 7.75; size >= 5.0; size -= 0.25) {
    const lines = wrapTextToWidth(font, text, size, opts.maxWidth);
    const lineHeight = size * 1.15;
    const totalHeight = lines.length * lineHeight;
    if (totalHeight <= cellHeight - 2.4) {
      const cellMidY = (opts.rowTop + opts.rowBottom) / 2;
      let y = cellMidY + totalHeight / 2 - size * 0.82;
      for (const line of lines) {
        page.drawText(line, {
          x: opts.x,
          y,
          size,
          font,
          color: rgb(0, 0, 0),
        });
        y -= lineHeight;
      }
      return;
    }
  }

  // Fallback cap at 3 compact lines inside the cell
  const lines = wrapTextToWidth(font, text, 5.0, opts.maxWidth).slice(0, 3);
  let y = opts.rowTop - 6.8;
  for (const line of lines) {
    page.drawText(line, {
      x: opts.x,
      y,
      size: 5.0,
      font,
      color: rgb(0, 0, 0),
    });
    y -= 5.6;
  }
}

/**
 * Loads the user's untouched PDF template and overlays only dynamic uppercase text values
 * at exact measured coordinates, preserving fonts, borders, wording, and blank signature line.
 */
export async function buildFilledVisaPdfBytes(
  payload: VisaOverlayPayload
): Promise<Uint8Array> {
  const templateBytes = base64ToUint8Array(VISA_TEMPLATE_BASE64);
  const pdfDoc = await PDFDocument.load(templateBytes);
  const page = pdfDoc.getPages()[0];
  const helvetica = await pdfDoc.embedFont(StandardFonts.Helvetica);

  // Intro line: I, (Applicant's Name) [NAME] , hereby undertake...
  drawFittedSingleLine(page, helvetica, payload.applicantName, {
    x: 186,
    maxWidth: 222,
    y: 696.5,
    align: 'center',
  });

  // 1. Personal Details table (right value column bounds: x=[222, 555.8], row height=19.2pt)
  drawFittedTableCell(page, helvetica, payload.applicantName, {
    x: 228,
    maxWidth: 321,
    singleY: 604.0,
    rowBottom: 598.05,
    rowTop: 617.25,
  });

  drawFittedTableCell(page, helvetica, payload.passportNo, {
    x: 228,
    maxWidth: 321,
    singleY: 584.8,
    rowBottom: 578.85,
    rowTop: 598.05,
  });

  drawFittedTableCell(page, helvetica, payload.nationality, {
    x: 228,
    maxWidth: 321,
    singleY: 565.6,
    rowBottom: 559.65,
    rowTop: 578.85,
  });

  drawFittedTableCell(page, helvetica, payload.dateOfBirthFormatted, {
    x: 228,
    maxWidth: 321,
    singleY: 546.4,
    rowBottom: 540.45,
    rowTop: 559.65,
  });

  drawFittedTableCell(page, helvetica, payload.address, {
    x: 228,
    maxWidth: 321,
    singleY: 527.2,
    rowBottom: 521.25,
    rowTop: 540.45,
  });

  // 2. Purpose of Visit underline
  drawFittedSingleLine(page, helvetica, payload.purpose, {
    x: 270,
    maxWidth: 265,
    y: 480.0,
    align: 'center',
  });

  // 3. Return to Home Country underline
  drawFittedSingleLine(page, helvetica, payload.returnCountry, {
    x: 78,
    maxWidth: 216,
    y: 391.2,
    align: 'center',
  });

  // Signature of Applicant remains completely blank for handwritten signature.

  // Place and Date underline
  drawFittedSingleLine(page, helvetica, payload.placeAndDate, {
    x: 160,
    maxWidth: 128,
    y: 75.8,
    align: 'left',
  });

  return pdfDoc.save();
}
