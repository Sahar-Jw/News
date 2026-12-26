'use client';
/** The look of a membership page, shared by the Chamber's page (/membership) and the Women Business Committee's page (same layout, each in its own theme colours). */
import Link from 'next/link';
import { useState } from 'react';
import { downloadUrl, fileUrl } from '@/lib/api';
import { useI18n } from '@/lib/i18n';
import type { PublicService } from '@/components/site/services-shared';
import { Checklist, FeeTiers, NoteBox, Section } from '@/components/site/service-ui';
import { NumberedList, ProIcon } from '@/components/site/pro-icon';

/** the link to the department in charge: a full link opens in a new tab, a path stays inside the site */
function DeptLink({ s }: { s: PublicService }) {
  const { t, href } = useI18n();
  if (!s.department) return null;
  const cls = 'font-bold text-primary underline-offset-2 hover:underline';
  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-primary/5 px-3 py-2 text-xs text-gray-700">
      <ProIcon name="landmark" size={16} /><span>{t('sv.dept')}:</span>
      {!s.departmentUrl ? <b className="text-secondary">{s.department}</b>
        : /^https?:/i.test(s.departmentUrl) ? <a href={s.departmentUrl} target="_blank" rel="noopener noreferrer" className={cls}>{s.department} ↗</a>
        : <Link href={href(s.departmentUrl)} className={cls}>{s.department}</Link>}
    </p>
  );
}

/**
 * Everything the Merchant Service Center knows about one membership service, shown as it was entered there (Settings -> Services & appointments -> Services):
 * who it is for, the department, fees (by grade), duration, place, required documents, steps, notes and the downloadable form. Nothing here is typed on this page.
 * The service's name and description are in the page header when `inHeader` is set (the first service).
 */
export function MembershipService({ s, inHeader, docsAnchor, detailsLink = true, showImage = false, actions }: { showImage?: boolean; s: PublicService; inHeader: boolean; docsAnchor?: boolean; detailsLink?: boolean; actions?: React.ReactNode }) {
  const { t, href } = useI18n();
  const facts: [string, string, string][] = ([
    ['users', t('svc.audience'), s.audience], ['clock', t('svc.duration'), s.duration], ['pin', t('svc.location'), s.location],
  ] as [string, string, string][]).filter(([, , v]) => v);
  const hasFee = s.feeTiers.length > 0 || !!s.fee;
  const form = s.formUrl && (s.formIsFile || /^https?:/i.test(s.formUrl)
    ? <a href={s.formIsFile ? downloadUrl(s.formUrl, s.name) : fileUrl(s.formUrl)} {...(s.formIsFile ? { download: true } : {})} target="_blank" rel="noopener noreferrer" className="rounded-full bg-primary px-5 py-2 text-sm font-bold text-white transition hover:brightness-110">{s.formIsFile ? '⬇ ' : '↗ '}{t(s.formIsFile ? 'svc.formDownload' : 'svc.form')}</a>
    : <Link href={href(s.formUrl)} className="rounded-full bg-primary px-5 py-2 text-sm font-bold text-white transition hover:brightness-110">{'↗ '}{t('svc.form')}</Link>);
  return (
    <div className="space-y-5">
      {!inHeader && (
        <div>
          <h2 className="border-s-4 border-accent ps-3 text-xl font-extrabold text-secondary">{s.name}</h2>
          {s.description && <p className="mt-2 whitespace-pre-line text-sm leading-7 text-gray-700">{s.description}</p>}
        </div>
      )}
      {showImage && s.imageUrl && <img src={fileUrl(s.imageUrl)} alt="" loading="lazy" className="max-h-72 w-full rounded-2xl bg-white object-contain ring-1 ring-line" />}
      {(s.department || facts.length > 0) && (
        <div className="space-y-3">
          <DeptLink s={s} />
          {facts.length > 0 && (
            <dl className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {facts.map(([icon, k, v]) => (
                <div key={k} className="flex items-start gap-2.5 rounded-xl bg-white px-3.5 py-3 shadow-card ring-1 ring-line">
                  <span className="mt-0.5 text-primary"><ProIcon name={icon} size={16} /></span>
                  <div className="min-w-0"><dt className="text-[11px] font-semibold text-gray-500">{k}</dt><dd className="mt-0.5 text-sm font-bold leading-6 text-secondary">{v}</dd></div>
                </div>
              ))}
            </dl>
          )}
        </div>
      )}
      {hasFee && (
        <Section title={s.feeTiers.length ? t('svc.tiers') : t('svc.fee')} sub={s.feeTiers.length ? t('svc.tiersSub') : undefined} icon="card">
          {s.feeTiers.length ? <FeeTiers tiers={s.feeTiers} /> : <FeeTiers tiers={[{ label: t('svc.fixedFee'), amount: s.fee }]} />}
        </Section>
      )}
      {(s.documents.length > 0 || s.steps.length > 0) && (
        <div className={`grid items-start gap-5 ${s.documents.length > 0 && s.steps.length > 0 ? 'lg:grid-cols-2' : ''}`}>
          {s.documents.length > 0 && <div id={docsAnchor ?? inHeader ? 'required-docs' : undefined} className="scroll-mt-24"><Section title={t('svc.documents')} icon="file"><Checklist items={s.documents} /></Section></div>}
          {s.steps.length > 0 && <Section title={t('svc.steps')} icon="clipboard"><NumberedList items={s.steps} /></Section>}
        </div>
      )}
      <NoteBox notes={s.notes} />
      <div className="flex flex-wrap items-center gap-3">
        {form}
        {detailsLink && <Link href={href(`/services/${s.id}`)} className="rounded-full border border-line px-4 py-2 text-sm font-semibold text-primary hover:bg-gray-50">{t('mb.serviceDetails')}</Link>}
      </div>
      {actions}
    </div>
  );
}

/** The top panel: title, introduction and the "apply" button (or the "closed" note). */
export function MembershipHeader({ title, description, isOpen, applyLabel, onApply }: { title: string; description?: string; isOpen: boolean; applyLabel?: string; onApply: () => void }) {
  const { t } = useI18n();
  return (
    <header className="relative overflow-hidden rounded-3xl bg-secondary p-6 text-white shadow-card md:p-9">
      <div className="pointer-events-none absolute -top-24 end-[-4rem] h-64 w-64 rounded-full bg-accent/25 blur-3xl" aria-hidden="true" />
      <div className="relative flex flex-col items-start gap-4 md:flex-row md:items-center md:justify-between">
        <div className="max-w-2xl">
          <h1 className="text-2xl font-extrabold md:text-3xl">{title}</h1>
          {description && <p className="mt-2 whitespace-pre-line text-sm leading-7 text-white/85">{description}</p>}
        </div>
        {!isOpen ? <p className="rounded-xl bg-white/15 px-4 py-2 text-sm font-semibold">{t('mb.closed')}</p>
          : <button type="button" onClick={onApply} className="shrink-0 rounded-full bg-accent px-8 py-3 text-base font-extrabold text-secondary shadow-lift transition hover:brightness-110">{applyLabel ?? t('mb.apply')}</button>}
      </div>
    </header>
  );
}

/** The questions as an accordion; `actions` = the manager's buttons under one question. */
export function MembershipFaq<T>({ items, actions }: { items: { key: string | number; question: string; answer: React.ReactNode; item: T }[]; actions?: (item: T) => React.ReactNode }) {
  const { t } = useI18n();
  const [open, setOpen] = useState<string | number | null>(null);
  return (
    <section className="rounded-2xl bg-white p-5 shadow-card ring-1 ring-line">
      <h2 className="mb-3 border-s-4 border-accent ps-3 text-lg font-bold text-secondary">{t('mb.faq')}</h2>
      {items.length === 0 ? <p className="text-sm text-gray-500">{t('mb.soon')}</p> : (
        <ul className="space-y-2">
          {items.map((f) => (
            <li key={f.key} className="rounded-xl border border-line">
              <button type="button" aria-expanded={open === f.key} onClick={() => setOpen(open === f.key ? null : f.key)} className="flex w-full items-center justify-between gap-3 p-3 text-start font-semibold text-secondary"><span>{f.question}</span><span aria-hidden="true">{open === f.key ? '▾' : '▸'}</span></button>
              {open === f.key && <div className="border-t border-line p-3">{f.answer}</div>}
              {actions && <div className="border-t border-line p-2">{actions(f.item)}</div>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
