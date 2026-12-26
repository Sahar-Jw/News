'use client';
import { useEffect, useState } from 'react';
import { fileUrl } from '@/lib/api';
import { useI18n } from '@/lib/i18n';

export interface WomenHeroData { seconds: number; slides: { id: string; title: string; image: string }[] }

/**
 * The women page hero as a slider. The first slide is the hero itself (`children`); every other slide is a picture filling the card
 * with its title at the bottom right. The card is 2 : 1 from tablet width up, the shape the pictures must have, so they show whole.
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
  const arrow = 'absolute top-1/2 z-10 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-black/55 text-2xl leading-none text-white transition hover:bg-black/75';

  return (
    <div
      className={`relative grid overflow-hidden rounded-3xl bg-secondary text-white shadow-card ${count > 1 ? 'md:aspect-[2/1]' : ''} ${className}`}
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)} onBlurCapture={() => setPaused(false)}
    >
      {/* extra side room so the arrows never cover the logo or the texts */}
      <div className={`${layer(0)} flex flex-col justify-center ${count > 1 ? 'px-8 md:px-6' : ''}`}>{children}</div>
      {slides.map((s, n) => (
        <figure key={s.id} className={`${layer(n + 1)} relative`}>
          <img src={fileUrl(s.image)} alt={s.title} className="absolute inset-0 h-full w-full object-contain" />
          <figcaption dir={ar ? 'rtl' : 'ltr'} className="absolute bottom-4 right-4 max-w-[75%] rounded-xl bg-black/65 px-4 py-2 text-sm font-extrabold leading-snug md:text-lg">{s.title}</figcaption>
        </figure>
      ))}
      {/* "start" is the right side in Arabic and the left side in English; an arrow shows only when there is a slide that way */}
      {i > 0 && <button type="button" aria-label={ar ? 'السابق' : 'Previous'} onClick={() => setAt(i - 1)} className={`${arrow} start-3`}>{ar ? '›' : '‹'}</button>}
      {i < count - 1 && <button type="button" aria-label={ar ? 'التالي' : 'Next'} onClick={() => setAt(i + 1)} className={`${arrow} end-3`}>{ar ? '‹' : '›'}</button>}
    </div>
  );
}
