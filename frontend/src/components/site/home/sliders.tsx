'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { fileSrcSet, fileUrl } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { Card, DefaultAvatar, FitImage } from '../cards';
import { Reveal } from '../motion';
import { useSite } from '../site-context';
import { ChairmanCard, useChairmanCard } from '../chairman-card';
import { AboutSlider, useAboutSlides } from '../about-slider';
import { SectionWrap } from './common';

/**
 * Home hero: as wide as the page (edge to edge). The picture fills it (1920x600 is the size to upload); the title, the description and the slide's
 * button (a page chosen in Settings, with its own text) sit at the bottom-start corner. The chairman's word card is no longer on the hero:
 * it sits in the About row under it (see AboutRow).
 */
export function HeroSlider() {
  const { s, loc, img } = useSite();
  const { t, href, dir } = useI18n();
  const slides = [1, 2, 3, 4, 5]
    .map((n) => ({
      image: img('hero', `slide${n}_image`), title: loc('hero', `slide${n}_title`), desc: loc('hero', `slide${n}_description`),
      link: String(s('hero', `slide${n}_link`) ?? '').trim(), button: loc('hero', `slide${n}_button`),
      has: !!(s('hero', `slide${n}_image`) || s('hero', `slide${n}_title_ar`) || s('hero', `slide${n}_title_en`)),
    }))
    .filter((x) => x.has);
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const many = slides.length > 1;
  useEffect(() => {
    if (!many || paused) return;
    const timer = window.setTimeout(() => setI((current) => (current + 1) % slides.length), 6000);
    return () => window.clearTimeout(timer);
  }, [i, many, paused, slides.length]);
  if (!slides.length) return null;
  const cur = slides[Math.min(i, slides.length - 1)];
  const rtl = dir === 'rtl';
  const go = (d: number) => setI((v) => (Math.min(v, slides.length - 1) + d + slides.length) % slides.length);
  const btnCls = 'inline-flex shrink-0 items-center gap-2 rounded-full bg-accent px-5 py-2 text-sm font-bold text-white shadow-lift transition hover:-translate-y-px hover:brightness-110 active:scale-[0.97]';
  const label = cur.button || t('hero.more');
  // plain <img> files (not text glyphs / inline icons), so switching the language never garbles them; the button arrow is mirrored in Arabic
  const arrow = <img src="/icons/arrow-right.svg" alt="" aria-hidden="true" width={16} height={16} draggable={false} className="h-4 w-4 rtl:-scale-x-100" />;
  let button: React.ReactNode = null;
  if (cur.link) {
    if (/^https?:\/\//i.test(cur.link)) button = <a href={cur.link} target="_blank" rel="noopener noreferrer" className={btnCls}>{label}{arrow}</a>;
    else { const [path, hash] = cur.link.split('#'); button = <Link href={`${href(path || '/')}${hash ? `#${hash}` : ''}`} className={btnCls}>{label}{arrow}</Link>; }
  }
  return (
    <section id="sec-hero" className="w-full" aria-roledescription="carousel">
      <div onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} className="relative h-[240px] w-full overflow-hidden bg-secondary/5 sm:h-[340px] lg:h-[clamp(380px,31vw,640px)]">
        {slides.map((sl, k) => (
          <div key={k} aria-hidden={k !== i} className={`absolute inset-0 transition-opacity duration-700 ease-in-out ${k === i ? 'opacity-100' : 'pointer-events-none opacity-0'}`}>
            {sl.image
              ? <img src={fileUrl(sl.image, 960)} srcSet={fileSrcSet(sl.image, [480, 640, 960, 1280])} sizes="100vw" alt={sl.title} loading={k === 0 ? 'eager' : 'lazy'} fetchPriority={k === 0 ? 'high' : undefined} decoding="async" draggable={false} className="absolute inset-0 h-full w-full object-cover object-center" />
              : <FitImage src={sl.image} alt={sl.title} />}
          </div>
        ))}
        {/* soft shade at the bottom only, so the text and the dots stay readable while the picture stays whole */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-gradient-to-t from-black/65 via-black/25 to-transparent" aria-hidden="true" />
        {(cur.title || cur.desc || button) && (
          <div key={i} className="hero-in absolute inset-x-0 bottom-0">
           <div className="mx-auto max-w-7xl px-5 pb-11 text-white md:px-8 md:pb-12">
            {cur.title && <h2 className="hero-desc max-w-3xl text-lg font-extrabold leading-snug drop-shadow sm:text-xl md:text-3xl">{cur.title}</h2>}
            {cur.desc && <p className="hero-desc mt-1 line-clamp-2 max-w-2xl text-sm leading-7 text-white/90 drop-shadow md:text-base">{cur.desc}</p>}
            {button && <div className="hero-desc mt-3">{button}</div>}
           </div>
          </div>
        )}
        {many && (
          <>
            {/* the arrows are image files fixed to the physical left / right edge; in Arabic the left one goes forward, in English backward */}
            <HeroArrow side="left" onClick={() => go(rtl ? 1 : -1)} label={rtl ? t('app.next') : t('app.prev')} />
            <HeroArrow side="right" onClick={() => go(rtl ? -1 : 1)} label={rtl ? t('app.prev') : t('app.next')} />
          </>
        )}
        {many && (
          <div className="absolute inset-x-0 bottom-2 z-10 flex items-center justify-center gap-1.5" role="tablist">
            {slides.map((_, k) => (
              <button key={k} type="button" role="tab" aria-selected={k === i} aria-label={`slide ${k + 1}`} onClick={() => setI(k)} className="flex min-h-[24px] min-w-[24px] items-center justify-center p-2">
                <span className={`block h-2 rounded-full shadow transition-all ${k === i ? 'w-6 bg-accent' : 'w-2 bg-white/70 hover:bg-white'}`} />
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/**
 * Home row under the hero: the About slider (3/4 of the row: text slides written in Settings -> Home page -> About) next to the chairman's word
 * card (1/4, a plain solid card). One of the two alone takes the whole row; with neither, the section is not shown. It is the home section
 * `about` (order / visibility / title in Settings -> Home page).
 */
export function AboutRow({ code, title }: { code: string; title: string }) {
  const about = useAboutSlides();
  const chairman = useChairmanCard();
  if (!about && !chairman) return null;
  const both = !!about && !!chairman;
  const cards = (
    <Reveal className={`grid items-start gap-5 ${both ? 'lg:grid-cols-4' : ''}`}>
      {about && <div className={both ? 'lg:col-span-3' : ''}><AboutSlider {...about} /></div>}
      {chairman && <div className={both ? 'lg:col-span-1' : 'mx-auto w-full max-w-3xl'}><ChairmanCard data={chairman} layout={both ? 'auto' : 'row'} /></div>}
    </Reveal>
  );
  // without a written slide there is no "About" to title: the chairman's card stands alone, without the section heading
  if (!about) return <section id={`sec-${code}`} className="relative mx-auto max-w-7xl scroll-mt-20 px-4 py-8 md:py-10">{cards}</section>;
  return <SectionWrap code={code} title={title}>{cards}</SectionWrap>;
}

/** Arrow of the home hero: a round button holding an <img> (SVG file from /public/icons), on the physical left / right edge. */
export function HeroArrow({ side, onClick, label }: { side: 'left' | 'right'; onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label}
      className={`absolute top-1/2 z-20 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-black/35 ring-1 ring-white/40 backdrop-blur-sm transition hover:bg-black/60 active:scale-95 md:h-11 md:w-11 ${side === 'left' ? 'left-2 md:left-4' : 'right-2 md:right-4'}`}>
      <img src={side === 'left' ? '/icons/chevron-left.svg' : '/icons/chevron-right.svg'} alt="" aria-hidden="true" width={24} height={24} draggable={false} className="h-5 w-5 md:h-6 md:w-6" />
    </button>
  );
}

/** Round carousel arrow on the physical left / right edge (an SVG, so the browser never mirrors it in RTL). */
export function Arrow({ side, onClick, label, below = false, disabled = false }: { side: 'left' | 'right'; onClick: () => void; label: string; below?: boolean; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={below
        ? 'flex h-11 w-11 items-center justify-center rounded-full bg-primary text-white shadow-card transition hover:bg-primary/85 disabled:cursor-not-allowed disabled:opacity-40'
        : `absolute top-[28%] z-10 md:top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-secondary/60 text-white ring-1 ring-accent/50 transition hover:bg-secondary/85 disabled:cursor-not-allowed disabled:opacity-40 ${side === 'left' ? 'left-3' : 'right-3'}`}
    >
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={side === 'left' ? 'm15 18-6-6 6-6' : 'm9 18 6-6-6-6'} />
      </svg>
    </button>
  );
}

/** Latest featured news (max 5), one at a time: auto-advances, pauses on hover, arrows + dots. */
export function FeaturedCarousel({ items }: { items: Card[] }) {
  const { href, dir, t } = useI18n();
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const n = items.length;
  useEffect(() => {
    if (n < 2 || paused) return;
    const id = setInterval(() => setI((v) => (v + 1) % n), 5000);
    return () => clearInterval(id);
  }, [n, paused]);
  useEffect(() => { if (i >= n) setI(0); }, [i, n]);
  if (!n) return null;
  const go = (d: number) => setI((v) => (v + d + n) % n);
  const rtl = dir === 'rtl';
  return (
    <div
      className="relative h-60 overflow-hidden rounded-3xl bg-secondary shadow-lift ring-2 ring-accent/60 md:h-80"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      role="region"
      aria-roledescription="carousel"
    >
      {items.map((x, k) => (
        <Link
          key={x.id}
          href={href(`/news/${x.id}`)}
          aria-hidden={k !== i}
          tabIndex={k === i ? 0 : -1}
          className={`absolute inset-0 block transition-opacity duration-700 ${k === i ? 'opacity-100' : 'pointer-events-none opacity-0'}`}
        >
          <FitImage src={x.images[0]} alt={x.title} />
          <div className="absolute inset-0 bg-gradient-to-t from-secondary/90 via-secondary/25 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-5 pb-10 text-white md:p-8 md:pb-12">
            <span className="rounded-full bg-accent px-3 py-1 text-xs font-bold text-secondary">{x.mainCategory}</span>
            <h3 className="mt-2 line-clamp-2 max-w-3xl pb-1.5 text-lg font-bold leading-[1.7] md:text-2xl md:leading-[1.6]">{x.title}</h3>
            {x.subject && <p className="mt-1 line-clamp-1 max-w-2xl text-xs text-gray-200 md:text-sm">{x.subject}</p>}
          </div>
        </Link>
      ))}
      {n > 1 && (
        <>
          {/* left/right are physical: in Arabic the left arrow goes forward, in English backward */}
          <Arrow side="left" onClick={() => go(rtl ? 1 : -1)} label={rtl ? t('app.next') : t('app.prev')} />
          <Arrow side="right" onClick={() => go(rtl ? -1 : 1)} label={rtl ? t('app.prev') : t('app.next')} />
          <div className="absolute inset-x-0 bottom-3 z-10 flex justify-center gap-2" dir={dir}>
            {items.map((x, k) => <button key={x.id} type="button" onClick={() => setI(k)} aria-label={`${k + 1} / ${n}`} className={`h-2.5 rounded-full transition-all ${k === i ? 'w-7 bg-white' : 'w-2.5 bg-white/50'}`} />)}
          </div>
        </>
      )}
    </div>
  );
}

/** Team: up to six random members (picked by the API on every load), with three picture-only cards visible. */
export function TeamSlider({ items }: { items: Card[] }) {
  const { dir, t } = useI18n();
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const viewport = useRef<HTMLDivElement>(null);
  const [viewW, setViewW] = useState(0);
  useEffect(() => {
    const element = viewport.current;
    if (!element) return;
    const measure = () => setViewW(element.getBoundingClientRect().width);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const gap = 16;
  const perView = 3;
  const n = items.length;
  const slides = n > perView;
  const max = Math.max(0, n - perView);
  useEffect(() => { if (i > max) setI(max); }, [i, max]);
  useEffect(() => {
    if (!slides || paused || i >= max) return;
    const id = setInterval(() => setI((v) => Math.min(v + 1, max)), 3000);
    return () => clearInterval(id);
  }, [slides, paused, i, max]);
  if (!n) return null;
  const rtl = dir === 'rtl';
  const size = Math.min(120, Math.max(64, (viewW - (perView - 1) * gap) / perView));
  const frameW = perView * size + (perView - 1) * gap;
  const go = (d: number) => setI((v) => Math.max(0, Math.min(v + d, max)));
  return (
    <div className="mx-auto w-full max-w-5xl" onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} role="region" aria-roledescription="carousel">
      <div ref={viewport} className="w-full py-1">
        <div className="flex justify-center">
          <div className="overflow-hidden" style={{ width: frameW }}>
            <div className={`flex transition-transform duration-500 ease-in-out ${slides ? '' : 'justify-center'}`} style={{ gap, transform: `translateX(${(rtl ? 1 : -1) * i * (size + gap)}px)` }}>
              {items.map((m) => (
                <div key={m.id} title={m.title} style={{ width: size, height: size }} className="shrink-0 overflow-hidden rounded-full border-2 border-white bg-white shadow-card ring-2 ring-accent/70">
                  {m.images[0] ? <img src={fileUrl(m.images[0])} alt={m.title} loading="lazy" className="h-full w-full rounded-full object-cover" /> : <DefaultAvatar className="h-full w-full rounded-full" />}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      {slides && (
        <div dir="ltr" className="mt-5 flex justify-center gap-4">
          <Arrow below side="left" disabled={rtl ? i === max : i === 0} onClick={() => go(rtl ? 1 : -1)} label={rtl ? t('app.next') : t('app.prev')} />
          <Arrow below side="right" disabled={rtl ? i === 0 : i === max} onClick={() => go(rtl ? -1 : 1)} label={rtl ? t('app.prev') : t('app.next')} />
        </div>
      )}
    </div>
  );
}
