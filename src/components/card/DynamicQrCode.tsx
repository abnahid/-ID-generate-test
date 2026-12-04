import React, { useMemo } from 'react';
import QRCode from 'qrcode';

interface DynamicQrCodeProps {
  value: string;
  size?: number;
  className?: string;
}

/**
 * Standards-compliant ISO/IEC 18004 QR Code vector renderer.
 * - Error correction: Q (Quartile / 25% recovery)
 * - Quiet zone: 4 modules on all sides
 * - Foreground: #000000, Background: #FFFFFF
 * - Square aspect ratio preserved
 */
export const DynamicQrCode: React.FC<DynamicQrCodeProps> = ({
  value,
  size = 98,
  className = '',
}) => {
  const matrix = useMemo(() => {
    const safeValue = value?.trim() || 'Name: STUDENT ID: 0000000000';
    const buildMatrix = (text: string) => {
      const qr = QRCode.create(text, {
        errorCorrectionLevel: 'Q',
      });
      const count = qr.modules.size;
      const data = qr.modules.data;
      const cells: Array<{ x: number; y: number }> = [];
      for (let y = 0; y < count; y++) {
        for (let x = 0; x < count; x++) {
          if (data[y * count + x]) {
            cells.push({ x, y });
          }
        }
      }
      return { count, cells };
    };

    try {
      return buildMatrix(safeValue);
    } catch {
      return buildMatrix('Name: STUDENT ID: 0000000000');
    }
  }, [value]);

  const quietZone = 4;
  const viewBoxSize = matrix.count + quietZone * 2;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${viewBoxSize} ${viewBoxSize}`}
      preserveAspectRatio="xMidYMid meet"
      shapeRendering="crispEdges"
      className={className}
      role="img"
      aria-label={`QR Code: ${value}`}
    >
      <rect width={viewBoxSize} height={viewBoxSize} fill="#FFFFFF" />
      {matrix.cells.map((cell, idx) => (
        <rect
          key={idx}
          x={cell.x + quietZone}
          y={cell.y + quietZone}
          width={1}
          height={1}
          fill="#000000"
        />
      ))}
    </svg>
  );
};
