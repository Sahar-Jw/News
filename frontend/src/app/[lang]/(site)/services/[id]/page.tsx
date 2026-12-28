'use client';
import { ExtraValues } from '@/components/site/extra-values';
import { useRecordId } from '@/lib/use-record-id';
import { useCrumbTitle } from '@/components/site/breadcrumbs';
import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { api, downloadUrl, fileUrl } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import { Button, Center, Modal, Spinner } from '@/components/ui/ui';
import { ContactForm } from '@/components/site/contact-form';
import { NotFoundContent } from '@/components/site/not-found-content';
import { KIND_ICON, PublicService } from '@/components/site/services-shared';
import { Checklist, FeeTiers, NoteBox, Section } from '@/components/site/service-ui';
import { NumberedList, ProIcon, IconTile } from '@/components/site/pro-icon';

/** One service: /services/5 */
function View() {
  const { lang, t, href } = useI18n();
  const id = useRecordId('id');
  const [d, setD] = useState<PublicService | null>(null);
  const [state, setState] = useState<'load' | 'ok' | '404'>('load');
  useCrumbTitle(d?.name);
  const [inquiry, setInquiry] = useState(false);

  useEffect(() => {
    if (!id) { setState('404'); return; }
    setState('load');
    api<PublicService>(`/public/services/${encodeURIComponent(id)}`, { params: { lang } }).then((r) => { setD(r); setState('ok'); }).catch(() => setState('404'));
  }, [id, lang]);

  if (state === 'load') return <Center><Spinner /></Center>;
  if (state === '404' || !d) return <NotFoundContent lang={lang} />;

  const facts: [string, string, string][] = ([
    ['building', t('svc.department'), d.department], ['clock', t('svc.duration'), d.duration], ['pin', t('svc.location'), d.location], ['users', t('svc.audience'), d.audience],
  ] as [string, string, string][]).filter(([, , v]) => v);
  const hasFee = d.feeTiers.length > 0 || !!d.fee;
  const formLink = d.formUrl && (d.formIsFile || /^https?:/i.test(d.formUrl)
    ? <a href={d.formIsFile ? downloadUrl(d.formUrl, d.name) : fileUrl(d.formUrl)} {...(d.formIsFile ? { download: true } : {})} target="_blank" rel="noopener noreferrer" className="rounded-lg border border-primary px-4 py-2 text-sm font-semibold text-primary transition hover:bg-primary hover:text-white">{d.formIsFile ? '\u2b07 ' : '\u2197 '}{t(d.formIsFile ? 'svc.formDownload' : 'svc.form')}</a>
    : <Link href={href(d.formUrl)} className="rounded-lg border border-primary px-4 py-2 text-sm font-semibold text-primary transition hover:bg-primary hover:text-white">{'\u2197 '}{t('svc.form')}</Link>);

  return (
    <div className="mx-auto max-w-5xl space-y-5 px-4 py-8">
      <Link href={href('/one-stop')} className="inline-block text-sm text-primary hover:underline">{t('svc.back')}</Link>

      {/* title: icon, type, name, description and the quick facts (the picture is optional and only small) */}
      <header className="overflow-hidden rounded-3xl bg-gradient-to-br from-primary/10 via-white to-white p-6 shadow-card ring-1 ring-line md:p-9">
        <div className="flex items-start gap-4">
          <IconTile name={KIND_ICON[d.kind] ?? 'pin2'} size={28} className="h-14 w-14 shrink-0 md:h-16 md:w-16" />
          <div className="min-w-0 flex-1">
            <span className="rounded-full bg-primary/10 px-3 py-1 text-xs font-semibold text-primary">{t(`svc.kind.${d.kind}`)}</span>
            <h1 className="mt-2 text-2xl font-extrabold leading-snug text-secondary md:text-3xl">{d.name}</h1>
          </div>
          {d.imageUrl && <img loading="lazy" decoding="async" src={fileUrl(d.imageUrl)} alt="" className="hidden h-16 w-16 rounded-xl bg-gray-100 object-contain sm:block" />}
        </div>
        {d.description && <p className="mt-4 whitespace-pre-line leading-8 text-gray-700">{d.description}</p>}
        {facts.length > 0 && (
          <dl className="mt-5 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            {facts.map(([icon, k, v]) => (
              <div key={k} className="flex items-start gap-2.5 rounded-xl bg-white/80 px-3.5 py-3 ring-1 ring-line">
                <span className="mt-0.5 text-primary"><ProIcon name={icon} size={16} /></span>
                <div className="min-w-0"><dt className="text-[11px] font-semibold text-gray-500">{k}</dt><dd className="mt-0.5 text-sm font-bold leading-6 text-secondary">{v}</dd></div>
              </div>
            ))}
          </dl>
        )}
      </header>

      {/* fees: one tile per level when the service has levels, otherwise the single fee */}
      {hasFee && (
        <Section title={d.feeTiers.length ? t('svc.tiers') : t('svc.fee')} sub={d.feeTiers.length ? t('svc.tiersSub') : undefined} icon="card">
          {d.feeTiers.length ? <FeeTiers tiers={d.feeTiers} /> : <FeeTiers tiers={[{ label: t('svc.fixedFee'), amount: d.fee }]} />}
        </Section>
      )}

      {(d.documents.length > 0 || d.steps.length > 0) && (
        <div className={`grid items-start gap-5 ${d.documents.length > 0 && d.steps.length > 0 ? 'lg:grid-cols-2' : ''}`}>
          {d.documents.length > 0 && <Section title={t('svc.documents')} icon="file"><Checklist items={d.documents} /></Section>}
          {d.steps.length > 0 && <Section title={t('svc.steps')} icon="clipboard"><NumberedList items={d.steps} /></Section>}
        </div>
      )}

      <NoteBox notes={d.notes} />
      <ExtraValues form="service" id={d.id} />

      <section className="rounded-2xl bg-white p-5 shadow-card ring-1 ring-line md:p-6">
        <div className="flex flex-wrap items-center gap-3">
          <Button type="button" onClick={() => setInquiry(true)}>{t('os.inquiry')}</Button>
          {formLink}
          <button type="button" disabled title={t('os.soon')} className="cursor-not-allowed rounded-lg bg-gray-200 px-4 py-2 text-sm font-semibold text-gray-500">{t('os.applyOnlineSoon')}</button>
        </div>
        <p className="mt-4 rounded-xl border border-dashed border-accent/70 px-4 py-2 text-center text-xs text-gray-600">{t('os.future')}</p>
      </section>
      <Modal open={inquiry} onClose={() => setInquiry(false)} title={t('os.inquiryTitle')}>
        <ContactForm slug="contact-one-stop" subjectPrefix={`${t('os.inquiryPrefix')}${d.name} - `} />
      </Modal>
    </div>
  );
}

export default function ServiceViewPage() {
  return <Suspense fallback={<Center><Spinner /></Center>}><View /></Suspense>;
}
