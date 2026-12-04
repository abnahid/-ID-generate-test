import React from 'react';

interface UttaraCrestProps {
  variant: 'front' | 'back';
  className?: string;
}

/**
 * Vector reconstruction of the Uttara University four-quadrant shield emblem.
 * - 'front': White shield linework designed to sit on the royal blue card header.
 * - 'back': Deep royal blue (#003B99) shield linework designed to sit on the white back surface.
 */
export const UttaraCrest: React.FC<UttaraCrestProps> = ({ variant, className = '' }) => {
  const isFront = variant === 'front';
  const strokeColor = isFront ? '#FFFFFF' : '#003B99';
  const solidBlue = isFront ? '#0042A8' : '#003B99';
  const white = '#FFFFFF';

  return (
    <svg
      viewBox="0 0 100 118"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Uttara University Crest"
    >
      <defs>
        <clipPath id={`inner-shield-${variant}`}>
          <path d="M12 11 H88 V61 C88 86 67 101 50 109 C33 101 12 86 12 61 Z" />
        </clipPath>
      </defs>

      {/* Outer shield border */}
      <path
        d="M5 4 H95 V62 C95 90 71 107 50 116 C29 107 5 90 5 62 Z"
        fill={isFront ? 'none' : white}
        stroke={strokeColor}
        strokeWidth="2.4"
        strokeLinejoin="round"
      />

      {/* Inner shield quadrants clipped cleanly */}
      <g clipPath={`url(#inner-shield-${variant})`}>
        {/* Quadrant 1: Top-Left (Blue background + White open book) */}
        <rect x="10" y="9" width="40" height="44" fill={isFront ? 'transparent' : solidBlue} />
        {/* Open book icon */}
        <path
          d="M17 24 C22 22 27 23 30 26 C33 23 38 22 43 24 V41 C38 39 33 40 30 43 C27 40 22 39 17 41 Z"
          fill={white}
          stroke={isFront ? 'none' : white}
          strokeWidth="0.6"
        />
        <path
          d="M30 26 V43"
          stroke={isFront ? solidBlue : solidBlue}
          strokeWidth="1.6"
        />
        <path
          d="M20 29 C23 28 26 28.5 28 30 M20 33.5 C23 32.5 26 33 28 34.5 M40 29 C37 28 34 28.5 32 30 M40 33.5 C37 32.5 34 33 32 34.5"
          stroke={solidBlue}
          strokeWidth="1.3"
          strokeLinecap="round"
        />

        {/* Quadrant 2: Top-Right */}
        <rect
          x="50"
          y="9"
          width="40"
          height="44"
          fill={isFront ? white : solidBlue}
        />
        {/* 3-petal lotus / bloom */}
        <g transform="translate(70, 32)">
          <path
            d="M0 -13 C4 -7 4 -1 0 4 C-4 -1 -4 -7 0 -13 Z"
            fill={isFront ? solidBlue : white}
          />
          <path
            d="M-2 3 C-9 1 -13 -4 -12 -9 C-6 -8 -2 -3 0 3 Z"
            fill={isFront ? solidBlue : white}
          />
          <path
            d="M2 3 C9 1 13 -4 12 -9 C6 -8 2 -3 0 3 Z"
            fill={isFront ? solidBlue : white}
          />
          <path
            d="M-11 6 H11 C9 10 4 11 0 11 C-4 11 -9 10 -11 6 Z"
            fill={isFront ? solidBlue : white}
          />
        </g>

        {/* Quadrant 3: Bottom-Left */}
        <rect
          x="10"
          y="53"
          width="40"
          height="58"
          fill={isFront ? white : solidBlue}
        />
        {/* Circular emblem with stylized handshake / horizon */}
        <circle
          cx="31"
          cy="73"
          r="12"
          fill="none"
          stroke={isFront ? solidBlue : white}
          strokeWidth="2"
        />
        <path
          d="M21 71 C24 75 27 76 31 74 C35 76 38 75 41 71 L38 68 C35 71 33 71 31 69 C29 71 27 71 24 68 Z"
          fill={isFront ? solidBlue : white}
        />
        <path
          d="M24 76.5 C27 79 35 79 38 76.5"
          stroke={isFront ? solidBlue : white}
          strokeWidth="1.6"
          strokeLinecap="round"
        />

        {/* Quadrant 4: Bottom-Right */}
        <rect
          x="50"
          y="53"
          width="40"
          height="58"
          fill={isFront ? 'transparent' : white}
        />
        {/* Award Rosette & Ribbons */}
        <g transform="translate(68, 74)">
          {/* Ribbons */}
          <path
            d="M-5 6 L-9 20 L-3 17 L0 21 L0 8 Z"
            fill={isFront ? white : solidBlue}
          />
          <path
            d="M5 6 L9 20 L3 17 L0 21 L0 8 Z"
            fill={isFront ? white : solidBlue}
          />
          {/* Scalloped seal */}
          <circle
            cx="0"
            cy="-2"
            r="11.5"
            fill={isFront ? white : solidBlue}
          />
          <circle
            cx="0"
            cy="-2"
            r="8.2"
            fill={isFront ? solidBlue : white}
          />
          <circle
            cx="0"
            cy="-2"
            r="5.6"
            fill={isFront ? white : solidBlue}
          />
        </g>

        {/* Cross divider lines inside shield */}
        <line x1="50" y1="9" x2="50" y2="111" stroke={strokeColor} strokeWidth="2.4" />
        <line x1="10" y1="53" x2="90" y2="53" stroke={strokeColor} strokeWidth="2.4" />
      </g>

      {/* Inner shield border stroke */}
      <path
        d="M12 11 H88 V61 C88 86 67 101 50 109 C33 101 12 86 12 61 Z"
        fill="none"
        stroke={strokeColor}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
    </svg>
  );
};
