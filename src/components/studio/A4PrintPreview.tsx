import React from 'react';
import type { StudentRecord, TemplateConfig } from '../../types/student';
import { StudentIdCard } from '../card/StudentIdCard';
import { getA4DimensionsMm } from '../../utils/exportCard';

interface A4PrintPreviewProps {
  student: StudentRecord;
  template: TemplateConfig;
  zoom: number;
}

/**
 * Exact proportional preview of the single-page A4 PDF & Print layout
 * (Portrait 210x297mm default, or Landscape 297x210mm).
 */
export const A4PrintPreview: React.FC<A4PrintPreviewProps> = ({
  student,
  template,
  zoom,
}) => {
  const orientation = template.a4Orientation || 'portrait';
  const arrangement = template.a4Arrangement || 'side-by-side';
  const { widthMm: pageW, heightMm: pageH } = getA4DimensionsMm(orientation);

  // Use 2.1px/mm in portrait (~441x624px) and 2.6px/mm in landscape (~772x546px) so sheet fits cleanly
  const pxPerMm = orientation === 'portrait' ? 2.1 : 2.6;
  const pageWidthPx = Math.round(pageW * pxPerMm);
  const pageHeightPx = Math.round(pageH * pxPerMm);

  const cardW = template.cardWidthMm > 0 ? template.cardWidthMm : 53.98;
  const cardH = template.cardHeightMm > 0 ? template.cardHeightMm : 85.6;
  const gapMm = template.a4CardGapMm >= 0 ? template.a4CardGapMm : 12;

  const cardWidthPx = cardW * pxPerMm;
  const cardHeightPx = cardH * pxPerMm;
  const gapPx = gapMm * pxPerMm;

  const baseCardWidth = 340;
  const cardScale = cardWidthPx / baseCardWidth;

  const radiusMm = 3.18 * (cardW / 53.98);
  const totalPairW = arrangement === 'stacked' ? cardW : cardW * 2 + gapMm;
  const totalPairH = arrangement === 'stacked' ? cardH * 2 + gapMm : cardH;
  const marginXMm = Number(((pageW - totalPairW) / 2).toFixed(2));
  const marginYMm = Number(((pageH - totalPairH) / 2).toFixed(2));
  const overflowsPage = marginXMm < 2 || marginYMm < 2;

  return (
    <div className="flex flex-col items-center gap-3.5">
      <div
        style={{
          width: `${Math.round(pageWidthPx * zoom)}px`,
          height: `${Math.round(pageHeightPx * zoom)}px`,
        }}
        className="relative flex items-center justify-center transition-all duration-150"
      >
        <div
          style={{
            width: `${pageWidthPx}px`,
            height: `${pageHeightPx}px`,
            transform: `scale(${zoom})`,
            transformOrigin: 'center center',
            backgroundColor: '#FFFFFF',
          }}
          className="shrink-0 shadow-[0_24px_60px_-15px_rgba(15,23,42,0.22)] ring-1 ring-slate-900/10 flex items-center justify-center overflow-hidden"
        >
          {/* Centered Card Pair */}
          <div
            style={{
              display: 'flex',
              flexDirection: arrangement === 'stacked' ? 'column' : 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: `${gapPx}px`,
            }}
          >
            {/* Front Side */}
            <div
              style={{
                width: `${cardWidthPx}px`,
                height: `${cardHeightPx}px`,
                position: 'relative',
                overflow: 'hidden',
                borderRadius: `${radiusMm * pxPerMm}px`,
                border: template.showCutBorderOnA4
                  ? '1px solid #CBD5E1'
                  : '1px solid transparent',
                boxSizing: 'border-box',
              }}
            >
              <div
                style={{
                  width: `${baseCardWidth}px`,
                  transform: `scale(${cardScale})`,
                  transformOrigin: 'top left',
                }}
              >
                <StudentIdCard
                  student={student}
                  template={template}
                  side="front"
                  flatCorners
                />
              </div>
            </div>

            {/* Back Side */}
            <div
              style={{
                width: `${cardWidthPx}px`,
                height: `${cardHeightPx}px`,
                position: 'relative',
                overflow: 'hidden',
                borderRadius: `${radiusMm * pxPerMm}px`,
                border: template.showCutBorderOnA4
                  ? '1px solid #CBD5E1'
                  : '1px solid transparent',
                boxSizing: 'border-box',
              }}
            >
              <div
                style={{
                  width: `${baseCardWidth}px`,
                  transform: `scale(${cardScale})`,
                  transformOrigin: 'top left',
                }}
              >
                <StudentIdCard
                  student={student}
                  template={template}
                  side="back"
                  flatCorners
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Physical Layout Readout */}
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-slate-600 font-mono-tabular">
        <span>
          A4 {orientation === 'portrait' ? 'Portrait' : 'Landscape'} ({pageW} × {pageH} mm)
        </span>
        <span aria-hidden="true">·</span>
        <span>
          Card {cardW.toFixed(2)} × {cardH.toFixed(2)} mm
        </span>
        <span aria-hidden="true">·</span>
        <span>Gap {gapMm} mm</span>
        <span aria-hidden="true">·</span>
        <span className={overflowsPage ? 'text-amber-700 font-semibold' : ''}>
          Margins H {marginXMm} mm / V {marginYMm} mm
          {overflowsPage ? ' (Exceeds A4)' : ''}
        </span>
      </div>
    </div>
  );
};
