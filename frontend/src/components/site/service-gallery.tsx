'use client';
import { useEffect, useRef, useState } from 'react';
import { fileUrl } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { FramedPhoto } from './framed-photo';

/** The pictures of one service inside its slide: one large picture and, with more than one, arrows and a strip of thumbnails. */
export function ServiceGallery({ images, title, active, playing, stepSeconds }: { images: string[]; title: string; active: boolean; playing: boolean; stepSeconds: number }) {
  const { t } = useI18n();
  const [index, setIndex] = useState(0);
  const strip = useRef<HTMLDivElement>(null);
  const touch = useRef<number | null>(null);
  const count = images.length;
  const current = Math.min(index, count - 1);
  const move = (delta: number) => setIndex((v) => (v + delta + count) % count);

  // each time the service comes on screen it starts from its first picture
  useEffect(() => { if (active) setIndex(0); }, [active]);
  useEffect(() => {
    if (!active || !playing || count < 2) return;
    const timer = window.setTimeout(() => setIndex((v) => (v + 1) % count), stepSeconds * 1000);
    return () => window.clearTimeout(timer);
  }, [index, active, playing, count, stepSeconds]);
  // keep the chosen thumbnail in view by scrolling the strip only (never the page)
  useEffect(() => {
    const box = strip.current;
    const item = box?.children[current];
    if (!box || !item) return;
    const b = box.getBoundingClientRect(), r = item.getBoundingClientRect();
    box.scrollBy({ left: r.left + r.width / 2 - (b.left + b.width / 2), behavior: 'smooth' });
  }, [current]);

  if (!count) return null;
  const arrow = (delta: 1 | -1) => (
    <button type="button" onClick={() => move(delta)} aria-label={delta === 1 ? t('med.next') : t('med.prev')}
      className={`absolute top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-secondary/75 text-white ring-1 ring-white/30 transition hover:bg-secondary ${delta === 1 ? 'end-2' : 'start-2'}`}>
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="rtl:rotate-180"><path d={delta === 1 ? 'm9 18 6-6-6-6' : 'm15 18-6-6 6-6'} /></svg>
    </button>
  );

  return (
    // a swipe on the pictures turns the pictures, not the whole services slider
    <div
      onTouchStart={(e) => { e.stopPropagation(); touch.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => {
        e.stopPropagation();
        if (touch.current === null || count < 2) return;
        const dx = e.changedTouches[0].clientX - touch.current;
        touch.current = null;
        if (Math.abs(dx) > 40) move((dx < 0) !== (document.documentElement.dir === 'rtl') ? 1 : -1);
      }}
    >
      <div className="relative rounded-2xl bg-white p-1.5">
        <FramedPhoto src={fileUrl(images[current], 960)} alt={count > 1 ? `${title} (${current + 1}/${count})` : title} className="aspect-[16/10] rounded-xl" />
        {count > 1 && <>
          {arrow(-1)}{arrow(1)}
          <span className="absolute bottom-3 end-3 rounded-full bg-secondary/80 px-2.5 py-0.5 text-xs font-bold tabular-nums text-white" dir="ltr">{current + 1}/{count}</span>
        </>}
      </div>
      {count > 1 && (
        <div ref={strip} className="mt-2 flex gap-2 overflow-x-auto p-0.5">
          {images.map((src, n) => (
            <button key={`${src}-${n}`} type="button" aria-label={`${n + 1} / ${count}`} aria-current={n === current} onClick={() => setIndex(n)}
              className={`h-12 w-16 shrink-0 overflow-hidden rounded-lg bg-white ring-2 transition ${n === current ? 'ring-accent' : 'opacity-60 ring-transparent hover:opacity-100'}`}>
              <img src={fileUrl(src, 160)} alt="" loading="lazy" decoding="async" draggable={false} className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
