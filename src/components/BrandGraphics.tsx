import React from 'react';

interface ZahratTowersLogoProps {
  navyColor: string;
  orangeColor: string;
  customLogoDataUrl: string | null;
}

export function ZahratTowersLogo({
  navyColor,
  orangeColor,
  customLogoDataUrl,
}: ZahratTowersLogoProps) {
  if (customLogoDataUrl) {
    return (
      <div
        style={{
          width: '132px',
          height: '126px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <img
          src={customLogoDataUrl}
          alt="Company Logo"
          style={{ maxWidth: '130px', maxHeight: '124px', objectFit: 'contain' }}
        />
      </div>
    );
  }

  return (
    <svg
      viewBox="0 0 140 138"
      width="126"
      height="124"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Zahrat Al Nouf Emblem"
      style={{ display: 'block' }}
    >
      {/* Left Orange Outlined Architectural Tower */}
      <path
        d="M 36 86 L 36 30 L 54 17 L 54 88"
        fill="none"
        stroke={orangeColor}
        strokeWidth="5.5"
        strokeLinejoin="round"
      />
      <line x1="45" y1="26" x2="45" y2="87" stroke={orangeColor} strokeWidth="2.8" />

      {/* Center Tall Navy Tower */}
      <path d="M 61 92 L 61 5 L 84 18 L 84 91 Z" fill={navyColor} />
      <rect x="65.5" y="13" width="3" height="76" fill="#ffffff" />

      {/* Right Navy Tower */}
      <path d="M 88 90 L 88 26 L 106 36 L 106 84 Z" fill={navyColor} />
      <rect x="92" y="34" width="2.2" height="48" fill="#ffffff" />

      {/* Dynamic Sweeping Orange Crescent Swoosh */}
      <path
        d="M 25 56 C 14 96, 78 126, 128 73 C 96 105, 34 102, 25 56 Z"
        fill={orangeColor}
      />

      {/* Navy Base Arcs */}
      <path
        d="M 32 108 C 56 124, 92 122, 111 101 C 86 111, 55 112, 32 108 Z"
        fill={navyColor}
      />
      <path
        d="M 42 121 C 64 134, 94 128, 108 113 C 88 124, 62 125, 42 121 Z"
        fill={navyColor}
      />
    </svg>
  );
}
