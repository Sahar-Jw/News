'use client';
import Link from 'next/link';
import { useMemo } from 'react';
import { useI18n } from '@/lib/i18n';
import { useSite } from './site-context';
import { ProIcon } from './pro-icon';
import { fileUrl } from '@/lib/api';
import { FramedPhoto } from './framed-photo';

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

/** The card of the home page: picture, logo, name, description, services and the link to the center's page. */
export function MedicalHomeCard() {
  const { t, href } = useI18n();
  const { img } = useSite();
  const { name, about, logo, services } = useMedicalInfo();
  const picture = img('medical', 'slider_image') ? fileUrl(img('medical', 'slider_image'), 960) : '';
  return (
    <div className={`grid items-center gap-6 rounded-3xl bg-white/70 p-5 shadow-card ring-1 ring-line md:p-8 ${picture ? 'md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]' : ''}`}>
      {picture && (
        <div className="rounded-2xl bg-white p-1.5 ring-1 ring-line">
          <FramedPhoto src={picture} alt={name} className="aspect-[4/3] rounded-xl" />
        </div>
      )}
      <div className="min-w-0 space-y-4">
        <div className="flex items-center gap-4">
          {logo
            ? <img src={logo} alt="" loading="lazy" className="h-16 w-16 shrink-0 rounded-2xl bg-white object-contain p-1 ring-1 ring-line md:h-20 md:w-20" />
            : <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary md:h-20 md:w-20" aria-hidden="true"><ProIcon name="cross" size={34} /></span>}
          <h3 className="min-w-0 text-xl font-extrabold leading-snug text-secondary md:text-2xl">{name || t('sec.medical')}</h3>
        </div>
        {about && <p className="whitespace-pre-line text-sm leading-7 text-[color:var(--muted)]">{about}</p>}
        {services.length > 0 && (
          <ul className="flex flex-wrap gap-1.5" aria-label={t('med.services')}>
            {services.map((x) => <li key={x} className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-secondary">{x}</li>)}
          </ul>
        )}
        <Link href={href('/medical')} className="inline-block rounded-full bg-secondary px-5 py-2 text-sm font-bold text-white transition hover:bg-primary">{t('med.open')}</Link>
      </div>
    </div>
  );
}
