import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Heart, Volume2, VolumeX } from 'lucide-react';

export function useDoubleTap(onDoubleTap, onSingleTap) {
  const last = useRef(0);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  return () => {
    const now = Date.now();
    clearTimeout(timer.current);
    if (now - last.current < 280) {
      last.current = 0;
      onDoubleTap();
    } else {
      last.current = now;
      if (onSingleTap) timer.current = setTimeout(onSingleTap, 290);
    }
  };
}

export function HeartBurst({ burst }) {
  if (!burst) return null;
  return (
    <span key={burst} className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
      <Heart size={110} className="animate-heart fill-white text-white drop-shadow-2xl" />
    </span>
  );
}

// Plays only while on screen.
export function AutoVideo({ src, className, muted, paused = false }) {
  const ref = useRef(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.intersectionRatio > 0.6), { threshold: [0, 0.6, 1] });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const video = ref.current;
    if (visible && !paused) video.play().catch(() => {});
    else video.pause();
  }, [visible, paused]);

  return <video ref={ref} src={src} muted={muted} loop playsInline preload="metadata" className={className} />;
}

export default function PostMedia({ media, alt, onDoubleTap }) {
  const [index, setIndex] = useState(0);
  const [muted, setMuted] = useState(true);
  const [burst, setBurst] = useState(0);
  const track = useRef(null);
  const tap = useDoubleTap(() => {
    setBurst(Date.now());
    onDoubleTap();
  });

  const go = (next) => track.current.scrollTo({ left: next * track.current.clientWidth, behavior: 'smooth' });
  const many = media.length > 1;

  return (
    <div className="group relative select-none bg-black sm:overflow-hidden sm:rounded-md sm:ring-1 sm:ring-ink-line">
      <div
        ref={track}
        onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto"
      >
        {media.map((item, i) => (
          <div key={item.url} onClick={tap} className="flex aspect-[4/5] max-h-[75dvh] w-full shrink-0 snap-center items-center justify-center">
            {item.type === 'video' ? (
              <AutoVideo src={item.url} muted={muted} className="h-full w-full object-cover" />
            ) : (
              <img src={item.url} alt={alt} loading={i ? 'lazy' : 'eager'} draggable="false" className="h-full w-full object-cover" />
            )}
          </div>
        ))}
      </div>
      <HeartBurst burst={burst} />

      {media[index]?.type === 'video' && (
        <button type="button" onClick={() => setMuted((v) => !v)} className="absolute bottom-3 right-3 z-20 rounded-full bg-black/60 p-2 text-white" aria-label={muted ? 'Unmute' : 'Mute'}>
          {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
        </button>
      )}
      {many && (
        <>
          <span className="absolute right-3 top-3 rounded-full bg-black/60 px-2.5 py-1 text-xs font-semibold text-white">{index + 1}/{media.length}</span>
          {index > 0 && (
            <button type="button" onClick={() => go(index - 1)} className="absolute left-2 top-1/2 hidden -translate-y-1/2 rounded-full bg-white/80 p-1.5 text-black shadow sm:block" aria-label="Previous">
              <ChevronLeft size={18} />
            </button>
          )}
          {index < media.length - 1 && (
            <button type="button" onClick={() => go(index + 1)} className="absolute right-2 top-1/2 hidden -translate-y-1/2 rounded-full bg-white/80 p-1.5 text-black shadow sm:block" aria-label="Next">
              <ChevronRight size={18} />
            </button>
          )}
        </>
      )}
    </div>
  );
}
