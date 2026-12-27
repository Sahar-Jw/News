'use client';
import { useEffect, useState } from 'react';
import { fileUrl } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useSite } from './site-context';

export interface AboutSlide { title: string; text: string; image: string }
export interface AboutData { slides: AboutSlide[]; autoplay: boolean; seconds: number }

const SLIDES = 6;
const off = (v: unknown) => v === false || v === 'false' || v === 0 || v === '0';

/**
 * The slides of the home "About" slider (Settings -> Home page -> About): up to 6 slides, each a title, a text and an optional picture in the visitor's language
 * (Arabic when the English one is empty). Returns null while the slider is switched off or has no written slide.
 */
export function useAboutSlides(): AboutData | null {
  const { s, loc, img } = useSite();
  if (off(s('about', 'visible'))) return null;
  const slides: AboutSlide[] = [];
  for (let n = 1; n <= SLIDES; n++) {
    const title = (loc('about', `slide${n}_title`) || String(s('about', `slide${n}_title_ar`) ?? '')).trim();
    const text = (loc('about', `slide${n}_text`) || String(s('about', `slide${n}_text_ar`) ?? '')).trim();
    const image = String(img('about', `slide${n}_image`) ?? '');
    if (title || text || image) slides.push({ title, text, image });
  }
  if (!slides.length) return null;
  const sec = Number(s('about', 'interval_seconds'));
  return { slides, autoplay: !off(s('about', 'autoplay')), seconds: Number.isFinite(sec) && sec >= 3 ? Math.min(sec, 60) : 8 };
}

/**
 * Slider card: every slide is a split layout. The optional picture sits in its own frame on the start side, always shown whole (never cropped, never
 * a background) over a soft tint with a gold offset frame behind it; the text sits on the other side under a big faint slide number. A slide without
 * a picture uses the full width. All slides share one grid cell, so the card is as tall as its longest slide and the page never moves; below, a segmented
 * progress bar (it fills while the slide is on screen), the counter and the arrows. It turns by itself (unless switched off in Settings) and pauses
 * while the mouse is over it.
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
  const pad = (n: number) => String(n).padStart(2, '0');
  const arrowCls = 'flex h-9 w-9 items-center justify-center rounded-full bg-secondary ring-1 ring-secondary/20 transition hover:bg-primary active:scale-95';
  return (
    <div
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}
      className="relative flex min-h-[260px] flex-col overflow-hidden rounded-3xl bg-white shadow-card ring-1 ring-line"
      aria-roledescription="carousel"
    >
      <div className="absolute inset-y-0 start-0 w-1.5 bg-gradient-to-b from-accent via-primary to-secondary" aria-hidden="true" />
      <div className="pointer-events-none absolute -top-24 end-[-4rem] h-64 w-64 rounded-full bg-accent/15 blur-3xl" aria-hidden="true" />
      <div className="pointer-events-none absolute -bottom-24 start-[-3rem] h-56 w-56 rounded-full bg-primary/10 blur-3xl" aria-hidden="true" />
      <div className="relative grid flex-1 grid-cols-1 px-6 py-6 md:px-10 md:py-8">
        {slides.map((sl, k) => (
          <div key={k} aria-hidden={k !== cur} {...(k !== cur ? { inert: true } : {})} className={`col-start-1 row-start-1 flex min-w-0 flex-col items-center gap-6 self-center md:flex-row md:gap-9 ${k === cur ? '' : 'invisible'}`}>
            {sl.image && (
              <div className="relative w-full max-w-sm shrink-0 md:w-[38%] md:max-w-none" style={{ animation: k === cur ? 'about-in .6s ease both' : undefined }}>
                <span className="absolute inset-0 translate-x-2.5 translate-y-2.5 rounded-2xl border-2 border-accent/60 rtl:-translate-x-2.5" aria-hidden="true" />
                <div className="relative flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-2xl bg-primary/5 ring-1 ring-line">
                  <img src={fileUrl(sl.image, 800)} alt={sl.title} loading="lazy" decoding="async" draggable={false} className="h-full w-full object-contain" />
                </div>
              </div>
            )}
            <div className="relative min-w-0 flex-1 self-stretch" style={{ animation: k === cur ? 'about-in .6s .08s ease both' : undefined }}>
              <span className="pointer-events-none absolute -top-3 end-0 select-none text-7xl font-black leading-none text-secondary/[0.06] md:text-8xl" aria-hidden="true" dir="ltr">{pad(k + 1)}</span>
              <div className="relative flex h-full flex-col justify-center">
                {sl.title && <h3 className="text-xl font-extrabold leading-snug text-secondary md:text-2xl">{sl.title}</h3>}
                {sl.title && sl.text && <span className="mt-3 block h-1 w-12 rounded-full bg-accent" aria-hidden="true" />}
                {sl.text && <p className="mt-4 whitespace-pre-line text-sm leading-8 text-gray-700 md:text-base md:leading-9">{sl.text}</p>}
              </div>
            </div>
          </div>
        ))}
      </div>
      {many && (
        <div className="relative flex items-center justify-between gap-4 px-6 pb-5 md:px-10">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <span className="shrink-0 text-xs font-bold tabular-nums text-secondary" dir="ltr">{pad(cur + 1)} <span className="text-gray-400">/ {pad(slides.length)}</span></span>
            <div className="flex min-w-0 max-w-xs flex-1 items-center gap-1.5" role="tablist">
              {slides.map((_, k) => (
                <button key={k} type="button" role="tab" aria-selected={k === cur} aria-label={`slide ${k + 1}`} onClick={() => setI(k)} className="group flex-1 py-2">
                  <span className="relative block h-1.5 overflow-hidden rounded-full bg-gray-200 transition group-hover:bg-gray-300">
                    <span
                      key={k === cur ? `on-${i}` : `off-${k}`}
                      className="absolute inset-0 origin-left rounded-full bg-accent rtl:origin-right"
                      style={k < cur ? { transform: 'scaleX(1)' } : k === cur ? (autoplay && !paused ? { animation: `about-progress ${seconds}s linear forwards` } : { transform: 'scaleX(1)' }) : { transform: 'scaleX(0)' }}
                    />
                  </span>
                </button>
              ))}
            </div>
          </div>
          {/* physical left / right buttons, as in the hero: in Arabic the left one goes forward, in English backward */}
          <div className="flex shrink-0 items-center gap-2" dir="ltr">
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
