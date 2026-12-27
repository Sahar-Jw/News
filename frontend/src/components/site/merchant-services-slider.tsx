'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { api, fileUrl, onSiteChange, readSnap, writeSnap } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { useSite } from './site-context';
import { ProIcon } from './pro-icon';
import { PriceTag } from './service-ui';
import { KIND_ICON, PublicService, amountUnit, amountValue, fmtAmount } from './services-shared';

/** The active services of the Merchant Service Center (same list the center's page uses). `null` while the first load is running. */
export function useMerchantServices() {
  const { lang } = useI18n();
  const [items, setItems] = useState<PublicService[] | null>(null);
  useEffect(() => {
    let alive = true;
    const key = `os-services:${lang}`;
    const snap = readSnap<PublicService[]>(key);
    if (snap) setItems(snap);
    const load = () => api<PublicService[]>('/public/services', { params: { lang }, cache: 'no-store' })
      .then((r) => { if (!alive) return; setItems(r); writeSnap(key, r); })
      .catch(() => { if (alive) setItems((c) => c ?? []); });
    load();
    const off = onSiteChange(load);
    return () => { alive = false; off(); };
  }, [lang]);
  return items;
}

const DEFAULT_SECONDS = 7;
const CUSTOM_SLIDES = 4;
const off = (v: unknown) => v === false || v === 'false' || v === 0 || v === '0';

export interface MerchantCustomSlide { title: string; text: string; image: string; link: string; button: string }
export interface MerchantSliderData {
  services: PublicService[];
  /** the introduction slide (null = switched off in Settings) */
  intro: { badge: string; title: string; text: string; button: string; image: string } | null;
  /** the slides the admin wrote by hand (Settings -> Services & appointments -> Home slider) */
  custom: MerchantCustomSlide[];
  autoplay: boolean;
  seconds: number;
}

/**
 * Everything the home slider of the Merchant Service Center shows, from the settings of Settings -> Services & appointments -> Home slider
 * (switch, autoplay, seconds, introduction slide, extra slides, one slide per service on / off) plus the active services.
 * Returns null while loading, when the slider is switched off, or when there is nothing to show (no service and no extra slide).
 */
export function useMerchantSlider(): MerchantSliderData | null {
  const { t } = useI18n();
  const { s, loc, img } = useSite();
  const items = useMerchantServices();
  if (!items || off(s('one_stop', 'slider_visible'))) return null;
  const services = off(s('one_stop', 'slider_show_services')) ? [] : items;
  const custom: MerchantCustomSlide[] = [];
  for (let n = 1; n <= CUSTOM_SLIDES; n++) {
    const pick = (k: string) => (loc('one_stop', `slider_slide${n}_${k}`) || String(s('one_stop', `slider_slide${n}_${k}_ar`) ?? '')).trim();
    const slide = { title: pick('title'), text: pick('text'), image: String(img('one_stop', `slider_slide${n}_image`) ?? ''), link: String(s('one_stop', `slider_slide${n}_link`) ?? '').trim(), button: pick('button') };
    if (slide.title || slide.text || slide.image) custom.push(slide);
  }
  // the center's own slides need a service or an extra slide to be worth a place on the home page
  if (items.length === 0 && custom.length === 0) return null;
  const introOn = !off(s('one_stop', 'slider_intro_visible'));
  const text = (k: string, fallback: string) => (loc('one_stop', `slider_intro_${k}`) || String(s('one_stop', `slider_intro_${k}_ar`) ?? '')).trim() || fallback;
  const intro = introOn ? { badge: text('badge', t('ms.intro')), title: text('title', t('os.title')), text: text('text', t('ms.introText')), button: text('button', t('ms.browse')), image: String(img('one_stop', 'slider_intro_image') ?? '') } : null;
  if (!intro && services.length === 0 && custom.length === 0) return null;
  const sec = Number(s('one_stop', 'slider_interval_seconds'));
  return { services, intro, custom, autoplay: !off(s('one_stop', 'slider_autoplay')), seconds: Number.isFinite(sec) && sec >= 3 ? Math.min(sec, 60) : DEFAULT_SECONDS };
}
const btnMain = 'inline-flex items-center gap-2 rounded-lg bg-accent px-4 py-2 text-sm font-bold text-white transition hover:brightness-110';
const btnGhost = 'inline-flex items-center gap-2 rounded-lg px-2 py-2 text-sm font-bold text-white underline-offset-4 hover:underline';
const chip = 'inline-flex items-center gap-1 rounded-md bg-white/10 px-2 py-1 text-[11px] font-semibold text-white/90';

/** the price levels as a ledger: grade name, dotted leader, amount */
function TierLedger({ tiers }: { tiers: PublicService['feeTiers'] }) {
  return (
    <ul className="rounded-xl bg-white px-3.5 py-1.5 text-secondary">
      {tiers.map((x, i) => {
        const n = amountValue(x.amount);
        return (
          <li key={`${i}-${x.label}`} className="flex items-baseline gap-2 py-1">
            <span className="text-xs font-bold">{x.label}</span>
            <span className="min-w-4 flex-1 border-b-2 border-dotted border-primary/30" aria-hidden="true" />
            {n === null ? <span className="text-xs font-extrabold">{x.amount}</span> : <span className="text-sm font-extrabold tabular-nums text-primary"><bdi dir="ltr">{fmtAmount(n)}</bdi><span className="ms-1 text-[10px] font-semibold text-gray-500">{amountUnit(x.amount)}</span></span>}
          </li>
        );
      })}
    </ul>
  );
}

/** a button link: a page of this site stays in the tab, a full address opens in a new one */
function SlideLink({ to, className, children }: { to: string; className: string; children: React.ReactNode }) {
  const { href } = useI18n();
  return /^https?:/i.test(to)
    ? <a href={to} target="_blank" rel="noopener noreferrer" className={className}>{children}</a>
    : <Link href={href(to.startsWith('/') ? to : `/${to}`)} className={className}>{children}</Link>;
}

function ServicePictureSlider({ images, title, previous, next }: { images: string[]; title: string; previous: string; next: string }) {
  const [index, setIndex] = useState(0);
  if (!images.length) return null;
  const current = Math.min(index, images.length - 1);
  const move = (delta: number) => setIndex((value) => (value + delta + images.length) % images.length);
  return (
    <div className="overflow-hidden rounded-2xl bg-white/10 p-2 ring-1 ring-white/15">
      <div className="relative flex aspect-[16/10] items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-white via-white/90 to-accent/20">
        <img src={fileUrl(images[current], 800)} alt={title} loading="lazy" decoding="async" draggable={false} className="h-full w-full object-contain p-2" />
        {images.length > 1 && <>
          <button type="button" onClick={() => move(-1)} aria-label={previous} className="absolute start-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-secondary/80 text-white shadow transition hover:bg-secondary">
            <span aria-hidden="true">‹</span>
          </button>
          <button type="button" onClick={() => move(1)} aria-label={next} className="absolute end-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-secondary/80 text-white shadow transition hover:bg-secondary">
            <span aria-hidden="true">›</span>
          </button>
        </>}
      </div>
      {images.length > 1 && (
        <div className="mt-2 flex items-center justify-between gap-2 px-1">
          <span className="text-xs font-semibold tabular-nums text-white/70" dir="ltr">{current + 1}/{images.length}</span>
          <div className="flex flex-wrap justify-end gap-1.5" role="tablist" aria-label={title}>
            {images.map((_, n) => <button key={n} type="button" role="tab" aria-selected={n === current} aria-label={`${n + 1} / ${images.length}`} onClick={() => setIndex(n)} className={`h-2.5 w-2.5 rounded-full transition ${n === current ? 'bg-accent' : 'bg-white/40 hover:bg-white/75'}`} />)}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Home slider of the Merchant Service Center: a full-width dark panel with a progress bar at the bottom. All slides share one grid cell,
 * so the panel is as tall as its longest slide: nothing is cut or scrolls, and the page does not jump when the slide changes. Settings: Settings -> Home page -> Merchant center slider; show / hide in Sections & order.
 */
export function MerchantServicesSlider({ services: items, intro, custom, autoplay, seconds }: MerchantSliderData) {
  const { lang, t, href } = useI18n();
  const ar = lang === 'ar';
  const count = (intro ? 1 : 0) + items.length + custom.length;
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [still, setStill] = useState(false);
  const touch = useRef<number | null>(null);
  useEffect(() => { setStill(window.matchMedia('(prefers-reduced-motion: reduce)').matches); }, []);
  useEffect(() => {
    if (paused || still || !autoplay || count < 2) return;
    const timer = window.setTimeout(() => setI((c) => (c + 1) % count), seconds * 1000);
    return () => window.clearTimeout(timer);
  }, [i, paused, still, autoplay, seconds, count]);
  const cur = Math.min(i, count - 1);
  const go = (d: number) => setI((c) => (Math.min(c, count - 1) + d + count) % count);

  const more = <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="rtl:rotate-180"><path d="M3 8h10" /><path d="m9 4 4 4-4 4" /></svg>;

  const slides: React.ReactNode[] = [];

  if (intro) slides.push(
    <div className="flex flex-1 flex-col">
      {intro.image
        ? <img src={fileUrl(intro.image, 400)} alt="" loading="lazy" decoding="async" draggable={false} className="h-20 w-20 rounded-xl bg-white object-contain p-1" />
        : <span className="text-accent"><ProIcon name="store" size={44} /></span>}
      <span className="mt-4 text-xs font-bold text-accent">{intro.badge}</span>
      <h3 className="mt-1 text-2xl font-extrabold leading-snug md:text-3xl">{intro.title}</h3>
      <p className="mt-3 whitespace-pre-line text-sm leading-7 text-white/85">{intro.text}</p>
      <ul className="mt-4 divide-y divide-white/15 border-y border-white/15">
        {([['file', 'ms.hl.docs'], ['card', 'ms.hl.fees'], ['clipboard', 'ms.hl.steps']] as const).map(([icon, key]) => (
          <li key={key} className="flex items-center gap-3 py-2 text-xs font-bold"><span className="text-accent"><ProIcon name={icon} size={16} /></span>{t(key)}</li>
        ))}
      </ul>
      <div className="mt-auto flex flex-wrap items-center gap-3 pt-4">
        <Link href={href('/one-stop')} className={btnMain}>{intro.button}{more}</Link>
        {items.length > 0 && <span className="text-xs font-semibold text-white/70"><bdi dir="ltr" className="text-base font-extrabold text-white">{items.length}</bdi> {t('ms.available')}</span>}
      </div>
    </div>,
  );

  items.forEach((x) => slides.push(
    <div className={`grid flex-1 gap-x-8 ${x.feeTiers.length > 0 || x.fee || x.imageUrl || x.imageUrls?.length ? 'lg:grid-cols-2' : ''}`}>
      <div className="flex flex-col">
      <span className="flex items-center gap-2 text-xs font-bold text-accent"><ProIcon name={KIND_ICON[x.kind] ?? 'pin2'} size={18} />{t(`svc.kind.${x.kind}`)}</span>
      <h3 className="mt-2 text-xl font-extrabold leading-snug md:text-2xl">{x.name}</h3>
      {x.description && <p className="mt-2 text-sm leading-7 text-white/80">{x.description}</p>}
      <ul className="mt-3 flex flex-wrap gap-1.5">
        {x.documents.length > 0 && <li className={chip}><ProIcon name="file" size={12} />{x.documents.length} {t(x.documents.length === 1 ? 'svc.docOne' : 'svc.docMany')}</li>}
        {x.duration && <li className={chip}><ProIcon name="clock" size={12} />{x.duration}</li>}
        {x.notes.length > 0 && <li className={`${chip} !bg-amber-100 !text-amber-900`}><ProIcon name="alert" size={12} />{t('svc.hasNotes')}</li>}
      </ul>
      <div className="mt-auto flex flex-wrap items-center gap-3 pt-4">
        <Link href={href(`/services/${x.id}`)} className={btnMain}>{t('ms.viewDetails')}{more}</Link>
        <Link href={href('/one-stop')} className={btnGhost}>{t('ms.allServices')}</Link>
      </div>
      </div>
      {(x.feeTiers.length > 0 || x.fee || x.imageUrl || x.imageUrls?.length) && (
        <div className="mt-3 lg:mt-0 lg:self-center">
          {(x.imageUrls?.length || x.imageUrl) && <ServicePictureSlider images={x.imageUrls?.length ? x.imageUrls : x.imageUrl ? [x.imageUrl] : []} title={x.name} previous={t('med.prev')} next={t('med.next')} />}
          {(x.feeTiers.length > 0 || x.fee) && (
            <div className="mt-3">
              {x.feeTiers.length > 0
                ? <><div className="mb-1.5 text-xs font-bold text-white/70">{t('svc.tiers')}</div><TierLedger tiers={x.feeTiers} /></>
                : <div className="rounded-xl bg-white px-3.5 py-3"><PriceTag s={x} /></div>}
            </div>
          )}
        </div>
      )}
    </div>,
  ));

  custom.forEach((x) => slides.push(
    <div className="flex flex-1 flex-col">
      {x.image && <img src={fileUrl(x.image, 600)} alt={x.title} loading="lazy" decoding="async" draggable={false} className="mb-4 h-44 w-full shrink-0 rounded-xl bg-white object-contain" />}
      {x.title && <h3 className="text-xl font-extrabold leading-snug md:text-2xl">{x.title}</h3>}
      {x.text && <p className="mt-3 whitespace-pre-line text-sm leading-7 text-white/85">{x.text}</p>}
      {x.link && <div className="mt-auto pt-4"><SlideLink to={x.link} className={btnMain}>{x.button || t('ms.viewDetails')}{more}</SlideLink></div>}
    </div>,
  ));

  const step = (d: 1 | -1) => (
    <button type="button" onClick={() => go(d)} aria-label={d === 1 ? t('med.next') : t('med.prev')} className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-white/30 transition hover:bg-white/15">
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="rtl:rotate-180"><path d={d === 1 ? 'm9 18 6-6-6-6' : 'm15 18-6-6 6-6'} /></svg>
    </button>
  );

  return (
    <div
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}
      onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => {
        if (touch.current === null) return;
        const dx = e.changedTouches[0].clientX - touch.current;
        touch.current = null;
        if (Math.abs(dx) > 40) go((dx < 0) !== ar ? 1 : -1);
      }}
      aria-roledescription="carousel" aria-label={t('os.title')} className="flex flex-col overflow-hidden rounded-2xl bg-secondary text-white shadow-card"
    >
      <div className="relative grid">
        {slides.map((sl, k) => (
          <div key={k} aria-hidden={k !== cur} {...(k !== cur ? { inert: true } : {})} role="group" aria-roledescription="slide" aria-label={`${k + 1} / ${count}`} className={`col-start-1 row-start-1 flex min-w-0 flex-col p-5 md:p-6 ${k === cur ? 'opacity-100 transition-opacity duration-500' : 'invisible opacity-0'}`}>{sl}</div>
        ))}
      </div>
      {count > 1 && (
        <div className="flex items-center gap-3 border-t border-white/15 px-4 py-3">
          {step(-1)}
          <div className="flex flex-1 gap-1">
            {slides.map((_, n) => (
              <button key={n} type="button" aria-label={`${n + 1} / ${count}`} aria-current={n === cur} onClick={() => setI(n)} className="flex-1 py-2"><span className={`block h-1 rounded-full ${n === cur ? 'bg-accent' : 'bg-white/25'}`} /></button>
            ))}
          </div>
          <span className="text-xs font-bold tabular-nums text-white/70" dir="ltr">{cur + 1}/{count}</span>
          {step(1)}
        </div>
      )}
    </div>
  );
}
