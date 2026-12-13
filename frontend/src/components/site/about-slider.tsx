'use client';
import { useEffect, useState } from 'react';
import { useI18n } from '@/lib/i18n';
import { useSite } from './site-context';

export interface AboutSlide { title: string; text: string }
export interface AboutData { slides: AboutSlide[]; autoplay: boolean; seconds: number }

const SLIDES = 5;
const off = (v: unknown) => v === false || v === 'false' || v === 0 || v === '0';

/**
 * The slides of the home "About" slider (Settings -> Home page -> About): up to 5 slides, each a title and a text in the visitor's language
 * (Arabic when the English one is empty). Returns null while the slider is switched off or has no written slide.
 */
export function useAboutSlides(): AboutData | null {
  const { s, loc } = useSite();
  if (off(s('about', 'visible'))) return null;
  const slides: AboutSlide[] = [];
  for (let n = 1; n <= SLIDES; n++) {
    const title = (loc('about', `slide${n}_title`) || String(s('about', `slide${n}_title_ar`) ?? '')).trim();
    const text = (loc('about', `slide${n}_text`) || String(s('about', `slide${n}_text_ar`) ?? '')).trim();
    if (title || text) slides.push({ title, text });
  }
  if (!slides.length) return null;
  const sec = Number(s('about', 'interval_seconds'));
  return { slides, autoplay: !off(s('about', 'autoplay')), seconds: Number.isFinite(sec) && sec >= 3 ? Math.min(sec, 60) : 8 };
}

/**
 * Text slider: a white card, the slides stacked in one grid cell (so the card is as tall as the longest slide and nothing is clipped), a gold bar on
 * the start edge, dots and arrows at the bottom. It turns by itself (unless switched off in Settings) and pauses while the mouse is over it.
 */
export function AboutSlider({ slides, autoplay, seconds }: AboutData) {
  const { t, dir } = useI18n();
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const many = slides.length > 1;
  useEffect(() => {
    if (!many || !autoplay || paused) return;
    const timer = window.setTimeout(() => setI((c) => (c + 1) % slides.length), seconds * 1000);
    return () => window.clearTimeout(timer);
  }, [i, many, autoplay, paused, seconds, slides.length]);
  const cur = Math.min(i, slides.length - 1);
  const go = (d: number) => setI((v) => (Math.min(v, slides.length - 1) + d + slides.length) % slides.length);
  const rtl = dir === 'rtl';
  const arrowCls = 'flex h-9 w-9 items-center justify-center rounded-full bg-secondary ring-1 ring-secondary/20 transition hover:bg-primary active:scale-95';
  return (
    <div
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      className="relative flex h-full min-h-[260px] flex-col overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-line"
      aria-roledescription="carousel"
    >
      <div className="absolute inset-y-0 start-0 w-1.5 bg-gradient-to-b from-accent via-primary to-secondary" aria-hidden="true" />
      <div className="grid flex-1 px-7 py-7 md:px-12 md:py-9">
        {slides.map((sl, k) => (
          <div key={k} aria-hidden={k !== cur} className={`col-start-1 row-start-1 flex flex-col justify-center transition-opacity duration-500 ${k === cur ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>
            {sl.title && <h3 className="text-xl font-extrabold leading-snug text-secondary md:text-2xl">{sl.title}</h3>}
            {sl.title && sl.text && <span className="mt-3 block h-1 w-12 rounded-full bg-accent" aria-hidden="true" />}
            {sl.text && <p className="mt-4 whitespace-pre-line text-sm leading-8 text-gray-700 md:text-base md:leading-9">{sl.text}</p>}
          </div>
        ))}
      </div>
      {many && (
        <div className="flex items-center justify-between gap-3 px-7 pb-5 md:px-12">
          <div className="flex items-center gap-1.5" role="tablist">
            {slides.map((_, k) => (
              <button key={k} type="button" role="tab" aria-selected={k === cur} aria-label={`slide ${k + 1}`} onClick={() => setI(k)} className="py-2">
                <span className={`block h-2 rounded-full transition-all ${k === cur ? 'w-6 bg-accent' : 'w-2 bg-gray-300 hover:bg-gray-400'}`} />
              </button>
            ))}
          </div>
          {/* physical left / right buttons, as in the hero: in Arabic the left one goes forward, in English backward */}
          <div className="flex items-center gap-2" dir="ltr">
            <button type="button" onClick={() => go(rtl ? 1 : -1)} aria-label={rtl ? t('app.next') : t('app.prev')} title={rtl ? t('app.next') : t('app.prev')} className={arrowCls}>
              <img src="/icons/chevron-left.svg" alt="" aria-hidden="true" width={24} height={24} draggable={false} className="h-5 w-5" />
            </button>
            <button type="button" onClick={() => go(rtl ? -1 : 1)} aria-label={rtl ? t('app.prev') : t('app.next')} title={rtl ? t('app.prev') : t('app.next')} className={arrowCls}>
              <img src="/icons/chevron-right.svg" alt="" aria-hidden="true" width={24} height={24} draggable={false} className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
