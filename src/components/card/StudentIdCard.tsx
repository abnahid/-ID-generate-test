import React from 'react';
import type { StudentRecord, TemplateConfig } from '../../types/student';
import { formatStudentQrContent } from '../../utils/qrFormat';
import { UttaraCrest } from './UttaraCrest';
import { RegistrarSignature } from './RegistrarSignature';
import { DynamicQrCode } from './DynamicQrCode';

interface StudentIdCardProps {
  student: StudentRecord;
  template: TemplateConfig;
  side: 'front' | 'back';
  cardRef?: React.Ref<HTMLDivElement>;
  flatCorners?: boolean;
}

/**
 * Exact HTML/CSS recreation of the Uttara University Student ID Card (Front & Back).
 * Base logical width is 340px; height scales proportionally to configured physical mm dimensions.
 */
export const StudentIdCard: React.FC<StudentIdCardProps> = ({
  student,
  template,
  side,
  cardRef,
  flatCorners = false,
}) => {
  const baseWidth = 340;
  const ratio =
    template.cardWidthMm > 0 && template.cardHeightMm > 0
      ? template.cardHeightMm / template.cardWidthMm
      : 85.6 / 54;
  const baseHeight = Math.round(baseWidth * ratio);
  const scaleFactor = template.fontScaleAdjust || 1;

  // Auto-fit font calculation for student name to prevent overflow while keeping fidelity
  const rawName = student.studentName || 'YOUR NAME';
  const nameLen = rawName.length;
  let baseNameSize = 16.5;
  if (nameLen > 28) {
    baseNameSize = 12.2;
  } else if (nameLen > 24) {
    baseNameSize = 13.6;
  } else if (nameLen > 21) {
    baseNameSize = 15;
  }
  const nameFontSize = Number((baseNameSize * scaleFactor).toFixed(2));

  // Auto-fit for department if long
  const rawDept = student.department || 'CSE';
  let baseDeptSize = 15;
  if (rawDept.length > 26) {
    baseDeptSize = 11.5;
  } else if (rawDept.length > 18) {
    baseDeptSize = 13;
  }
  const deptFontSize = Number((baseDeptSize * scaleFactor).toFixed(2));

  const detailFontSize = Number((14.8 * scaleFactor).toFixed(2));
  const roleFontSize = Number((14.6 * scaleFactor).toFixed(2));

  const crop = student.photoCrop || { scale: 1, offsetX: 0, offsetY: 0 };
  const borderRadius = flatCorners ? '0px' : '18px';

  // Adjustable area settings for front card
  const headerHeight = Math.round(
    baseHeight * ((template.headerHeightPct ?? 47) / 100)
  );
  const headerInset = template.headerInsetPx ?? 28;
  const headerRadius = template.headerCornerRadiusPx ?? 22;
  const photoDiameter = template.photoDiameterPx ?? 170;
  const photoTop = template.photoTopPx ?? 132;
  const photoBorder = template.photoBorderPx ?? 3;
  const detailsTop = photoTop + photoDiameter + 18 + (template.detailsOffsetYPx ?? 0);
  const dividerWidth = template.dividerWidthPx ?? 148;

  if (side === 'front') {
    return (
      <div
        ref={cardRef}
        style={{
          width: `${baseWidth}px`,
          height: `${baseHeight}px`,
          borderRadius,
          backgroundColor: '#FFFFFF',
          position: 'relative',
          overflow: 'hidden',
          boxSizing: 'border-box',
          userSelect: 'none',
        }}
        className="id-card-body shrink-0"
      >
        {/* Top Royal Blue Header Block */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: `${headerInset}px`,
            right: `${headerInset}px`,
            height: `${headerHeight}px`,
            borderBottomLeftRadius: `${headerRadius}px`,
            borderBottomRightRadius: `${headerRadius}px`,
            background:
              'linear-gradient(232deg, #0086EC 0%, #0058C9 42%, #003594 100%)',
          }}
        >
          {/* Crest + University Wordmark + Tagline */}
          <div
            style={{
              paddingTop: '24px',
              paddingLeft: '14px',
              paddingRight: '14px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '10px',
              }}
            >
              <UttaraCrest
                variant="front"
                className="w-[56px] h-[66px] shrink-0"
              />
              <div
                className="id-card-wordmark"
                style={{
                  color: '#FFFFFF',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  lineHeight: 0.92,
                  letterSpacing: '0.005em',
                }}
              >
                <span
                  style={{
                    fontSize: '36px',
                    fontWeight: 500,
                    display: 'block',
                  }}
                >
                  {template.institutionNameLine1 || 'Uttara'}
                </span>
                <span
                  style={{
                    fontSize: '36px',
                    fontWeight: 500,
                    display: 'block',
                    marginTop: '1px',
                  }}
                >
                  {template.institutionNameLine2 || 'University'}
                </span>
              </div>
            </div>

            <div
              style={{
                marginTop: '7px',
                color: '#FFFFFF',
                fontSize: '9.1px',
                fontWeight: 500,
                letterSpacing: '0.012em',
                textAlign: 'center',
                whiteSpace: 'nowrap',
                maxWidth: '100%',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {template.tagline || 'Excellence in Higher Education and Research'}
            </div>
          </div>
        </div>

        {/* Centered Circular Student Photo */}
        {(() => {
          const offsetX = crop.offsetX || 0;
          const offsetY = crop.offsetY || 0;
          const maxOffsetPct = Math.max(Math.abs(offsetX), Math.abs(offsetY));
          const minCoverScale = 1 + (maxOffsetPct * 2.08) / 100;
          const effectiveScale = Math.max(crop.scale || 1, minCoverScale);

          return (
            <div
              className="id-card-photo-frame"
              style={{
                position: 'absolute',
                top: `${photoTop}px`,
                left: '50%',
                transform: 'translateX(-50%)',
                width: `${photoDiameter}px`,
                height: `${photoDiameter}px`,
                borderRadius: '9999px',
                backgroundColor: student.photoUrl ? '#004EC4' : '#F1F5F9',
                overflow: 'hidden',
                boxShadow: '0 8px 20px -2px rgba(0, 44, 128, 0.28)',
                boxSizing: 'border-box',
              }}
            >
              {student.photoUrl ? (
                <img
                  src={student.photoUrl}
                  alt={student.studentName}
                  referrerPolicy="no-referrer"
                  data-student-photo="true"
                  data-crop-scale={String(effectiveScale)}
                  data-crop-offset-x={String(offsetX)}
                  data-crop-offset-y={String(offsetY)}
                  style={{
                    position: 'absolute',
                    top: '-2px',
                    left: '-2px',
                    width: 'calc(100% + 4px)',
                    height: 'calc(100% + 4px)',
                    maxWidth: 'none',
                    display: 'block',
                    objectFit: 'cover',
                    objectPosition: 'center center',
                    transform: `translate(${offsetX}%, ${offsetY}%) scale(${effectiveScale})`,
                    transformOrigin: 'center center',
                  }}
                />
              ) : (
                <div
                  style={{
                    width: '100%',
                    height: '100%',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: '#F1F5F9',
                    color: '#64748B',
                  }}
                >
                  <svg
                    width="68"
                    height="68"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.4"
                  >
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                    <circle cx="12" cy="7" r="4" />
                  </svg>
                  <span style={{ fontSize: '10px', fontWeight: 600, marginTop: '4px' }}>
                    Upload Photo
                  </span>
                </div>
              )}

              {/* Dedicated Border Ring Overlay so photo bleeds cleanly underneath */}
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  borderRadius: '9999px',
                  border: `${photoBorder}px solid #004EC4`,
                  boxSizing: 'border-box',
                  pointerEvents: 'none',
                  zIndex: 2,
                }}
              />
            </div>
          );
        })()}

        {/* Dynamic Student Details Block */}
        <div
          style={{
            position: 'absolute',
            top: `${detailsTop}px`,
            left: '18px',
            right: '18px',
            textAlign: 'center',
            color: '#0A0A0A',
          }}
        >
          <div
            style={{
              fontSize: `${nameFontSize}px`,
              fontWeight: 700,
              lineHeight: 1.2,
              letterSpacing: '0.01em',
              wordBreak: 'break-word',
              maxHeight: '42px',
              overflow: 'hidden',
            }}
          >
            {rawName}
          </div>

          <div
            style={{
              fontSize: `${roleFontSize}px`,
              fontWeight: 700,
              lineHeight: 1.25,
              marginTop: '2px',
            }}
          >
            {student.roleLabel || 'Student'}
          </div>

          <div
            style={{
              width: `${dividerWidth}px`,
              height: '1.5px',
              backgroundColor: '#111827',
              margin: '4px auto 4px auto',
            }}
          />

          <div
            style={{
              fontSize: `${deptFontSize}px`,
              fontWeight: 700,
              lineHeight: 1.28,
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            {rawDept}
          </div>

          {template.showSessionOnFront && student.session ? (
            <div
              style={{
                fontSize: `${Number((detailFontSize * 0.92).toFixed(2))}px`,
                fontWeight: 700,
                lineHeight: 1.28,
              }}
            >
              Session: {student.session}
            </div>
          ) : null}

          <div
            style={{
              fontSize: `${detailFontSize}px`,
              fontWeight: 700,
              lineHeight: 1.32,
            }}
          >
            ID: {student.studentId || '—'}
          </div>

          <div
            style={{
              fontSize: `${detailFontSize}px`,
              fontWeight: 700,
              lineHeight: 1.32,
            }}
          >
            Blood Group: {student.bloodGroup || '—'}
          </div>

          <div
            style={{
              fontSize: `${detailFontSize}px`,
              fontWeight: 700,
              lineHeight: 1.32,
            }}
          >
            Valid Upto: {student.validUpto || '—'}
          </div>
        </div>

        {/* Registrar Signature (Bottom Right) */}
        <div
          style={{
            position: 'absolute',
            right: '20px',
            bottom: '13px',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            width: '104px',
          }}
        >
          <RegistrarSignature
            signatureImageUrl={template.signatureImageUrl}
            className="w-[96px] h-[25px]"
          />
          <span
            style={{
              fontSize: '10.8px',
              fontWeight: 700,
              color: '#0A0A0A',
              lineHeight: 1.1,
              marginTop: '-2px',
            }}
          >
            {template.signatoryTitle || 'Registrar'}
          </span>
        </div>
      </div>
    );
  }

  // BACK SIDE
  return (
    <div
      ref={cardRef}
      style={{
        width: `${baseWidth}px`,
        height: `${baseHeight}px`,
        borderRadius,
        backgroundColor: '#FFFFFF',
        position: 'relative',
        overflow: 'hidden',
        boxSizing: 'border-box',
        userSelect: 'none',
      }}
      className="id-card-body shrink-0"
    >
      {/* Top-Left Crest + Royal Blue Wordmark */}
      <div
        style={{
          position: 'absolute',
          top: '27px',
          left: '31px',
          display: 'flex',
          alignItems: 'center',
          gap: '9px',
        }}
      >
        <UttaraCrest variant="back" className="w-[39px] h-[46px] shrink-0" />
        <div
          className="id-card-wordmark"
          style={{
            color: '#003B99',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            lineHeight: 0.9,
          }}
        >
          <span style={{ fontSize: '26.5px', fontWeight: 500, display: 'block' }}>
            {template.institutionNameLine1 || 'Uttara'}
          </span>
          <span
            style={{
              fontSize: '26.5px',
              fontWeight: 500,
              display: 'block',
              marginTop: '1px',
            }}
          >
            {template.institutionNameLine2 || 'University'}
          </span>
        </div>
      </div>

      {/* Institutional Return Notice & Contact Information */}
      <div
        style={{
          position: 'absolute',
          top: '94px',
          left: '36px',
          right: '26px',
          color: '#0F172A',
          textAlign: 'left',
        }}
      >
        <p
          style={{
            fontSize: '13.4px',
            fontWeight: 700,
            lineHeight: 1.24,
            marginBottom: '12px',
          }}
        >
          {template.backStatement1}
        </p>

        <p
          style={{
            fontSize: '13.4px',
            fontWeight: 700,
            lineHeight: 1.24,
            marginBottom: '14px',
          }}
        >
          {template.backStatement2}
        </p>

        <div style={{ marginBottom: '12px' }}>
          <div style={{ fontSize: '12.8px', fontWeight: 700, lineHeight: 1.25 }}>
            Address
          </div>
          <div
            style={{
              fontSize: '12.4px',
              fontWeight: 700,
              lineHeight: 1.25,
              whiteSpace: 'pre-line',
            }}
          >
            {template.backAddress}
          </div>
        </div>

        <div style={{ marginBottom: '12px' }}>
          <div style={{ fontSize: '12.8px', fontWeight: 700, lineHeight: 1.25 }}>
            Website
          </div>
          <div style={{ fontSize: '12.6px', fontWeight: 700, lineHeight: 1.25 }}>
            {template.backWebsite}
          </div>
        </div>

        <div style={{ marginBottom: '12px' }}>
          <div style={{ fontSize: '12.8px', fontWeight: 700, lineHeight: 1.25 }}>
            Email
          </div>
          <div style={{ fontSize: '12.6px', fontWeight: 700, lineHeight: 1.25 }}>
            {template.backEmail}
          </div>
        </div>

        <div>
          <div style={{ fontSize: '12.8px', fontWeight: 700, lineHeight: 1.25 }}>
            Mobile
          </div>
          <div style={{ fontSize: '12.6px', fontWeight: 700, lineHeight: 1.25 }}>
            {template.backMobile}
          </div>
        </div>
      </div>

      {/* Dynamic QR Code Centered Above Bottom Stripe */}
      <div
        style={{
          position: 'absolute',
          bottom: '26px',
          left: '50%',
          transform: 'translateX(-50%)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#FFFFFF',
        }}
      >
        <DynamicQrCode
          value={
            student.qrContent?.trim() ||
            formatStudentQrContent(student.studentName, student.studentId)
          }
          size={98}
        />
      </div>

      {/* Bottom Royal Blue Accent Stripe */}
      <div
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: '11px',
          background:
            'linear-gradient(90deg, #003594 0%, #0056C8 55%, #0072E5 100%)',
        }}
      />
    </div>
  );
};
