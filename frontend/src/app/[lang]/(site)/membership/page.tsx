'use client';
import Link from 'next/link';
import { FormBySlug } from '@/components/site/dynamic-form';
import { useCallback, useEffect, useState } from 'react';
import { api, downloadUrl, fileUrl } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useI18n } from '@/lib/i18n';
import { Button, Center, Modal, Spinner } from '@/components/ui/ui';
import { useToast } from '@/components/ui/toast';
import { ConfirmDelete, ItemActions, ManageBtn, ManageLink, PageManageBar } from '@/components/site/page-manage-bar';
import dynamic from 'next/dynamic';
import { PublicService } from '@/components/site/services-shared';
import { Checklist, FeeTiers, NoteBox, Section } from '@/components/site/service-ui';
import { InlineIcon, NumberedList, ProIcon } from '@/components/site/pro-icon';
const FaqDialog = dynamic(() => import('@/components/admin/faqs-admin').then((m) => m.FaqDialog), { ssr: false });
const ServiceDialog = dynamic(() => import('@/components/admin/services-admin').then((m) => m.ServiceDialog), { ssr: false });

interface Page { isOpen: boolean }
interface Faq { id: number; question: string; answer: string }

/** the types of service of the Merchant Service Center that this page shows (add 'renewal' here to show the renewal service too) */
const SHOWN_KINDS = ['membership'];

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
function MembershipService({ s, inHeader, actions }: { s: PublicService; inHeader: boolean; actions?: React.ReactNode }) {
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
          {s.documents.length > 0 && <div id={inHeader ? 'required-docs' : undefined} className="scroll-mt-24"><Section title={t('svc.documents')} icon="file"><Checklist items={s.documents} /></Section></div>}
          {s.steps.length > 0 && <Section title={t('svc.steps')} icon="clipboard"><NumberedList items={s.steps} /></Section>}
        </div>
      )}
      <NoteBox notes={s.notes} />
      <div className="flex flex-wrap items-center gap-3">
        {form}
        <Link href={href(`/services/${s.id}`)} className="rounded-full border border-line px-4 py-2 text-sm font-semibold text-primary hover:bg-gray-50">{t('mb.serviceDetails')}</Link>
      </div>
      {actions}
    </div>
  );
}

/**
 * Membership page. The information (conditions, required documents, fees by grade, steps, notes, form) is the membership service of the
 * Merchant Service Center - add or change it there or with the buttons on top of this page - so it is never typed twice. What belongs to this
 * page only is the online application and its open / closed switch, and the FAQ below, which is edited right here.
 */
export default function MembershipPage() {
  const { lang, t } = useI18n();
  const toast = useToast();
  const [page, setPage] = useState<Page | null>(null);
  const [faqs, setFaqs] = useState<Faq[]>([]);
  const [services, setServices] = useState<PublicService[] | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [form, setForm] = useState(false);
  const [done, setDone] = useState<string | null>(null);
  const { can } = useAuth();
  // manager tools (hidden from visitors): the service / question windows (id = edit, none = new) and what waits for the delete confirmation
  const [svcDialog, setSvcDialog] = useState<{ id?: number } | null>(null);
  const [faqDialog, setFaqDialog] = useState<{ id?: number } | null>(null);
  const [askFaq, setAskFaq] = useState<Faq | null>(null);
  const [mgBusy, setMgBusy] = useState(false);

  const load = useCallback(() => {
    api<Page>('/public/membership', { params: { lang }, cache: 'no-store' }).then(setPage).catch(() => setPage({ isOpen: true }));
    api<Faq[]>('/public/faqs', { params: { lang, scope: 'membership' }, cache: 'no-store' }).then(setFaqs).catch(() => setFaqs([]));
    api<PublicService[]>('/public/services', { params: { lang }, cache: 'no-store' }).then((r) => setServices(r.filter((s) => SHOWN_KINDS.includes(s.kind)))).catch(() => setServices([]));
  }, [lang]);
  useEffect(() => { load(); }, [load]);

  const mayRequests = can('membership.read');
  const mayToggle = can('membership.update') && can('membership.read');
  const mayAddSvc = can('services.create'), mayEditSvc = can('services.update') && can('services.read'), maySvc = can('services.read');
  const mayAddFaq = can('faqs.create'), mayEditFaq = can('faqs.update') && can('faqs.read'), mayDeleteFaq = can('faqs.delete');
  const toggleOpen = async () => {
    if (!page) return;
    setMgBusy(true);
    try {
      await api('/admin/membership/settings', { method: 'PATCH', body: { isOpen: !page.isOpen } });
      toast(t(page.isOpen ? 'mg.membershipClosed' : 'mg.membershipOpened'));
      load();
    } catch (e: any) { toast(e.message, 'err'); } finally { setMgBusy(false); }
  };
  const removeFaq = async () => {
    if (!askFaq) return;
    setMgBusy(true);
    try {
      await api(`/admin/faqs/${askFaq.id}`, { method: 'DELETE' });
      toast(t('app.deleted'));
      setAskFaq(null);
      load();
    } catch (e: any) { toast(e.message, 'err'); } finally { setMgBusy(false); }
  };

  const close = () => { setForm(false); setDone(null); };
  const empty = t('mb.soon');
  const first = services?.[0];
  const hasDocs = !!services?.some((s) => s.documents.length > 0);

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8">
      <PageManageBar show={mayRequests || maySvc || mayAddSvc || mayAddFaq || mayEditFaq || mayDeleteFaq} settingsUrl={maySvc ? '/admin/settings?page=membership&tab=services' : undefined}>
        {mayEditSvc && first && <ManageBtn onClick={() => setSvcDialog({ id: first.id })}><InlineIcon name="edit" />{t('mb.editService')}</ManageBtn>}
        {mayAddSvc && services && !first && <ManageBtn onClick={() => setSvcDialog({})}>＋ {t('mb.addService')}</ManageBtn>}
        {maySvc && <ManageLink tone="solid" to="/admin/settings?page=membership&tab=services">▤ {t('sv.manage')}</ManageLink>}
        {mayRequests && <ManageLink to="/admin/settings?page=membership&tab=applications"><InlineIcon name="inbox" />{t('mg.requests')}</ManageLink>}
        {mayRequests && <ManageLink to="/admin/settings?page=membership&tab=content"><InlineIcon name="edit" />{t('mg.pageContent')}</ManageLink>}
        {mayToggle && page && <button type="button" disabled={mgBusy} onClick={toggleOpen} className="inline-flex items-center gap-1.5 rounded-full border border-primary/40 bg-white px-3.5 py-1.5 text-xs font-bold text-primary shadow-sm transition hover:bg-primary/10 disabled:opacity-50"><InlineIcon name={page.isOpen ? 'pause' : 'play'} />{t(page.isOpen ? 'mg.closeMembership' : 'mg.openMembership')}</button>}
        {mayAddFaq && <ManageBtn tone="ghost" onClick={() => setFaqDialog({})}>＋ {t('faq.add')}</ManageBtn>}
      </PageManageBar>

      <header className="relative overflow-hidden rounded-3xl bg-secondary p-6 text-white shadow-card md:p-9">
        <div className="pointer-events-none absolute -top-24 end-[-4rem] h-64 w-64 rounded-full bg-accent/25 blur-3xl" aria-hidden="true" />
        <div className="relative flex flex-col items-start gap-4 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl">
            <h1 className="text-2xl font-extrabold md:text-3xl">{first?.name || t('mb.title')}</h1>
            {first?.description && <p className="mt-2 whitespace-pre-line text-sm leading-7 text-white/85">{first.description}</p>}
          </div>
          {page?.isOpen === false ? <p className="rounded-xl bg-white/15 px-4 py-2 text-sm font-semibold">{t('mb.closed')}</p>
            : <button type="button" onClick={() => setForm(true)} className="shrink-0 rounded-full bg-accent px-8 py-3 text-base font-extrabold text-secondary shadow-lift transition hover:brightness-110">{t('mb.apply')}</button>}
        </div>
      </header>

      {/* the membership service(s) of the Merchant Service Center, exactly as entered there */}
      {!services ? <Center><Spinner /></Center> : services.length === 0 ? (
        <p className="rounded-2xl bg-white p-5 text-center text-sm text-gray-500 shadow-card ring-1 ring-line">{t('mb.noService')}</p>
      ) : (
        <div className="space-y-8">
          {services.map((s, i) => (
            <MembershipService key={s.id} s={s} inHeader={i === 0}
              actions={mayEditSvc ? <div className="border-t border-line pt-3"><ItemActions onEdit={() => setSvcDialog({ id: s.id })} /></div> : undefined} />
          ))}
        </div>
      )}

      <section className="rounded-2xl bg-white p-5 shadow-card ring-1 ring-line">
        <h2 className="mb-3 border-s-4 border-accent ps-3 text-lg font-bold text-secondary">{t('mb.faq')}</h2>
        {faqs.length === 0 ? <p className="text-sm text-gray-500">{empty}</p> : (
          <ul className="space-y-2">
            {faqs.map((f) => (
              <li key={f.id} className="rounded-xl border border-line">
                <button type="button" aria-expanded={openFaq === f.id} onClick={() => setOpenFaq(openFaq === f.id ? null : f.id)} className="flex w-full items-center justify-between gap-3 p-3 text-start font-semibold text-secondary"><span>{f.question}</span><span aria-hidden="true">{openFaq === f.id ? '▾' : '▸'}</span></button>
                {openFaq === f.id && <div className="prose-news border-t border-line p-3" dangerouslySetInnerHTML={{ __html: f.answer }} />}
                {(mayEditFaq || mayDeleteFaq) && <div className="border-t border-line p-2"><ItemActions onEdit={mayEditFaq ? () => setFaqDialog({ id: f.id }) : undefined} onDelete={mayDeleteFaq ? () => setAskFaq(f) : undefined} /></div>}
              </li>
            ))}
          </ul>
        )}
      </section>

      {svcDialog && <ServiceDialog key={svcDialog.id ?? 'new'} id={svcDialog.id} defaultKind="membership" onClose={() => setSvcDialog(null)} onSaved={() => { setSvcDialog(null); load(); }} />}
      {faqDialog && <FaqDialog key={faqDialog.id ?? 'new'} id={faqDialog.id} scope="membership" onClose={() => setFaqDialog(null)} onSaved={load} />}
      {askFaq && <ConfirmDelete busy={mgBusy} onConfirm={removeFaq} onClose={() => setAskFaq(null)} />}

      <Modal open={form} onClose={close} title={t('mb.online')} wide>
        {/* the fields are the dashboard form "membership" (Forms → Forms): edit, add and delete them there */}
        <FormBySlug slug="membership" onDone={(r) => setDone(r.reference)}
          doneExtra={<><p className="text-sm text-gray-600">{t('mb.receivedHint')}</p>{hasDocs && <a href="#required-docs" onClick={close} className="mt-2 inline-block text-sm font-semibold text-primary underline">{t('mb.documents')}</a>}<div className="mt-3"><Button type="button" onClick={close}>{t('mb.close')}</Button></div></>} />
      </Modal>
    </div>
  );
}
