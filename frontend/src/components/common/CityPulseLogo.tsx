import React from 'react';

export interface CityPulseLogoProps {
  size?: number;
  className?: string;
}

export const CityPulseLogo: React.FC<CityPulseLogoProps> = ({
  size = 36,
  className = '',
}) => {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="10" fill="#0F1B2A" />
      <path
        d="M7 26.5H29"
        stroke="#FFFFFF"
        strokeOpacity="0.22"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
      <rect x="8.5" y="16" width="4" height="10.5" rx="1" fill="#FFFFFF" fillOpacity="0.9" />
      <rect x="14.5" y="10" width="4.5" height="16.5" rx="1" fill="#1F4FE0" />
      <rect x="21" y="13.5" width="4" height="13" rx="1" fill="#FFFFFF" fillOpacity="0.85" />
      <path
        d="M6 19.5H11.5L14 14L17.5 23L20.5 16.5L23 19.5H28.5"
        stroke="#FFFFFF"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="28.5" cy="19.5" r="2.2" fill="#1E9E6A" />
    </svg>
  );
};
