import React from 'react';

const Person = ({ x, y, color = '#1F4FE0', scale = 1 }: { x: number; y: number; color?: string; scale?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <ellipse cx="0" cy="35" rx="13" ry="4" fill="#34445C" opacity=".16" />
    <circle cx="0" cy="-1" r="6" fill="#87563F" />
    <path d="M-8 9q8-8 16 0l2 17H-10Z" fill={color} />
    <path d="m-5 25-3 10m11-10 3 10" stroke="#45546A" strokeWidth="4" strokeLinecap="round" />
    <path d="m-7 11-8 9m22-9 7 8" stroke="#87563F" strokeWidth="3" strokeLinecap="round" />
  </g>
);

export const ReportScene: React.FC = () => (
  <svg viewBox="0 0 360 250" className="journey-scene-svg" aria-hidden="true" focusable="false">
    <ellipse cx="182" cy="213" rx="118" ry="20" fill="#263955" opacity=".1" />
    <path d="m57 171 107-61 132 71-109 62Z" fill="#C9D8F4" />
    <path d="m57 171 107-61v27l-107 61Z" fill="#A9BDE4" />
    <path d="m164 110 132 71v27l-132-71Z" fill="#90A9D7" />
    <path d="m78 161 85-49 100 55-86 50Z" fill="#E9EEF8" />
    <g transform="translate(181 127) rotate(-13)">
      <rect x="-40" y="-59" width="83" height="143" rx="12" fill="#22334F" />
      <rect x="-35" y="-53" width="73" height="131" rx="8" fill="#FFFDF8" />
      <rect x="-25" y="-41" width="42" height="5" rx="2.5" fill="#D8E0ED" />
      <rect x="-25" y="-29" width="53" height="43" rx="5" fill="#DDE6F4" />
      <path d="m-20 4 14-15 9 9 8-7 13 12Z" fill="#879BB9" />
      <circle cx="12" cy="-19" r="4" fill="#E6A75C" />
      <rect x="-25" y="22" width="51" height="5" rx="2.5" fill="#CBD5E3" />
      <rect x="-25" y="32" width="42" height="4" rx="2" fill="#E0E6EF" />
      <rect x="-25" y="45" width="53" height="17" rx="5" fill="#1F4FE0" />
      <circle cx="1" cy="70" r="3" fill="#9DAABD" />
    </g>
    <g transform="translate(271 87)">
      <rect x="-27" y="-13" width="54" height="26" rx="13" fill="#FFFFFF" />
      <circle r="8" fill="#19A878" />
      <path d="m-4 0 3 3 6-7" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </g>
    <Person x={90} y={136} color="#C66A46" scale={.72} />
    <circle cx="72" cy="68" r="14" fill="#F2C477" opacity=".42" />
    <path d="M70 69h18m-9-9 9 9-9 9" fill="none" stroke="#1F4FE0" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ReviewScene: React.FC = () => (
  <svg viewBox="0 0 360 250" className="journey-scene-svg" aria-hidden="true" focusable="false">
    <ellipse cx="180" cy="215" rx="123" ry="18" fill="#263955" opacity=".1" />
    <path d="m47 184 117-67 152 77-118 67Z" fill="#E6D9C4" />
    <path d="m47 184 117-67v18l-117 67Z" fill="#CEB99B" />
    <path d="m164 117 152 77v18l-152-77Z" fill="#B99F7D" />
    <g transform="translate(184 115) rotate(-8)">
      <path d="m-66 22 99-54 93 48-100 57Z" fill="#B5C7EA" />
      <path d="m-66 22 99-54v16l-99 54Z" fill="#91A8D5" />
      <path d="m33-32 93 48v16L33-16Z" fill="#778FBD" />
      <path d="m-43 22 77-42 66 34-78 44Z" fill="#FFFFFF" />
      <rect x="-16" y="2" width="42" height="5" rx="2.5" fill="#CBD5E4" />
      <rect x="-16" y="14" width="67" height="4" rx="2" fill="#E0E6EF" />
      <rect x="-16" y="25" width="52" height="4" rx="2" fill="#E0E6EF" />
      <circle cx="-28" cy="8" r="10" fill="#FFF0DA" />
      <path d="m-32 8 3 3 6-7" fill="none" stroke="#D39236" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </g>
    <g transform="translate(126 73)">
      <path d="m0 16 35-20 34 18-36 21Z" fill="#1F4FE0" />
      <path d="M0 16v12l33 18V35Z" fill="#1740B9" />
      <path d="M33 35v11l36-21V18Z" fill="#102F91" />
      <path d="m23 15 12-7 13 7-13 8Z" fill="#B8CCFF" />
      <circle cx="35" cy="16" r="5" fill="#FFFFFF" />
      <path d="M35 13v6m-3-3h6" stroke="#1F4FE0" strokeWidth="1.5" />
    </g>
    <Person x={291} y={138} color="#19A878" scale={.87} />
    <path d="M269 73c16-17 40-16 52-2" fill="none" stroke="#C5A777" strokeWidth="2" strokeDasharray="4 5" />
    <circle cx="70" cy="87" r="5" fill="#E3A640" />
    <circle cx="289" cy="72" r="4" fill="#1F4FE0" />
  </svg>
);

export const RepairScene: React.FC = () => (
  <svg viewBox="0 0 360 250" className="journey-scene-svg" aria-hidden="true" focusable="false">
    <ellipse cx="180" cy="213" rx="127" ry="17" fill="#263955" opacity=".11" />
    <path d="m31 177 128-73 168 82-132 75Z" fill="#CBDACB" />
    <path d="m31 177 128-73v18L31 195Z" fill="#A8BEA8" />
    <path d="m159 104 168 82v18l-168-82Z" fill="#8EA88F" />
    <path d="m100 181 102-58 82 40-103 59Z" fill="#66717E" />
    <path d="m100 181 81 41v-9l-81-40Z" fill="#4F5964" />
    <path d="m181 222 103-59v9l-103 59Z" fill="#424C57" />
    <path d="m132 178 14-8m12 19 14-8m13 19 14-8m13 19 14-8" stroke="#F3D78A" strokeWidth="3" strokeLinecap="round" />
    <g transform="translate(245 111)">
      <path d="m-38 24 35-20 56 28-36 21Z" fill="#F0B453" />
      <path d="m-38 24v24l55 28V53Z" fill="#D99230" />
      <path d="m17 53 36-21v24L17 78Z" fill="#B97722" />
      <path d="m-24 24 21-12 28 14-22 12Z" fill="#29394F" />
      <circle cx="-19" cy="54" r="8" fill="#37465B" /><circle cx="37" cy="57" r="8" fill="#37465B" />
      <circle cx="-19" cy="54" r="3" fill="#DCE4EE" /><circle cx="37" cy="57" r="3" fill="#DCE4EE" />
      <path d="m7 4 12-25 25 17" fill="none" stroke="#D99230" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      <path d="m40-5 17 9" stroke="#29394F" strokeWidth="3" strokeLinecap="round" />
    </g>
    <Person x={90} y={134} color="#1F4FE0" scale={.82} />
    <path d="M76 104h32" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" />
    <path d="m78 96-5 8 5 8m28-16 5 8-5 8" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="79" cy="60" r="15" fill="#FFFFFF" />
    <path d="m71 60 6 6 11-13" fill="none" stroke="#19A878" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
