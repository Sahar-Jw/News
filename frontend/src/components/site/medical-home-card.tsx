'use client';
import Link from 'next/link';
import { useMemo } from 'react';
import { useI18n } from '@/lib/i18n';
import { useSite } from './site-context';
import { ProIcon } from './pro-icon';

const lines = (v: unknown) => String(v ?? '').split('\n').map((x) => x.trim()).filter(Boolean);

/** Name, logo, description and services of the medical center, from Settings -> Medical center (shared by the home card and the page). */
export function useMedicalInfo() {
  const { s, loc, img } = useSite();
  const { lang } = useI18n();
  const raw = s('medical', 'doctors');
  const name = loc('medical', 'name') || String(s('medical', 'name_ar') ?? '');
  const about = loc('medical', 'about');
  const logo = img('medical', 'logo');
  // the services list from Settings; while it is empty the specialties of the active doctors stand in
  const services = useMemo(() => {
    const own = lines(loc('medical', 'services'));
    if (own.length) return own;
    const ar = lang === 'ar';
    const fromDoctors = (Array.isArray(raw) ? raw : []).filter((d: any) => d && d.active !== false).map((d: any) => String((ar ? d.specialtyAr || d.specialtyEn : d.specialtyEn || d.specialtyAr) ?? '').trim());
    return [...new Set(fromDoctors.filter(Boolean))];
  }, [raw, loc, lang]);
  return { name, about, logo, services, hasInfo: !!(name || logo || about || services.length) };
}

/** The card of the home page: logo, name, description and services of the center; the whole card opens the medical center page. */
export function MedicalHomeCard() {
  const { t, href } = useI18n();
  const { name, about, logo, services } = useMedicalInfo();
  const MAX = 6;
  const shown = services.slice(0, MAX);
  const rest = services.length - shown.length;
  return (
    <Link href={href('/medical')} className="group relative flex h-full min-h-[200px] flex-col overflow-hidden rounded-2xl bg-white p-6 shadow-card ring-1 ring-line transition duration-300 hover:-translate-y-1 hover:shadow-lift hover:ring-accent/70">
      <span className="pointer-events-none absolute inset-x-0 top-0 h-1.5 bg-gradient-to-r from-primary via-accent to-primary" aria-hidden="true" />
      <span className="pointer-events-none absolute -end-10 -top-10 h-36 w-36 rounded-full bg-primary/[0.07] transition duration-500 group-hover:scale-125" aria-hidden="true" />
      <div className="relative flex items-center gap-4">
        {logo
          ? <img src={logo} alt="" loading="lazy" className="h-16 w-16 shrink-0 rounded-2xl bg-white object-contain p-1 ring-1 ring-line md:h-20 md:w-20" />
          : <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary md:h-20 md:w-20" aria-hidden="true"><ProIcon name="cross" size={34} /></span>}
        <h3 className="min-w-0 text-xl font-extrabold leading-snug text-secondary transition group-hover:text-primary md:text-2xl">{name || t('sec.medical')}</h3>
      </div>
      {about && <p className="relative mt-4 line-clamp-3 text-sm leading-7 text-gray-600">{about}</p>}
      {shown.length > 0 && (
        <div className="relative mt-4">
          <div className="mb-2 text-xs font-bold text-primary">{t('med.services')}</div>
          <ul className="flex flex-wrap gap-1.5">
            {shown.map((x) => <li key={x} className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-secondary">{x}</li>)}
            {rest > 0 && <li className="rounded-full bg-accent/20 px-3 py-1 text-xs font-bold text-secondary">+{rest} {t('med.more')}</li>}
          </ul>
        </div>
      )}
      <span className="relative mt-auto inline-flex items-center gap-2 pt-5 text-sm font-bold text-primary">
        {t('med.open')}
        <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="transition-transform duration-200 group-hover:translate-x-1 rtl:rotate-180 rtl:group-hover:-translate-x-1"><path d="M3 8h10" /><path d="m9 4 4 4-4 4" /></svg>
      </span>
    </Link>
  );
}
