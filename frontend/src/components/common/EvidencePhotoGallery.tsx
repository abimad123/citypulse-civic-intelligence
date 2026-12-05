import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { CivicMediaImage } from './CivicMediaImage';

export interface EvidencePhotoGalleryProps {
  images: string[];
  altPrefix?: string;
  overlay?: React.ReactNode;
}

export const EvidencePhotoGallery: React.FC<EvidencePhotoGalleryProps> = ({
  images,
  altPrefix = 'Evidence photo',
  overlay,
}) => {
  const imageKey = images.filter((url) => Boolean(url) && !url.includes('key=***')).slice(0, 5).join('\u0000');
  const list = useMemo(() => imageKey ? imageKey.split('\u0000') : [], [imageKey]);

  const [activeIdx, setActiveIdx] = useState(0);
  const [failedUrls, setFailedUrls] = useState<Record<number, boolean>>({});

  useEffect(() => {
    setActiveIdx(0);
    setFailedUrls({});
  }, [imageKey]);

  const safeIdx = activeIdx < list.length ? activeIdx : 0;
  const activeSrc = failedUrls[safeIdx] ? '' : list[safeIdx];

  const handlePrev = () => {
    setActiveIdx((prev) => (prev - 1 + list.length) % list.length);
  };

  const handleNext = () => {
    setActiveIdx((prev) => (prev + 1) % list.length);
  };

  return (
    <div>
      <div className="relative aspect-[16/10] w-full rounded-xl border border-[#DDE3EA] bg-[#F5F7FA] overflow-hidden">
        <CivicMediaImage
          key={`${safeIdx}-${activeSrc}`}
          src={activeSrc}
          alt={`${altPrefix} ${safeIdx + 1}`}
          onError={() => setFailedUrls((prev) => ({ ...prev, [safeIdx]: true }))}
          className="w-full h-full object-cover transition-opacity duration-200"
        />

        {overlay}

        {list.length > 1 && (
          <>
            <span className="absolute top-3 right-3 z-20 rounded-full bg-[#0F1B2A]/80 px-2.5 py-1 font-mono text-xs font-semibold text-white tabular-nums">
              {safeIdx + 1} / {list.length}
            </span>

            <button
              type="button"
              onClick={handlePrev}
              aria-label="Previous photo"
              className="absolute left-3 top-1/2 -translate-y-1/2 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 border border-[#DDE3EA] text-[#0F1B2A] hover:bg-white transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" strokeWidth={1.75} />
            </button>

            <button
              type="button"
              onClick={handleNext}
              aria-label="Next photo"
              className="absolute right-3 top-1/2 -translate-y-1/2 z-20 flex h-9 w-9 items-center justify-center rounded-full bg-white/90 border border-[#DDE3EA] text-[#0F1B2A] hover:bg-white transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </>
        )}
      </div>

      {list.length > 1 && (
        <div className="grid grid-cols-5 gap-2 mt-2.5">
          {list.map((url, idx) => {
            const isSelected = idx === safeIdx;
            const thumbSrc = failedUrls[idx] ? '' : url;
            return (
              <button
                key={`${url}-${idx}`}
                type="button"
                onClick={() => setActiveIdx(idx)}
                className={`relative aspect-[16/10] rounded-lg border overflow-hidden bg-[#F5F7FA] cursor-pointer transition-all ${
                  isSelected
                    ? 'ring-2 ring-[#1F4FE0] border-[#1F4FE0]'
                    : 'border-[#DDE3EA] opacity-80 hover:opacity-100'
                }`}
              >
                <CivicMediaImage
                  src={thumbSrc}
                  alt={`${altPrefix} thumbnail ${idx + 1}`}
                  onError={() => setFailedUrls((prev) => ({ ...prev, [idx]: true }))}
                  className="w-full h-full object-cover"
                />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
