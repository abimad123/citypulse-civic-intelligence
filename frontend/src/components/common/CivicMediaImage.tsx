import React, { useEffect, useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';

export interface CivicMediaImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  onError?: () => void;
}

export const CivicMediaImage: React.FC<CivicMediaImageProps> = ({ src, alt, className = '', onError }) => {
  const [failed, setFailed] = useState(false);

  useEffect(() => setFailed(false), [src]);

  if (!src || failed) {
    return <div role="img" aria-label={src ? `${alt} unavailable` : `${alt} not provided`} className={`${className} grid place-items-center bg-[#F5F7FA] text-[#7A8999]`}><ImageIcon className="h-5 w-5" aria-hidden="true" /></div>;
  }

  return <img src={src} alt={alt} className={className} onError={() => { setFailed(true); onError?.(); }} />;
};
