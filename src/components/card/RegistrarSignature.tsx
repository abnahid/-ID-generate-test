import React from 'react';

interface RegistrarSignatureProps {
  signatureImageUrl?: string;
  className?: string;
}

export const RegistrarSignature: React.FC<RegistrarSignatureProps> = ({
  signatureImageUrl,
  className = '',
}) => {
  if (signatureImageUrl) {
    return (
      <img
        src={signatureImageUrl}
        alt="Registrar Signature"
        className={`object-contain ${className}`}
        referrerPolicy="no-referrer"
      />
    );
  }

  return (
    <svg
      viewBox="0 0 180 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Registrar Signature"
    >
      <path
        d="M10 28 C26 20 44 17 50 18 C46 25 40 34 39 38 C43 32 50 22 57 22 C59 22 57 32 59 34 C62 36 69 27 75 27 C79 27 76 34 81 34 C86 34 91 29 94 28 C91 32 89 35 93 36 C98 37 107 24 111 16 C113 12 109 12 107 18 C105 25 106 34 111 35 C115 36 120 30 123 26 C125 23 124 34 129 34 C135 34 143 13 147 11 C150 9 148 27 148 33 C148 36 154 21 159 17 C163 14 162 28 164 31 C166 34 171 31 175 27"
        stroke="#0F172A"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
};
