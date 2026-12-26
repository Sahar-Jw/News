'use client';
import { useEffect, useState } from 'react';
import { fileUrl } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

export interface WomenHeroData { seconds: number; slides: { id: string; title: string; image: string }[] }

/**
 * The women page hero as a slider. The first slide is the hero card itself (`children`), which sets the slider's dimensions;
 * any added picture slides fill that exact card size without ever making the hero taller or larger than the first card.
 */
export function WomenHeroSlider({ children, hero, className = '' }: { children: React.ReactNode; hero?: WomenHeroData; className?: string }) {
  const { lang } = useI18n();
  const ar = lang === 'ar';
  const slides = hero?.slides ?? [];
  const count = slides.length + 1;
  const [at, setAt] = useState(0);
  const [paused, setPaused] = useState(false);
  const i = Math.min(at, count - 1);

  useEffect(() => {
    if (count < 2 || paused) return;
    const h = setTimeout(() => setAt((i + 1) % count), (hero?.seconds ?? 2) * 1000);
    return () => clearTimeout(h);
  }, [i, count, paused, hero?.seconds]);

  const layer = (n: number) => `[grid-area:1/1] min-w-0 transition-opacity duration-500 ${n === i ? 'opacity-100' : 'invisible opacity-0'}`;
  const arrow = 'absolute top-1/2 z-10 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-black/55 text-xl leading-none text-white transition hover:bg-black/75 md:h-10 md:w-10 md:text-2xl';

  return (
    <div
      className={`relative grid h-full overflow-hidden rounded-3xl bg-secondary text-white shadow-card ${className}`}
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)} onBlurCapture={() => setPaused(false)}
    >
      {/* Slide 1 (hero first card) always defines the container height; extra slides stay inside its exact bounds */}
      <div className={`${layer(0)} flex flex-col justify-center ${count > 1 ? 'px-6 md:px-4' : ''}`}>{children}</div>
      {slides.map((s, n) => (
        <figure key={s.id} className={`${layer(n + 1)} relative h-full min-h-0 overflow-hidden`}>
          <img src={fileUrl(s.image)} alt={s.title} className="absolute inset-0 h-full w-full object-cover object-center" />
          {s.title && <figcaption dir={ar ? 'rtl' : 'ltr'} className="absolute bottom-4 start-4 max-w-[75%] rounded-xl bg-black/65 px-4 py-2 text-sm font-extrabold leading-snug md:text-lg">{s.title}</figcaption>}
        </figure>
      ))}
      {/* "start" is the right side in Arabic and the left side in English; an arrow shows only when there is a slide that way */}
      {i > 0 && <button type="button" aria-label={ar ? 'السابق' : 'Previous'} onClick={() => setAt(i - 1)} className={`${arrow} start-3`}>{ar ? '›' : '‹'}</button>}
      {i < count - 1 && <button type="button" aria-label={ar ? 'التالي' : 'Next'} onClick={() => setAt(i + 1)} className={`${arrow} end-3`}>{ar ? '‹' : '›'}</button>}
    </div>
  );
}
