import React, { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { fetchMediaObjectUrl, isProtectedMediaUrl } from '../../services/api';

export interface CivicMediaImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  onError?: () => void;
}

export const CivicMediaImage: React.FC<CivicMediaImageProps> = ({ src, alt, className = '', onError }) => {
  const [failed, setFailed] = useState(false);
  const [displaySrc, setDisplaySrc] = useState('');
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  useEffect(() => {
    setFailed(false);
    setDisplaySrc('');
    if (!src) return;
    let active = true;
    let objectUrl: string | undefined;
    if (isProtectedMediaUrl(src)) {
      void fetchMediaObjectUrl(src).then((url) => {
        objectUrl = url;
        if (active) setDisplaySrc(url);
        else URL.revokeObjectURL(url);
      }).catch(() => {
        if (active) {
          setFailed(true);
          onErrorRef.current?.();
        }
      });
    } else {
      setDisplaySrc(src);
    }
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [src]);

  if (!src || failed) {
    return <div role="img" aria-label={src ? `${alt} unavailable` : `${alt} not provided`} className={`${className} grid place-items-center bg-[#F5F7FA] text-[#7A8999]`}><ImageIcon className="h-5 w-5" aria-hidden="true" /></div>;
  }

  if (!displaySrc) return <div role="img" aria-label={`${alt} loading`} className={`${className} grid place-items-center bg-[#F5F7FA] text-[#7A8999]`} />;
  return <img src={displaySrc} alt={alt} className={className} onError={() => { setFailed(true); onError?.(); }} />;
};
