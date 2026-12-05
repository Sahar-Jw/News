'use client';
import { useI18n } from '@/lib/i18n';
import { useAuth } from '@/lib/auth';
import { PageManageBar } from '@/components/site/page-manage-bar';
import { MedicalSlider } from '@/components/site/medical-slider';
import { useMedicalInfo } from '@/components/site/medical-home-card';

/** Medical center page (Services menu): logo, name, description and services, then the slider with hours, phones and the doctors' schedule. Everything is edited in Settings -> Medical center. */
export default function MedicalPage() {
  const { t } = useI18n();
  const { can } = useAuth();
  const { name, about, logo, services, hasInfo } = useMedicalInfo();
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <PageManageBar show={can('settings.read')} settingsUrl="/admin/settings?page=medical&tab=settings" />
      <header className="relative mb-8 overflow-hidden rounded-3xl bg-gradient-to-br from-secondary via-secondary to-primary p-6 text-center text-white shadow-card md:p-10">
        <div className="grid-lines pointer-events-none absolute inset-0" aria-hidden="true" />
        <div className="relative flex flex-col items-center gap-3">
          {logo && <img src={logo} alt="" className="h-24 w-auto max-w-full rounded-2xl bg-white p-2 object-contain shadow-lift md:h-28" />}
          <h1 className="text-2xl font-extrabold leading-tight md:text-4xl">{name || t('nav.medical')}</h1>
          <div className="flex items-center justify-center gap-2.5" aria-hidden="true">
            <span className="h-px w-14 bg-gradient-to-r from-transparent to-accent" />
            <span className="relative h-2.5 w-2.5 rotate-45 border border-accent"><span className="absolute inset-[2px] bg-accent" /></span>
            <span className="h-px w-14 bg-gradient-to-l from-transparent to-accent" />
          </div>
          {about && <p className="mx-auto max-w-3xl text-sm leading-8 text-white/85 md:text-base">{about}</p>}
        </div>
      </header>

      {services.length > 0 && (
        <section className="mb-8" aria-label={t('med.services')}>
          <h2 className="mb-4 border-s-4 border-accent ps-3 text-xl font-extrabold text-secondary">{t('med.services')}</h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {services.map((x) => (
              <li key={x} className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3 text-sm font-bold text-secondary shadow-card ring-1 ring-line">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary" aria-hidden="true">✚</span>
                <span className="min-w-0">{x}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section aria-label={t('med.details')}>
        <h2 className="mb-4 border-s-4 border-accent ps-3 text-xl font-extrabold text-secondary">{t('med.details')}</h2>
        <MedicalSlider />
      </section>
      {!hasInfo && <p className="py-10 text-center text-gray-500">{t('med.empty')}</p>}
    </div>
  );
}
