'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { api, onSiteChange, readSnap, writeSnap } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { ProIcon, IconTile } from './pro-icon';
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

const SECONDS = 7;
const chip = 'inline-flex items-center gap-1 rounded-full bg-gray-100 px-2.5 py-1 text-[11px] font-semibold text-gray-600';
const btnMain = 'inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2 text-sm font-bold text-white shadow-card transition hover:-translate-y-px hover:brightness-110';
const btnGhost = 'inline-flex items-center gap-2 rounded-full border border-primary px-5 py-2 text-sm font-bold text-primary transition hover:bg-primary hover:text-white';

/** the price levels of a service as small chips: grade name + amount */
function TierChips({ tiers }: { tiers: PublicService['feeTiers'] }) {
  return (
    <ul className="flex flex-wrap gap-1.5">
      {tiers.map((x, i) => {
        const n = amountValue(x.amount);
        return (
          <li key={`${i}-${x.label}`} className="rounded-lg bg-primary/[0.07] px-2.5 py-1.5 ring-1 ring-primary/10">
            <span className="block text-[10px] font-bold leading-4 text-primary">{x.label}</span>
            {n === null ? <span className="text-xs font-extrabold text-secondary">{x.amount}</span> : <span className="text-sm font-extrabold tabular-nums text-secondary"><bdi dir="ltr">{fmtAmount(n)}</bdi><span className="ms-1 text-[10px] font-semibold text-gray-500">{amountUnit(x.amount)}</span></span>}
          </li>
        );
      })}
    </ul>
  );
}

/**
 * Home slider of the Merchant Service Center, shown next to the medical center. Slide 1 explains the center and opens its page;
 * every other slide is one service (type, name, short description, price or price levels, documents) with a button to its details page.
 * Autoplays (paused on hover / focus, off for people who asked for less motion), arrows, dots and swipe.
 */
export function MerchantServicesSlider({ items }: { items: PublicService[] }) {
  const { lang, t, href } = useI18n();
  const ar = lang === 'ar';
  const count = items.length + 1; // the introduction + one slide per service
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [still, setStill] = useState(false);
  const touch = useRef<number | null>(null);
  useEffect(() => { setStill(window.matchMedia('(prefers-reduced-motion: reduce)').matches); }, []);
  useEffect(() => {
    if (paused || still || count < 2) return;
    const timer = window.setTimeout(() => setI((c) => (c + 1) % count), SECONDS * 1000);
    return () => window.clearTimeout(timer);
  }, [i, paused, still, count]);
  const cur = Math.min(i, count - 1);
  const go = (d: number) => setI((c) => (Math.min(c, count - 1) + d + count) % count);

  // arrows are on fixed sides; in Arabic "next" is on the left (reading goes right to left)
  const arrow = (side: 'left' | 'right') => {
    const next = ar ? side === 'left' : side === 'right';
    return (
      <button type="button" onClick={() => go(next ? 1 : -1)} aria-label={next ? t('med.next') : t('med.prev')}
        className={`absolute top-1/2 z-10 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-secondary/60 text-white ring-1 ring-accent/50 transition hover:bg-secondary/85 md:flex ${side === 'left' ? 'left-2' : 'right-2'}`}>
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={side === 'left' ? 'm15 18-6-6 6-6' : 'm9 18 6-6-6-6'} /></svg>
      </button>
    );
  };
  const more = <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="rtl:rotate-180"><path d="M3 8h10" /><path d="m9 4 4 4-4 4" /></svg>;

  const slides: React.ReactNode[] = [];

  // slide 1: what the center is
  slides.push(
    <div className="flex h-full flex-col justify-center">
      <div className="flex items-center gap-4">
        <IconTile name="store" size={32} className="h-16 w-16 shrink-0 md:h-20 md:w-20" />
        <div className="min-w-0">
          <span className="inline-block rounded-full bg-accent/20 px-3 py-0.5 text-[11px] font-bold text-secondary">{t('ms.intro')}</span>
          <h3 className="mt-1 text-xl font-extrabold leading-snug text-secondary md:text-2xl">{t('os.title')}</h3>
        </div>
      </div>
      <p className="mt-4 text-sm leading-7 text-gray-600">{t('ms.introText')}</p>
      <ul className="mt-4 grid gap-2 sm:grid-cols-3">
        {([['file', 'ms.hl.docs'], ['card', 'ms.hl.fees'], ['clipboard', 'ms.hl.steps']] as const).map(([icon, key]) => (
          <li key={key} className="flex items-center gap-2 rounded-xl bg-primary/[0.06] px-3 py-2.5 text-xs font-bold text-secondary ring-1 ring-primary/10"><span className="text-primary"><ProIcon name={icon} size={16} /></span>{t(key)}</li>
        ))}
      </ul>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Link href={href('/one-stop')} className={btnMain}>{t('ms.browse')}{more}</Link>
        <span className="text-xs font-semibold text-gray-500"><bdi dir="ltr" className="text-base font-extrabold text-primary">{items.length}</bdi> {t('ms.available')}</span>
      </div>
    </div>,
  );

  // the other slides: one service each
  items.forEach((x) => slides.push(
    <div className="flex h-full flex-col">
      <div className="flex items-start gap-4">
        <IconTile name={KIND_ICON[x.kind] ?? 'pin2'} size={28} className="h-14 w-14 shrink-0 md:h-16 md:w-16" />
        <div className="min-w-0">
          <span className="inline-block rounded-full bg-primary/10 px-2.5 py-0.5 text-[11px] font-semibold text-primary">{t(`svc.kind.${x.kind}`)}</span>
          <h3 className="mt-1 text-lg font-extrabold leading-snug text-secondary md:text-xl">{x.name}</h3>
        </div>
      </div>
      {x.description && <p className="mt-3 line-clamp-3 text-sm leading-7 text-gray-600">{x.description}</p>}
      {(x.feeTiers.length > 0 || x.fee) && (
        <div className="mt-4">
          {x.feeTiers.length > 0
            ? <><div className="mb-1.5 text-[11px] font-bold text-gray-500">{t('svc.tiers')}</div><TierChips tiers={x.feeTiers} /></>
            : <div className="rounded-xl bg-primary/[0.06] px-3.5 py-3 ring-1 ring-primary/10"><PriceTag s={x} /></div>}
        </div>
      )}
      <ul className="mt-3 flex flex-wrap gap-1.5">
        {x.documents.length > 0 && <li className={chip}><ProIcon name="file" size={12} />{x.documents.length} {t(x.documents.length === 1 ? 'svc.docOne' : 'svc.docMany')}</li>}
        {x.duration && <li className={chip}><ProIcon name="clock" size={12} />{x.duration}</li>}
        {x.notes.length > 0 && <li className={`${chip} !bg-amber-100 !text-amber-800`}><ProIcon name="alert" size={12} />{t('svc.hasNotes')}</li>}
      </ul>
      <div className="mt-auto flex flex-wrap items-center gap-3 pt-5">
        <Link href={href(`/services/${x.id}`)} className={btnMain}>{t('ms.viewDetails')}{more}</Link>
        <Link href={href('/one-stop')} className={btnGhost}>{t('ms.allServices')}</Link>
      </div>
    </div>,
  ));

  return (
    <div
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => setPaused(true)} onBlur={() => setPaused(false)}
      onTouchStart={(e) => { touch.current = e.touches[0].clientX; }}
      onTouchEnd={(e) => {
        if (touch.current === null) return;
        const dx = e.changedTouches[0].clientX - touch.current;
        touch.current = null;
        if (Math.abs(dx) > 40) go((dx < 0) !== ar ? 1 : -1); // swipe towards the reading direction = next
      }}
      aria-roledescription="carousel" aria-label={t('os.title')} className="flex h-full flex-col"
    >
      <div className="relative flex-1 overflow-hidden rounded-2xl bg-white p-5 shadow-card ring-1 ring-line md:px-12 md:py-6">
        <span className="pointer-events-none absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-primary via-accent to-primary" aria-hidden="true" />
        <span className="pointer-events-none absolute -end-10 -top-10 h-36 w-36 rounded-full bg-primary/[0.07]" aria-hidden="true" />
        {/* every slide sits in the same grid cell, so the box keeps the height of the tallest one and nothing jumps */}
        <div className="relative grid min-h-[260px]">
          {slides.map((sl, k) => (
            <div key={k} aria-hidden={k !== cur} {...(k !== cur ? { inert: true } : {})} role="group" aria-roledescription="slide" aria-label={`${k + 1} / ${count}`} className={`col-start-1 row-start-1 transition-opacity duration-500 ${k === cur ? 'opacity-100' : 'invisible opacity-0'}`}>{sl}</div>
          ))}
        </div>
        {count > 1 && <>{arrow('left')}{arrow('right')}</>}
      </div>
      {count > 1 && (
        <div className="mt-3 flex items-center justify-center gap-1.5" role="tablist">
          {count <= 10
            ? slides.map((_, k) => (
              <button key={k} type="button" role="tab" aria-selected={k === cur} aria-label={`${k + 1} / ${count}`} onClick={() => setI(k)} className="py-2">
                <span className={`block h-2 rounded-full transition-all ${k === cur ? 'w-6 bg-accent' : 'w-2 bg-primary/30 hover:bg-primary/60'}`} />
              </button>
            ))
            : <span className="py-1 text-xs font-bold text-gray-500" dir="ltr">{cur + 1} / {count}</span>}
        </div>
      )}
    </div>
  );
}
