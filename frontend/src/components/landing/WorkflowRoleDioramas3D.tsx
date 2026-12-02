import React from 'react';
import './WorkflowRoleDioramas3D.css';

type Role = 'resident' | 'city-team' | 'field-crew';

interface Props { role: Role }

const defs = (id: string) => (
  <defs>
    <linearGradient id={`${id}-top`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#FFFFFF" /><stop offset="1" stopColor="#E8EDF4" /></linearGradient>
    <linearGradient id={`${id}-road`} x1="0" y1="0" x2="0.8" y2="1"><stop stopColor="#596779" /><stop offset="1" stopColor="#354356" /></linearGradient>
    <linearGradient id={`${id}-glass`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#FFFFFF" stopOpacity=".96" /><stop offset="1" stopColor="#E9F0FF" stopOpacity=".76" /></linearGradient>
    <filter id={`${id}-shadow`} x="-30%" y="-40%" width="170%" height="190%"><feGaussianBlur stdDeviation="7" /></filter>
  </defs>
);

const Base = ({ id, children }: { id: string; children: React.ReactNode }) => (
  <svg className={`workflow-diorama workflow-${id}`} viewBox="0 0 440 260" role="img" aria-label={id === 'resident' ? 'Isometric street corner with a citizen report capture frame and location marker' : id === 'city-team' ? 'Isometric civic triage console routing a verified report to municipal departments' : 'Isometric road repair with field crew vehicle and structural verification scan'}>
    {defs(id)}
    <ellipse cx="220" cy="226" rx="154" ry="17" fill="#1A2A42" opacity=".1" filter={`url(#${id}-shadow)`} />
    <g className="workflow-tilt">{children}</g>
  </svg>
);

const Resident = () => (
  <Base id="resident">
    <path d="m44 168 163-94 191 99-164 95Z" fill="#E3E8EF" stroke="#CBD5E1" />
    <path d="m44 168 163 85v15L44 183Z" fill="#CDD5E1" />
    <path d="m207 253 191-95v15l-191 95Z" fill="#B9C5D3" />
    <path d="m60 165 148-84 174 91-147 85Z" fill="#F8FAFC" />
    <path d="m117 132 91-52 174 91-92 52Z" fill="url(#resident-road)" />
    <path d="m115 139 91-52v11l-91 52Zm129 67 91-52v11l-91 52Zm-65-101 13-8 92 48-13 8Zm-27 16 13-8 92 48-13 8Zm-27 16 13-8 92 48-13 8Z" fill="#FFFFFF" opacity=".95" />
    <path d="m69 161 47-27 18 10-47 27Zm260 77 47-27 18 10-47 27Z" fill="#D7DEE8" stroke="#BFC9D7" />
    <path d="m72 158 47-27 7 4-47 27Zm251 73 47-27 7 4-47 27Z" fill="#FFFFFF" />
    <path d="m96 168 30-17 14 8-30 17Z" fill="#D7DEE8" />
    <path d="M104 163v-47l7-4v47m0-31 15-9v-8l-17 10" fill="none" stroke="#536276" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
    <path d="m128 114 17 9v43" fill="none" stroke="#D97706" strokeWidth="2" />
    <ellipse cx="190" cy="157" rx="19" ry="9" transform="rotate(-27 190 157)" fill="#202C3B" />
    <ellipse cx="190" cy="157" rx="27" ry="13" transform="rotate(-27 190 157)" fill="none" stroke="#1F4FE0" strokeWidth="2" className="workflow-ring" />
    <ellipse cx="190" cy="157" rx="37" ry="18" transform="rotate(-27 190 157)" fill="none" stroke="#1F4FE0" strokeWidth="1" strokeDasharray="3 5" opacity=".62" />
    <path d="m189 136 1 10m-20 11 10 1m9 20 1-10m20-11-10-1" stroke="#1F4FE0" strokeWidth="2" strokeLinecap="round" />
    <path d="m242 65 68 35-1 63-68-35Z" fill="#C8D5EB" opacity=".3" />
    <path d="m245 47 65 34v50l-65-34Z" fill="url(#resident-glass)" stroke="#C8D5E6" />
    <path d="m254 56 12 6m-12-6v11m48 20-12-6m12 6v-11m-48 31 12 6m-12-6v-11m48 20-12-6m12 6v-11" fill="none" stroke="#1F4FE0" strokeWidth="2.2" strokeLinecap="round" />
    <path d="m276 75 15 8v15l-15-8Z" fill="#DCE7FB" stroke="#91A9E9" />
    <circle cx="283" cy="82" r="3" fill="#1F4FE0" />
    <path d="m277 94-5 4m16 0 5 4" stroke="#1F4FE0" strokeWidth="1.5" />
    <path d="m274 115-72 36" fill="none" stroke="#1F4FE0" strokeWidth="1.5" strokeDasharray="4 4" className="workflow-beam" />
    <path d="m271 113 5 3-4 6m-73 25 4 3-2 5" fill="none" stroke="#1F4FE0" strokeWidth="1.5" />
    <rect x="298" y="134" width="82" height="23" rx="11.5" fill="#FFFFFF" stroke="#DDE3EA" />
    <circle cx="311" cy="145.5" r="4" fill="#D97706" />
    <path d="M321 146h2m4-4v8m4-11v14m4-10v7m4-5v3m5-8v13m5-10v7m4-5v3" fill="none" stroke="#1F4FE0" strokeWidth="1.7" strokeLinecap="round" />
    <text x="367" y="149" fill="#5B6B7C" fontSize="6" fontFamily="sans-serif">VOICE + PHOTO</text>
  </Base>
);

const Team = () => (
  <Base id="city-team">
    <path d="m42 173 171-99 190 98-170 99Z" fill="#E6EBF2" stroke="#DDE3EA" />
    <path d="m42 173 191 98v13L42 186Z" fill="#D4DCE7" />
    <path d="m233 271 170-99v13l-170 99Z" fill="#C3CEDB" />
    <path d="m76 172 137-79 156 80-137 80Z" fill="#F5F7FA" stroke="#DDE3EA" />
    <path d="m111 159 107-62 125 64-107 62Z" fill="#D9E1EC" stroke="#C3CEDB" />
    <path d="m125 151 92-53 106 54-92 53Z" fill="url(#city-team-top)" stroke="#CDD6E2" />
    <path d="m151 141 65-38 77 39-65 38Z" fill="#EAF0FA" stroke="#B8C6DC" />
    <path d="m164 137 51-30 61 31-51 30Z" fill="#FFFFFF" stroke="#C8D5E6" />
    <path d="m172 135 42-25 51 26-42 25Z" fill="#E6EDFA" stroke="#AFC0DF" />
    <path d="m184 132 28-16 34 17-28 17Z" fill="#FFFFFF" stroke="#CAD5E4" />
    <path d="m191 128 24-14 27 14-24 14Z" fill="#DDE8FF" stroke="#1F4FE0" strokeWidth="1.2" />
    <path d="m199 127 17-10 19 10-17 10Z" fill="#FFFFFF" stroke="#1F4FE0" strokeDasharray="2 2" />
    <path d="m203 127 10-6 11 6-10 6Z" fill="#C8D8FF" />
    <circle cx="249" cy="130" r="20" fill="#FFFFFF" stroke="#B8C7E5" />
    <circle cx="249" cy="130" r="15" fill="#1F4FE0" />
    <path d="m242 130 5 5 10-11" fill="none" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
    <path d="m214 168-57 33m59-32 4 35m-4-35 64 34" fill="none" stroke="#9BB0E4" strokeWidth="2" />
    <path d="m157 201-23 13m23-13 2 18m119-18 25 13m-25-13-2 18m-58-16-1 21" fill="none" stroke="#1F4FE0" strokeWidth="1.5" strokeDasharray="3 3" className="workflow-route" />
    <circle cx="134" cy="214" r="13" fill="#FFFFFF" stroke="#DDE3EA" /><circle cx="134" cy="214" r="5" fill="#D97706" />
    <circle cx="280" cy="214" r="13" fill="#FFFFFF" stroke="#DDE3EA" /><circle cx="280" cy="214" r="5" fill="#1E9E6A" />
    <circle cx="216" cy="226" r="13" fill="#FFFFFF" stroke="#DDE3EA" /><circle cx="216" cy="226" r="5" fill="#1F4FE0" />
    <rect x="109" y="232" width="52" height="13" rx="6.5" fill="#FFFFFF" stroke="#DDE3EA" /><text x="135" y="241" textAnchor="middle" fill="#59677A" fontSize="6" fontFamily="sans-serif">ROADS</text>
    <rect x="253" y="232" width="57" height="13" rx="6.5" fill="#FFFFFF" stroke="#DDE3EA" /><text x="281" y="241" textAnchor="middle" fill="#59677A" fontSize="6" fontFamily="sans-serif">SANITATION</text>
    <rect x="190" y="247" width="53" height="13" rx="6.5" fill="#FFFFFF" stroke="#DDE3EA" /><text x="216" y="256" textAnchor="middle" fill="#59677A" fontSize="6" fontFamily="sans-serif">ELECTRICAL</text>
    <circle cx="156" cy="192" r="4" fill="#1F4FE0" className="workflow-pulse" />
  </Base>
);

const Crew = () => (
  <Base id="field-crew">
    <path d="m40 173 173-99 190 98-171 99Z" fill="#E1E9E3" stroke="#D2DED5" />
    <path d="m40 173 192 98v13L40 186Z" fill="#CBD8CE" />
    <path d="m232 271 171-99v13l-171 99Z" fill="#B8C9BD" />
    <path d="m65 169 148-85 164 84-148 85Z" fill="#F5F7FA" stroke="#DDE3EA" />
    <path d="m107 159 106-61 125 64-106 61Z" fill="url(#field-crew-road)" />
    <path d="m107 159 106-61v10l-106 61Z" fill="#354356" />
    <path d="m213 98 125 64v10l-125-64Z" fill="#29384A" />
    <path d="m164 126 8-5 54 28-8 5Zm-24 14 8-5 54 28-8 5Zm-24 14 8-5 54 28-8 5Zm82 2 8-5 54 28-8 5Zm-24 14 8-5 54 28-8 5Z" fill="#F8FAFC" opacity=".92" />
    <path d="m153 183 82-47 59 30-82 47Z" fill="#1E9E6A" opacity=".56" />
    <path d="m153 183 82-47 59 30-82 47Z" fill="none" stroke="#6BD5A9" strokeWidth="1.5" className="workflow-scan" />
    <path d="m136 190 103-59 75 38-103 59Z" fill="#85E0B7" opacity=".17" className="workflow-laser" />
    <path d="m162 174 12-7m90 45 12-7m-112-23v-9m99 51v-9" stroke="#1E9E6A" strokeWidth="2" strokeLinecap="round" />
    <path d="m85 170 13-8 18 9-13 8Zm242 69 13-8 18 9-13 8Z" fill="#FFFFFF" stroke="#CBD5E1" />
    <path d="m97 159 13-7 5 19-13 7Zm242 70 13-7 5 19-13 7Z" fill="#D97706" stroke="#BA6503" />
    <path d="m100 162 5-3 2 8-5 3Zm242 70 5-3 2 8-5 3Z" fill="#FFFFFF" />
    <path d="m269 111 42 22v29l-42-22Z" fill="#DDE7F3" stroke="#AEBCCC" />
    <path d="m274 115 27 14v17l-27-14Z" fill="#314258" />
    <path d="m263 138 50 26-10 18-50-26Z" fill="#1F4FE0" />
    <path d="m253 156 50 26v15l-50-26Z" fill="#173AA8" />
    <path d="m303 182 10-18v15l-10 18Z" fill="#112E83" />
    <circle cx="269" cy="191" r="8" fill="#26364A" /><circle cx="300" cy="207" r="8" fill="#26364A" />
    <circle cx="269" cy="191" r="3" fill="#DDE3EA" /><circle cx="300" cy="207" r="3" fill="#DDE3EA" />
    <path d="m285 111 8-16 16 9" fill="none" stroke="#D97706" strokeWidth="3" strokeLinecap="round" />
    <path d="m329 115 4-7m-7 3 7 4" stroke="#D97706" strokeWidth="1.5" />
    <circle cx="341" cy="124" r="12" fill="#FFFFFF" stroke="#A9DCC5" /><circle cx="341" cy="124" r="8" fill="#1E9E6A" />
    <path d="m337 124 3 3 5-6" fill="none" stroke="#FFFFFF" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    <path d="m341 136-32 43" stroke="#1E9E6A" strokeWidth="1.3" strokeDasharray="3 3" />
  </Base>
);

export const WorkflowRoleDioramas3D: React.FC<Props> = ({ role }) => {
  if (role === 'resident') return <Resident />;
  if (role === 'city-team') return <Team />;
  return <Crew />;
};
