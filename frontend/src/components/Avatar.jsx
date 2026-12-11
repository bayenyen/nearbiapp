import React, { useState } from 'react';

const SIZES = {
  xs: 'h-6 w-6 text-[10px]',
  sm: 'h-8 w-8 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-16 w-16 text-lg',
  xl: 'h-20 w-20 text-2xl sm:h-36 sm:w-36 sm:text-4xl',
};

// ring: 'story' (unseen, gradient) | 'seen' (grey) | undefined
export default function Avatar({ src, alt = '', size = 'md', online = false, ring, className = '' }) {
  const [broken, setBroken] = useState(null);
  const showImage = src && broken !== src;
  const inner = (
    <div className={`flex h-full w-full items-center justify-center overflow-hidden rounded-full bg-ink-line ${ring ? 'border-2 border-ink' : ''}`}>
      {showImage ? (
        <img src={src} alt={alt} referrerPolicy="no-referrer" onError={() => setBroken(src)} className="h-full w-full object-cover" />
      ) : (
        <span className="font-bold text-slate-faint">{alt?.[0]?.toUpperCase() || '?'}</span>
      )}
    </div>
  );

  return (
    <div className={`relative shrink-0 ${SIZES[size] || SIZES.md} ${className}`}>
      {ring ? (
        <div className={`h-full w-full rounded-full p-[2px] ${ring === 'story' ? 'bg-brand' : 'bg-ink-line'}`}>{inner}</div>
      ) : (
        inner
      )}
      {online && <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-ink bg-emerald-500" aria-label="Online" />}
    </div>
  );
}
